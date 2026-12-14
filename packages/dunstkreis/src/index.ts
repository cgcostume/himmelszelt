// The sky after Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique" (EGSR 2020), on
// Bruneton & Neyret's model: small tables precomputed per model, one of the whole sky per sun, and a
// compute pass that writes it into the caller's target.

// biome-ignore-all assist/source/organizeImports: exports are hand-grouped by domain, not alphabetical

// The physical model.
export type {
    AtmosphereModel,
    ExponentialLayer,
    PlanetGeometry,
    PrecomputedTextureConfig,
    QualityLevel,
    Spectral,
    TentLayer,
} from "./model.js";
export {
    atmosphereTopRadiusKm,
    luminanceScale,
    spectrumToRgb,
    DEFAULT_ATMOSPHERE_MODEL,
    DEFAULT_TEXTURE_CONFIG,
    MAX_OBSERVER_HEIGHT_M,
    MIN_OBSERVER_HEIGHT_M,
    TEXTURE_CONFIGS,
} from "./model.js";

// The air's haze from what a measurement gives, named airs, and how far one sees through a model's air.
export type { Aerosols, AerosolType } from "./aerosols.js";
export { AEROSOL_TYPES, aerosolLayer, visualRangeKm } from "./aerosols.js";

// The four wavelengths the light is computed at.
export { DEFAULT_WAVELENGTHS } from "./spectral.js";

// The frame's camera and lights, the same in every himmelszelt package: the types, the packers of `HzCamera` and
// `HzLights` in `wgsl.hz`, and the camera helpers.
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

// helldunkel's types the `display` group takes; its functions come from helldunkel itself.
export type { DisplayFormat, DisplayOptions, ToneCurve, WhiteBalance } from "@himmelszelt/helldunkel";

// Packing the model into the DkAtmosphere uniform block the shaders take.
export { ATMOSPHERE_UNIFORM_SIZE, atmosphereUniformData } from "./uniforms.js";

// The aureole and the veil around the Sun, and the constants of a pipeline that composes `wgsl.common`.
export type { Aureole } from "./quality.js";
export { DEFAULT_AUREOLE, LENS_VEIL, shaderConstants } from "./quality.js";

// What a device needs: the features and limits to request it with, and what one lacks.
export type { DeviceRequirements, RequirementOptions } from "./requirements.js";
export { dunstkreisRequirements, unmetRequirements } from "./requirements.js";

// Precomputing the tables and rendering the sky with them.
export type { PrecomputeOptions } from "./luts.js";
export { precomputeAtmosphere } from "./luts.js";
export type { SkyPassOptions } from "./sky.js";
export { createSkyPass } from "./sky.js";

// Pass and LUT interfaces. This package records into passes the caller owns; it creates no device, canvas,
// context or render pass of its own.
export type {
    AerialPerspectiveEncodeOptions,
    AerialPerspectivePass,
    AerialPerspectivePassOptions,
    AerialPerspectiveScene,
    AerialPerspectiveVolume,
    AerialPerspectiveVolumeOptions,
    AtmosphereLUTs,
    SkyCubePass,
    SkyCubePassOptions,
    SkyEncodeOptions,
    SkyParams,
    SkyPass,
    SkyPassDebug,
} from "./pass.js";

// Atmospheric refraction, traced through the model's air like the view rays: where the sun shows, on the CPU.
export {
    airRefractivity,
    airTransmittance,
    apparentDirection,
    apparentHorizon,
    lightThroughAir,
    refractionAngle,
} from "./refraction.js";
// The share of the Sun's disc the Moon leaves uncovered in a solar eclipse.
export { discUncovered } from "./eclipse.js";

// What the air does to light from beyond it, a star's, the Moon's, a satellite's: one table per observer height of the
// bend, the transmittance, the airmass and the turbulence over the apparent altitude, looked up here and by `wgsl.air`.
export type { Air, AirTable } from "./air.js";
export {
    AIR_CHANNEL_DISPERSION,
    AIR_TABLE_FORMAT,
    AIR_TABLE_ROWS,
    AIR_TABLE_WIDTH,
    airAt,
    airLift,
    airShows,
    airTable,
    airTableFrom,
    createAirTexture,
    liftedDirection,
    unbentDirection,
    writeAirTexture,
} from "./air.js";

// The air's turbulence: how it moves an image and makes a point flicker, for `wgsl.seeing` and the shimmer pass.
export type { PathTurbulence, Seeing, Turbulence } from "./seeing.js";
export {
    SEEING_UNIFORM_SIZE,
    scintillation,
    scintillationIndex,
    seeingUniformData,
    turbulenceThrough,
} from "./seeing.js";
export type {
    ShimmerEncodeOptions,
    ShimmerParams,
    ShimmerParts,
    ShimmerPass,
    ShimmerPassOptions,
} from "./shimmer.js";
export {
    createShimmerPass,
    shimmerExtent,
    shimmerReach,
    shimmerShows,
} from "./shimmer.js";

// The ground's grid, for orientation in a view one flies through, drawn over the sky's ground: the sky grid's twin.
export type {
    GroundGridEncodeOptions,
    GroundGridFlown,
    GroundGridParams,
    GroundGridPass,
    GroundGridPassOptions,
} from "./groundgrid.js";
export { createGroundGridPass, GROUND_GRID_STRENGTH, groundGridOffsets } from "./groundgrid.js";

// Reading a LUT back to the CPU, for inspecting or exporting one.
export type { TexturePixels } from "./readback.js";
export { readTexture } from "./readback.js";
