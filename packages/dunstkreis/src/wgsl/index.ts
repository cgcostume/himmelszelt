/**
 * The WGSL layer, exported as plain strings so a consumer can compose these snippets into their own shader
 * instead of using this package's passes at all. Only the functions, structs and overrides a snippet's own header
 * names as public are API; the rest may change with any release.
 *
 * The snippets are deliberately binding-free: `common` takes the `DkAtmosphere` struct from `atmosphere` by
 * value rather than reading a `var<uniform>`, so composing is concatenation plus declaring the binding yourself,
 * and nothing here can collide with your own group/binding indices.
 * Fill the uniform buffer with `atmosphereUniformData()`. `common` declares three overrides of its own, `DK_REFRACTION`
 * and the aureole's `DK_AUREOLE_SHARE` and `DK_AUREOLE_G`, which `shaderConstants(model, { aureole })` sets.
 *
 * `hz` is the frame's camera and lights, `HzCamera` and `HzLights` with the camera's rays, the same snippet in every
 * himmelszelt package: include it once in a shader that composes several. `groundgrid` requires it.
 *
 * `air`, `seeing` and `shimmer` are for whatever lies beyond the atmosphere, a star, the Moon, a satellite: the air
 * table's lookups, a point's flicker and a layer's shimmer, each taking its textures as arguments. They need no
 * `DkAtmosphere`, only the table `airTable` fills, so a package that draws such a body can bundle them alone.
 *
 * Every identifier but `hz`'s is prefixed `dk` (or `DK_` for constants) so several `@himmelszelt/*` fragments can share
 * one shader module.
 */
import hz from "../../../../reisszeug/hz.wgsl";
import rzPhase from "../../../../reisszeug/phase.wgsl";
import { prefixed } from "../../../../reisszeug/prefixed.js";
import rzTurbulence from "../../../../reisszeug/turbulence.wgsl";
import aerial from "./aerial.wgsl";
import air from "./air.wgsl";
import atmosphere from "./atmosphere.wgsl";
import commonSource from "./common.wgsl";
import groundgrid from "./groundgrid.wgsl";
import lut from "./lut.wgsl";
import raymarch from "./raymarch.wgsl";
import sampling from "./sampling.wgsl";
import seeing from "./seeing.wgsl";
import shimmerSource from "./shimmer.wgsl";
import skygrid from "./skygrid.wgsl";
import sun from "./sun.wgsl";

export { aerial, air, atmosphere, groundgrid, hz, lut, raymarch, sampling, seeing, skygrid, sun };

/** The atmosphere's shared functions, with reisszeug's phase functions under the prefix `dk`. */
export const common = /* @__PURE__ */ [/* @__PURE__ */ prefixed(rzPhase, "dk"), commonSource].join("\n");

/** The composable pieces, in the order WGSL needs them declared. No bindings, no entry points. */
export const scattering = /* @__PURE__ */ [atmosphere, common, lut, sampling, raymarch].join("\n");

/** The shimmer, with reisszeug's turbulence under the prefix `dk`, which it wanders an image by. */
export const shimmer = /* @__PURE__ */ [/* @__PURE__ */ prefixed(rzTurbulence, "dk"), shimmerSource].join("\n");
