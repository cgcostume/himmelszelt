// The public surface as `dist` builds it, one name to a line, so that every pass of the freeze shows its diff here:
// the values each entry exports at run time, and the types its declarations export besides.
// biome-ignore format: one name to a line
export const SURFACE = {
    ".": {
        values: [
            "AIR_SHADE",
            "CLOUDSCAPE_TYPES",
            "CLOUD_TYPES",
            "DEFAULT_CLOUD_PARAMS",
            "DEFAULT_CORONA",
            "DEFAULT_DEEP_LAYER",
            "DEFAULT_HIGH_SHEET",
            "DEFAULT_LAYERED_PARAMS",
            "DEFAULT_LAYERED_SKY",
            "DEFAULT_LOW_LAYER",
            "DEFAULT_MIDDLE_LAYER",
            "DEFAULT_RAINBOW",
            "LAYERED_QUALITY",
            "WEATHER",
            "cloudQuality",
            "createCloudPass",
            "createLayeredCloudPass",
            "layeredSky",
            "mixLayeredSky",
            "mixWeather",
            "rainbowTable",
        ],
        types: [
            "AerialPerspective",
            "AirShadeOptions",
            "CloudLayer",
            "CloudParams",
            "CloudPass",
            "CloudPassOptions",
            "CloudQuality",
            "CloudscapeType",
            "CloudscapeTypeName",
            "Corona",
            "DeepLayer",
            "EncodeOptions",
            "GridOptions",
            "HighSheet",
            "LayeredCloudParams",
            "LayeredCloudPass",
            "LayeredCloudPassOptions",
            "LayeredEncodeOptions",
            "LayeredParams",
            "LayeredQuality",
            "LayeredSky",
            "LayeredUpdateOptions",
            "QualityLevel",
            "Rainbow",
            "RainbowTable",
            "ResolvedQuality",
            "Sky",
            "SkyDials",
            "SunlightAtmosphere",
            "Weather",
            "WeatherName",
        ],
    },
    "./wgsl": {
        values: [
            "corona",
            "hz",
            "noise",
            "phase",
            "rainbow",
        ],
        types: [],
    },
};

/** The names an `export type { ... }` of a declaration file lists, sorted. */
export function typesOf(declarations: string): string[] {
    return [...declarations.matchAll(/^export type \{([^}]*)\}/gm)]
        .flatMap((m) => (m[1] ?? "").split(","))
        .map((name) => name.trim())
        .filter(Boolean)
        .sort();
}
