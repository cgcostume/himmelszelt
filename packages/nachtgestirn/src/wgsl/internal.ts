/**
 * The passes' own WGSL, never on the `./wgsl` entry: `params` is the Moon pass' uniform's structs, and the `.comp.wgsl`
 * passes declare their bindings at group 0 and take their output from `moonOutput(format)` at group 1, but for `noise`,
 * which writes the roughness' 3D texture at group 0 itself. `hapke1963` is Hapke's law of 1963 after Jensen et al.
 * 2001, as osgHimmel had it, for the site's comparison of laws. `air` is dunstkreis' air table's lookups, which the
 * pass bundles.
 */
import rzHash from "../../../../reisszeug/hash.wgsl";
import rzNoise from "../../../../reisszeug/noise.wgsl";
import { prefixed } from "../../../../reisszeug/prefixed.js";
import bc1 from "./bc1.comp.wgsl";
import hapke1963 from "./hapke1963.wgsl";
import mips from "./mips.comp.wgsl";
import moon from "./moon.comp.wgsl";
import noiseComp from "./noise.comp.wgsl";
import params from "./params.wgsl";
import relief from "./relief.comp.wgsl";
import shadow from "./shadow.comp.wgsl";

export { air } from "@himmelszelt/dunstkreis/wgsl";
export { tonemap, vision, whitebalance } from "@himmelszelt/helldunkel/wgsl";
export * from "./index.js";
export { moonOutput } from "./output.js";
export { bc1, hapke1963, mips, moon, params, relief, shadow };

/** The roughness' noise pass, with reisszeug's hashes and noise under the prefix `ng`, which it is made from. */
export const noise = /* @__PURE__ */ [prefixed(rzHash, "ng"), prefixed(rzNoise, "ng"), noiseComp].join("\n");
