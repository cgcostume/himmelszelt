/**
 * The WGSL layer, exported as plain strings, every one binding-free, for a consumer's own shaders: `exposure`,
 * `whitebalance`, `tonemap`, `glare`, `vision` and `meterResult`, the meter's reading as its `result` buffer holds it.
 * Every identifier is prefixed `hd` (or `HD_` for constants) so several `@himmelszelt/*` fragments can share one module.
 */
import exposure from "./exposure.wgsl";
import glare from "./glare.wgsl";
import meterResult from "./meterresult.wgsl";
import tonemap from "./tonemap.wgsl";
import vision from "./vision.wgsl";
import whitebalance from "./whitebalance.wgsl";

export { exposure, glare, meterResult, tonemap, vision, whitebalance };
