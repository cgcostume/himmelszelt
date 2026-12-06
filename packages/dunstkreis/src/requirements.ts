import { DEFAULT_TEXTURE_CONFIG, type PrecomputedTextureConfig } from "./model.js";

/** What a renderer is going to use, to tell what its device needs. */
export interface RequirementOptions {
    /** The sky pass' target format; none for the tables and a sky cube map alone. */
    format?: GPUTextureFormat;
    /** The largest output, in pixels along either edge. */
    outputSize?: number;
    /** The tables' sizes, `DEFAULT_TEXTURE_CONFIG` by default. */
    config?: PrecomputedTextureConfig;
    /** A sky cube map: its edge in texels. Either format it takes needs nothing beyond the defaults. */
    cube?: { size?: number };
    /** The aerial perspective volume, as the sky pass takes it: its froxels count towards the 3D texture's limit. */
    aerialPerspective?: boolean | { width?: number; height?: number; depth?: number };
}

/** Features and limits to request a device with, as `adapter.requestDevice(dunstkreisRequirements(options))` takes them. */
export interface DeviceRequirements {
    requiredFeatures: GPUFeatureName[];
    requiredLimits: Record<string, number>;
}

/** Features the passes use where a device has them, and do without otherwise. */
const OPTIONAL_FEATURES: GPUFeatureName[] = ["subgroups", "float32-filterable"];

/**
 * The device features and limits the tables, the sky pass and a sky cube map need. Every limit is within WebGPU's
 * defaults and its compatibility mode's: a device made without asking for more has them. Only bgra8unorm output needs
 * a feature. Given the `adapter`, the features the passes are faster or finer with are asked for too, where it has them:
 * "subgroups" for the sums over a workgroup, "float32-filterable" for an rgba32float cube map in the irradiance pass.
 */
export function dunstkreisRequirements(options: RequirementOptions = {}, adapter?: GPUAdapter): DeviceRequirements {
    const { format, outputSize = 0, config = DEFAULT_TEXTURE_CONFIG, cube, aerialPerspective } = options;
    const tables = [config.transmittance, config.multiScattering, config.skyView].flatMap(({ width, height }) => [
        width,
        height,
    ]);
    const requiredLimits: Record<string, number> = {
        maxBindGroups: 2,
        // The sky pass binds twelve entries in its first group: the model, its parameters, the camera and the lights,
        // five tables and the blue noise, a sampler and the meter's buffer.
        maxBindingsPerBindGroup: 12,
        maxUniformBuffersPerShaderStage: 4,
        maxSampledTexturesPerShaderStage: 6,
        maxSamplersPerShaderStage: 1,
        // The meter writes its samples and the lights.
        maxStorageBuffersPerShaderStage: 2,
        // The aerial perspective volume's two textures in one pass.
        maxStorageTexturesPerShaderStage: 2,
        // The light meter's workgroup: 128 vec2f for the brightest of each cap, and without subgroups 128 vec4f for
        // its sums, 3072 bytes.
        maxComputeInvocationsPerWorkgroup: 128,
        maxComputeWorkgroupSizeX: 128,
        maxComputeWorkgroupStorageSize: 3072,
        maxTextureDimension2D: Math.max(outputSize, cube?.size ?? 0, ...tables),
    };
    if (cube) requiredLimits.maxTextureArrayLayers = 6;
    if (aerialPerspective) {
        const { width = 32, height = 32, depth = 32 } = aerialPerspective === true ? {} : aerialPerspective;
        requiredLimits.maxTextureDimension3D = Math.max(width, height, depth);
    }
    const requiredFeatures: GPUFeatureName[] = format === "bgra8unorm" ? ["bgra8unorm-storage"] : [];
    for (const feature of OPTIONAL_FEATURES) if (adapter?.features.has(feature)) requiredFeatures.push(feature);
    return { requiredFeatures, requiredLimits };
}

/**
 * What an adapter or a device lacks for `options`, in words, empty when it has everything: check an adapter before
 * requesting a device from it with `dunstkreisRequirements(options)`, or a device made elsewhere before handing it over.
 */
export function unmetRequirements(gpu: GPUAdapter | GPUDevice, options: RequirementOptions = {}): string[] {
    const unmet: string[] = [];
    const { format } = options;
    if (format && !["rgba8unorm", "bgra8unorm", "rgba16float", "rgba32float"].includes(format)) {
        unmet.push(`the sky pass writes rgba8unorm, bgra8unorm, rgba16float or rgba32float, not ${format}`);
    }
    const { requiredFeatures, requiredLimits } = dunstkreisRequirements(options);
    for (const feature of requiredFeatures) {
        if (!gpu.features.has(feature)) unmet.push(`the "${feature}" feature, to write ${format} from a compute pass`);
    }
    const limits = gpu.limits as unknown as Record<string, number>;
    for (const [name, value] of Object.entries(requiredLimits)) {
        if ((limits[name] ?? 0) < value) unmet.push(`${name} of at least ${value}, not ${limits[name]}`);
    }
    return unmet;
}
