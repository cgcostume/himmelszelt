// The stars as they look tonight: Tycho-2's stars in tiers, or the Yale Bright Star Catalogue, and the Milky Way
// behind them, drawn by compute passes in cd/m², each star's light at the eye in lux spread over its image, lifted,
// dimmed and twinkling in the air near the horizon. Everything a renderer hands over is plain data: one rotation for
// the moment and the place, the frame's camera, and the air as dunstkreis' air table and seeing.

// biome-ignore-all assist/source/organizeImports: exports are hand-grouped by domain, not alphabetical

// The frame's camera and lights, the same source in every himmelszelt package.
export type { Camera, Lights, Rgb, SkyView, Vec3 } from "../../../reisszeug/hz.js";
export {
    CAMERA_OFFSETS,
    CAMERA_SIZE,
    cameraData,
    cameraRay,
    LIGHTS_OFFSETS,
    LIGHTS_SIZE,
    lightsData,
    lightsFromData,
    projectDirection,
    skyCamera,
} from "../../../reisszeug/hz.js";

export type { Seeing } from "@himmelszelt/dunstkreis";
export type { DisplayFormat, DisplayOptions } from "@himmelszelt/helldunkel";

export type { CatalogVariant, DeepStars, FaintStar, PackedStars, Star, StarCatalog } from "./catalog.js";
export {
    BRIGHT_STARS,
    catalogFromBuffer,
    deepStarsFromBuffer,
    HIPPARCOS,
    loadCatalog,
    loadDeepStars,
    loadFaintStars,
    packedStarsFromBuffer,
    packStars,
    TYCHO,
} from "./catalog.js";

export type { QualityLevel, StarsQuality, StarTier } from "./quality.js";
export { STARS_QUALITY } from "./quality.js";
export type { Stars } from "./tiers.js";
export { loadStars, STAR_FILES, starTierFor, starsFromBuffer, starsFromList, starsFromYale } from "./tiers.js";
export type { YaleStar } from "./yale.js";

export type { StarView } from "./light.js";
export {
    cutoffMagnitude,
    illuminanceFromMagnitude,
    luminanceFromSurfaceBrightness,
    MAGNITUDE_ZERO_ILLUMINANCE,
    magnitudeFromIlluminance,
    S10_LUMINANCE,
    surfaceBrightnessFromLuminance,
} from "./light.js";

export {
    colorFromColorIndex,
    colorFromColorIndexApprox,
    linearSrgbFromChromaticity,
    planckianLocus,
    temperatureFromColorIndex,
    temperatureFromColorIndexApprox,
} from "./color.js";

export type { ConstellationLines } from "./constellations.js";
export {
    CONSTELLATION_LINES,
    CONSTELLATIONS,
    constellationsFromBuffer,
    loadConstellations,
    ZODIAC,
} from "./constellations.js";

export type { MilkyWay, MilkyWayFiles, MilkyWayImage, MilkyWayOptions } from "./milkyway.js";
export {
    createMilkyWay,
    loadMilkyWay,
    MILKY_WAY_CELLS,
    MILKY_WAY_LUMINANCE,
    MILKY_WAY_MAPS,
    MILKY_WAY_STOPS,
} from "./milkyway.js";

export type {
    ConstellationStyle,
    StarPoint,
    StarsEncodeOptions,
    StarsParams,
    StarsPass,
    StarsPassOptions,
    StarsReport,
    StarsTexture,
} from "./stars.js";
export { createStarsPass } from "./stars.js";

export type { DeviceRequirements, StarsRequirementOptions } from "./requirements.js";
export { sternenheerRequirements } from "./requirements.js";
