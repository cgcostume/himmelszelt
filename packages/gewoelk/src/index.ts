// Clouds after Nubis3 (Schneider 2023) on the thesis' cloud map: a cloudscape of low clouds voxelized on the GPU, with
// its signed distance field and its light summed per voxel, marched per pixel with the density up-rezzed by detail
// noise; with the layered model's high sheet and deep layer, if wanted. Everything a renderer hands over is plain
// numbers, the sun as a direction, its light in lux, the sky's as irradiance.

// biome-ignore-all assist/source/organizeImports: exports are hand-grouped by domain, not alphabetical

export type { CloudParams } from "./params.js";
export { DEFAULT_CLOUD_PARAMS } from "./params.js";

// Weather as presets of the clouds' shape, and blends between them.
export type { CloudscapeType, CloudscapeTypeName, Weather, WeatherName } from "./weather.js";
export { CLOUDSCAPE_TYPES, mixWeather, WEATHER } from "./weather.js";

// The layered model's sky: its numbers, the kinds of cloud for each of its places, and blends between two.
export type { CloudLayer, DeepLayer, HighSheet, LayeredParams, LayeredSky, Sky, SkyDials } from "./layers.js";
export {
    CLOUD_TYPES,
    DEFAULT_DEEP_LAYER,
    DEFAULT_HIGH_SHEET,
    DEFAULT_LAYERED_PARAMS,
    DEFAULT_LAYERED_SKY,
    DEFAULT_LOW_LAYER,
    DEFAULT_MIDDLE_LAYER,
    layeredSky,
    mixLayeredSky,
} from "./layers.js";

// The layered model as one pass: the marched layers and the high sheet, composed over a background.
export type { CloudQuality, QualityLevel, ResolvedQuality } from "./quality.js";
export { cloudQuality } from "./quality.js";
export type {
    LayeredCloudParams,
    LayeredCloudPass,
    LayeredCloudPassOptions,
    LayeredEncodeOptions,
    LayeredUpdateOptions,
    LayeredQuality,
} from "./layered.js";
export { createLayeredCloudPass, LAYERED_QUALITY } from "./layered.js";

export type {
    AerialPerspective,
    AirShadeOptions,
    CloudPass,
    CloudPassOptions,
    EncodeOptions,
    GridOptions,
    SunlightAtmosphere,
} from "./clouds.js";
export { AIR_SHADE, createCloudPass } from "./clouds.js";

// Rainbows: what raindrops send of the sun's light into every scattering angle, as the table `wgsl.rainbow` reads.
export type { Rainbow, RainbowTable } from "./rainbow.js";
export { DEFAULT_RAINBOW, rainbowTable } from "./rainbow.js";
// The corona thin cloud lays around the Sun and the Moon.
export type { Corona } from "./corona.js";
export { DEFAULT_CORONA } from "./corona.js";
