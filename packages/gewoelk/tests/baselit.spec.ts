import { expect, test } from "@playwright/test";
import { compileWgsl, composedSource, gpuDevice } from "./gpu.js";

const SIZE = 64;
const USAGE = 0x04 | 0x08 | 0x01; // TEXTURE_BINDING | STORAGE_BINDING | COPY_SRC

test("a point counts as in a base lit from below by the cloud over and under it and a set sun, without a step", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { readTexture } = await import("@himmelszelt/dunstkreis");

    // Across: what the cloud lets through from above, 0 to 1. Down: the sine of the sun's height, -0.02 to 0.02. In red
    // with nothing under the point, in green with a cloud under it that lets nothing through.
    const code = /* wgsl */ `${composedSource("params")}
@group(0) @binding(0) var image: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id: vec3u) {
    let at = (vec2f(id.xy) + 0.5) / ${SIZE}.0;
    let rise = mix(-0.02, 0.02, at.y);
    textureStore(image, id.xy, vec4f(gwBaseLit(vec2f(at.x, 1.0), rise), gwBaseLit(vec2f(at.x, 0.0), rise), 0.0, 1.0));
}`;
    expect(await compileWgsl(device, code)).toEqual([]);
    const pipeline = device.createComputePipeline({
        layout: "auto",
        compute: { module: device.createShaderModule({ code }), entryPoint: "main" },
    });
    const target = device.createTexture({ size: [SIZE, SIZE], format: "rgba16float", usage: USAGE });
    const entries = [{ binding: 0, resource: target.createView() }];
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }));
    pass.dispatchWorkgroups(SIZE / 8, SIZE / 8);
    pass.end();
    device.queue.submit([encoder.finish()]);
    const { data } = await readTexture(device, target);
    const lit = (x: number, y: number) => data[(y * SIZE + x) * 4] ?? Number.NaN;

    let step = 0;
    for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
            const above = (x + 0.5) / SIZE;
            const rise = -0.02 + (0.04 * (y + 0.5)) / SIZE;
            expect(data[(y * SIZE + x) * 4 + 1]).toBe(0);
            if (rise >= 0.0047) expect(lit(x, y)).toBe(0);
            if (rise <= -0.0047) expect(lit(x, y)).toBeCloseTo(1 - above, 3);
            if (x > 0) step = Math.max(step, Math.abs(lit(x, y) - lit(x - 1, y)));
            if (y > 0) step = Math.max(step, Math.abs(lit(x, y) - lit(x, y - 1)));
        }
    expect(step).toBeLessThan(0.25);
    target.destroy();
});

test("in and over a deck under a low sun, the march's light does not jump at the eye's level", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { readTexture } = await import("@himmelszelt/dunstkreis");
    const { createCloudPass, DEFAULT_CLOUD_PARAMS } = await import("../dist/index.js");

    device.pushErrorScope("validation");
    const target = device.createTexture({ size: [SIZE, SIZE], format: "rgba16float", usage: USAGE });
    const pass = await createCloudPass(device, { format: "rgba16float", toneMap: false, background: false });
    const cloudscape = { ...DEFAULT_CLOUD_PARAMS.cloudscape, coverage: 1, baseKm: 1, heightKm: 2 };
    const rows = async (heightM: number, north: number) => {
        const encoder = device.createCommandEncoder();
        const sunDirection = [0, north * 0.9925, 0.1219] as const;
        pass.update(
            { ...DEFAULT_CLOUD_PARAMS, cloudscape, observerHeightM: heightM, sunDirection, jitter: 0 },
            encoder,
        );
        pass.encode(encoder, target);
        device.queue.submit([encoder.finish()]);
        const { data } = await readTexture(device, target);
        const row = (y: number) => {
            let sum = 0;
            for (let x = 0; x < SIZE; x++) sum += data[(y * SIZE + x) * 4 + 1] ?? Number.NaN;
            return sum / SIZE;
        };
        return Array.from({ length: SIZE }, (_, y) => row(y));
    };
    // Looking north along the horizon, the sun 7° up ahead or behind: from inside an overcast deck, and from among its
    // tops, the sun ahead.
    for (const [heightM, north] of [
        [1600, 1],
        [1600, -1],
        [2000, 1],
    ] as const) {
        const light = await rows(heightM, north);
        expect(light[SIZE / 2] ?? 0).toBeGreaterThan(0);
        // A row is 1.8° of the view: no row about the eye's level differs much from the next.
        for (let y = SIZE / 2 - 3; y < SIZE / 2 + 3; y++) {
            const ratio = (light[y + 1] ?? 0) / (light[y] ?? 1);
            const where = `rows ${y} and ${y + 1} from ${heightM} m, the sun ${north > 0 ? "ahead" : "behind"}`;
            expect(ratio, where).toBeGreaterThan(0.85);
            expect(ratio, where).toBeLessThan(1.18);
        }
    }
    expect(await device.popErrorScope()).toBeNull();
    pass.destroy();
    target.destroy();
});

test("under a set sun, clouds seen from among them are as bright over the eye's level as under it", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { readTexture } = await import("@himmelszelt/dunstkreis");
    const { createCloudPass, DEFAULT_CLOUD_PARAMS } = await import("../dist/index.js");

    device.pushErrorScope("validation");
    const target = device.createTexture({ size: [SIZE, SIZE], format: "rgba16float", usage: USAGE });
    const pass = await createCloudPass(device, { format: "rgba16float", toneMap: false, background: false });
    const cloudscape = { ...DEFAULT_CLOUD_PARAMS.cloudscape, coverage: 0.8, baseKm: 1, heightKm: 2 };
    // Looking north along the horizon from among the clouds, the sun 0.6° under it, ahead or behind. A weight of the
    // base's glow that went with the view's height lit every flank over the eye's level twice as bright as under it.
    for (const north of [1, -1])
        for (const heightM of [1450, 1500, 1600]) {
            const encoder = device.createCommandEncoder();
            const sunDirection = [0, north * 0.99995, -0.0105] as const;
            pass.update(
                { ...DEFAULT_CLOUD_PARAMS, cloudscape, observerHeightM: heightM, sunDirection, jitter: 0 },
                encoder,
            );
            pass.encode(encoder, target);
            device.queue.submit([encoder.finish()]);
            const { data } = await readTexture(device, target);
            // The clouds' light by the share of the rows they cover: a row is 1.8° of the view.
            const band = (from: number, to: number) => {
                let [light, covered] = [0, 0];
                for (let i = from * SIZE; i < to * SIZE; i++) {
                    light += data[i * 4 + 1] ?? Number.NaN;
                    covered += 1 - (data[i * 4 + 3] ?? Number.NaN);
                }
                expect(covered / SIZE / (to - from)).toBeGreaterThan(0.9);
                return light / covered;
            };

            const ratio = band(22, 30) / band(34, 42);
            const where = `from ${heightM} m, the sun ${north > 0 ? "ahead" : "behind"}`;
            expect(ratio, where).toBeGreaterThan(0.8);
            expect(ratio, where).toBeLessThan(1.25);
        }
    expect(await device.popErrorScope()).toBeNull();
    pass.destroy();
    target.destroy();
});
