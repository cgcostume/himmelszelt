/** What a renderer is going to use, to tell what its device needs. */
export interface RundbildRequirementOptions {
    /** The largest texture a pass reads or writes, in texels along either edge, 2048 by default: a panorama's width. */
    textureSize?: number;
    /** Whether `createBc6hPass` is used, which needs "texture-compression-bc". */
    bc6h?: boolean;
}

/** Features and limits to ask a device for, as `adapter.requestDevice(rundbildRequirements(options))` takes them. */
export interface DeviceRequirements {
    /** The features to ask for. */
    requiredFeatures: GPUFeatureName[];
    /** The limits to ask for, each within WebGPU's defaults for textures up to 8192 texels. */
    requiredLimits: Record<string, number>;
}

/** Features the passes use where a device has them, and do without otherwise. */
const OPTIONAL_FEATURES: GPUFeatureName[] = ["subgroups", "float32-filterable"];

/**
 * The device features and limits every pass here needs. Each limit is within WebGPU's defaults for textures up to 8192
 * texels: a device made without asking for more has them. `bc6h` needs "texture-compression-bc", asked for whether or
 * not the adapter has it, since the encoder has no way around it. Given the `adapter`, the features the passes are
 * faster or finer with are asked for too, where it has them: "subgroups" for the sums over a workgroup,
 * "float32-filterable" to filter rgba32float sources rather than read them through a nearest sampler.
 */
export function rundbildRequirements(
    options: RundbildRequirementOptions = {},
    adapter?: GPUAdapter,
): DeviceRequirements {
    const { textureSize = 2048, bc6h = false } = options;
    if (!Number.isInteger(textureSize) || textureSize < 1) {
        throw new Error(`rundbild: a texture of ${textureSize} texels along its edge`);
    }
    const requiredFeatures = OPTIONAL_FEATURES.filter((feature) => adapter?.features.has(feature));
    if (bc6h) requiredFeatures.push("texture-compression-bc");
    // The BC6H blocks of a level, a row of 16 bytes per 4 texels padded to 256; the convolution's cells, 192 KiB.
    const blocks = Math.ceil(textureSize / 64) * 256 * Math.ceil(textureSize / 4);
    const storage = Math.max(bc6h ? blocks : 0, 6 * 32 * 32 * 32);
    return {
        requiredFeatures,
        requiredLimits: {
            // The specular pass and the panorama's and mips' outputs bind a second group.
            maxBindGroups: 2,
            // The blend binds up to binding 5: a panorama's slot, a sampler, two cube maps, the target and its fade.
            maxBindingsPerBindGroup: 6,
            maxSampledTexturesPerShaderStage: 2,
            maxSamplersPerShaderStage: 1,
            maxStorageTexturesPerShaderStage: 1,
            // The irradiance pass' coefficients and cells.
            maxStorageBuffersPerShaderStage: 2,
            maxUniformBuffersPerShaderStage: 1,
            maxStorageBufferBindingSize: storage,
            maxBufferSize: storage,
            maxComputeInvocationsPerWorkgroup: 64,
            maxComputeWorkgroupSizeX: 64,
            maxComputeWorkgroupSizeY: 8,
            // The sum over a workgroup of 64 without subgroups, a vec4f each.
            maxComputeWorkgroupStorageSize: 1024,
            maxTextureDimension2D: textureSize,
            maxTextureArrayLayers: 6,
        },
    };
}
