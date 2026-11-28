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
export { TONE_CURVE_IDS } from "./tonemap.js";

// A light meter for what changes rarely, and the histogram it counts.
export type {
    MeterAdaptation,
    MeterAverage,
    MeterFocus,
    MeterHistogram,
    MeterHistogramOf,
    MeterHistograms,
    MeterPass,
    MeterPassOptions,
    MeterReading,
} from "./meter.js";
export {
    adaptEV100,
    createMeterPass,
    METER_BINS,
    METER_BINS_PER_STOP,
    METER_LOWEST_STOP,
    meteredLuminance,
} from "./meter.js";

// The veil of a bright point source, the eye's own glare.
export { meanVeilingGlare, veilingGlare } from "./glare.js";

// The eye at night: the rods' blue shift, before the exposure.
export { coneShare, darkAdaptedEye } from "./vision.js";

// Blue noise for the dither, as a texture on a device.
export { BLUE_NOISE_SIZE, blueNoiseData, blueNoiseTexture } from "./bluenoise.js";
