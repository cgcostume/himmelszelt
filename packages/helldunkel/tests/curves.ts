/** The tone curves on the CPU, from their references, to check `wgsl.tonemap` against: sRGB-encoded results. */
import { MIDDLE_GRAY_GAIN } from "../src/tonemap.js";

type Rgb = [number, number, number];
export const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
export const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export function clip([r, g, b]: Rgb, headroom = 1): Rgb {
    return [r, g, b].map((c) => encode(clamp(c * MIDDLE_GRAY_GAIN, 0, headroom))) as Rgb;
}

/** Khronos PBR Neutral, its offset taken by the brightest channel and applied as a scale, towards `headroom`. */
export function neutral(rgb: Rgb, headroom = 1): Rgb {
    let color = rgb.map((c) => Math.max(c * MIDDLE_GRAY_GAIN, 0));
    const x = Math.max(...color);
    if (x > 0) color = color.map((c) => c * (1 - (x < 0.08 ? x - 6.25 * x * x : 0.04) / x));
    const peak = Math.max(...color);
    if (peak < 0.76) return color.map((c) => encode(clamp(c, 0, headroom))) as Rgb;
    const d = headroom - 0.76;
    const newPeak = headroom - (d * d) / (peak + d - 0.76);
    const g = 1 - 1 / (0.15 * (peak - newPeak) + 1);
    return color.map((c) => encode(clamp(c * (newPeak / peak) * (1 - g) + newPeak * g, 0, headroom))) as Rgb;
}

/** Filmic, Narkowicz's fit, its input times 0.6 for ACES' own middle gray, as he gives it. */
export function filmic(rgb: Rgb): Rgb {
    return rgb.map((c) => {
        const x = Math.max(c * MIDDLE_GRAY_GAIN * 0.6, 0);
        return encode(clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1));
    }) as Rgb;
}

const INSET = [
    [0.842479062253094, 0.0784335999999992, 0.0792237451477643],
    [0.0423282422610123, 0.878468636469772, 0.0791661274605434],
    [0.0423756549057051, 0.0784336, 0.879142973793104],
];
const OUTSET = [
    [1.19687900512017, -0.0980208811401368, -0.0990297440797205],
    [-0.0528968517574562, 1.15190312990417, -0.0989611768448433],
    [-0.0529716355144438, -0.0980434501171241, 1.15107367264116],
];
const times = (m: number[][], v: number[]) => m.map((row) => row.reduce((s, c, j) => s + c * (v[j] ?? 0), 0));

/** Wrensch's minimal AgX, without its decoding power: display-encoded. */
export function agx(rgb: Rgb): Rgb {
    const [minEv, maxEv] = [-12.47393, 4.026069];
    const lifted = times(
        INSET,
        rgb.map((c) => c * MIDDLE_GRAY_GAIN),
    );
    const curve = lifted.map((v) => {
        const x = (clamp(Math.log2(Math.max(v, 1e-10)), minEv, maxEv) - minEv) / (maxEv - minEv);
        return (
            15.5 * x ** 6 - 40.14 * x ** 5 + 31.96 * x ** 4 - 6.868 * x ** 3 + 0.4298 * x ** 2 + 0.1191 * x - 0.00232
        );
    });
    return times(OUTSET, curve).map((c) => clamp(c, 0, 1)) as Rgb;
}

/** Khronos PBR Neutral as its reference code has it (`PBR_Neutral/pbrNeutral.glsl`): linear, offset by the darkest. */
export function khronosNeutral(rgb: Rgb): Rgb {
    const startCompression = 0.8 - 0.04;
    const x = Math.min(...rgb);
    const offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
    const color = rgb.map((c) => c - offset);
    const peak = Math.max(...color);
    if (peak < startCompression) return color as Rgb;
    const d = 1 - startCompression;
    const newPeak = 1 - (d * d) / (peak + d - startCompression);
    const g = 1 - 1 / (0.15 * (peak - newPeak) + 1);
    return color.map((c) => c * (newPeak / peak) * (1 - g) + newPeak * g) as Rgb;
}
