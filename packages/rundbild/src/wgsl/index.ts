/**
 * The WGSL layer, binding-free snippets as plain strings. Only the functions and constants named here are API; the
 * snippets' other `rb` names are internal.
 *
 * - `cube`: how a cube map lays out ENU directions, `rbCubeDirection`, `rbCubeDirectionAt`, `rbCubePointAt`, and for a
 *   cubified one `rbSphereFromCube` and `rbCubeFromSphere`.
 * - `panorama`: the four panoramas both ways, `rbPanoramaUv` and `rbPanoramaDirection` with `RB_EQUIRECTANGULAR`,
 *   `RB_OCTAHEDRAL`, `RB_FISHEYE` and `RB_SPHERE_MAP`, the azimuth offset in radians.
 * - `ground`: an image's ground on a plane, its horizon lifted and the mip levels where either stretches it,
 *   `rbGroundedDirection`, `rbGroundedHit`, `rbGroundedMeets`, `rbGroundedReach`, `rbLiftedHorizonDirection` and
 *   `rbStretchedLods`, angles in radians.
 * - `lighting`: shading from an environment, diffuse by `IrradiancePass.sh` or `IrradiancePass.irradiance` and
 *   specular by `SpecularPass`: `rbSHBasis`, `rbSHIrradiance`, `rbDiffuseLight`, `rbCubeIrradiance`,
 *   `rbCubeDiffuseLight`, `rbSpecularLevel`, `rbPrefilteredLight`, `rbSplitSum`, `rbSpecularLight` and
 *   `rbSpecularLightMultiscattered`.
 *
 * Every identifier is prefixed `rb` (or `RB_` for constants) so several `@himmelszelt/*` fragments can share one shader
 * module. Include each snippet once per module.
 */
import cube from "./cube.wgsl";
import ground from "./ground.wgsl";
import lighting from "./lighting.wgsl";
import panorama from "./panorama.wgsl";

export { cube, ground, lighting, panorama };
