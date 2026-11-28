import { ev100FromLuminance, lowLightCompensation, veilingGlare } from "@himmelszelt/helldunkel";

/**
 * The exposure a view of the sky meters, analytically and with no image read back: what the camera looks at counts
 * most, as a center-weighted meter's, the sky by its own light, the Sun and the Moon by the veil they lay in the eye.
 * A pure function of plain inputs, so it can move onto the GPU as it is.
 */

type Vec3 = readonly [number, number, number];
const DEG = Math.PI / 180;

/** The level a moonless night meters at, EV100, so the Milky Way shows as it does to an eye adapted to the dark: a
 *  natural dark sky, some 2e-4 cd/m², metered and lowered by Krawczyk et al.'s key gives -6.7. */
export const NIGHT_EV100 = -6.5;
/** The meter's spread as a share of the angle from the view's center to its corner: about 40% of the weight lies within
 *  half of that angle, as a camera's center-weighted meter puts most of it on the middle. */
export const CENTER_WEIGHT = 0.5;
/** The narrowest spread the sky is read over, in radians: the sky pass' samples lie some 2° apart. */
const SKY_SPREAD = 6 * DEG;
/** The sky's mean luminance per lux of the body lighting it above the air, by that body's true altitude in degrees:
 *  dunstkreis' whole-sky geometric mean, for the Moon's sky, which its meter does not read. Measured once under Dawn. */
export const SKY_PER_LUX: readonly (readonly [number, number])[] = [
    [-18, 4.72e-11],
    [-15, 5.68e-10],
    [-12, 9.77e-9],
    [-10, 9.32e-8],
    [-8, 1.27e-6],
    [-6, 1.78e-5],
    [-4, 1.79e-4],
    [-2, 1.02e-3],
    [0, 3.15e-3],
    [2, 6.0e-3],
    [5, 9.84e-3],
    [10, 1.4e-2],
    [20, 1.81e-2],
    [30, 2.06e-2],
    [45, 3.05e-2],
    [60, 3.81e-2],
    [90, 4.46e-2],
];

/** A body for the meter: its direction, ENU, its angular diameter in degrees and its light at the eye in lux. */
export interface MeteredBody {
    direction: Vec3;
    angularDiameter: number;
    atEye: number;
}

/** The sky's light by direction: log2 of the luminance in cd/m² along each unit direction, above the horizon. */
export interface SkySamples {
    directions: Float32Array;
    log2Luminance: Float32Array;
}

export interface MeterInputs {
    /** The view's center, ENU, and the angle in radians from it to the frame's corner. */
    forward: Vec3;
    reach: number;
    /** The sky as the sky pass' meter samples it, or null until read: then its whole mean, in cd/m². */
    sky: SkySamples | null;
    skyMean: number;
    /** The light the Moon lends the sky, in cd/m²: `moonSky`. */
    moonSky: number;
    bodies: readonly MeteredBody[];
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) =>
    (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0);

/** Where a view looks, ENU, and the angle in radians from there to its frame's corner, bent as dunstkreis' projection
 *  bends a view wider than 100° by `projectionDistance`. */
export function viewCone(inverseViewProjection: Float32Array, projectionDistance: number) {
    const m = inverseViewProjection;
    const along = (x: number, y: number) =>
        [0, 1, 2].map((i) => (m[i] ?? 0) * x + (m[4 + i] ?? 0) * y + (m[8 + i] ?? 0) + (m[12 + i] ?? 0));
    const ahead = along(0, 0);
    const forward = ahead.map((c) => c / Math.hypot(...ahead)) as unknown as Vec3;
    const corner = along(1, 1);
    const ahead2 = dot(corner, forward);
    const q = Math.sqrt(Math.max(dot(corner, corner) - ahead2 * ahead2, 0)) / ahead2 / (projectionDistance + 1);
    const d = projectionDistance;
    const cos = (Math.sqrt(1 + q * q * (1 - d * d)) - q * q * d) / (1 + q * q);
    return { forward, reach: Math.acos(Math.min(Math.max(cos, -1), 1)) };
}

// The sky pass' light meter buffer, `DkMetering` in dunstkreis' frame.wgsl: the horizon's cosine at float 16, and from
// float 20 on, 4096 pairs of log2 luminance above and below the horizon on a golden spiral about the Sun's azimuth.
const METER_SAMPLES = 4096;
export const METER_FLOATS = 20 + 2 * METER_SAMPLES;

/** The sky samples from the light meter's buffer read as floats, for the Sun's direction it was metered for, ENU. */
export function skySamplesFrom(data: Float32Array, sunDirection: Vec3): SkySamples {
    const horizon = data[16] ?? 0;
    const across = Math.hypot(sunDirection[0], sunDirection[1]);
    const [sx, sy] = across > 1e-6 ? [sunDirection[0] / across, sunDirection[1] / across] : [1, 0];
    const directions = new Float32Array(METER_SAMPLES * 3);
    const log2Luminance = new Float32Array(METER_SAMPLES);
    for (let j = 0; j < METER_SAMPLES; j++) {
        const mu = 1 - ((1 - horizon) * (j + 0.5)) / METER_SAMPLES;
        const azimuth = (Math.imul(j, 1640531527) >>> 0) * ((2 * Math.PI) / 4294967296) - Math.PI;
        const [c, s, h] = [Math.cos(azimuth), Math.sin(azimuth), Math.sqrt(Math.max(1 - mu * mu, 0))];
        directions.set([h * (c * sx - s * sy), h * (c * sy + s * sx), mu], j * 3);
        log2Luminance[j] = data[20 + 2 * j] ?? -33;
    }
    return { directions, log2Luminance };
}

/** e^-x I0(x), the scaled modified Bessel function of order 0, after Abramowitz and Stegun 9.8.1 and 9.8.2. */
function besselI0Scaled(x: number): number {
    const a = Math.abs(x);
    if (a < 3.75) {
        const t = (a / 3.75) ** 2;
        const i0 =
            1 + t * (3.5156229 + t * (3.0899424 + t * (1.2067492 + t * (0.2659732 + t * (0.0360768 + t * 0.0045813)))));
        return i0 * Math.exp(-a);
    }
    const t = 3.75 / a;
    const p =
        0.39894228 +
        t *
            (0.01328592 +
                t *
                    (0.00225319 +
                        t *
                            (-0.00157565 +
                                t *
                                    (0.00916281 +
                                        t * (-0.02057706 + t * (0.02635537 + t * (-0.01647633 + t * 0.00392377)))))));
    return p / Math.sqrt(a);
}

/**
 * The veil a body lays in the eye, CIE's glare equation per lux, averaged under the meter's weight, a von Mises-Fisher
 * lobe e^(κ(cos α - 1)) around the view's center: in cd/m² per lux at the eye, for the body `apart` radians from the
 * center. Over the angle θ from the body, the azimuth about it summed in closed form by I0; the disc itself veils nothing.
 */
export function meanVeil(apart: number, kappa: number, angularDiameter: number): number {
    const inner = Math.max(angularDiameter / 2, 0.1) * DEG;
    const spread = 1 / Math.sqrt(kappa);
    const marks = [inner, apart - 6 * spread, apart + 6 * spread, Math.PI]
        .map((t) => Math.min(Math.max(t, inner), Math.PI))
        .sort((a, b) => a - b);
    const [cd, sd] = [Math.cos(apart), Math.sin(apart)];
    let sum = 0;
    for (let s = 0; s < 3; s++) {
        const [from, to] = [Math.log(marks[s] as number), Math.log(marks[s + 1] as number)];
        if (to - from < 1e-9) continue;
        // Simpson's rule over log θ, where the glare's steep fall near the body spreads evenly.
        const steps = 48;
        const h = (to - from) / steps;
        for (let i = 0; i <= steps; i++) {
            const theta = Math.exp(from + i * h);
            const x = kappa * Math.sin(theta) * sd;
            const weight = Math.exp(kappa * (Math.cos(theta) * cd - 1) + x) * besselI0Scaled(x);
            const f = veilingGlare(theta / DEG) * weight * 2 * Math.PI * Math.sin(theta) * theta;
            sum += (i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2) * f * (h / 3);
        }
    }
    return (sum * kappa) / (2 * Math.PI * (1 - Math.exp(-2 * kappa)));
}

/** The sky's light the Moon lends it, in cd/m²: `moonIlluminance` lux above the air at a true altitude in degrees. */
export function moonSky(moonIlluminance: number, altitude: number): number {
    const table = SKY_PER_LUX;
    if (altitude <= (table[0]?.[0] ?? 0)) return 0;
    for (let i = 1; i < table.length; i++) {
        const [a1, v1] = table[i] as readonly [number, number];
        if (altitude <= a1 || i === table.length - 1) {
            const [a0, v0] = table[i - 1] as readonly [number, number];
            const t = Math.min(Math.max((altitude - a0) / (a1 - a0), 0), 1);
            // Between the entries in the logarithm, where the sky's light changes evenly with the altitude.
            return v0 > 0 && v1 > 0 ? moonIlluminance * v0 * (v1 / v0) ** t : moonIlluminance * (v0 + (v1 - v0) * t);
        }
    }
    return 0;
}

/** The luminance the view meters, in cd/m²: the sky's geometric mean under the weight, the Moon's sky, and the veils. */
export function meteredLuminance({ forward, reach, sky, skyMean, moonSky: lent, bodies }: MeterInputs): number {
    const spread = Math.max(CENTER_WEIGHT * reach, 1e-3);
    const kappa = 1 / (spread * spread);
    let light = skyMean;
    if (sky) {
        const k = 1 / Math.max(spread, SKY_SPREAD) ** 2;
        let [sum, weights] = [0, 0];
        const { directions, log2Luminance } = sky;
        for (let i = 0; i < log2Luminance.length; i++) {
            const w = Math.exp(k * (dot(forward, directions.subarray(i * 3, i * 3 + 3)) - 1));
            sum += w * (log2Luminance[i] as number);
            weights += w;
        }
        light = weights > 0 ? 2 ** (sum / weights) : skyMean;
    }
    let veil = 0;
    for (const body of bodies) {
        if (body.atEye <= 0) continue;
        const apart = Math.acos(Math.min(Math.max(dot(forward, body.direction), -1), 1));
        veil += body.atEye * meanVeil(apart, kappa, body.angularDiameter);
    }
    return light + lent + veil;
}

/** The EV100 the view is exposed at: the metered luminance lowered as the eye finds a dim scene, never darker than a
 *  moonless night's `NIGHT_EV100`. */
export function meteredEV100(inputs: MeterInputs): number {
    const luminance = meteredLuminance(inputs);
    return Math.min(Math.max(ev100FromLuminance(luminance) - lowLightCompensation(luminance), NIGHT_EV100), 20);
}
