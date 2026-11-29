// From light to pixels: how bright a scene in cd/m² is shown, how its range is folded into the display's, and how the
// result is written.

// biome-ignore-all assist/source/organizeImports: exports are hand-grouped by domain, not alphabetical

// Exposure in EV100.
export { ev100FromLuminance, exposureFromEV100, localAdaptation, lowLightCompensation } from "./exposure.js";

// White balance, before the exposure: a reference white shown as D65.
export type { WhiteBalance } from "./white.js";
export {
    adaptationDegree,
    applyWhiteBalance,
    D65_WHITE,
    daylightWhite,
    MOON_WHITE,
    NO_WHITE_BALANCE,
    planckianWhite,
    SUN_WHITE,
    whiteBalance,
    WHITE_POINTS,
    whiteFromChromaticity,
} from "./white.js";

// Tone curves for a display, by name and by their id in WGSL.
export type { ToneCurve } from "./tonemap.js";
export { MIDDLE_GRAY_GAIN, TONE_CURVE_IDS } from "./tonemap.js";

// The finish of a frame: pre-exposed light in, a display's pixels out.
export type {
    DisplayEncodeOptions,
    DisplayFormat,
    DisplayOptions,
    DisplayPass,
    DisplayPassOptions,
} from "./display.js";
export { createDisplayPass, displayCanvasConfiguration } from "./display.js";

// One float on the GPU, as passes read and write the camera's exposure.
export type { GpuFloat } from "./gpufloat.js";

// Auto exposure on the GPU: from a reading to the camera's exposure, adapted over time.
export type { ExposureEncodeOptions, ExposurePass, ExposurePassOptions, ExposureState } from "./autoexposure.js";
export { createExposurePass } from "./autoexposure.js";

// A light meter, for an image now and then or thinned for every frame, and the histogram it counts.
export type {
    MeterAdaptation,
    MeterAverage,
    MeterFocus,
    MeterFocusRadians,
    MeterHistogram,
    MeterHistogramOf,
    MeterHistograms,
    MeterPass,
    MeterPassOptions,
    MeterReadOptions,
    MeterReading,
} from "./meter.js";
export {
    adaptEV100,
    createMeterPass,
    DEFAULT_ADAPTATION,
    METER_BINS,
    METER_BINS_PER_STOP,
    METER_LOWEST_STOP,
    meteredLuminance,
    meterFocusFromFov,
} from "./meter.js";

// The veil of a bright point source, the eye's own glare.
export { meanVeilingGlare, veilingGlare } from "./glare.js";

// The eye at night, three models of the rods joining the cones, before the exposure.
export type { NightVision, NightVisionModel, NightVisionOption, NightVisionParams } from "./vision.js";
export { NIGHT_VISION_RANGES, nightVision, nightVisionParams } from "./vision.js";

// Blue noise for the dither, as a texture on a device.
export { BLUE_NOISE_SIZE, blueNoiseData, blueNoiseTexture } from "./bluenoise.js";
