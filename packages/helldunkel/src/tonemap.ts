/**
 * A tone curve for a display: "neutral", after Khronos PBR Neutral, which keeps colors as they are up to 0.76 and
 * compresses only above, its offset in the blacks a scale by the brightest channel and with an HDR variant, both
 * helldunkel's own; "agx", Sobotka's, whose bright colors fade towards white as film does, flatter and grayer by day;
 * "filmic", as Filament names it, Narkowicz's fit of ACES 1.0's SDR output, not ACES 1.3 or 2.0: saturated, shifting
 * bright hues towards yellow; or "clip", none at all, cut off at SDR white, to see what the curves make of the light.
 *
 * One middle gray for all four: each multiplies the exposed light, where 1 saturates the sensor and a metered average
 * lands at 1 / 9.6, by 1.728 first, so the scene's middle gray enters at 0.18 as each curve's reference expects it
 * (Filmic then by Narkowicz's 0.6, as his fit of pre-exposed light asks). Middle gray shows at 0.14 of SDR white
 * through Neutral and Filmic, 0.18 through clip and 0.21 through AgX, linear.
 *
 * Every curve is the curve and the sRGB encoding in one function: its values are encoded, AgX by the construction of
 * its fit, whose reference decodes with a power of 2.2, so about sRGB. A renderer writes them to a plain `*unorm` or
 * float target; a `*-srgb` one, or a canvas view of such a format, would encode them twice. Neutral and clip compress
 * into an HDR display's headroom too; AgX and Filmic are SDR only and ignore it.
 */
export type ToneCurve = "neutral" | "agx" | "filmic" | "clip";

const IDS = { neutral: 1, agx: 2, filmic: 3, clip: 4 } as const satisfies Record<ToneCurve, number>;

/** Each curve's id in WGSL, for `hdToneMap(exposed, curve, headroom)` and its `HD_TONE_*` constants in `wgsl.tonemap`. */
export const TONE_CURVE_IDS = Object.freeze(IDS);

/** The gain every tone curve multiplies the exposed light by first, `HD_MIDDLE_GRAY_GAIN`: 0.18 times 9.6. */
export const MIDDLE_GRAY_GAIN = 1.728;
