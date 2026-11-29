// From the built package: the passes import their `.wgsl` files, which only the bundler inlines; `pnpm test` builds first.
import { NO_WHITE_BALANCE, whiteBalance } from "@himmelszelt/helldunkel";
import { expect, test } from "@playwright/test";
import { createSkyPass, precomputeAtmosphere, readTexture, type ToneCurve, type WhiteBalance } from "../dist/index.js";
import { cameraAt, gpuDevice } from "./gpu.js";

const SIZE = 32;
const DEG = Math.PI / 180;
// A low Sun to the north, in the default view's middle, so the frame holds sky, ground, aureole and disc.
const SUN: [number, number, number] = [0, Math.cos(5 * DEG), Math.sin(5 * DEG)];

/** The frame of a sky pass' display output with `toneMap` and `whiteBalance`, or none given, read back as written. */
async function frame(toneMap: ToneCurve, balance?: WhiteBalance, atCreation = false) {
    const device = await gpuDevice();
    if (!device) return new Float32Array();
    const luts = await precomputeAtmosphere(device);
    const target = device.createTexture({
        size: [SIZE, SIZE],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const display = { toneMap, dither: false, ...(balance && atCreation ? { whiteBalance: balance } : {}) };
    const sky = await createSkyPass(device, { luts, format: "rgba16float", display });
    sky.update({
        sunDirection: SUN,
        camera: cameraAt(100, { ev100: 14 }),
        ...(balance && !atCreation ? { whiteBalance: balance } : {}),
    });
    const encoder = device.createCommandEncoder();
    sky.encode(encoder, target);
    device.queue.submit([encoder.finish()]);
    const { data } = await readTexture(device, target, 0);
    sky.destroy();
    target.destroy();
    luts.destroy();
    return data;
}

test("without a white balance, or with the identity, the frame is the same to the bit", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    for (const toneMap of ["neutral", "clip"] as const) {
        const none = new Uint32Array((await frame(toneMap)).buffer);
        const identity = new Uint32Array((await frame(toneMap, NO_WHITE_BALANCE)).buffer);
        expect(identity).toEqual(none);
    }
});

test("a white balance turns the light by its matrix before the curve, sky, ground and aureole alike", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    const m = whiteBalance([1.21, 1, 0.79]);
    // Only cut off, so what is stored is the light, sRGB-encoded: decoded, the matrix shows.
    const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const plain = (await frame("clip")).map(linear);
    const balanced = (await frame("clip", m)).map(linear);
    // Given with the `display` group or by `update`, the same frame.
    expect(new Uint32Array((await frame("clip", m, true)).buffer)).toEqual(
        new Uint32Array((await frame("clip", m)).buffer),
    );
    let checked = 0;
    for (let i = 0; i < SIZE * SIZE; ++i) {
        const [r, g, b] = [plain[i * 4] ?? 0, plain[i * 4 + 1] ?? 0, plain[i * 4 + 2] ?? 0];
        const expected = [
            m[0] * r + m[3] * g + m[6] * b,
            m[1] * r + m[4] * g + m[7] * b,
            m[2] * r + m[5] * g + m[8] * b,
        ];
        // Where neither frame is cut off at white.
        if (Math.max(r, g, b, ...expected) > 0.9) continue;
        for (let c = 0; c < 3; ++c) {
            const e = expected[c] ?? 0;
            expect(Math.abs((balanced[i * 4 + c] ?? 0) - e)).toBeLessThanOrEqual(Math.abs(e) * 5e-3 + 2e-4);
        }
        checked += r > 0 ? 1 : 0;
    }
    expect(checked).toBeGreaterThan(SIZE * SIZE * 0.5);
    // Balanced for the Moon's reddish white, the sky turns bluer.
    const mid = (SIZE * (SIZE / 4) + SIZE / 2) * 4;
    const ratio = (d: Float32Array) => (d[mid + 2] ?? 0) / (d[mid] ?? 1);
    expect(ratio(balanced)).toBeGreaterThan(ratio(plain));
});

test("scene output takes no white balance, no display group and no auto exposure", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    await expect(createSkyPass(device, { luts, output: "scene", display: {} })).rejects.toThrow(/display/);
    await expect(createSkyPass(device, { luts, output: "scene", autoExposure: true })).rejects.toThrow(/autoExposure/);
    const sky = await createSkyPass(device, { luts, output: "scene" });
    expect(() => sky.update({ whiteBalance: whiteBalance([1.21, 1, 0.79]) })).toThrow(/whiteBalance/);
    sky.destroy();
    luts.destroy();
});
