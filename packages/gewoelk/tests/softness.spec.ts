import { expect, test } from "@playwright/test";
import { checkSoftness, edgeScale } from "../src/softness.js";
import { gpuDevice } from "./gpu.js";
import { readHalfs } from "./reference.js";

const DEG = Math.PI / 180;

test("the dial widens either model's edge steadily from its crispest, and nothing outside 0 to 1 is taken", () => {
    for (const model of ["layered", "voxel"] as const) {
        const scales = [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1].map((s) => edgeScale(model, s));
        for (let i = 1; i < scales.length; i++) expect(scales[i] as number).toBeGreaterThan(scales[i - 1] as number);
    }
    expect(edgeScale("layered", 0)).toBe(1);
    for (const softness of [-0.01, 1.01, Number.NaN])
        expect(() => checkSoftness(softness, "low layer")).toThrow(RangeError);
    for (const softness of [0, 0.5, 1]) expect(() => checkSoftness(softness, "low layer")).not.toThrow();
});

// Fair heaps from 150 m up, looking east 4° up under a vertical fov of 50°: what the dial was fitted on, at half the
// size, its clouds alone. The edges are measured on the opacity, above 8° of elevation, where the clouds are near.
const [WIDTH, HEIGHT, FOV, PITCH] = [1280, 720, 50, 4];

function view(): Float32Array {
    const p = PITCH * DEG;
    const f = [Math.cos(p), 0, Math.sin(p)] as const;
    const r = [0, -1, 0] as const;
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] as const;
    const ty = Math.tan((FOV * DEG) / 2);
    const tx = (ty * WIDTH) / HEIGHT;
    return new Float32Array([...r.map((c) => c * tx), 0, ...u.map((c) => c * ty), 0, 0, 0, 0, 1, ...f, 0]);
}

const half = (h: number) => {
    const e = (h >> 10) & 0x1f;
    const m = h & 0x3ff;
    return (e === 0 ? m * 2 ** -24 : (1 + m / 1024) * 2 ** (e - 15)) * (h & 0x8000 ? -1 : 1);
};

/** The median 10 to 90 % rise of the opacity across the strongest of its edges against clear sky, in degrees. */
function edgeWidth(halfs: Uint16Array): number {
    const opacity = new Float32Array(WIDTH * HEIGHT);
    for (let i = 0; i < opacity.length; i++) opacity[i] = 1 - half(halfs[i * 4 + 3] as number);
    const at = (x: number, y: number) =>
        opacity[
            Math.min(Math.max(Math.round(y), 0), HEIGHT - 1) * WIDTH + Math.min(Math.max(Math.round(x), 0), WIDTH - 1)
        ] as number;
    const near = (x: number, y: number, sky: boolean) => {
        for (let dy = -4; dy <= 4; dy++)
            for (let dx = -4; dx <= 4; dx++) if (at(x + dx, y + dy) < 0.02 === sky) return true;
        return false;
    };
    const rows = Math.round(HEIGHT * 0.42);
    const edges: { x: number; y: number; g: number; nx: number; ny: number }[] = [];
    for (let y = 8; y < rows - 8; y++)
        for (let x = 8; x < WIDTH - 8; x++) {
            const gx = (at(x + 1, y) - at(x - 1, y)) / 2;
            const gy = (at(x, y + 1) - at(x, y - 1)) / 2;
            const g = Math.hypot(gx, gy);
            if (g > 0 && near(x, y, true) && near(x, y, false)) edges.push({ x, y, g, nx: gx / g, ny: gy / g });
        }
    edges.sort((a, b) => b.g - a.g);
    const widths: number[] = [];
    for (const { x, y, nx, ny } of edges.slice(0, Math.max(1, Math.round(edges.length * 0.01)))) {
        const t = Array.from({ length: 97 }, (_, i) => -12 + i * 0.25);
        const p = t.map((s) => at(x + s * nx, y + s * ny));
        const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
        const [lo, hi] = [mean(p.slice(0, 8)), mean(p.slice(-8))];
        if (hi - lo < 0.25) continue;
        const a = p.findIndex((v) => (v - lo) / (hi - lo) >= 0.1);
        const b = p.findIndex((v) => (v - lo) / (hi - lo) >= 0.9);
        if (b > a) widths.push((t[b] as number) - (t[a] as number));
    }
    widths.sort((a, b) => a - b);
    return ((widths[Math.floor(widths.length / 2)] ?? Number.NaN) * FOV) / HEIGHT;
}

test("the same softness gives edges about as wide in both models, and a softer one wider edges", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    test.setTimeout(120_000);
    const gw = await import("../dist/index.js");
    const q = gw.cloudQuality("medium");
    const linear = { format: "rgba16float" as const, toneMap: false as const, background: false };
    const target = device.createTexture({
        size: [WIDTH, HEIGHT],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const frame = {
        inverseViewProjection: view(),
        projectionDistance: 0,
        observerHeightM: 150,
        sunDirection: [-0.53, -0.2, 0.82] as [number, number, number],
        timeS: 3600,
    };
    const wind: [number, number] = [8, 2];
    const drawn = async (model: "layered" | "voxel", softness: number) => {
        const encoder = device.createCommandEncoder();
        if (model === "layered") {
            const pass = await gw.createLayeredCloudPass(device, { ...linear, quality: q.layered });
            const weather = gw.layeredSky({ low: { ...gw.CLOUD_TYPES.low.fair, softness } });
            pass.update(
                { ...frame, weather, wind, highWind: wind, evolution: 0, ...q.clearing, march: q.march },
                encoder,
            );
            pass.encode(encoder, target);
            device.queue.submit([encoder.finish()]);
            pass.destroy();
        } else {
            const pass = await gw.createCloudPass(device, { ...linear, ...q.voxel, keyframes: false });
            const shape = { ...gw.CLOUDSCAPE_TYPES.humilis.shape, softness, wind, evolution: 0, ...q.clearing };
            pass.update({ ...frame, cloudscape: { ...gw.DEFAULT_CLOUD_PARAMS.cloudscape, ...shape } }, encoder);
            pass.encode(encoder, target);
            device.queue.submit([encoder.finish()]);
            pass.destroy();
        }
        return edgeWidth(await readHalfs(device, target));
    };
    const widths: Record<string, number> = {};
    for (const softness of [0.25, 0.75])
        for (const model of ["layered", "voxel"] as const)
            widths[`${model} ${softness}`] = await drawn(model, softness);
    target.destroy();
    for (const softness of [0.25, 0.75]) {
        const [l, v] = [widths[`layered ${softness}`] as number, widths[`voxel ${softness}`] as number];
        expect(Math.abs(l / v - 1), JSON.stringify(widths)).toBeLessThan(0.25);
    }
    for (const model of ["layered", "voxel"])
        expect(widths[`${model} 0.75`] as number, JSON.stringify(widths)).toBeGreaterThan(
            1.2 * (widths[`${model} 0.25`] as number),
        );
});

test("a softness outside 0 to 1 is refused by either pass", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const gw = await import("../dist/index.js");
    const voxel = await gw.createCloudPass(device, { format: "rgba16float", grid: { size: 64, layers: 16 } });
    const cloudscape = (softness: number) => ({ cloudscape: { ...gw.DEFAULT_CLOUD_PARAMS.cloudscape, softness } });
    for (const softness of [-0.1, 1.1, Number.NaN])
        expect(() => voxel.update(cloudscape(softness))).toThrow(/cloudscape's softness is 0 to 1/);
    expect(() => voxel.update(cloudscape(1))).not.toThrow();
    voxel.destroy();
    const layered = await gw.createLayeredCloudPass(device, { format: "rgba16float" });
    const low = (softness: number) => ({ weather: { low: { softness } } });
    const encoder = device.createCommandEncoder();
    for (const softness of [-0.1, 1.1])
        expect(() => layered.update(low(softness), encoder)).toThrow(/low layer's softness is 0 to 1/);
    expect(() => layered.update(low(0), encoder)).not.toThrow();
    layered.destroy();
});
