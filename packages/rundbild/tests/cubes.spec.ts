import { expect, test } from "@playwright/test";
import {
    createBc6hPass,
    createCubeFromPanoramaPass,
    createCubeMipPass,
    createCubeTexture,
    createIrradiancePass,
    createPanoramaPass,
    cubeFaceSizeFor,
    mixCoefficients,
    shIrradiance,
} from "../dist/index.js";
import { cubeDirection, filledCube, gpuDevice, gpuDeviceWith, readLevel } from "./gpu.js";

test("a cube map's face for an equirectangular panorama is its width over pi, rounded up", () => {
    expect(cubeFaceSizeFor(1024)).toBe(326);
    expect(cubeFaceSizeFor(4096)).toBe(1304);
    expect(() => cubeFaceSizeFor(0)).toThrow(/at least 1 texel/);
});

test("a cube texture is sampled as a cube, written as storage, with its mips by default", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const cube = createCubeTexture(device, 64, { usage: GPUTextureUsage.COPY_SRC });
    expect([cube.width, cube.height, cube.depthOrArrayLayers, cube.mipLevelCount]).toEqual([64, 64, 6, 7]);
    expect(cube.format).toBe("rgba16float");
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    expect(cube.usage).toBe(usage);
    expect(createCubeTexture(device, 64, { mips: false, format: "rgba32float" }).mipLevelCount).toBe(1);
    cube.destroy();
});

test("each mip level is the mean of the four texels above it, in rgba16float and rgba32float", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const half = filledCube(device, 16, "vec4f(d * 0.5 + 0.5, 1.0)", GPUTextureUsage.COPY_SRC, true);
    const mips = await createCubeMipPass(device);
    expect(mips.memoryBytes).toBe(0);
    const encoder = device.createCommandEncoder();
    mips.encode(encoder, half);
    device.queue.submit([encoder.finish()]);
    const above = await readLevel(device, half, 0);
    const below = await readLevel(device, half, 1);
    let worst = 0;
    for (let face = 0; face < 6; ++face) {
        for (let y = 0; y < 8; ++y) {
            for (let x = 0; x < 8; ++x) {
                for (let c = 0; c < 4; ++c) {
                    const at = (u: number, v: number) => above[((face * 16 + v) * 16 + u) * 4 + c] as number;
                    const mean =
                        (at(2 * x, 2 * y) + at(2 * x + 1, 2 * y) + at(2 * x, 2 * y + 1) + at(2 * x + 1, 2 * y + 1)) / 4;
                    worst = Math.max(worst, Math.abs((below[((face * 8 + y) * 8 + x) * 4 + c] as number) - mean));
                }
            }
        }
    }
    expect(worst).toBeLessThan(1e-3);
    const single = await readLevel(device, half, 4);
    expect(single.length).toBe(24);
    const full = createCubeTexture(device, 8, { format: "rgba32float" });
    const fullMips = await createCubeMipPass(device, { format: "rgba32float" });
    expect(() => mips.encode(device.createCommandEncoder(), full)).toThrow(/writes rgba16float, not rgba32float/);
    fullMips.encode(device.createCommandEncoder(), full);
    for (const t of [half, full]) t.destroy();
});

test("a panorama pass made with no options lays out an equirectangular in rgba16float", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createPanoramaPass(device);
    const cube = filledCube(device, 16, "vec4f(d * 0.5 + 0.5, 1.0)");
    const target = device.createTexture({
        size: [32, 16],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, cube, target);
    device.queue.submit([encoder.finish()]);
    const texels = await readLevel(device, target);
    // Top row: the zenith, z near 1; the left edge's middle row: north, y near 1.
    expect(texels[2] as number).toBeGreaterThan(0.99);
    expect(texels[8 * 32 * 4 + 1] as number).toBeGreaterThan(0.95);
    expect(pass.memoryBytes).toBe(0);
    for (const t of [cube, target]) t.destroy();
});

test("an rgba32float panorama, as decodeRgbe gives it, becomes a cube map", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // The constant 2 everywhere but a brighter east half, the azimuth from 0 to 180°.
    const panorama = device.createTexture({
        size: [64, 32],
        format: "rgba32float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const pixels = new Float32Array(64 * 32 * 4).map((_, i) => (i % 4 === 3 ? 1 : (i >> 2) % 64 < 32 ? 4 : 2));
    device.queue.writeTexture({ texture: panorama }, pixels, { bytesPerRow: 64 * 16 }, [64, 32]);
    const pass = await createCubeFromPanoramaPass(device, { sourceFormat: "rgba32float" });
    const cube = createCubeTexture(device, 16, { usage: GPUTextureUsage.COPY_SRC });
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, panorama, cube);
    device.queue.submit([encoder.finish()]);
    const faces = await readLevel(device, cube);
    // The +x face's middle looks east, the -x face's west.
    expect(faces[((0 * 16 + 8) * 16 + 8) * 4] as number).toBeCloseTo(4, 3);
    expect(faces[((1 * 16 + 8) * 16 + 8) * 4] as number).toBeCloseTo(2, 3);
    const half = await createCubeFromPanoramaPass(device);
    expect(() => half.encode(device.createCommandEncoder(), panorama, cube)).toThrow(/reads rgba16float/);
    for (const t of [panorama, cube]) t.destroy();
});

test("an rgba32float panorama is filtered with float32-filterable and read nearest without it", async () => {
    const plain = await gpuDevice();
    const filtering = await gpuDeviceWith(["float32-filterable"]);
    test.skip(plain === null || filtering === null, "GPU tests disabled, or no float32-filterable");
    if (!plain || !filtering) return;
    // Columns of 0 and 8 by turns: a 64 cube reads the 16 wide panorama between its texels.
    const values = (i: number) => (i % 4 === 3 ? 1 : ((i >> 2) % 16) % 2 === 0 ? 0 : 8);
    const cubeFrom = async (device: GPUDevice, format: "rgba16float" | "rgba32float") => {
        const panorama = device.createTexture({
            size: [16, 8],
            format,
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        });
        const floats = new Float32Array(16 * 8 * 4).map((_, i) => values(i));
        const data =
            format === "rgba32float"
                ? floats
                : Uint16Array.from(floats, (v) => (v === 0 ? 0 : v === 1 ? 0x3c00 : 0x4800));
        device.queue.writeTexture(
            { texture: panorama },
            data,
            { bytesPerRow: 16 * (format === "rgba32float" ? 16 : 8) },
            [16, 8],
        );
        const pass = await createCubeFromPanoramaPass(device, { sourceFormat: format });
        const cube = createCubeTexture(device, 64, { usage: GPUTextureUsage.COPY_SRC, mips: false });
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, panorama, cube);
        device.queue.submit([encoder.finish()]);
        const texels = await readLevel(device, cube);
        for (const t of [panorama, cube]) t.destroy();
        return texels;
    };
    const filtered = await cubeFrom(filtering, "rgba16float");
    const wide = await cubeFrom(filtering, "rgba32float");
    const nearest = await cubeFrom(plain, "rgba32float");
    let between = 0;
    for (let i = 0; i < filtered.length; i += 4) {
        expect(Math.abs((wide[i] as number) - (filtered[i] as number)), `texel ${i / 4}`).toBeLessThan(1e-2);
        expect([0, 8], `texel ${i / 4}`).toContain(nearest[i]);
        if ((filtered[i] as number) > 0.5 && (filtered[i] as number) < 7.5) between += 1;
    }
    expect(between).toBeGreaterThan(filtered.length / 16);
    filtering.destroy();
});

test("shIrradiance on the CPU gives what the irradiance cube map holds", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const source = filledCube(
        device,
        64,
        "vec4f(1.0 + 0.5 * d + vec3f(2.0, 0.0, 1.0) * max(d.z, 0.0) * d.x * d.x, 1.0)",
    );
    const ibl = await createIrradiancePass(device, { size: 8 });
    const encoder = device.createCommandEncoder();
    ibl.encode(encoder, source);
    device.queue.submit([encoder.finish()]);
    const sh = await ibl.readSH();
    const texels = await readLevel(device, ibl.irradiance);
    let worst = 0;
    for (let face = 0; face < 6; ++face) {
        for (let y = 0; y < 8; ++y) {
            for (let x = 0; x < 8; ++x) {
                const e = shIrradiance(sh, cubeDirection(face, x, y, 8));
                e.forEach((v, c) => {
                    worst = Math.max(worst, Math.abs((texels[((face * 8 + y) * 8 + x) * 4 + c] as number) - v) / v);
                });
            }
        }
    }
    expect(worst).toBeLessThan(2e-3);
    expect(ibl.memoryBytes).toBe(144 + 8 * 6 * (64 + 16 + 4 + 1));
    source.destroy();
    ibl.destroy();
});

test("below an odd level each texel is the mean over its footprint, so a face's last row counts as its first", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const mips = await createCubeMipPass(device, { format: "rgba32float" });
    for (const size of [9, 81]) {
        const cube = createCubeTexture(device, size, {
            format: "rgba32float",
            usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.COPY_SRC,
        });
        const texels = Float32Array.from({ length: size * size * 24 }, (_, i) => ((i * 0.6180339887) % 1) + 0.25);
        device.queue.writeTexture({ texture: cube }, texels, { bytesPerRow: size * 16, rowsPerImage: size }, [
            size,
            size,
            6,
        ]);
        const encoder = device.createCommandEncoder();
        mips.encode(encoder, cube);
        device.queue.submit([encoder.finish()]);
        const below = await readLevel(device, cube, 1);
        const n = (size - 1) / 2;
        // Texel i of n covers [i, i + 1] (2n + 1) / n above: 2i, 2i + 1 and 2i + 2 by (n - i, n, i + 1) / (2n + 1).
        const weights = (i: number) => [(n - i) / size, n / size, (i + 1) / size];
        let worst = 0;
        for (let face = 0; face < 6; ++face) {
            for (let y = 0; y < n; ++y) {
                for (let x = 0; x < n; ++x) {
                    for (let c = 0; c < 4; ++c) {
                        let mean = 0;
                        weights(y).forEach((wy, j) => {
                            weights(x).forEach((wx, i) => {
                                mean +=
                                    wx *
                                    wy *
                                    (texels[((face * size + 2 * y + j) * size + 2 * x + i) * 4 + c] as number);
                            });
                        });
                        worst = Math.max(worst, Math.abs((below[((face * n + y) * n + x) * 4 + c] as number) - mean));
                    }
                }
            }
        }
        expect(worst, `${size} to ${n}`).toBeLessThan(1e-6);
        // The mean over each face is kept, as a box filter keeps it.
        const faceMean = (values: Float32Array, edge: number, face: number) =>
            values.subarray(face * edge * edge * 4, (face + 1) * edge * edge * 4).reduce((sum, v) => sum + v, 0) /
            (edge * edge);
        for (let face = 0; face < 6; ++face)
            expect(faceMean(below, n, face)).toBeCloseTo(faceMean(texels, size, face), 5);
        cube.destroy();
    }
});

test("mixCoefficients mixes light linearly and throws on what it cannot mix", () => {
    const a = [1, 2, 3, 4];
    const b = [3, 2, 1, 0];
    expect([...mixCoefficients(a, b, 0)]).toEqual(a);
    expect([...mixCoefficients(a, b, 1)]).toEqual(b);
    expect([...mixCoefficients(a, b, 0.25)]).toEqual([1.5, 2, 2.5, 3]);
    expect(() => mixCoefficients(a, [1, 2], 0.5)).toThrow(/4 coefficients mixed with 2/);
    expect(() => mixCoefficients(a, b, Number.NaN)).toThrow(/mixed at NaN/);
});

test("the fisheye's and the sphere map's alpha is the share of a texel inside the circle, with several lookups", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const cube = filledCube(device, 16, "vec4f(1.0)");
    for (const projection of ["fisheye", "sphere"] as const) {
        const pass = await createPanoramaPass(device, { projection, samples: 16, format: "rgba32float" });
        const target = device.createTexture({
            size: [64, 64],
            format: "rgba32float",
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
        });
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, cube, target);
        device.queue.submit([encoder.finish()]);
        const texels = await readLevel(device, target);
        const alphas = Array.from({ length: 64 * 64 }, (_, i) => texels[i * 4 + 3] as number);
        // Every alpha a share of the 16 lookups, partial ones only on the rim, and all of them the circle's area.
        expect(alphas.every((a) => Number.isInteger(a * 16))).toBe(true);
        alphas.forEach((a, i) => {
            const r = Math.hypot(((i % 64) + 0.5) / 32 - 1, (Math.floor(i / 64) + 0.5) / 32 - 1);
            if (a > 0 && a < 1) expect(Math.abs(r - 1), projection).toBeLessThan(1.5 / 32);
        });
        expect(alphas.reduce((sum, a) => sum + a, 0) / (64 * 64)).toBeCloseTo(Math.PI / 4, 2);
        // Beyond the circle the texels hold what lies at the rim, the light of 1 everywhere here.
        expect(texels[0]).toBeCloseTo(1, 3);
        target.destroy();
    }
    cube.destroy();
});

test("every pass throws on a source or a layer it cannot read, rather than a validation error later", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const flat = device.createTexture({
        size: [16, 16],
        format: "rgba16float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
    });
    const unbound = device.createTexture({
        size: [16, 16, 6],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING,
    });
    const panorama = await createPanoramaPass(device);
    const encoder = device.createCommandEncoder();
    expect(() => panorama.encode(encoder, flat, flat)).toThrow(/reads a cube map/);
    expect(() => panorama.encode(encoder, unbound, flat)).toThrow(/TEXTURE_BINDING/);
    const irradiance = await createIrradiancePass(device);
    expect(() => irradiance.encode(encoder, unbound)).toThrow(/TEXTURE_BINDING/);
    irradiance.destroy();
    await expect(createIrradiancePass(device, { size: 0 })).rejects.toThrow(/of 0 texels/);
    await expect(createIrradiancePass(device, { size: 12.5 })).rejects.toThrow(/of 12.5 texels/);
    if (device.features.has("texture-compression-bc")) {
        const bc6h = await createBc6hPass(device, { quality: "fast" });
        const cube = createCubeTexture(device, 16);
        const target = device.createTexture({
            size: [16, 16, 6],
            format: "bc6h-rgb-ufloat",
            usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
        });
        expect(() => bc6h.encode(encoder, cube, target, { layer: 6 })).toThrow(/layers 0 to 5 here, not 6/);
        expect(() => bc6h.encode(encoder, cube, target, { level: 1 })).toThrow(/levels 0 to 0 here, not 1/);
        expect(() => bc6h.encode(encoder, unbound, target)).toThrow(/TEXTURE_BINDING/);
        bc6h.destroy();
        for (const t of [cube, target]) t.destroy();
    }
    for (const t of [flat, unbound]) t.destroy();
});
