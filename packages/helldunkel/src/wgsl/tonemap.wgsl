// Tone curves for a display: exposed luminance, scene-linear Rec. 709 where 1 saturates, to sRGB-encoded values in
// [0, 1] for an 8-bit target. Binding-free, so a renderer that tone maps its whole frame can use the same.
//
// On an HDR display, a float canvas with extended tone mapping shows values above 1 brighter than SDR white, up to the
// display's headroom. The curves taking a headroom compress into [0, headroom] instead, encoded by the sRGB curve
// continued beyond 1, which is how the canvas reads them. AgX and Filmic are SDR only.
//
// Every curve returns encoded values, the curve and the sRGB encoding in one function, so write them to a plain
// `*unorm` or float target: a `*-srgb` one encodes them again. A renderer that must write one decodes first.

// One middle gray for every curve. Exposed by EV100, a light meter's reading lands at 1 / 9.6 of saturation: its
// calibration K = 12.5 over ISO 100 times Lagarde and de Rousiers' 1.2. Each curve's reference expects the scene's middle
// gray at 0.18 instead, so every curve multiplies by this gain, 0.18 * 9.6, first. Clip then shows middle gray at 18 %,
// 118 of 255: helldunkel's choice, 0.3 stops above where ISO 12232's standard output sensitivity and a K = 12.5 meter
// would put it.
const HD_MIDDLE_GRAY_GAIN: f32 = 1.728;

fn hdEncodeSrgb(linear: vec3f) -> vec3f {
    return hdEncodeSrgbExtended(linear, 1.0);
}

// The sRGB curve continued beyond 1, for a float target: extended sRGB, cut off at `headroom` times SDR white.
fn hdEncodeSrgbExtended(linear: vec3f, headroom: f32) -> vec3f {
    let x = clamp(linear, vec3f(0.0), vec3f(headroom));
    return select(1.055 * pow(x, vec3f(1.0 / 2.4)) - 0.055, x * 12.92, x <= vec3f(0.0031308));
}

// No curve: middle gray at 0.18, as every curve has it, and cut off at SDR white, 1 / 1.728 of saturation, 0.79 stops
// below it. What the curves start from.
fn hdToneMapClip(exposed: vec3f) -> vec3f {
    return hdEncodeSrgb(exposed * HD_MIDDLE_GRAY_GAIN);
}

// The same, cut off at the display's headroom.
fn hdToneMapClipHdr(exposed: vec3f, headroom: f32) -> vec3f {
    return hdEncodeSrgbExtended(exposed * HD_MIDDLE_GRAY_GAIN, headroom);
}

// After Khronos PBR Neutral (2024): linear up to 0.76 apart from a small offset in the blacks, so colors stay as they
// are, then compressed towards white and desaturated only as much as that takes. Hues never shift. Two departures from
// Khronos: the offset is applied as a scale by the brightest channel, see `hdToneMapNeutralHdr`, and the HDR variant is
// helldunkel's own, where Khronos specifies SDR only. Grays show exactly as through Khronos' reference code.
fn hdToneMapNeutral(exposed: vec3f) -> vec3f {
    return hdToneMapNeutralHdr(exposed, 1.0);
}

// Neutral towards `headroom` times SDR white instead of 1: the same hyperbola, starting at the same 0.76 with a slope
// of 1, its asymptote moved up to the headroom. Everything below 0.76 shows as it does in SDR.
fn hdToneMapNeutralHdr(exposed: vec3f, headroom: f32) -> vec3f {
    let startCompression = 0.8 - 0.04;
    let desaturation = 0.15;
    var color = max(exposed * HD_MIDDLE_GRAY_GAIN, vec3f(0.0));
    // Khronos' offset in the blacks, x - 6.25 x² below 0.08 and 0.04 above, taken by the brightest channel and applied
    // as a scale rather than subtracted by the darkest: the same for grays, but hues stay, and more light never darkens
    // a channel. Subtracted, light added to two channels raises the darkest and dims the third: a star's red halo cut a
    // dark ring into a dim blue sky.
    let x = max(color.r, max(color.g, color.b));
    if (x > 0.0) {
        color = color * (1.0 - select(0.04, x - 6.25 * x * x, x < 0.08) / x);
    }
    let peak = max(color.r, max(color.g, color.b));
    if (peak < startCompression) {
        return hdEncodeSrgbExtended(color, headroom);
    }
    let d = headroom - startCompression;
    let newPeak = headroom - d * d / (peak + d - startCompression);
    color = color * (newPeak / peak);
    let g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
    return hdEncodeSrgbExtended(mix(color, vec3f(newPeak), g), headroom);
}

// Filmic, as Filament names it: Narkowicz's fit (2016, ACES Filmic Tone Mapping Curve) of ACES 1.0's SDR output, per
// channel, not ACES 1.3 or 2.0. A toe, a straight middle and a shoulder rolling off towards white. Saturated, and it
// shifts bright hues towards yellow and white. SDR only. His fit is of pre-exposed light, "for the original ACES curve
// just multiply input by 0.6": so it is, after the middle gray gain, and middle gray shows at 0.14 as ACES' own 0.18
// does through the fit.
fn hdToneMapFilmic(exposed: vec3f) -> vec3f {
    let x = max(exposed * (HD_MIDDLE_GRAY_GAIN * 0.6), vec3f(0.0));
    return hdEncodeSrgb(x * (2.51 * x + 0.03) / (x * (2.43 * x + 0.59) + 0.14));
}

// Sobotka's AgX, in Wrensch's fit (Minimal AgX Implementation): into a slightly desaturated working space, a sigmoid
// over 16.5 stops in log2, and back. Bright colors fade towards white as film does, so the sun's glow and a sunset's
// brightest band turn white rather than clipping to a flat hue. Display-encoded by the fit; SDR only.
fn hdToneMapAgx(exposed: vec3f) -> vec3f {
    let inset = mat3x3f(
        0.842479062253094, 0.0423282422610123, 0.0423756549057051,
        0.0784335999999992, 0.878468636469772, 0.0784336,
        0.0792237451477643, 0.0791661274605434, 0.879142973793104,
    );
    let outset = mat3x3f(
        1.19687900512017, -0.0528968517574562, -0.0529716355144438,
        -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
        -0.0990297440797205, -0.0989611768448433, 1.15107367264116,
    );
    let minEv = -12.47393;
    let maxEv = 4.026069;
    let lifted = inset * (exposed * HD_MIDDLE_GRAY_GAIN);
    let x = (clamp(log2(max(lifted, vec3f(1e-10))), vec3f(minEv), vec3f(maxEv)) - minEv) / (maxEv - minEv);
    let x2 = x * x;
    let x4 = x2 * x2;
    let curve = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
    return clamp(outset * curve, vec3f(0.0), vec3f(1.0));
}

// The tone curves by id, for `hdToneMap`, as `TONE_CURVE_IDS` numbers them in TypeScript.
const HD_TONE_NEUTRAL: u32 = 1u;
const HD_TONE_AGX: u32 = 2u;
const HD_TONE_FILMIC: u32 = 3u;
const HD_TONE_CLIP: u32 = 4u;

// A tone curve by its id, into `headroom` times SDR white, 1 for SDR; any other id takes neutral. AgX and Filmic have
// no HDR variant: they ignore the headroom and stay within 1.
fn hdToneMap(exposed: vec3f, curve: u32, headroom: f32) -> vec3f {
    switch curve {
        case HD_TONE_AGX: { return hdToneMapAgx(exposed); }
        case HD_TONE_FILMIC: { return hdToneMapFilmic(exposed); }
        case HD_TONE_CLIP: { return hdToneMapClipHdr(exposed, headroom); }
        default: { return hdToneMapNeutralHdr(exposed, headroom); }
    }
}

// A step of noise, added before a color is quantized to `levels` steps per channel, 255 for 8 bits: it trades a smooth
// gradient's bands for grain too fine to see. Blue noise by Ulichney's void-and-cluster method (1993), from `noise`,
// the texture `blueNoiseTexture` makes, tiled; remapped to a triangular distribution, whose error does not depend on
// the signal, but at black and white, see `hdDitherBy`. For encoded values, the last thing before writing. What the
// passes dither by.
fn hdDitherBlue(color: vec3f, pixel: vec2u, levels: f32, noise: texture_2d<f32>) -> vec3f {
    return hdDitherBy(color, hdBlueNoise(noise, pixel, 0u), levels);
}

// The blue noise at a pixel, in (0, 1): the texel's rank, 0 to 255 in an r8unorm texture, at the middle of its step.
// Another `frame` moves every value along by the golden ratio, for a pass that renders a new image each frame and lets
// the grain average out over time; 0 for a still image.
fn hdBlueNoise(noise: texture_2d<f32>, pixel: vec2u, frame: u32) -> f32 {
    let rank = textureLoad(noise, vec2i(pixel % textureDimensions(noise)), 0).r * 255.0;
    return fract((rank + 0.5) / 256.0 + 0.618034 * f32(frame % 4096u));
}

// The same by Jimenez's interleaved gradient noise (2014, Next Generation Post Processing in Call of Duty: Advanced
// Warfare), from the pixel alone: no texture, and cheaper, but its diagonal order shows in dark, flat areas.
fn hdDither(color: vec3f, pixel: vec2u, levels: f32) -> vec3f {
    return hdDitherBy(color, fract(52.9829189 * fract(dot(vec2f(pixel), vec2f(0.06711056, 0.00583715)))), levels);
}

// Bayer's ordered dither (1973, An optimum method for two-level rendition of continuous-tone pictures): a threshold per
// pixel, 8x8 tiled, in [0, 1). No noise, a pattern: each pixel's rank, its bits taken in turn from x xor y and from y.
// Cheap, and stable, and the cross hatch shows. Added as it is, a step wide: color + (hdBayer(pixel) - 0.5) / levels.
fn hdBayer(pixel: vec2u) -> f32 {
    let a = pixel.x ^ pixel.y;
    var rank = 0u;
    for (var i = 0u; i < 3u; i = i + 1u) {
        rank = rank | (((a >> i) & 1u) << (5u - 2u * i)) | (((pixel.y >> i) & 1u) << (4u - 2u * i));
    }
    return (f32(rank) + 0.5) / 64.0;
}

// The same with noise of your own, in [0, 1). Within half a step of black or of white, where the clamp would cut the
// triangle's tail and lift black by an eighth of a step on average, it fades to uniform noise a step wide, as Gjoel
// (Banding in Games, 2016) does: black stays black, and the mean stays within 0.03 steps of the signal there.
fn hdDitherBy(color: vec3f, uniform: f32, levels: f32) -> vec3f {
    let noise = uniform * 2.0 - 1.0;
    let triangular = sign(noise) * (1.0 - sqrt(1.0 - abs(noise)));
    let code = color * levels;
    let inside = clamp(2.0 * min(code, vec3f(levels) - code), vec3f(0.0), vec3f(1.0));
    return color + mix(vec3f(uniform - 0.5), vec3f(triangular), inside) / levels;
}
