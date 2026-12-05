// What every pass shares: idempotent destroy, every later call throwing, and the device it needs.
import { expect, test } from "@playwright/test";
import {
    createBc6hPass,
    createCubeFromPanoramaPass,
    createCubeMipPass,
    createEnvironmentBlendPass,
    createIrradiancePass,
    createPanoramaPass,
    createSpecularPass,
    rundbildRequirements,
} from "../dist/index.js";
import { filledCube, gpuDevice } from "./gpu.js";

// WebGPU's default limits, as the specification lists them.
const DEFAULTS: Record<string, number> = {
    maxBindGroups: 4,
    maxBindingsPerBindGroup: 1000,
    maxSampledTexturesPerShaderStage: 16,
    maxSamplersPerShaderStage: 16,
    maxStorageTexturesPerShaderStage: 4,
    maxStorageBuffersPerShaderStage: 8,
    maxUniformBuffersPerShaderStage: 12,
    maxStorageBufferBindingSize: 134217728,
    maxBufferSize: 268435456,
    maxComputeInvocationsPerWorkgroup: 256,
    maxComputeWorkgroupSizeX: 256,
    maxComputeWorkgroupSizeY: 256,
    maxComputeWorkgroupStorageSize: 16384,
    maxTextureDimension2D: 8192,
    maxTextureArrayLayers: 256,
};

test("the requirements stay within WebGPU's default limits up to 8192 texels, and ask BC6H only for it", () => {
    for (const textureSize of [1, 2048, 8192]) {
        for (const bc6h of [false, true]) {
            const { requiredFeatures, requiredLimits } = rundbildRequirements({ textureSize, bc6h });
            for (const [name, value] of Object.entries(requiredLimits)) {
                expect(DEFAULTS[name], name).toBeDefined();
                expect(value, `${name} at ${textureSize}`).toBeLessThanOrEqual(DEFAULTS[name] as number);
            }
            expect(requiredFeatures).toEqual(bc6h ? ["texture-compression-bc"] : []);
        }
    }
    // The blocks of an 8192 level: 2048 rows of 2048 blocks, 32768 bytes each.
    expect(rundbildRequirements({ textureSize: 8192, bc6h: true }).requiredLimits.maxStorageBufferBindingSize).toBe(
        2048 * 32768,
    );
    const adapter = { features: new Set(["subgroups", "float32-filterable", "shader-f16"]) } as unknown as GPUAdapter;
    expect(rundbildRequirements({}, adapter).requiredFeatures).toEqual(["subgroups", "float32-filterable"]);
    expect(() => rundbildRequirements({ textureSize: 0 })).toThrow(/rundbild: a texture of 0 texels/);
});

test("every pass destroys idempotently, holds nothing after, and throws on every later call", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const cube = filledCube(device, 16, "vec4f(1.0)", 0, true);
    const target = filledCube(device, 16, "vec4f(0.0)", 0, true);
    const flat = device.createTexture({
        size: [32, 16],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
    });
    const panorama = await createPanoramaPass(device);
    const mip = await createCubeMipPass(device);
    const fromPanorama = await createCubeFromPanoramaPass(device);
    const blend = await createEnvironmentBlendPass(device);
    const irradiance = await createIrradiancePass(device);
    const specular = await createSpecularPass(device, { size: 16 });
    const passes: [string, { destroy(): void; readonly memoryBytes: number }, (e: GPUCommandEncoder) => void][] = [
        ["panorama", panorama, (e) => panorama.encode(e, cube, flat)],
        ["mip", mip, (e) => mip.encode(e, cube)],
        ["cube-from-panorama", fromPanorama, (e) => fromPanorama.encode(e, flat, target)],
        ["blend", blend, (e) => blend.encode(e, cube, cube, target, { t: 0 })],
        ["irradiance", irradiance, (e) => irradiance.encode(e, cube)],
        ["specular", specular, (e) => specular.encode(e, cube)],
    ];
    if (device.features.has("texture-compression-bc")) {
        const bc6h = await createBc6hPass(device);
        const blocks = device.createTexture({
            size: [16, 16, 6],
            format: "bc6h-rgb-ufloat",
            usage: GPUTextureUsage.COPY_DST,
        });
        passes.push(["BC6H", bc6h, (e) => bc6h.encode(e, cube, blocks)]);
    }
    for (const [name, pass, encode] of passes) {
        const encoder = device.createCommandEncoder();
        encode(encoder);
        device.queue.submit([encoder.finish()]);
        pass.destroy();
        pass.destroy();
        expect(pass.memoryBytes, name).toBe(0);
        expect(() => encode(device.createCommandEncoder()), name).toThrow(`rundbild: the ${name} pass was destroyed`);
    }
    await expect(irradiance.readSH()).rejects.toThrow("rundbild: the irradiance pass was destroyed");
    for (const texture of [cube, target, flat]) texture.destroy();
});
