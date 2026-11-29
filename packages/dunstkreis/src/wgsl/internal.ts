/**
 * The passes' own WGSL, never on the `./wgsl` entry: their shaders and output bindings, the per-frame structs they bind,
 * and the overrides they are specialized by. `quality` holds the sample counts, set at pipeline creation via
 * `pipelineConstants()`, so that loop bounds stay compile-time constants; `features` holds the passes' switches the same
 * way, so an unused feature compiles out rather than branching. The passes that sum over a workgroup take
 * `workgroupSum(threads, subgroups)` first, with subgroup operations where the device has the "subgroups" feature and
 * workgroup memory where it has not.
 */
import aerialapply from "./aerialapply.comp.wgsl";
import aerialvolume from "./aerialvolume.comp.wgsl";
import exposure from "./exposure.comp.wgsl";
import features from "./features.wgsl";
import frame from "./frame.wgsl";
import grid from "./grid.wgsl";
import groundgrid from "./groundgrid.wgsl";
import groundgridlayer from "./groundgridlayer.comp.wgsl";
import { scattering } from "./index.js";
import multiscattering from "./multiscattering.comp.wgsl";
import quality from "./quality.wgsl";
import shimmerlayer from "./shimmerlayer.comp.wgsl";
import sky from "./sky.comp.wgsl";
import skyview from "./skyview.comp.wgsl";
import spiral from "./spiral.wgsl";
import transmittance from "./transmittance.comp.wgsl";

// helldunkel's white balance, tone curves, veil and night vision, which the sky pass inlines; exported by helldunkel alone.
export { glare, tonemap, vision, whitebalance } from "@himmelszelt/helldunkel/wgsl";
// How rundbild's cube maps lay out directions, for the sky pass' cube; its owner exports it, not this package.
export { cube } from "@himmelszelt/rundbild/wgsl";
export * from "./index.js";
export { skyCubeOutput, skyOutput } from "./output.js";
export { workgroupSum } from "./reduce.js";

export {
    aerialapply,
    aerialvolume,
    exposure,
    features,
    frame,
    grid,
    groundgrid,
    groundgridlayer,
    multiscattering,
    quality,
    shimmerlayer,
    sky,
    skyview,
    spiral,
    transmittance,
};

/** `scattering` plus the sample counts, which the passes additionally need. */
export const scatteringWithQuality = [quality, scattering].join("\n");
