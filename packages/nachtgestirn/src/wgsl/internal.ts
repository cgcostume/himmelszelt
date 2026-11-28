/**
 * The passes' own WGSL, never on the `./wgsl` entry: `params` is the Moon pass' uniform's structs, and the `.comp.wgsl`
 * passes declare their bindings at group 0 and take their output from `moonOutput(format)` at group 1, but for `noise`,
 * which writes the roughness' 3D texture at group 0 itself.
 */
import rzHash from "../../../../reisszeug/hash.wgsl";
import rzNoise from "../../../../reisszeug/noise.wgsl";
import { prefixed } from "../../../../reisszeug/prefixed.js";
import rzTurbulence from "../../../../reisszeug/turbulence.wgsl";
import bc1 from "./bc1.comp.wgsl";
import mips from "./mips.comp.wgsl";
import moon from "./moon.comp.wgsl";
import noiseComp from "./noise.comp.wgsl";
import params from "./params.wgsl";
import relief from "./relief.comp.wgsl";
import shadow from "./shadow.comp.wgsl";
import shimmerSource from "./shimmer.comp.wgsl";

export { tonemap, vision, whitebalance } from "@himmelszelt/helldunkel/wgsl";
export * from "./index.js";
export { moonOutput } from "./output.js";
export { bc1, mips, moon, params, relief, shadow };

/** The roughness' noise pass, with reisszeug's hashes and noise under the prefix `ng`, which it is made from. */
export const noise = [prefixed(rzHash, "ng"), prefixed(rzNoise, "ng"), noiseComp].join("\n");

/** The shimmer, with reisszeug's turbulence under the prefix `ng`, which it wanders an image by. */
export const shimmer = [prefixed(rzTurbulence, "ng"), shimmerSource].join("\n");
