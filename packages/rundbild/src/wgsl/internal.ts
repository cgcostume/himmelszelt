// The passes, their output bindings and the helpers they share: internal, never on the `./wgsl` entry.
import bc6h from "./bc6h.comp.wgsl";
import environment from "./environment.comp.wgsl";
import finite from "./finite.wgsl";
import irradiance from "./irradiance.comp.wgsl";
import mip from "./mip.comp.wgsl";
import panoramaPass from "./panorama.comp.wgsl";
import specular from "./specular.comp.wgsl";
import spiral from "./spiral.wgsl";
import splitSum from "./splitsum.comp.wgsl";

export * from "./index.js";
export { workgroupSum } from "./reduce.js";

export { bc6h, environment, finite, irradiance, mip, panoramaPass, specular, spiral, splitSum };

/** `rbFinite` for an output of `format`: rgba16float holds at most 65504, rgba32float keeps the light as it is. */
const finiteFor = (format: GPUTextureFormat) =>
    format === "rgba16float" ? finite : "fn rbFinite(c: vec3f) -> vec3f { return c; }";

/** The panorama pass' output binding, which has to spell out the target's format, and `rbFinite` for it. */
export const panoramaOutput = (format: GPUTextureFormat) =>
    `@group(1) @binding(0) var rbOutput: texture_storage_2d<${format}, write>;\n${finiteFor(format)}`;

/** The environment passes' output binding, one level of a cube map's six faces, in its format, and `rbFinite` for it. */
export const cubeOutput = (format: GPUTextureFormat) =>
    `@group(0) @binding(4) var rbOutput: texture_storage_2d_array<${format}, write>;\n${finiteFor(format)}`;

/** The mip pass' output binding, the next level of a cube map's six faces, in its format. */
export const mipOutput = (format: GPUTextureFormat) =>
    `@group(1) @binding(0) var rbMipOutput: texture_storage_2d_array<${format}, write>;`;
