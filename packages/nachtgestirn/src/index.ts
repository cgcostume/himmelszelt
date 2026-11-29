// The Moon as it looks tonight: a compute pass that draws its disc along every pixel's ray, shaded by Hapke's lunar
// reflectance law over NASA's maps of its color and relief, lit by the Sun and by earthshine, bent and dimmed by the
// air, and darkened and reddened in Earth's shadow during a lunar eclipse. Everything a renderer hands over is plain
// data: directions, angles, lux, the frame's camera, and the air as dunstkreis' air table.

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

export type { AirTable } from "@himmelszelt/dunstkreis";
export type { DisplayFormat, DisplayOptions } from "@himmelszelt/helldunkel";

export type { MoonOrientationInput, RefractionTable } from "./orientation.js";
export {
    EARTH_COLOR,
    EARTH_GEOMETRIC_ALBEDO,
    EARTH_RADIUS_KM,
    MOON_GEOMETRIC_ALBEDO,
    MOON_RADIUS_KM,
    SUN_COLOR,
    SUN_ILLUMINANCE,
    discPhaseLaw,
    earthshineIlluminance,
    meanLuminance,
    moonEV100,
    moonIlluminance,
    moonOrientation,
    phaseLaw,
    refractionTable,
    selenographic,
    sunlight,
    toSelenographic,
    viewFrame,
} from "./orientation.js";

export type { LoadMoonMapsOptions, MoonMapFiles, MoonMapSize, MoonMaps, MoonMapsOptions } from "./maps.js";
export {
    createMoonMaps,
    createMoonRoughness,
    loadMoonMaps,
    loadMoonRoughness,
    MOON_COLOR,
    MOON_MAPS,
    MOON_MAPS_WHOLE,
    MOON_ROUGHNESS,
    MOON_ROUGHNESS_WHOLE,
    moonMapsFor,
} from "./maps.js";

export type { MoonQuality, QualityLevel } from "./quality.js";
export { MOON_QUALITY } from "./quality.js";

export type { EarthShadow, MoonEncodeOptions, MoonParams, MoonPass, MoonPassOptions, MoonTexture } from "./moon.js";
export { createMoonPass } from "./moon.js";

export type { SurfacePoint } from "./surface.js";
export { fromSelenographic, selenographicPoint, surfaceCircle, surfacePoint } from "./surface.js";

export type { RefractedSunlightOptions } from "./umbra.js";
export { refractedSunlight } from "./umbra.js";

export type { DeviceRequirements, MoonRequirementOptions } from "./requirements.js";
export { nachtgestirnRequirements } from "./requirements.js";
