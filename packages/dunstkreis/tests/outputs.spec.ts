import { expect, test } from "@playwright/test";
// From the built package: the passes import their `.wgsl` files, which only the bundler inlines; `pnpm test` builds first.
import { cameraRay, createSkyPass, precomputeAtmosphere, readTexture, skyCamera } from "../dist/index.js";
import { inFrame } from "../src/meter.js";
import { cameraAt, gpuDevice } from "./gpu.js";

// What the outputs hold besides the sky itself: a cube map's mip levels, display output above SDR white, the readback's
// half floats, and where the veil leaves a fisheye's frame.

const DEG = Math.PI / 180;
const toward = (altitude: number): [number, number, number] => [0, Math.cos(altitude * DEG), Math.sin(altitude * DEG)];

test("every mip level of a sky cube map is the mean of the four texels above it", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    const sky = await createSkyPass(device, { luts, output: "scene" });
    sky.update({ sunDirection: toward(5), camera: cameraAt(2) });
    const pass = await sky.createCubePass({ format: "rgba32float" });
    const size = 32;
    const cube = device.createTexture({
        size: [size, size, 6],
        format: "rgba32float",
        mipLevelCount: 6,
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, cube);
    device.queue.submit([encoder.finish()]);
    for (const face of [2, 4, 5]) {
        let above = await readTexture(device, cube, face, 0);
        for (let level = 1; level < 6; level++) {
            const below = await readTexture(device, cube, face, level);
            expect(below.width).toBe(size >> level);
            for (let y = 0; y < below.height; y++)
                for (let x = 0; x < below.width; x++)
                    for (let c = 0; c < 3; c++) {
                        const of = (i: number, j: number) => above.data[(j * above.width + i) * 4 + c] as number;
                        const mean =
                            (of(2 * x, 2 * y) +
                                of(2 * x + 1, 2 * y) +
                                of(2 * x, 2 * y + 1) +
                                of(2 * x + 1, 2 * y + 1)) /
                            4;
                        const value = below.data[(y * below.width + x) * 4 + c] as number;
                        expect(Math.abs(value - mean), `face ${face}, level ${level}`).toBeLessThanOrEqual(
                            1e-5 * mean + 1e-9,
                        );
                    }
            above = below;
        }
    }
    cube.destroy();
    sky.destroy();
    luts.destroy();
});

test("display output with a headroom shows above SDR white, up to it and no further", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    // Looking at the Sun 20° up, opened two stops past the day: the sky around it far above white.
    const size = [96, 64] as const;
    const camera = { ...skyCamera({ forward: toward(20), fovY: 30, aspect: 1.5 }), size, ev100: 12 };
    const brightest = async (headroom: number) => {
        const sky = await createSkyPass(device, {
            luts,
            format: "rgba16float",
            display: { headroom, toneMap: "clip" },
        });
        sky.update({ sunDirection: toward(20), camera });
        const target = device.createTexture({
            size,
            format: "rgba16float",
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
        });
        const encoder = device.createCommandEncoder();
        sky.encode(encoder, target);
        device.queue.submit([encoder.finish()]);
        const { data } = await readTexture(device, target);
        target.destroy();
        sky.destroy();
        return Math.max(...data.filter((_, i) => i % 4 !== 3));
    };
    // sRGB's curve carried on above 1: 4 times white is 1.055 · 4^(1 / 2.4) - 0.055.
    const top = 1.055 * 4 ** (1 / 2.4) - 0.055;
    expect(await brightest(1)).toBeLessThanOrEqual(1);
    const hdr = await brightest(4);
    expect(hdr).toBeGreaterThan(1.5);
    expect(hdr).toBeLessThanOrEqual(top + 1e-3);
    luts.destroy();
});

test("readTexture decodes every kind of half float, reads full floats as they are, and throws on what it cannot read", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Zero, minus zero, the smallest subnormal, the largest subnormal, the smallest normal, 1, -2, the largest, the
    // infinities, a NaN and a third; then a row's worth more, so a row is padded to 256 bytes.
    const bits = [0x0000, 0x8000, 0x0001, 0x03ff, 0x0400, 0x3c00, 0xc000, 0x7bff, 0x7c00, 0xfc00, 0x7e00, 0x3555];
    const expected = [
        0,
        -0,
        2 ** -24,
        1023 * 2 ** -24,
        2 ** -14,
        1,
        -2,
        65504,
        Infinity,
        -Infinity,
        Number.NaN,
        0.333251953125,
    ];
    const width = 3;
    const half = device.createTexture({
        size: [width, 2],
        format: "rgba16float",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC,
    });
    device.queue.writeTexture({ texture: half }, new Uint16Array([...bits, ...bits]), { bytesPerRow: width * 8 }, [
        width,
        2,
    ]);
    const read = await readTexture(device, half);
    expect([...read.data.slice(0, 12)]).toEqual(expected);
    expect([...read.data.slice(12)]).toEqual(expected);
    const full = device.createTexture({
        size: [5, 1, 2],
        format: "rgba32float",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC,
    });
    const floats = Float32Array.from({ length: 40 }, (_, i) => i * 1.5e-7 - 3);
    device.queue.writeTexture({ texture: full }, floats, { bytesPerRow: 80, rowsPerImage: 1 }, [5, 1, 2]);
    expect([...(await readTexture(device, full, 1)).data]).toEqual([...floats.slice(20)]);
    const bytes = device.createTexture({ size: [4, 4], format: "rgba8unorm", usage: GPUTextureUsage.COPY_SRC });
    await expect(readTexture(device, bytes)).rejects.toThrow(/"rgba8unorm" texture; "rgba16float" or "rgba32float"/);
    await expect(readTexture(device, full, 2)).rejects.toThrow(/layer 2/);
    await expect(readTexture(device, half, 0, 1)).rejects.toThrow(/mip level 1/);
    for (const t of [half, full, bytes]) t.destroy();
});

test("the veil leaves a fisheye's frame where its pixels do: all of it inside, half 20 % of the half extent out, none at 40 %", () => {
    for (const fisheye of [0, 0.5, 1]) {
        const size = [200, 100] as const;
        const camera = { ...skyCamera({ forward: [0, 1, 0], fovY: 50, aspect: 2, fisheye }), size };
        const { inverseViewProjection: m, projectionDistance: d } = camera;
        const at = (x: number, y: number) => inFrame(m, d, cameraRay(camera, [x, y]));
        expect(at(100, 50), `fisheye ${fisheye}`).toBe(1);
        expect(at(0.5, 0.5), `fisheye ${fisheye}`).toBe(1);
        expect(at(199.5, 50), `fisheye ${fisheye}`).toBe(1);
        // Beyond the right edge by a fifth of the half width, half of it; by two fifths, none. Likewise below.
        expect(at(200 + 20, 50), `fisheye ${fisheye}`).toBeCloseTo(0.5, 3);
        expect(at(200 + 40, 50), `fisheye ${fisheye}`).toBe(0);
        expect(at(100, 100 + 10), `fisheye ${fisheye}`).toBeCloseTo(0.5, 3);
        expect(at(100, 100 + 20), `fisheye ${fisheye}`).toBe(0);
        // Behind the camera nothing.
        expect(inFrame(m, d, [0, -1, 0]), `fisheye ${fisheye}`).toBe(0);
    }
});
