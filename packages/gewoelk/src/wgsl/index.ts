/**
 * The WGSL layer, exported as plain strings so a consumer can compose these snippets into their own shaders instead of
 * using this package's passes. All binding-free. Every identifier is prefixed `gw`/`GW_`.
 *
 * `noise` holds reisszeug's hashes and noise, the repository's shared shader math, inlined at build time under the
 * prefix `gw`, with this package's cell patterns.
 *
 * `hz` is the frame's camera and lights, the same snippet in every himmelszelt package. `aerial` is dunstkreis',
 * bundled at build time: one source, nothing else to install. helldunkel's
 * `tonemap` and `whitebalance`, which the passes inline, are exported by helldunkel alone. `airLookup` is dunstkreis'
 * too, what `sunlight` reads its transmittance table with.
 */

import { atmosphere, common, lut, sampling } from "@himmelszelt/dunstkreis/wgsl";
import rzHash from "../../../../reisszeug/hash.wgsl";
import hz from "../../../../reisszeug/hz.wgsl";
import rzNoise from "../../../../reisszeug/noise.wgsl";
import rzPhase from "../../../../reisszeug/phase.wgsl";
import { prefixed } from "../../../../reisszeug/prefixed.js";
import cells from "./cells.wgsl";
import corona from "./corona.wgsl";
import rainbow from "./rainbow.wgsl";

export { aerial } from "@himmelszelt/dunstkreis/wgsl";
export { corona, hz, rainbow };

/** reisszeug's phase functions under the prefix `gw`, `gwHenyeyGreenstein`. */
export const phase = prefixed(rzPhase, "gw");

/** The noise, reisszeug's hashes and noises under the prefix `gw`, with the cell patterns the maps are drawn from and
 *  the jitter a march starts its rays by: `gwPerlin`, `gwPerlin2`, `gwFbm`, `gwAlligator`, `gwCurl`, `gwBumps`. */
export const noise = [prefixed(rzHash, "gw"), prefixed(rzNoise, "gw"), cells].join("\n");

export const airLookup = [atmosphere, common, lut, sampling].join("\n");
