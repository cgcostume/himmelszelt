/** What a renderer is going to use, to tell what its device needs. */
export interface MoonRequirementOptions {
    /** The pass' target format; "bgra8unorm" needs a feature. */
    format?: GPUTextureFormat;
    /** The largest target, in pixels along either edge, and the widest map, 8192 for "8k". */
    outputSize?: number;
    mapWidth?: number;
    /** Whether the color map is compressed to BC1, `createMoonMaps`' `compress`. */
    compress?: boolean;
}

/** Features and limits to request a device with, as `adapter.requestDevice(nachtgestirnRequirements(options))` takes
 *  them. */
export interface DeviceRequirements {
    /** The features to ask for. */
    requiredFeatures: GPUFeatureName[];
    /** The limits to ask for, each within WebGPU's defaults. */
    requiredLimits: Record<string, number>;
}

/**
 * The device features and limits the Moon pass and its maps need. Every limit is within WebGPU's defaults: a device
 * made without asking for more has them. "bgra8unorm" output needs "bgra8unorm-storage"; `compress` takes
 * "texture-compression-bc" where the adapter given has it, and without it the map stays as it is.
 */
export function nachtgestirnRequirements(
    options: MoonRequirementOptions = {},
    adapter?: GPUAdapter,
): DeviceRequirements {
    const { format, outputSize = 0, mapWidth = 4096, compress = false } = options;
    const requiredFeatures: GPUFeatureName[] = format === "bgra8unorm" ? ["bgra8unorm-storage"] : [];
    if (compress && adapter?.features.has("texture-compression-bc")) requiredFeatures.push("texture-compression-bc");
    return {
        requiredFeatures,
        requiredLimits: {
            maxBindGroups: 2,
            maxBindingsPerBindGroup: 14,
            // The params, the tables and the camera, each bound at an offset into the pass' ring.
            maxUniformBuffersPerShaderStage: 3,
            maxDynamicUniformBuffersPerPipelineLayout: 3,
            // The two maps, the shadow map, the sky's layer and what lies behind, the roughness and its noise, the
            // air table and the blue noise.
            maxSampledTexturesPerShaderStage: 9,
            maxSamplersPerShaderStage: 2,
            maxStorageTexturesPerShaderStage: 1,
            // The color map's BC1 blocks, while it is compressed.
            maxStorageBuffersPerShaderStage: compress ? 1 : 0,
            maxComputeInvocationsPerWorkgroup: 64,
            maxComputeWorkgroupSizeX: 8,
            maxTextureDimension2D: Math.max(outputSize, mapWidth),
            maxTextureDimension3D: 64,
        },
    };
}
