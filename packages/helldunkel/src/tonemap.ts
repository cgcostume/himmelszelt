/**
 * A tone curve for a display: "neutral", Khronos PBR Neutral, which keeps colors as they are up to 0.76 and compresses
 * only above; "agx", Sobotka's, whose bright colors fade towards white as film does, flatter and grayer by day; or
 * "aces", Narkowicz's fit of the ACES filmic curve, saturated, shifting bright hues towards yellow; or "clip", none at
 * all, the exposed light cut off at 1, where it saturates, to see what the curves make of it.
 *
 * Every curve returns sRGB-encoded values, AgX by the construction of its fit, so a renderer writes them to a plain
 * `*unorm` or float target: a `*-srgb` one would encode them twice. Neutral and clip compress into an HDR display's
 * headroom too; AgX and ACES are SDR only and ignore it.
 */
export type ToneCurve = "neutral" | "agx" | "aces" | "clip";

const IDS = { neutral: 1, agx: 2, aces: 3, clip: 4 } as const satisfies Record<ToneCurve, number>;

/** Each curve's id in WGSL, for `hdToneMap(exposed, curve, headroom)` and its `HD_TONE_*` constants in `wgsl.tonemap`. */
export const TONE_CURVE_IDS = Object.freeze(IDS);
