// Skies as images: cube maps and panoramas, one laid out as the other, and the lighting from them, diffuse and specular.
// Records into the caller's command encoder; it creates no device, canvas, context or render pass of its own.

// biome-ignore-all assist/source/organizeImports: exports are hand-grouped by domain, not alphabetical

// A cube map laid out as a panorama.
export type { PanoramaEncodeOptions, PanoramaPass, PanoramaPassOptions, PanoramaProjection } from "./panorama.js";
export { createPanoramaPass } from "./panorama.js";

// Cube maps: made, given their mip levels, from a panorama, and one environment faded into another.
export type { CubeTextureOptions } from "./textures.js";
export { createCubeTexture, cubeFaceSizeFor } from "./textures.js";
export type { CubeMipEncodeOptions, CubeMipPass, CubeMipPassOptions } from "./mip.js";
export { createCubeMipPass } from "./mip.js";
export type {
    CubeFromPanoramaPass,
    CubeFromPanoramaPassOptions,
    EnvironmentBlendEncodeOptions,
    EnvironmentBlendPass,
    EnvironmentBlendPassOptions,
    EnvironmentEncodeOptions,
} from "./environment.js";
export { createCubeFromPanoramaPass, createEnvironmentBlendPass, mixCoefficients } from "./environment.js";

// Lighting from a cube map: diffuse by spherical harmonics and an irradiance cube map, specular by the split sum.
export type { IrradianceEncodeOptions, IrradiancePass, IrradiancePassOptions } from "./ibl.js";
export { createIrradiancePass, shIrradiance } from "./ibl.js";
export type { QualityLevel, SpecularEncodeOptions, SpecularPass, SpecularPassOptions } from "./specular.js";
export { createSpecularPass, SPECULAR_SAMPLES } from "./specular.js";

// An image's ground: the per-frame constants of `wgsl.ground` on the CPU.
export { groundedMeets, groundedReach } from "./ground.js";

// HDR images compressed to BC6H on the GPU.
export type { Bc6hEncodeOptions, Bc6hPass, Bc6hPassOptions } from "./bc6h.js";
export { createBc6hPass } from "./bc6h.js";

// What a device needs for the passes here.
export type { DeviceRequirements, RundbildRequirementOptions } from "./requirements.js";
export { rundbildRequirements } from "./requirements.js";

// Radiance HDR files.
export type { RgbeDecodeOptions, RgbeImage } from "./rgbe.js";
export { decodeRgbe, encodeRgbe } from "./rgbe.js";
