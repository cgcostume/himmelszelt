/**
 * The passes' own WGSL, never on the `./wgsl` entry. `params` and `stars` are binding-free but for the `shParams`, `shCamera`
 * and `shCatalog` bindings the passes declare, `frame` what follows from the camera; `bin` and `compose` declare theirs at group 0, and `compose` takes its output
 * from `starsOutput(format)` at group 1. Every identifier is prefixed `sh`/`SH_`. The passes bind the air table as
 * `shAir` at binding 15. `spread` widens the spread grid into the point spread's profile. `cells` turns the Milky Way's table into the factors per cell of the sky that `compose` reads at binding 18. The constellations' lines
 * bring their own: `lineParams`, binding-free, `lines`, which bins them, and `composeLines`, which follows `compose`
 * for a pipeline that draws them.
 */

import { MAGNITUDE_ZERO_ILLUMINANCE } from "../light.js";
import bin from "./bin.comp.wgsl";
import cells from "./cells.comp.wgsl";
import compose from "./compose.comp.wgsl";
import composeLines from "./composelines.comp.wgsl";
import frame from "./frame.wgsl";
import lineParams from "./lineparams.wgsl";
import lines from "./lines.comp.wgsl";
import paramsSource from "./params.wgsl";
import spread from "./spread.comp.wgsl";
import stars from "./stars.wgsl";

export { air, seeing } from "@himmelszelt/dunstkreis/wgsl";
export { glare, tonemap, vision, whitebalance } from "@himmelszelt/helldunkel/wgsl";
export * from "./index.js";

export { starsOutput } from "./output.js";
export { bin, cells, compose, composeLines, frame, lineParams, lines, params, spread, stars };

const params = `const SH_MAGNITUDE_ZERO_LUX: f32 = ${MAGNITUDE_ZERO_ILLUMINANCE.toExponential()};\n${paramsSource}`;
