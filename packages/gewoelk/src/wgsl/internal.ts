/**
 * The passes' own WGSL, never on the `./wgsl` entry: the `.comp.wgsl` passes declare their bindings at group 0 and take
 * their output from `cloudOutput(format)` at group 1; `params` is the per-frame uniform's structs they all bind, `ray`
 * what the voxel passes share along a pixel's ray, `layerread` reads the layered model's maps, `sunmap` the deep layer's sun map, and `airshade` reads the
 * air in the clouds' shade. dunstkreis' `aerial`, and `airLookup`, what `sunlight` reads its transmittance table with,
 * are bundled at build time.
 */
import { atmosphere, common, lut, sampling } from "@himmelszelt/dunstkreis/wgsl";
import airshadePass from "./airshade.comp.wgsl";
import airshade from "./airshade.wgsl";
import cloudmap from "./cloudmap.comp.wgsl";
import clouds from "./clouds.comp.wgsl";
import compose from "./compose.comp.wgsl";
import detail from "./detail.comp.wgsl";
import highmap from "./highmap.comp.wgsl";
import highsheet from "./highsheet.comp.wgsl";
import { phase } from "./index.js";
import layered from "./layered.comp.wgsl";
import layermap from "./layermap.comp.wgsl";
import layerread from "./layerread.wgsl";
import layers from "./layers.comp.wgsl";
import light from "./light.comp.wgsl";
import morph from "./morph.comp.wgsl";
import paramsSource from "./params.wgsl";
import ray from "./ray.wgsl";
import sunlight from "./sunlight.comp.wgsl";
import sunmapPass from "./sunmap.comp.wgsl";
import sunmap from "./sunmap.wgsl";
import voxel from "./voxel.comp.wgsl";

export { aerial } from "@himmelszelt/dunstkreis/wgsl";
export { tonemap, whitebalance } from "@himmelszelt/helldunkel/wgsl";
export * from "./index.js";
export { cloudOutput } from "./output.js";
// The layered model's passes: a layer's map, the layers' march, the high sheet's map and its read, and their composition.
export {
    airshade,
    airshadePass,
    cloudmap,
    clouds,
    compose,
    detail,
    highmap,
    highsheet,
    layered,
    layermap,
    layerread,
    layers,
    light,
    morph,
    ray,
    sunlight,
    sunmap,
    sunmapPass,
    voxel,
};

/** What every pass reads, binding-free: the parameters' structs and the geometry, with `phase`. */
export const params = [phase, paramsSource].join("\n");

export const airLookup = [atmosphere, common, lut, sampling].join("\n");
