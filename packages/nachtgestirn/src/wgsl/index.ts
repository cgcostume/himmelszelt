/**
 * The WGSL layer, exported as plain strings so a consumer can compose these snippets into their own shaders instead of
 * using this package's pass. `surface` and the laws are binding-free: `reflectance`, Hapke's 2012 model, which the pass
 * uses, and `hapke1963`, his law of 1963, to compare it with, as `MoonPassOptions.reflectance`.
 * Every identifier is prefixed `ng`/`NG_`, for nachtgestirn.
 *
 * `camera` is dunstkreis', bundled at build time: one source, nothing else to install. helldunkel's `tonemap`, `vision`
 * and `whitebalance`, which the pass inlines, are exported by helldunkel alone.
 */

import hapke1963 from "./hapke1963.wgsl";
import reflectance from "./reflectance.wgsl";
import surface from "./surface.wgsl";

export { camera } from "@himmelszelt/dunstkreis/wgsl";
export { hapke1963, reflectance, surface };
