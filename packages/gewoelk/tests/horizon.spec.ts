import { expect, test } from "@playwright/test";
import { gpuDevice } from "./gpu.js";

const SIZE = 128;
// Looking north along the horizontal from 500 m, 0.018° a row: the straight horizon, 0.72° down, lies at row 104.
const SPAN = 0.02;
const HEIGHT_M = 500;
const DEG = Math.PI / 180;

type Rgb = readonly [number, number, number];

/** Clouds overhead and none towards the horizon over dunstkreis' sky and in its air, in cd/m²: each row's mean green,
 *  by a horizon as `horizonAltitude` gives it. */
async function horizonRows(device: GPUDevice, sunDirection: Rgb) {
    const { apparentHorizon, createSkyPass, precomputeAtmosphere, readTexture } = await import(
        "@himmelszelt/dunstkreis"
    );
    const { createCloudPass, DEFAULT_CLOUD_PARAMS } = await import("../dist/index.js");

    const luts = await precomputeAtmosphere(device);
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    const target = device.createTexture({ size: [SIZE, SIZE], format: "rgba16float", usage });
    const background = device.createTexture({ size: [SIZE, SIZE], format: "rgba16float", usage });
    const sky = await createSkyPass(device, { luts, output: "scene", aerialPerspective: { maxDistanceKm: 400 } });
    const clouds = await createCloudPass(device, { format: "rgba16float", toneMap: false });
    const cloudscape = { ...DEFAULT_CLOUD_PARAMS.cloudscape, coverage: 0.9, clearingKm: 40 };
    const inverseViewProjection = new Float32Array([SPAN, 0, 0, 0, 0, 0, SPAN, 0, 0, 0, 0, 1, 0, 1, 0, 0]);
    const ev100 = -Math.log2(1.2);
    const camera = { inverseViewProjection, size: [SIZE, SIZE], originKm: [0, 0, HEIGHT_M / 1000], ev100 } as const;
    const read = async (texture: GPUTexture) => {
        const { data } = await readTexture(device, texture);
        const green = (y: number) => {
            let sum = 0;
            for (let x = 0; x < SIZE; x++) sum += data[(y * SIZE + x) * 4 + 1] ?? Number.NaN;
            return sum / SIZE;
        };
        return Array.from({ length: SIZE }, (_, y) => green(y));
    };
    return {
        horizon: apparentHorizon(luts.model, HEIGHT_M),
        async rows(horizonAltitude: number | null) {
            const encoder = device.createCommandEncoder();
            sky.update({ sunDirection, camera, sunDiscCeiling: 0 });
            await sky.prepare();
            sky.encode(encoder, background);
            const view = { observerHeightM: HEIGHT_M, inverseViewProjection, sunDirection, horizonAltitude, jitter: 0 };
            clouds.update({ ...DEFAULT_CLOUD_PARAMS, cloudscape, ...view, ev100 }, encoder);
            if (sky.aerialPerspective)
                clouds.encode(encoder, target, { background, aerialPerspective: sky.aerialPerspective });
            device.queue.submit([encoder.finish()]);
            return read(target);
        },
        destroy() {
            for (const made of [clouds, sky, target, background, luts]) made.destroy();
        },
    };
}

// The first row whose ray runs under a horizon `altitude` degrees down.
const under = (altitude: number) => Math.ceil(SIZE / 2 - 0.5 + (SIZE / 2) * (Math.tan(-altitude * DEG) / SPAN));
const STRAIGHT = Math.acos(6360 / (6360 + HEIGHT_M / 1000)) / -DEG;

test("under the horizon the air lifts, the band down to the straight one is the sky pass' ground, not sky", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    device.pushErrorScope("validation");
    // A sun 7° up in the east: the clouds' shade lies on the air and on the ground.
    const frame = await horizonRows(device, [0.9925, 0, 0.1219]);
    const [top, ground] = [under(frame.horizon), under(STRAIGHT)];
    expect(ground - top).toBeGreaterThanOrEqual(3);
    const green = (rows: number[], y: number) => rows[y] ?? Number.NaN;

    // By the straight horizon, the default, the band is taken for sky, and stands out against the ground under it.
    const straight = await frame.rows(null);
    expect(green(straight, ground - 1) / green(straight, ground)).toBeGreaterThan(1.3);
    // By the air's, it is the ground it is in the background, in the clouds' shade as the rows below.
    const lifted = await frame.rows(frame.horizon);
    for (let y = top; y < ground; y++) {
        expect(green(lifted, y) / green(lifted, ground), `row ${y}`).toBeGreaterThan(0.9);
        expect(green(lifted, y) / green(lifted, ground), `row ${y}`).toBeLessThan(1.2);
    }
    // The ground below stays as it was, but for the coarser air shade's rows next to the band.
    for (let y = ground; y < SIZE; y++) expect(green(lifted, y) / green(straight, y), `row ${y}`).toBeCloseTo(1, 2);
    expect(await device.popErrorScope()).toBeNull();
    frame.destroy();
});
