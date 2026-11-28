/**
 * The WGSL layer, exported as plain strings. `cube` and `panorama` are binding-free, how the two lay out directions, for
 * whoever samples or writes such a map, and `ground` too, for an image's ground on a plane, its horizon lifted and the
 * mip levels where either stretches it: `rbGroundedDirection`, `rbGroundedMeets`, `rbGroundedReach`,
 * `rbLiftedHorizonDirection` and `rbStretchedLods`, the rest of it internal.
 *
 * Every identifier is prefixed `rb` (or `RB_` for constants) so several `@himmelszelt/*` fragments can share one
 * shader module.
 */
import cube from "./cube.wgsl";
import ground from "./ground.wgsl";
import panorama from "./panorama.wgsl";

export { cube, ground, panorama };
