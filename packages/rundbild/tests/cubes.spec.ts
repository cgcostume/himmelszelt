import { expect, test } from "@playwright/test";
import {
    createCubeFromPanoramaPass,
    createCubeMipPass,
    createCubeTexture,
    createIrradiancePass,
    createPanoramaPass,
    cubeFaceSizeFor,
    shIrradiance,
} from "../dist/index.js";
import { cubeDirection, filledCube, gpuDevice, readLevel } from "./gpu.js";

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
