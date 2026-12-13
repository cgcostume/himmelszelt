import { expect, test } from "@playwright/test";
import { gpuDevice } from "./gpu.js";

// The voxel frame with a deep layer of towers, against a brute-force reference: both marches cut into slices of
// distance along the ray and composited front to back, so a nearer cloud hides a farther one whichever march it is in.
// A slice is the march as it is, every step in its place, of which only those inside the slice add light and take
// transmittance: a window the test patches into the shaders, carried in `moonIlluminance`, which no march reads.
const [WIDTH, HEIGHT] = [96, 128];
const DEG = Math.PI / 180;
const PROBE = `
fn gwProbeOn() -> bool { return gwParams.moonIlluminance.z > 0.5; }
fn gwProbeIn(t: f32) -> bool { return !gwProbeOn() || (t >= gwParams.moonIlluminance.x && t < gwParams.moonIlluminance.y); }
fn gwProbeLast() -> bool { return !gwProbeOn() || gwParams.moonIlluminance.y >= 1e8; }
`;
const PATCHES = [
    ["let through = exp(-sigmaT * step);", "let through = select(1.0, exp(-sigmaT * step), gwProbeIn(t));"],
    ["if (!ended && within) {", "if (!ended && within && gwProbeIn(t)) {"],
    [
        "layer.transmittance = max(layer.transmittance - GW_MIN_TRANSMITTANCE, 0.0) / (1.0 - GW_MIN_TRANSMITTANCE);",
        "if (!gwProbeOn()) { layer.transmittance = max(layer.transmittance - GW_MIN_TRANSMITTANCE, 0.0) / (1.0 - GW_MIN_TRANSMITTANCE); }",
    ],
    ["let passed = exp(-here.x * step);", "let passed = select(1.0, exp(-here.x * step), gwProbeIn(t));"],
    [
        "through = max(through - GW_LAYER_MIN_TRANSMITTANCE, 0.0) / (1.0 - GW_LAYER_MIN_TRANSMITTANCE);",
        "if (!gwProbeOn()) { through = max(through - GW_LAYER_MIN_TRANSMITTANCE, 0.0) / (1.0 - GW_LAYER_MIN_TRANSMITTANCE); }",
    ],
    ["if (grounded && through > 0.0) {", "if (grounded && through > 0.0 && gwProbeLast()) {"],
    ["let veiled = shaded * lit;", "let veiled = select(0.0, shaded * lit, gwProbeLast());"],
] as const;

// Looking east, 10° up, from the ground: rows top down, the camera's right, up and forward axes scaled by the field.
function view(width: number, height: number, azimuth: number, pitch: number, fov: number): Float32Array {
    const [a, p] = [azimuth * DEG, pitch * DEG];
    const f = [Math.cos(p) * Math.sin(a), Math.cos(p) * Math.cos(a), Math.sin(p)] as const;
    const r = [Math.cos(a), -Math.sin(a), 0] as const;
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] as const;
    const ty = Math.tan((fov * DEG) / 2);
    const tx = (ty * width) / height;
    return new Float32Array([...r.map((c) => c * tx), 0, ...u.map((c) => c * ty), 0, 0, 0, 0, 1, ...f, 0]);
}

// With the cloudscape read once and read twice: the second reading is more cloud in the same march.
for (const readTwice of [false, true]) {
    test(`a nearer cloud hides a farther one in the voxel frame with deep towers, as a march through both in depth order, the cloudscape read ${readTwice ? "twice" : "once"}`, async () => {
        const device = await gpuDevice();
        test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
        if (!device) return;
        test.setTimeout(120_000);
        const { readTexture } = await import("@himmelszelt/dunstkreis");
        const gw = await import("../dist/index.js");

        // The patch, and the cloudscape's distances, which the pass does not show: for this pass alone.
        const createShaderModule = device.createShaderModule.bind(device);
        const createTexture = device.createTexture.bind(device);
        const found = new Set<string>();
        let cloudsDepth: GPUTexture | null = null;
        device.createShaderModule = (d) => {
            let code = d.code;
            for (const [from, to] of PATCHES) {
                if (!code.includes(from)) continue;
                code = code.replace(from, to);
                found.add(from);
            }
            return createShaderModule({ ...d, code: code === d.code ? code : `${code}\n${PROBE}` });
        };
        device.createTexture = (d) => {
            const texture = createTexture(d);
            if (d.label === "gewoelk:cloudsDepth") cloudsDepth = texture;
            return texture;
        };
        try {
            device.pushErrorScope("validation");
            const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
            const target = device.createTexture({ size: [WIDTH, HEIGHT], format: "rgba16float", usage });
            const options = { format: "rgba16float" as const, toneMap: false as const, background: false, scale: 1 };
            const pass = await gw.createCloudPass(device, {
                ...options,
                keyframes: false,
                readTwice,
                deep: { mapSize: 256, scale: 1 },
            });
            expect([...found].length).toBe(PATCHES.length);
            // Showers' towers behind and among heaps of cumulus, lit by a low sun from behind the observer.
            const deep = {
                ...gw.layeredSky(gw.WEATHER.showers.layers ?? {}).deep,
                coverage: 0.233,
                sizeKm: 12,
                rain: 0,
            };
            const sun = [-Math.cos(3 * DEG), 0, Math.sin(3 * DEG)] as const;
            const frame = async (window: readonly [number, number] | null) => {
                const encoder = device.createCommandEncoder();
                pass.update(
                    {
                        ...gw.DEFAULT_CLOUD_PARAMS,
                        sunDirection: sun,
                        sunIlluminance: [40_000, 30_000, 20_000],
                        skyIrradiance: [6_000, 7_000, 9_000],
                        groundIrradiance: [1_000, 1_000, 1_000],
                        inverseViewProjection: view(WIDTH, HEIGHT, 90, 10, 60),
                        observerHeightM: 2,
                        ev100: 0,
                        timeS: 3600,
                        corona: false,
                        moonIlluminance: window ? [window[0], window[1], 1] : [0, 0, 0],
                        horizonFadeKm: 30,
                        cloudscape: {
                            ...gw.DEFAULT_CLOUD_PARAMS.cloudscape,
                            ...gw.WEATHER.showers.cloudscape,
                            // The tile the scene was laid out on: the clouds it was measured with.
                            extentKm: 16,
                            evolution: 0,
                        },
                        deep,
                        deepSinceS: 3600,
                    },
                    encoder,
                );
                pass.encode(encoder, target);
                device.queue.submit([encoder.finish()]);
                const read = async (t: GPUTexture | null | undefined) =>
                    (await readTexture(device, t as GPUTexture)).data;
                return Promise.all([
                    read(target),
                    read(pass.cloudsTexture),
                    read(cloudsDepth),
                    read(pass.deep?.texture),
                    read(pass.deep?.depth),
                ]);
            };

            const [shown] = await frame(null);
            const n = WIDTH * HEIGHT;
            const light = new Float32Array(n * 3);
            const through = new Float32Array(n).fill(1);
            const v = (m: Float32Array, j: number) => m[j] ?? 0;
            const bounds = [0, ...Array.from({ length: 64 }, (_, i) => 0.3 * (1000 ** (1 / 63)) ** i), 1e9];
            for (let k = 0; k + 1 < bounds.length; k++) {
                const [, c, cd, d, dd] = await frame([bounds[k] as number, bounds[k + 1] as number]);
                for (let i = 0; i < n; i++) {
                    const at = (m: Float32Array) => (v(m, i * 4 + 1) > 1e-4 ? v(m, i * 4) / v(m, i * 4 + 1) : 1e9);
                    const [f, g] = at(cd) <= at(dd) ? [c, d] : [d, c];
                    for (let ch = 0; ch < 3; ch++)
                        light[i * 3 + ch] =
                            v(light, i * 3 + ch) +
                            v(through, i) * (v(f, i * 4 + ch) + v(f, i * 4 + 3) * v(g, i * 4 + ch));
                    through[i] = v(through, i) * v(f, i * 4 + 3) * v(g, i * 4 + 3);
                }
            }
            // The frame against the reference, where the reference shows cloud: the luminance's error as a share of it.
            const exposure = 1 / 1.2;
            let cloudy = 0;
            let off = 0;
            let worse = 0;
            for (let i = 0; i < n; i++) {
                if (v(through, i) > 0.5) continue;
                cloudy++;
                let error = 0;
                let sum = 0;
                for (let ch = 0; ch < 3; ch++) {
                    error += Math.abs(v(shown, i * 4 + ch) / exposure - v(light, i * 3 + ch));
                    sum += v(light, i * 3 + ch);
                }
                off += error / Math.max(sum, 1e-6);
                if (error > 0.2 * sum) worse++;
            }
            const result = {
                cloudy: cloudy / n,
                meanError: off / Math.max(cloudy, 1),
                worse: worse / Math.max(cloudy, 1),
            };
            expect(result.cloudy).toBeGreaterThan(0.2);
            expect(result.meanError, JSON.stringify(result)).toBeLessThan(0.03);
            expect(result.worse, JSON.stringify(result)).toBeLessThan(0.03);
            expect(await device.popErrorScope()).toBeNull();
            pass.destroy();
            target.destroy();
        } finally {
            device.createShaderModule = createShaderModule;
            device.createTexture = createTexture;
        }
    });
}
