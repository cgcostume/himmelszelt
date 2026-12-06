/**
 * The WGSL layer, exported as plain strings so a consumer can compose these snippets into their own shaders instead of
 * using this package's pass. All binding-free; every identifier but `hz`'s is prefixed `ng`/`NG_`, for nachtgestirn.
 *
 * `hz` is the frame's camera and lights, `HzCamera` and `HzLights` with the camera's rays, the same snippet in every
 * himmelszelt package: a shader that composes several packages' parts includes it once. What the pass inlines of
 * dunstkreis and helldunkel, those packages export.
 */

import hzSource from "../../../../reisszeug/hz.wgsl";
import reflectanceSource from "./reflectance.wgsl";
import surfaceSource from "./surface.wgsl";

/** `HzCamera`, `HzLights`, `hzCameraRay` and `hzCameraProject`: the frame's camera and lights. */
export const hz: string = hzSource;

/**
 * How the Moon reflects light: `fn ngReflectance(mu0: f32, mu: f32, cosG: f32) -> f32`, the luminance of a surface of
 * normal albedo 1 over the illuminance arriving along the light, gray, from the cosines of the angles of incidence,
 * of emission and of phase. Hapke's model of 2012 with Sato et al.'s 2014 parameters for the Moon, and a gain past 132°
 * of phase that holds a thin crescent on Allen's phase law. Multiply by the normal albedo per channel and the light's
 * illuminance in lux for cd/m².
 */
export const reflectance: string = reflectanceSource;

/**
 * The Moon's surface: `ngSelenographic` and `ngMapUv`, where a point of the unit sphere in the Moon's frame lies on
 * the Moon and in its equirectangular maps; `ngLocal` and `ngUvStep`, the directions along the surface there and a
 * step's size in the maps; the sRGB curves `ngSrgbToLinear` and `ngLinearToSrgb`; `ngLens`, the area two discs
 * share; and `ngSunUncovered`, the share of the Sun's light a disc in front of it leaves per channel, the Sun's limb
 * darker and redder, as Earth's shadow on the Moon has it. Angles in radians.
 */
export const surface: string = surfaceSource;
