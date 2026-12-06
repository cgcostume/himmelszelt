/** What a renderer is going to use, to tell what its device needs. */
export interface StarsRequirementOptions {
    /** The pass' target format; "bgra8unorm" needs a feature. */
    format?: GPUTextureFormat;
    /** The largest target, in pixels along either edge, and the widest Milky Way map, 8192 for "8k". The deep stars'
     *  sums are sized for a 16:9 target of that long edge: a squarer one needs width × height × 12 bytes a binding. */
    outputSize?: number;
    milkyWayWidth?: number;
}

/** Features and limits to request a device with, as `adapter.requestDevice(sternenheerRequirements(options))` takes
 *  them. */
export interface DeviceRequirements {
    requiredFeatures: GPUFeatureName[];
    requiredLimits: Record<string, number>;
}

/**
 * The device features and limits the stars pass needs. Every limit is within WebGPU's defaults: a device made without
 * asking for more has them. Only "bgra8unorm" output needs a feature, "bgra8unorm-storage". The deep stars' sums take
 * 12 bytes a pixel in one binding, so a target past 3840 by 2160 with tiers 2 and deeper asks for a larger
 * `maxStorageBufferBindingSize` than the default 128 MiB, which is then named here. `adapter` is taken for the family's
 * signature; the pass uses no optional feature.
 */
export function sternenheerRequirements(
    options: StarsRequirementOptions = {},
    _adapter?: GPUAdapter,
): DeviceRequirements {
    const { format, outputSize = 0, milkyWayWidth = 4096 } = options;
    const requiredLimits: Record<string, number> = {
        maxBindGroups: 2,
        // The compose pass with the constellations' lines binds seventeen entries in its first group.
        maxBindingsPerBindGroup: 20,
        // The params, the camera, the deep stars' cone or the lines' style, the points.
        maxUniformBuffersPerShaderStage: 4,
        // Compose with lines: the splats, two of the tiles, the deep sums, the pieces and two of their tiles.
        maxStorageBuffersPerShaderStage: 7,
        // The Milky Way, its factors, the background, the spread grid, the air table and the blue noise.
        maxSampledTexturesPerShaderStage: 6,
        maxSamplersPerShaderStage: 1,
        maxStorageTexturesPerShaderStage: 1,
        maxComputeInvocationsPerWorkgroup: 64,
        maxComputeWorkgroupSizeX: 64,
        maxTextureDimension2D: Math.max(outputSize, milkyWayWidth),
    };
    // A 16:9 target's deep sums, where its long edge is the size given.
    const sums = outputSize * Math.ceil((outputSize * 9) / 16) * 12;
    if (sums > 134217728) requiredLimits.maxStorageBufferBindingSize = sums;
    const requiredFeatures: GPUFeatureName[] = format === "bgra8unorm" ? ["bgra8unorm-storage"] : [];
    return { requiredFeatures, requiredLimits };
}
