/**
 * The WGSL layer, exported as plain strings, every one binding-free, for a consumer's own shaders: `exposure`,
 * `whitebalance`, `tonemap`, `glare`, `vision` and `meterResult`, the meter's reading as its `result` buffer holds it.
 * Every identifier is prefixed `hd` (or `HD_` for constants) so several `@himmelszelt/*` fragments can share one module.
 */
import exposureSource from "./exposure.wgsl";
import glareSource from "./glare.wgsl";
import meterResultSource from "./meterresult.wgsl";
import tonemapSource from "./tonemap.wgsl";
import visionSource from "./vision.wgsl";
import whitebalanceSource from "./whitebalance.wgsl";

/** `hdExposureFromEV100`, `hdEV100FromLuminance` and `hdLowLightCompensation`, the TypeScript functions' twins. */
export const exposure: string = exposureSource;

/** `hdVeilingGlare(angle, age, pigment)`, `veilingGlare`'s twin, in degrees, and `hdVeil` of a source by direction. */
export const glare: string = glareSource;

/** `HdMeterResult`, the 16 bytes of `MeterPass.result`, for a shader that binds that buffer as `var<storage, read>`. */
export const meterResult: string = meterResultSource;

/**
 * The tone curves with their sRGB encoding, `hdToneMap` by id with `HD_TONE_*`, `HD_MIDDLE_GRAY_GAIN`, the encodings
 * `hdEncodeSrgb` and `hdEncodeSrgbExtended`, and the dithers `hdDitherBlue`, `hdBlueNoise`, `hdDither`, `hdDitherBy`
 * and `hdBayer`.
 */
export const tonemap: string = tonemapSource;

/**
 * `hdNightVision(rgb, exposure, vision)` and `hdNightVisionBalanced(rgb, balance, exposure, vision)`, `nightVision`'s
 * twins, with `HdNightVision` as `nightVisionParams` fills it and the models' ids `HD_NIGHT_VISION_*`.
 */
export const vision: string = visionSource;

/** `hdApplyWhiteBalance` and `hdWhiteBalanceMatrix(white, degree)`, twins of `applyWhiteBalance` and `whiteBalance`. */
export const whitebalance: string = whitebalanceSource;
