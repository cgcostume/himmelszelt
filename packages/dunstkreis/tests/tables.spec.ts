import { expect, test } from "@playwright/test";
// From the built package: the passes import their `.wgsl` files, which only the bundler inlines; `pnpm test` builds first.
import { createSkyPass, LENS_VEIL, precomputeAtmosphere, readTexture } from "../dist/index.js";
import { cameraAt, gpuDevice } from "./gpu.js";

// Golden texels of the tables and the sky, computed by the shipped passes through Dawn, pinned from a run on an RX 7900
// XT. Drift of the tables' values, which only the research script would otherwise show, fails here: a change to the
// model or the integration is expected to move them, and then these numbers are updated knowingly.

const near = (actual: readonly number[], expected: readonly number[], relative: number) => {
    for (const [i, value] of expected.entries()) {
        const difference = Math.abs((actual[i] as number) - value);
        expect(difference, `component ${i}: ${actual[i]} for ${value}`).toBeLessThanOrEqual(
            Math.abs(value) * relative + 1e-6,
        );
    }
};
const texel = (image: { width: number; data: Float32Array }, x: number, y: number) => [
    ...image.data.slice((y * image.width + x) * 4, (y * image.width + x) * 4 + 4),
];

// A camera looking north, pitched up by 10 degrees, 70 degrees vertical field of view, reversed-z, infinite far plane.
function camera(aspect: number): Float32Array {
    const p = (10 * Math.PI) / 180;
    const ty = Math.tan((70 * Math.PI) / 360);
    return new Float32Array([
        ty * aspect,
        0,
        0,
        0,
        0,
        -Math.sin(p) * ty,
        Math.cos(p) * ty,
        0,
        0,
        0,
        0,
        1,
        0,
        Math.cos(p),
        Math.sin(p),
        0,
    ]);
}
// The sun 3 degrees up, due east.
const sunDirection: [number, number, number] = [Math.cos((3 * Math.PI) / 180), 0, Math.sin((3 * Math.PI) / 180)];

test("the tables, the sky-view table, the meter and a few pixels of sky hold their golden values", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;

    const luts = await precomputeAtmosphere(device);
    const transmittance = await readTexture(device, luts.transmittance);
    // The ground row, straight up, half way, and below the horizon; a row high up.
    near(texel(transmittance, 0, 0), [0.87842, 0.84473, 0.80762, 0.71826], 0.01);
    near(texel(transmittance, 128, 0), [0.28784, 0.20032, 0.12427, 0.038727], 0.01);
    expect(texel(transmittance, 250, 0)).toEqual([0, 0, 0, 0]);
    near(texel(transmittance, 200, 32), [0.16357, 0.082031, 0.063477, 0.013596], 0.01);
    // The multiple scattering as stored, log2 plus 12: the sun at the horizon and overhead on the ground, and half way up.
    const multiScattering = await readTexture(device, luts.multiScattering);
    near(texel(multiScattering, 64, 0), [3.0977, 2.7813, 2.9922, 2.8027], 0.01);
    near(texel(multiScattering, 127, 0), [7.1758, 7.25, 7.4297, 7.6094], 0.01);
    near(texel(multiScattering, 64, 32), [3.1816, 3.0488, 3.7988, 4.293], 0.01);

    // Exposed by ev100, not metered, so the pixels below are of a known exposure; the meter runs and is read either way.
    // Without the aureole, which takes a share of the aerosols' forward lobe out of the table: the values are of the
    // march as Hillaire's.
    const pass = await createSkyPass(device, { luts, output: "scene", veil: LENS_VEIL, aureole: false });
    const width = 1920;
    const height = 1080;
    const params = { sunDirection, sunAngularDiameter: 0.533 };
    const view = { inverseViewProjection: camera(width / height), size: [width, height], ev100: 12 } as const;
    pass.update({ ...params, camera: cameraAt(10, view) });
    expect(pass.dirty).toBe(true);
    expect(await pass.prepare()).toBe(true);
    expect(pass.dirty).toBe(false);
    const skyView = await readTexture(device, pass.debug.skyView);
    const sky = (x: number, y: number) => texel(skyView, x, y).map((v) => v / pass.environmentScale);
    // Towards the sun just above the horizon, away from it, and the ground just below it.
    near(sky(10, 127), [32256, 20656, 9712, 2356], 0.01);
    near(sky(100, 200), [270.5, 255.38, 298.25, 312.5], 0.01);
    near(sky(64, 128), [1172, 1020, 963.5, 764.5], 0.01);
    const lights = await pass.readLights();
    // The whole sky's mean, as an EV100, and the view's reading, north of a Sun in the east.
    expect(Math.log2(lights.meteredLuminance * 8)).toBeCloseTo(12.9268, 1);
    expect(lights.meteredEV100).toBeGreaterThan(11);
    expect(lights.meteredEV100).toBeLessThan(14);
    near(lights.sunIlluminance, [21454, 8035.4, 505.24], 0.01);
    // The sky alone on the ground, bluer than the low Sun.
    near(lights.skyIrradiance, [2299.4, 2631.5, 3304.3], 0.01);
    // Where the Sun shows, lifted by the air; the exposure, the camera's; the scale of the sky-view table.
    expect(Math.asin(lights.sunDirection[2]) / (Math.PI / 180)).toBeGreaterThan(3.1);
    expect(lights.exposure).toBeCloseTo(1 / (1.2 * 2 ** 12), 9);
    expect(lights.environmentScale).toBe(pass.environmentScale);

    // The exposed sky itself, linear: a pixel of sky to the left, one near the zenith, the ground below the horizon.
    const target = device.createTexture({
        size: [width, height],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, target);
    device.queue.submit([encoder.finish()]);
    const image = await readTexture(device, target);
    near(texel(image, 100, 540).slice(0, 3), [0.37939, 0.37695, 0.28711], 0.01);
    near(texel(image, 960, 100).slice(0, 3), [0.086304, 0.11987, 0.18164], 0.01);
    near(texel(image, 960, 1000).slice(0, 3), [0.033295, 0.02977, 0.032501], 0.01);

    // From space the meter raymarches: the lit planet, and the sun's light with nothing in the way.
    pass.update({ ...params, camera: cameraAt(300_000, view) });
    const above = await pass.readLights();
    expect(Math.log2(above.meteredLuminance * 8)).toBeCloseTo(12.4115, 1);
    near(above.sunIlluminance, [139650, 125070, 122740], 0.01);
    // And from the station's orbit, the highest the pass is made for, as from anywhere above it.
    pass.update({ ...params, camera: cameraAt(408_000, view) });
    const station = await pass.readLights();
    near(station.sunIlluminance, [139650, 125070, 122740], 0.01);
    expect(Number.isFinite(station.meteredEV100)).toBe(true);
    pass.update({ ...params, camera: cameraAt(1e7, view) });
    expect((await pass.readLights()).meteredLuminance).toBeCloseTo(station.meteredLuminance, 3);

    target.destroy();
    pass.destroy();
    luts.destroy();
});

test("the aureole sits on the setting sun and runs on across the horizon without a step", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;

    const luts = await precomputeAtmosphere(device);
    // Due north, 0.2° up, through a narrow camera looking straight at the horizon: 8° high, 256 pixels, 0.03° each.
    const altitude = (0.2 * Math.PI) / 180;
    const size = 256;
    const ty = Math.tan((8 * Math.PI) / 360);
    // biome-ignore format: a matrix reads best as one
    const inverseViewProjection = new Float32Array([ty, 0, 0, 0, 0, 0, ty, 0, 0, 0, 0, 1, 0, 1, 0, 0]);
    const params = {
        sunDirection: [0, Math.cos(altitude), Math.sin(altitude)] as [number, number, number],
        sunAngularDiameter: 0.533,
        // An exposure of 1: the luminance itself.
        camera: cameraAt(10, { inverseViewProjection, ev100: -Math.log2(1.2) }),
        sunDiscCeiling: 0,
    };
    const render = async (aureole: false | undefined) => {
        const pass = await createSkyPass(device, {
            luts,
            output: "scene",
            format: "rgba32float",
            veil: LENS_VEIL,
            sunDisc: false,
            ...(aureole === false ? { aureole } : {}),
        });
        pass.update(params);
        const target = device.createTexture({
            size: [size, size],
            format: "rgba32float",
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
        });
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, target);
        device.queue.submit([encoder.finish()]);
        const image = await readTexture(device, target);
        target.destroy();
        pass.destroy();
        return image;
    };
    const [withAureole, without] = await Promise.all([render(undefined), render(false)]);
    const green = (image: typeof withAureole, x: number, y: number) => texel(image, x, y)[1] as number;
    const aureole = (x: number, y: number) => green(withAureole, x, y) - green(without, x, y);

    // Brightest where the sun shows, a little above the image's middle row, the horizon.
    let peak = { x: 0, y: 0, value: 0 };
    for (let y = 0; y < size; ++y)
        for (let x = 0; x < size; ++x) if (aureole(x, y) > peak.value) peak = { x, y, value: aureole(x, y) };
    expect(Math.abs(peak.x - size / 2)).toBeLessThanOrEqual(2);
    expect(peak.y).toBeLessThan(size / 2);
    expect(peak.y).toBeGreaterThan(size / 2 - 30);

    // The horizon: the row below which the sky drops to the ground's light in front of it, short of the long rays above.
    const column = peak.x + 50;
    let horizon = size / 2 - 40;
    while (green(without, column, horizon) < 3 * green(without, column, horizon + 1)) ++horizon;
    // 1.5° to the side, 50 pixels, down the column, above the horizon and below it: from row to row the aureole changes
    // by at most a quarter more than the sky does, which falls steeply just below the horizon, where the ground comes
    // near fast. Across it the aureole drops as the sky does, since both are the air's light along the same rays.
    const sky = (x: number, y: number) => green(without, x, y);
    const ratio = (f: (x: number, y: number) => number, y: number) =>
        Math.max(f(column, y), f(column, y + 1)) / Math.min(f(column, y), f(column, y + 1));
    for (let y = horizon - 40; y < horizon + 40; ++y) {
        if (y === horizon) continue;
        expect(ratio(aureole, y), `rows ${y} and ${y + 1}`).toBeLessThan(1.25 * Math.max(1, ratio(sky, y)));
    }
    expect(ratio(aureole, horizon)).toBeLessThan(2 * ratio(sky, horizon));
    // A glow of a degree or so: in a clear day's haze 1.5° to the side two or three times the sky there, at 4° a fifth.
    expect(aureole(column, peak.y) / green(without, column, peak.y)).toBeLessThan(3);
    const far = peak.x + Math.round(4 / (8 / size));
    expect(aureole(far, peak.y) / green(without, far, peak.y)).toBeLessThan(0.3);
    luts.destroy();
});
