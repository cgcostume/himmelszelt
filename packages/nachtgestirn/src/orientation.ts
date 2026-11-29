/**
 * Where the Moon's face is turned, as a matrix, and the light that reaches it: the astronomy stays with the caller
 * (`@himmelszelt/sternzeit` on the himmelszelt site), which hands over angles and directions.
 */

import type { Rgb, Vec3 } from "../../../reisszeug/hz.js";
import { DISC_LAW_ANGLES, DISC_LAW_STOPS } from "./disclaw.js";

export type { Rgb, Vec3 };

const DEG = Math.PI / 180;
const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const normalize = (a: Vec3): Vec3 => {
    const length = Math.hypot(a[0], a[1], a[2]);
    return [a[0] / length, a[1] / length, a[2] / length];
};

/** What turns the Moon's face: the libration, the position angle of its axis and the parallactic angle, in degrees. */
export interface MoonOrientationInput {
    /** Unit direction towards the Moon in the observer's ENU frame (x east, y north, z up). */
    direction: Vec3;
    /** The libration in longitude, positive showing more of the eastern limb, and in latitude, positive more of the
     *  north, in degrees: `moon.librations` of `@himmelszelt/sternzeit`. */
    libration: { longitude: number; latitude: number };
    /** Position angle of the Moon's axis of rotation, from the north point of the disc through east, in degrees:
     *  `moon.positionAngleOfAxis`. */
    positionAngleOfAxis: number;
    /** The parallactic angle at the Moon, in degrees, which turns the sky's north to the observer's up:
     *  `moon.parallacticAngle`. */
    parallacticAngle: number;
}

/**
 * The frame the Moon is seen in from its direction: right across the view, up towards the zenith, and towards the
 * viewer, in the observer's ENU frame. Straight overhead, where the zenith gives no up, north is up.
 */
export function viewFrame(direction: Vec3): { right: Vec3; up: Vec3; toward: Vec3 } {
    const reference: Vec3 = Math.abs(direction[2]) > 0.999999 ? [0, 1, 0] : [0, 0, 1];
    // (v x z) x v: the zenith with the line of sight taken out of it.
    const up = normalize(cross(cross(direction, reference), direction));
    const right = cross(direction, up);
    return { right, up, toward: [-direction[0], -direction[1], -direction[2]] };
}

/**
 * The rotation from the observer's ENU frame into the Moon's own, selenographic frame (x towards 0° longitude, y
 * towards 90° east, z towards the north pole), as the Moon pass takes it: nine numbers, column major. A point of the
 * disc with the surface normal `n` is at `orientation * n` on the Moon. With the zenith up, the Moon's north pole stands
 * at the position angle of the axis minus the parallactic angle, counterclockwise from up; the disc's center shows the
 * libration's longitude and latitude.
 */
export function moonOrientation({
    direction,
    libration,
    positionAngleOfAxis,
    parallacticAngle,
}: MoonOrientationInput): Float32Array {
    const { right, up, toward } = viewFrame(direction);
    const tilt = (positionAngleOfAxis - parallacticAngle) * DEG;
    const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
    // The disc's frame with the Moon's north up: east across the disc, north up, and towards the viewer.
    const east: Vec3 = [c * right[0] + s * up[0], c * right[1] + s * up[1], c * right[2] + s * up[2]];
    const north: Vec3 = [-s * right[0] + c * up[0], -s * right[1] + c * up[1], -s * right[2] + c * up[2]];
    // Those three in the Moon's own frame, for the point facing the viewer at the libration's longitude and latitude.
    const l = libration.longitude * DEG;
    const b = libration.latitude * DEG;
    const eastBody: Vec3 = [-Math.sin(l), Math.cos(l), 0];
    const northBody: Vec3 = [-Math.sin(b) * Math.cos(l), -Math.sin(b) * Math.sin(l), Math.cos(b)];
    const towardBody: Vec3 = [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
    // Column k of the matrix: where the ENU axis k goes, eastBody * east_k + northBody * north_k + towardBody * toward_k.
    const matrix = new Float32Array(9);
    for (let k = 0; k < 3; k++) {
        for (let row = 0; row < 3; row++) {
            const e = (v: Vec3) => v[row] ?? 0;
            const a = (v: Vec3) => v[k] ?? 0;
            matrix[k * 3 + row] = e(eastBody) * a(east) + e(northBody) * a(north) + e(towardBody) * a(toward);
        }
    }
    return matrix;
}

/** `orientation` applied to a direction: where on the Moon a surface normal points, in its own frame. */
export function toSelenographic(orientation: Float32Array, n: Vec3): Vec3 {
    const m = (row: number, col: number) => orientation[col * 3 + row] ?? 0;
    return [
        m(0, 0) * n[0] + m(0, 1) * n[1] + m(0, 2) * n[2],
        m(1, 0) * n[0] + m(1, 1) * n[1] + m(1, 2) * n[2],
        m(2, 0) * n[0] + m(2, 1) * n[1] + m(2, 2) * n[2],
    ];
}

/** Selenographic longitude, east positive, and latitude of a point on the Moon's unit sphere, in degrees. */
export function selenographic(body: Vec3): { longitude: number; latitude: number } {
    return {
        longitude: Math.atan2(body[1], body[0]) / DEG,
        latitude: Math.asin(Math.max(-1, Math.min(1, body[2]))) / DEG,
    };
}

/** The Sun's illuminance above the atmosphere, in lux, as `@himmelszelt/dunstkreis` has it: the luminance of its light,
 *  one number, which the meter functions take. A pass takes light per channel, `sunlight()`. */
export const SUN_ILLUMINANCE = 128_000;

/** The Sun's color above the atmosphere, in linear sRGB at unit luminance: a little warmer than D65, about 6,000 K, as
 *  `@himmelszelt/dunstkreis` lights its sky and `@himmelszelt/helldunkel` has it as `SUN_WHITE`. */
export const SUN_COLOR: Rgb = [1.091, 0.9771, 0.9589];

/** Sunlight above the atmosphere per channel of linear sRGB, in lux: `illuminance` in `SUN_COLOR`, `SUN_ILLUMINANCE`
 *  by default. What the Moon pass' `sunIlluminance` is by default. */
export function sunlight(illuminance = SUN_ILLUMINANCE): Rgb {
    return [SUN_COLOR[0] * illuminance, SUN_COLOR[1] * illuminance, SUN_COLOR[2] * illuminance];
}

/**
 * The Moon's geometric albedo, 0.158: its whole disc at a phase angle of 0°, the opposition surge included, over a flat
 * white disc of its size lit and seen straight on, as Kieffer and Stone's measured Moon gives it carried on to 0°
 * (0.156) and the V(1,0) of -0.08 in NASA's fact sheet (0.161). The sheet's own 0.12 is the albedo without the surge.
 * The maps are scaled to it as their mean normal albedo, under which the pass' law shows the disc 0.99 of it at 0°.
 */
export const MOON_GEOMETRIC_ALBEDO = 0.158;
/** The Moon's mean radius in km, after NASA's fact sheet. */
export const MOON_RADIUS_KM = 1737.4;

/**
 * Earth's geometric albedo in visible light, 0.4 to 0.7 µm, by which `earthshineIlluminance` lights the Moon's night
 * side: its whole disc at full phase over a flat white disc of its size. 0.242, Robinson's fit to 531 measurements
 * from the ground and four spacecraft (Planetary Science Journal 7, 12, 2026), which DSCOVR alone, near full phase,
 * puts at 0.23. NASA's fact sheet gives 0.434, the V band value of Mallama, Krobusek and Pavlov (Icarus 282, 2017):
 * EPOXI's view of Earth from 57.7° of phase on, carried to full phase along a model whose azimuth was flipped by 180°,
 * forward and backward scattering swapped, so the full Earth came out too bright; Mallama and Hilton (Astronomy and
 * Computing 25, 2018) call Earth's magnitude uncertain themselves.
 */
export const EARTH_GEOMETRIC_ALBEDO = 0.242;
/** Earth's mean radius in km, after NASA's fact sheet. */
export const EARTH_RADIUS_KM = 6371;

/** Earthlight's color over sunlight's, in linear sRGB at unit luminance: the earthlit night side of the Moon measures
 *  0.15 magnitudes bluer in B-V than the sunlit day side (Thejll et al. 2014), as a power law in wavelength through
 *  the channels. */
export const EARTH_COLOR: Rgb = [0.943, 1.005, 1.115];

/**
 * Earthshine: Earth's illuminance at the Moon per channel of linear sRGB, in lux, from the Moon's phase angle in
 * degrees, `moon.phaseAngle` of `@himmelszelt/sternzeit`, and its distance in km. The Moon sees Earth at the phase
 * angle 180° less its own, a full Earth at new moon. Earth as a Lambert sphere of `EARTH_GEOMETRIC_ALBEDO`, lit by
 * `sunIlluminance`, `sunlight()` by default, and tinted by `EARTH_COLOR`: a full Earth lights the Moon with some 8.5
 * lux, two thirds of a ten thousandth of the Sun, and about twenty times a full Moon lights Earth. What the Moon pass'
 * `earthshine: "auto"` computes.
 */
export function earthshineIlluminance(
    moonPhaseAngle: number,
    distanceKm: number,
    sunIlluminance: Rgb = sunlight(),
): Rgb {
    const a = (180 - Math.min(Math.max(Math.abs(moonPhaseAngle), 0), 180)) * DEG;
    const phase = (Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI;
    const share = EARTH_GEOMETRIC_ALBEDO * phase * (EARTH_RADIUS_KM / distanceKm) ** 2;
    return [
        share * sunIlluminance[0] * EARTH_COLOR[0],
        share * sunIlluminance[1] * EARTH_COLOR[1],
        share * sunIlluminance[2] * EARTH_COLOR[2],
    ];
}

/**
 * How much of its full brightness the Moon keeps at a phase angle, in degrees: Allen's lunar phase law (Cox 2000), 1
 * at 0°, a tenth at first and last quarter, a hundredth with a few days to new moon. The measured Moon to hold a law
 * against; the meter functions follow `discPhaseLaw`, the law the pass draws by, which stays within a fifth of a stop
 * of this one from 5° to 160°.
 */
export function phaseLaw(phaseAngle: number): number {
    const a = Math.abs(phaseAngle);
    return 10 ** (-0.4 * (0.026 * a + 4e-9 * a ** 4));
}

/**
 * The light of the Moon's whole disc at a phase angle in degrees as the pass draws it, over that of a flat disc of its
 * albedo lit and seen straight on: the pass' law, Hapke's of 2012 with the thin crescent's gain, summed over a sphere of
 * even albedo, read from a table between its entries by a cubic in stops, within 0.02 stops of the sum itself to 177°.
 * 0.99 at 0°, 0.64 at 7°, 0.073 at the quarters, 0 at 180°. Not 1 at 0°, unlike `phaseLaw`: the limb is a little
 * darker than the middle. The Moon as mapped strays from it by up to a fifth of a stop, brighter waxing than waning.
 * `meanLuminance`, `moonEV100` and `moonIlluminance` follow it, so a sky lit by the Moon and its disc agree.
 */
export function discPhaseLaw(phaseAngle: number): number {
    const a = Math.abs(phaseAngle);
    if (a >= 180) return 0;
    const [x, y] = [DISC_LAW_ANGLES, DISC_LAW_STOPS];
    const last = x.length - 1;
    let i = 1;
    while (i < last && (x[i] as number) < a) i++;
    // The slope at an entry: its neighbours' two slopes, each weighted by the other's span.
    const rise = (k: number) => ((y[k + 1] as number) - (y[k] as number)) / ((x[k + 1] as number) - (x[k] as number));
    const span = (k: number) => (x[k + 1] as number) - (x[k] as number);
    const slope = (k: number) =>
        k === 0 || k === last
            ? rise(Math.min(k, last - 1))
            : (rise(k) * span(k - 1) + rise(k - 1) * span(k)) / (span(k - 1) + span(k));
    const width = span(i - 1);
    const t = (a - (x[i - 1] as number)) / width;
    const stops =
        t > 1
            ? (y[last] as number) + slope(last) * (a - (x[last] as number))
            : (2 * t ** 3 - 3 * t * t + 1) * (y[i - 1] as number) +
              (t ** 3 - 2 * t * t + t) * width * slope(i - 1) +
              (3 * t * t - 2 * t ** 3) * (y[i] as number) +
              (t ** 3 - t * t) * width * slope(i);
    return 2 ** stops;
}

/**
 * The luminance of the Moon's disc averaged over all of it, in cd/m², at a phase angle in degrees, as the pass draws
 * it: its geometric albedo's share of the Sun's illuminance in lux like a flat Lambert disc, some 6,400 cd/m² for
 * 128,000 lux at 0°, and 4,100 at 7°, as near as a full Moon comes without an eclipse, dimmed by `discPhaseLaw` and by
 * `transmittance`, what the air lets through, 0 to 1. For exposing a picture of the Moon by.
 */
export function meanLuminance(
    phaseAngle: number,
    sunIlluminance = SUN_ILLUMINANCE,
    transmittance = 1,
    geometricAlbedo = MOON_GEOMETRIC_ALBEDO,
): number {
    return ((geometricAlbedo * sunIlluminance) / Math.PI) * discPhaseLaw(phaseAngle) * transmittance;
}

/** The EV100 a light meter exposes `luminance` in cd/m² as mid gray with: log2 of luminance times 8. helldunkel's
 *  `ev100FromLuminance`, copied for the meter below. */
export function ev100FromLuminance(luminance: number): number {
    return Math.log2(Math.max(luminance, 1e-6) * 8);
}

/**
 * The EV100 that exposes the Moon's lit part `stopsOverMidGray` stops brighter than mid gray, 1 by default, as a
 * photographer's "looney 11" does, f/11 at a shutter of one over the film's speed, EV100 13.6: its mean luminance at a
 * phase angle in degrees spread over the illuminated fraction only, 0 to 1, times `transmittance`, what the air lets
 * through, 1 by default. Some 14 for a full Moon above the air.
 */
export function moonEV100(
    phaseAngle: number,
    illuminatedFraction: number,
    transmittance = 1,
    stopsOverMidGray = 1,
): number {
    const lit = meanLuminance(phaseAngle, SUN_ILLUMINANCE, transmittance) / Math.max(illuminatedFraction, 0.01);
    return ev100FromLuminance(lit) - stopsOverMidGray;
}

/**
 * The Moon's illuminance above Earth's air, in lux, at a phase angle in degrees and a distance in km, 384,400 by
 * default, under a Sun of `sunIlluminance` lux: its mean luminance times the solid angle of its disc, the light of the
 * disc the pass draws. Some 0.26 lux for a full Moon 7° from opposition, a five hundred thousandth of the Sun, and
 * 0.41 at 0°. One number, as `@himmelszelt/dunstkreis`' `moonIlluminance` takes it to light a sky by moonlight.
 */
export function moonIlluminance(phaseAngle: number, distanceKm = 384_400, sunIlluminance = SUN_ILLUMINANCE): number {
    const sin = Math.min(MOON_RADIUS_KM / distanceKm, 1);
    return meanLuminance(phaseAngle, sunIlluminance) * 2 * Math.PI * (1 - Math.sqrt(1 - sin * sin));
}

/**
 * How far the air bends rays down over the band of apparent altitudes the Moon's disc lies in, for the pass'
 * `refraction`: the air without `@himmelszelt/dunstkreis`' air table. Made by `refractionTable`. Angles in degrees.
 */
export interface RefractionTable {
    /** The apparent altitude of the first entry, and the spacing of the entries. */
    from: number;
    step: number;
    /** The bend at each of the 32 entries: what the true altitude lies below the apparent one. Below the horizon,
     *  where the rays end on the ground, the first one above it. */
    bends: Float64Array;
    /** The apparent altitude below which the rays end on the ground, found to a hundredth of an arc second: the pass
     *  hides the Moon there. -90 where the whole band reaches space. */
    horizon: number;
    /** What the air lets through at each entry, per channel of linear sRGB, three numbers an entry: the lower limb near
     *  the horizon is dimmer and redder than the upper. Filled below the horizon as the bends are. Without, the air
     *  dims nothing. */
    transmittances?: Float64Array;
}

/** The entries of a `RefractionTable`, `NG_REFRACTION_SAMPLES` in params.wgsl. */
export const REFRACTION_SAMPLES = 32;

/**
 * The refraction over the band of apparent altitudes the Moon's disc shows in, for the pass' `refraction`, where the
 * air does not come as dunstkreis' air table: from `bend`, how far the air bends a ray seen at an apparent altitude in
 * degrees down, in degrees, null for one that ends on the ground, Bennett's formula say. Built around `trueDirection`,
 * the Moon's, unit ENU, which the pass takes as `direction`, for a disc of `angularDiameter` degrees, over where its
 * limbs show, found by bisection: all its entries lie on the disc, however hard the air squeezes it, from the ground to
 * orbit. The disc stays whole and smooth as it sinks, even with its center below the horizon. With `transmittance`,
 * what the air lets through along a ray seen at an apparent altitude in degrees, per channel, null on the ground, the
 * table holds that over the band too, and the pass dims each ray by its own. Make it anew when the Moon has moved.
 */
export function refractionTable(
    trueDirection: Vec3,
    angularDiameter: number,
    bend: (apparentAltitude: number) => number | null,
    transmittance?: (apparentAltitude: number) => Rgb | null,
): RefractionTable {
    const [x, y, z] = trueDirection;
    const altitude = Math.atan2(z, Math.hypot(x, y)) / DEG;
    const r = angularDiameter / 2;
    // The apparent altitude a ray leaving at `trueAltitude` is seen at, or the horizon's where it is hidden.
    const shown = (trueAltitude: number) => {
        let [low, high] = [trueAltitude, trueAltitude + 5];
        for (let i = 0; i < 40; i++) {
            const middle = (low + high) / 2;
            const b = bend(middle);
            if (b === null || middle - b < trueAltitude) low = middle;
            else high = middle;
        }
        return high;
    };
    const [lower, upper] = [shown(altitude - 1.05 * r), shown(altitude + 1.05 * r)];
    const span = Math.max(upper - lower, 0.02);
    const from = lower - 0.1 * span;
    const step = (1.2 * span) / (REFRACTION_SAMPLES - 1);
    const values = Array.from({ length: REFRACTION_SAMPLES }, (_, i) => bend(from + i * step));
    const first = values.findIndex((value) => value !== null);
    if (first < 0) return { from, step, bends: new Float64Array(REFRACTION_SAMPLES), horizon: from + 32 * step };
    // The horizon between the last ray on the ground and the first one out, by bisection: interpolated towards a ray
    // that has no bend, the disc would be cut off a step above it.
    let horizon = -90;
    if (first > 0) {
        let [low, high] = [from + (first - 1) * step, from + first * step];
        for (let i = 0; i < 30; i++) {
            const middle = (low + high) / 2;
            if (bend(middle) === null) low = middle;
            else high = middle;
        }
        horizon = high;
    }
    const bends = new Float64Array(values.map((value, i) => (i < first ? (values[first] ?? 0) : (value ?? 0))));
    if (!transmittance) return { from, step, bends, horizon };
    const transmittances = new Float64Array(REFRACTION_SAMPLES * 3);
    let last: Rgb = [0, 0, 0];
    for (let i = REFRACTION_SAMPLES - 1; i >= 0; i--) {
        last = (i >= first && transmittance(from + i * step)) || last;
        transmittances.set(last, i * 3);
    }
    return { from, step, bends, horizon, transmittances };
}

/** The bend a table gives at an apparent altitude, both in degrees, between its entries. */
export function tableBend(table: RefractionTable, apparentAltitude: number): number {
    const x = Math.min(Math.max((apparentAltitude - table.from) / table.step, 0), REFRACTION_SAMPLES - 1);
    const i = Math.min(Math.floor(x), REFRACTION_SAMPLES - 2);
    return (table.bends[i] ?? 0) + ((table.bends[i + 1] ?? 0) - (table.bends[i] ?? 0)) * (x - i);
}

/**
 * Not on the public entry, where dunstkreis' `liftedDirection(table, direction)` is the one name.
 * Where a true direction shows, lifted by `bend` as `refractionTable` takes it: for aiming a camera at the Moon or
 * measuring the air along its line of sight. Solved by bisection on the apparent altitude, since the true one only
 * grows with it. Below the lowest ray that still reaches space it runs on down at the same rate, so a sinking Moon's
 * center moves smoothly behind the horizon instead of dropping back to its true place.
 */
export function liftedDirection(trueDirection: Vec3, bend: (apparentAltitude: number) => number | null): Vec3 {
    const [x, y, z] = trueDirection;
    const horizontal = Math.hypot(x, y);
    if (horizontal < 1e-9) return trueDirection;
    const altitude = Math.atan2(z, horizontal) / DEG;
    const lowered = (a: number) => {
        const b = bend(a);
        return b === null ? Number.NEGATIVE_INFINITY : a - b;
    };
    let [low, high] = [altitude, Math.min(altitude + 3, 90)];
    // Far below the horizon no ray in reach gets out: widen the search until one does, or the body would show 3° up.
    while (lowered(high) === Number.NEGATIVE_INFINITY && high < 90) [low, high] = [high, Math.min(high + 3, 90)];
    for (let i = 0; i < 40; i++) {
        const middle = (low + high) / 2;
        if (lowered(middle) < altitude) low = middle;
        else high = middle;
    }
    // Hidden: the lowest ray that reaches space, `high`, lowered less than the body is.
    const shown = high - Math.max(lowered(high) - altitude, 0);
    const a = shown * DEG;
    return [(x / horizontal) * Math.cos(a), (y / horizontal) * Math.cos(a), Math.sin(a)];
}

/**
 * The width of a color map that gives the disc about one texel per pixel at its center, for a disc `discPixels` across:
 * π times that. A smaller map loads faster and looks the same while the Moon is small in the view.
 */
export function mapWidthFor(discPixels: number): number {
    return Math.PI * discPixels;
}

/** The z, in the observer's ENU frame, of the horizon as seen from `heightM` over a planet of `radiusKm`: rays below it
 *  hit the ground. -1 for none. */
export function horizonZ(heightM: number, radiusKm = EARTH_RADIUS_KM): number {
    const r = radiusKm / (radiusKm + heightM / 1000);
    return -Math.sqrt(Math.max(1 - r * r, 0));
}

export { cross as cross3, dot as dot3, normalize as normalize3 };
