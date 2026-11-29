import { applyWhiteBalance, NO_WHITE_BALANCE, type WhiteBalance } from "./white.js";

type Rgb = [number, number, number];

/**
 * A model of the eye at night, by its authors: "wanat-mantiuk" (2014), the rods' measured input to the cones and the
 * measured loss of saturation, the night grayer and only a little bluer, the default as the best measured; "kirk-obrien"
 * (2011, after Cao et al. 2008) as Filament ships it, the rods' input through the opponent channels, bluer, gated here
 * to the mesopic range by the luminance; "jensen" (2000), every color blended towards one pale blue, a painter's night.
 */
export type NightVisionModel = "wanat-mantiuk" | "kirk-obrien" | "jensen";

/** A model of night vision and its dials. */
export interface NightVision {
    /** The model, "wanat-mantiuk" by default. */
    model?: NightVisionModel;
    /** How much of the model's change is applied, 0 to 1: 1 by default, all of it. */
    strength?: number;
    /**
     * The luminances in cd/m², low then high, across which the model goes from the rods' night to the cones' day: each
     * model's own by default, `NIGHT_VISION_RANGES`.
     */
    range?: readonly [number, number];
}

/** Night vision as a pass takes it: off, `false`, the default; `true` for the default model; a model by name; or one with its dials. */
export type NightVisionOption = boolean | NightVisionModel | NightVision;

/** What `hdNightVision` takes in WGSL, its `HdNightVision`: the model's id, 0 off, its strength and its range in log10. */
export interface NightVisionParams {
    model: number;
    strength: number;
    lowLog10: number;
    decades: number;
}

const IDS = { "wanat-mantiuk": 1, "kirk-obrien": 2, jensen: 3 } as const satisfies Record<NightVisionModel, number>;

/**
 * Each model's range in cd/m²: Wanat and Mantiuk's 0.1 to 10, where Cao et al. measured the rods' gains (it reaches up
 * to 100 cd/m², its display, by the loss of saturation); Kirk and O'Brien's gate, CIE 191:2010's mesopic range, 0.005 to
 * 5; Jensen et al.'s smoothstep, from 10^-2 to 10^0.6, some 4.
 */
export const NIGHT_VISION_RANGES: Readonly<Record<NightVisionModel, readonly [number, number]>> = Object.freeze({
    "wanat-mantiuk": Object.freeze([0.1, 10] as const),
    "kirk-obrien": Object.freeze([0.005, 5] as const),
    jensen: Object.freeze([0.01, 10 ** 0.6] as const),
});

const OFF: NightVisionParams = Object.freeze({ model: 0, strength: 0, lowLog10: -1, decades: 2 });

/** A night vision option resolved for WGSL's `HdNightVision`, checked: an unknown model, a strength outside 0 to 1 or a range not rising throws. */
export function nightVisionParams(option: NightVisionOption = false): NightVisionParams {
    if (option === false) return OFF;
    const vision: NightVision = option === true ? {} : typeof option === "string" ? { model: option } : option;
    const { model = "wanat-mantiuk", strength = 1 } = vision;
    const id = IDS[model];
    if (id === undefined) throw new Error(`helldunkel: night vision model "${model}"; ${Object.keys(IDS).join(", ")}`);
    if (!(strength >= 0 && strength <= 1)) throw new Error(`helldunkel: night vision strength ${strength}; 0 to 1`);
    const [low, high] = vision.range ?? NIGHT_VISION_RANGES[model];
    if (!(low > 0 && high > low))
        throw new Error(`helldunkel: night vision range ${low} to ${high} cd/m²; rising, above 0`);
    const lowLog10 = Math.log10(low);
    return { model: id, strength, lowLog10, decades: Math.log10(high) - lowLog10 };
}

const TO_XYZ = [
    [0.4124, 0.3576, 0.1805],
    [0.2126, 0.7152, 0.0722],
    [0.0193, 0.1192, 0.9505],
];
const TO_SRGB = [
    [3.2406, -1.5372, -0.4986],
    [-0.9689, 1.8758, 0.0415],
    [0.0557, -0.204, 1.057],
];
// Rec. 709 to the L, M, S cones' and the rods' responses, Filament's, and the cones' inverse: as `wgsl.vision`.
const L: Rgb = [7.696847, 18.424824, 2.068096];
const M: Rgb = [2.431137, 18.697937, 3.012463];
const S: Rgb = [0.289117, 1.401833, 13.792292];
const R: Rgb = [0.466386, 15.564362, 10.059963];
const LMS_TO_RGB = [
    [0.1883838, -0.1865695, 0.01250249],
    [-0.02425494, 0.07839353, -0.01348551],
    [-0.001483698, -0.00405692, 0.07361284],
];
const times = (m: number[][], v: readonly number[]) =>
    m.map((row) => row.reduce((sum, c, j) => sum + c * (v[j] ?? 0), 0)) as Rgb;
const dot = (a: Readonly<Rgb>, b: Readonly<Rgb>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const luminanceOf = (c: Readonly<Rgb>) => dot(c, [0.2126, 0.7152, 0.0722]);
const positive = (c: readonly number[]) => c.map((v) => Math.max(v, 0)) as Rgb;
const rangeShare = (y: number, p: NightVisionParams) =>
    Math.min(Math.max((Math.log10(Math.max(y, 1e-30)) - p.lowLog10) / p.decades, 0), 1);

function wanatMantiuk(light: Rgb, cones: Rgb, p: NightVisionParams): Rgb {
    const y = luminanceOf(light);
    if (y <= 0) return cones;
    const t = 10 ** (((Math.log10(y) - p.lowLog10) / p.decades) * 2 - 1);
    if (t >= 100) return cones;
    const mix = (a: number[], b: number[], f: number) => a.map((v, i) => v + ((b[i] ?? 0) - v) * f);
    const k =
        t >= 10
            ? [0, 0]
            : t >= 0.62
              ? mix([0.0173, 0.0101], [0, 0], (t - 0.62) / 9.38)
              : t >= 0.1
                ? mix([0.173, 0.357], [0.0173, 0.0101], (t - 0.1) / 0.52)
                : [0.173, 0.357];
    const [k1 = 0, k2 = 0] = k.map((v) => v * p.strength);
    const r = dot(light, R);
    const shifted = positive(
        times(LMS_TO_RGB, [dot(cones, L) + k1 * r, dot(cones, M) + k1 * r, dot(cones, S) + k2 * r]),
    );
    const ys = luminanceOf(shifted);
    if (ys <= 0) return shifted;
    const e = 1 + (t / (t + 0.108) / (100 / 100.108) - 1) * p.strength;
    return shifted.map((c) => ys * Math.max(c / ys, 1e-8) ** e) as Rgb;
}

function kirkOBrien(light: Rgb, cones: Rgb, exposure: number, p: NightVisionParams): Rgb {
    const x = rangeShare(luminanceOf(light), p);
    const strength = p.strength * (1 - x * x * (3 - 2 * x));
    if (strength <= 0) return cones;
    const scale = Math.max(exposure, 1e-30) * 380;
    const q: Rgb = [dot(cones, L) * scale, dot(cones, M) * scale, dot(cones, S) * scale];
    const r = dot(light, R) * scale;
    const gained = (q: number, k: number, m: number) =>
        (k * r) / m / Math.sqrt(1 + Math.max(0, (0.33 / m) * (q + k * r)));
    const [u0, u1, u2] = [gained(q[0], 0.2, 0.63721), gained(q[1], 0.2, 0.39242), gained(q[2], 0.3, 1.6064)];
    const d0 = 4.5 * strength * (-(0.6 + 0.139) * u0 + (1 + 0.6 * 0.139) * u1);
    const d1 = 4.5 * strength * (0.6189 * 0.6 * u0 + 0.3811 * 0.6 * u1 + u2);
    const d2 = 4.5 * strength * (0.6189 * 10 * u0 + 0.3811 * 10 * u1);
    const shifted = [q[0] + 0.5 * (d2 - d0), q[1] + 0.5 * (d2 + d0), q[2] + d1 + d2];
    return positive(times(LMS_TO_RGB, shifted).map((v) => v / scale));
}

function jensen(light: Rgb, cones: Rgb, p: NightVisionParams): Rgb {
    const [x, y, z] = times(TO_XYZ, light);
    if (x + y + z <= 0 || x <= 0) return [0, 0, 0];
    const scotopic = y * (1.33 * (1 + (y + z) / x) - 1.68);
    const t = rangeShare(y, p);
    const s = 1 - (1 - t * t * (3 - 2 * t)) * p.strength;
    const [bx, by, bz] = times(TO_XYZ, cones);
    const coneSum = bx + by + bz;
    const [px, py] = coneSum > 0 ? [bx / coneSum, by / coneSum] : [0.25, 0.25];
    const cx = 0.25 + (px - 0.25) * s;
    const cy = 0.25 + (py - 0.25) * s;
    const luminance = 0.4468 * Math.max(scotopic, 0) * (1 - s) + by * s;
    return positive(times(TO_SRGB, [(cx * luminance) / cy, luminance, ((1 - cx - cy) * luminance) / cy]));
}

/**
 * Linear sRGB in cd/m² as the eye sees it at night, by `option`'s model, the default `true` for Wanat and Mantiuk's:
 * the TypeScript twin of `hdNightVision` and, with a `balance` from `whiteBalance`, `hdNightVisionBalanced` in
 * `wgsl.vision`. The balance is the eye's adaptation to the light's color: the cones adapt, so their share is balanced;
 * the rods do not, so theirs is not. `exposure` is the camera's, 1 by default, which Kirk and O'Brien's model follows.
 * Off, the balance alone.
 */
export function nightVision(
    rgb: readonly [number, number, number],
    option: NightVisionOption = true,
    { balance = NO_WHITE_BALANCE, exposure = 1 }: { balance?: WhiteBalance; exposure?: number } = {},
): Rgb {
    const p = nightVisionParams(option);
    const light = positive(rgb);
    const cones = positive(applyWhiteBalance(light, balance));
    if (p.model === 1) return wanatMantiuk(light, cones, p);
    if (p.model === 2) return kirkOBrien(light, cones, exposure, p);
    if (p.model === 3) return jensen(light, cones, p);
    return applyWhiteBalance(rgb, balance);
}
