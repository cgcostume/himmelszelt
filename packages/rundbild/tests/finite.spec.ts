import { expect, test } from "@playwright/test";
import {
    createCubeFromPanoramaPass,
    createCubeTexture,
    createEnvironmentBlendPass,
    createIrradiancePass,
    createPanoramaPass,
    createSpecularPass,
} from "../dist/index.js";
import { filledCube, gpuDevice, readLevel } from "./gpu.js";

const HALF_MAX = 65504;
// Light far above what a half float holds, its channels 4 : 2 : 1.
const BRIGHT = [4e6, 2e6, 1e6];

/** An rgba32float cube map of `size` with every level filled with `rgb`. */
function brightCube(device: GPUDevice, size: number, rgb: number[]): GPUTexture {
    const cube = createCubeTexture(device, size, { format: "rgba32float", usage: GPUTextureUsage.COPY_DST });
    for (let level = 0; level < cube.mipLevelCount; ++level) {
        const s = Math.max(1, size >> level);
        const data = new Float32Array(s * s * 6 * 4).map((_, i) => (i % 4 === 3 ? 1 : (rgb[i % 4] as number)));
        device.queue.writeTexture({ texture: cube, mipLevel: level }, data, { bytesPerRow: s * 16, rowsPerImage: s }, [
            s,
            s,
            6,
        ]);
    }
    return cube;
}

/** Every texel of `texels` finite, its largest channel at most 65504 and, where the light was clipped, at it, its color `ratio`. */
function expectFiniteColor(texels: Float32Array, ratio: number[], what: string) {
    for (let i = 0; i < texels.length; i += 4) {
        const rgb = [texels[i], texels[i + 1], texels[i + 2]] as number[];
        expect(rgb.every(Number.isFinite), `${what}, texel ${i / 4}: ${rgb}`).toBe(true);
        const m = Math.max(...rgb);
        expect(m, `${what}, texel ${i / 4}`).toBeLessThanOrEqual(HALF_MAX);
        expect(m, `${what}, texel ${i / 4}`).toBeGreaterThan(HALF_MAX * 0.99);
        rgb.forEach((v, c) => {
            expect(Math.abs(v / m - (ratio[c] as number)), `${what}, texel ${i / 4}`).toBeLessThan(2e-3);
        });
    }
}

test("light above 65504 is scaled down to it, color kept, where a pass writes rgba16float", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const ratio = [1, 0.5, 0.25];
    const bright = brightCube(device, 16, BRIGHT);

    // The specular pass, every level, the mirror's too.
    const specular = await createSpecularPass(device, { size: 16, sourceFormat: "rgba32float" });
    let encoder = device.createCommandEncoder();
    specular.encode(encoder, bright);
    device.queue.submit([encoder.finish()]);
    for (let level = 0; level < specular.prefiltered.mipLevelCount; ++level) {
        expectFiniteColor(await readLevel(device, specular.prefiltered, level), ratio, `specular level ${level}`);
    }

    // The irradiance, pi times radiance: 30000 cd/m², which a half holds, is 94248 lux, which it does not.
    const sky = filledCube(device, 32, "vec4f(30000.0, 15000.0, 7500.0, 1.0)");
    for (const convolve of [false, true]) {
        const ibl = await createIrradiancePass(device, { size: 8, convolve });
        encoder = device.createCommandEncoder();
        ibl.encode(encoder, sky);
        device.queue.submit([encoder.finish()]);
        expectFiniteColor(await readLevel(device, ibl.irradiance), ratio, `irradiance, convolve ${convolve}`);
        ibl.destroy();
    }

    // A panorama, half and float: the float one keeps the light as it is.
    for (const format of ["rgba16float", "rgba32float"] as const) {
        const pass = await createPanoramaPass(device, { format, sourceFormat: "rgba32float" });
        const panorama = device.createTexture({
            size: [32, 16],
            format,
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
        });
        encoder = device.createCommandEncoder();
        pass.encode(encoder, bright, panorama);
        device.queue.submit([encoder.finish()]);
        const texels = await readLevel(device, panorama);
        if (format === "rgba16float") expectFiniteColor(texels, ratio, "half panorama");
        else expect(texels[0]).toBeCloseTo(4e6, -1);
        panorama.destroy();
    }

    // A float panorama into a cube map, and a blend whose scale lifts a half cube's 100 cd/m² to 1e5.
    const panorama = device.createTexture({
        size: [32, 16],
        format: "rgba32float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    const pixels = new Float32Array(32 * 16 * 4).map((_, i) => (i % 4 === 3 ? 1 : (BRIGHT[i % 4] as number)));
    device.queue.writeTexture({ texture: panorama }, pixels, { bytesPerRow: 32 * 16 }, [32, 16]);
    const cube = createCubeTexture(device, 8, { usage: GPUTextureUsage.COPY_SRC });
    const fromPanorama = await createCubeFromPanoramaPass(device, { sourceFormat: "rgba32float" });
    encoder = device.createCommandEncoder();
    fromPanorama.encode(encoder, panorama, cube);
    device.queue.submit([encoder.finish()]);
    for (let level = 0; level < cube.mipLevelCount; ++level) {
        expectFiniteColor(await readLevel(device, cube, level), ratio, `cube from panorama, level ${level}`);
    }
    const dim = filledCube(device, 8, "vec4f(100.0, 50.0, 25.0, 1.0)");
    const blend = await createEnvironmentBlendPass(device);
    encoder = device.createCommandEncoder();
    blend.encode(encoder, dim, dim, cube, { t: 0.5, scaleA: 1000, scaleB: 1000 });
    device.queue.submit([encoder.finish()]);
    expectFiniteColor(await readLevel(device, cube), ratio, "blend");

    for (const t of [bright, sky, panorama, cube, dim]) t.destroy();
    for (const p of [specular, fromPanorama, blend]) p.destroy();
});
