// The passes, their output bindings and the helpers they share: internal, never on the `./wgsl` entry.
import bc6h from "./bc6h.comp.wgsl";
import environment from "./environment.comp.wgsl";
import irradiance from "./irradiance.comp.wgsl";
import mip from "./mip.comp.wgsl";
import panoramaPass from "./panorama.comp.wgsl";
import specular from "./specular.comp.wgsl";
import spiral from "./spiral.wgsl";
import splitSum from "./splitsum.comp.wgsl";

export * from "./index.js";
export { workgroupSum } from "./reduce.js";

export { bc6h, environment, irradiance, mip, panoramaPass, specular, spiral, splitSum };

/** The panorama pass' output binding, which has to spell out the target's format. */
export const panoramaOutput = (format: GPUTextureFormat) =>
    `@group(1) @binding(0) var rbOutput: texture_storage_2d<${format}, write>;`;

/** The environment passes' output binding, one level of a cube map's six faces, which has to spell out its format. */
export const cubeOutput = (format: GPUTextureFormat) =>
    `@group(0) @binding(4) var rbOutput: texture_storage_2d_array<${format}, write>;`;

/** The mip pass' output binding, the next level of a cube map's six faces, in its format. */
export const mipOutput = (format: GPUTextureFormat) =>
    `@group(1) @binding(0) var rbMipOutput: texture_storage_2d_array<${format}, write>;`;
