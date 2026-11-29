import type { Lights, WhiteBalance } from "@himmelszelt/dunstkreis";
import { ev100FromLuminance } from "@himmelszelt/helldunkel";

/**
 * A ramp of the exposure over the day, the site's own policy over dunstkreis' meter: compensations and tints by the
 * Sun's altitude, which a figure adds to the sky pass' `exposureCompensation` and lays over its white balance.
 */

/** Linear sRGB gains, red, green and blue. */
export type Tint = readonly [number, number, number];

/**
 * A point of the automatic exposure's ramp over the day: an exposure compensation in EV, +1 twice as bright, at a sun
 * altitude in degrees above the observer's horizon, which sinks below the horizontal as the observer rises. A pair tells the rising sun (east of the meridian, before noon) from the setting one.
 */
export interface AutoExposureKey {
    sunAltitude: number;
    compensation: number | { rising: number; setting: number };
    /**
     * A color grade at this altitude: gains over linear sRGB, scaled to keep the luminance, so the compensation alone
     * sets the brightness. Neutral, [1, 1, 1], where a key has none. Applied with the white balance, after it.
     */
    tint?: Tint | { rising: Tint; setting: Tint };
}

/** Monotone cubic through [x, y] points (Fritsch & Carlson 1980): smooth, never overshooting one, flat at both ends. */
function monotoneCubic(points: readonly (readonly [number, number])[], x: number): number {
    const n = points.length;
    const first = points[0];
    const last = points[n - 1];
    if (!first || !last) return 0;
    if (x <= first[0]) return first[1];
    if (x >= last[0]) return last[1];
    const at = (i: number) => points[i] as readonly [number, number];
    const slope = (i: number) => (at(i + 1)[1] - at(i)[1]) / (at(i + 1)[0] - at(i)[0]);
    const tangent = (i: number) => {
        if (i === 0 || i === n - 1) return 0;
        const [s0, s1] = [slope(i - 1), slope(i)];
        return s0 * s1 > 0 ? (2 * s0 * s1) / (s0 + s1) : 0;
    };
    const i = points.findIndex(([px]) => px > x) - 1;
    const [[x0, y0], [x1, y1]] = [at(i), at(i + 1)];
    const h = x1 - x0;
    const t = (x - x0) / h;
    const [t2, t3] = [t * t, t * t * t];
    return (
        (2 * t3 - 3 * t2 + 1) * y0 +
        (t3 - 2 * t2 + t) * h * tangent(i) +
        (-2 * t3 + 3 * t2) * y1 +
        (t3 - t2) * h * tangent(i + 1)
    );
}

/**
 * The compensation the keys give for a sun direction (ENU, x east) and the observer's horizon dip in degrees, 0 on the
 * ground: a smooth curve through the keys, held beyond the first and the last, 0 without keys. Morning and evening blend
 * across the meridian, within 30° of azimuth on either side, so noon and midnight do not jump.
 */
export function autoExposureCompensation(
    keys: readonly AutoExposureKey[],
    sunDirection: readonly [number, number, number],
    horizonDip = 0,
): number {
    return ramp(keys, sunDirection, horizonDip, ({ compensation: c }, phase) => (typeof c === "number" ? c : c[phase]));
}

// Rec. 709's luminance of linear sRGB.
const LUMINANCE = [0.2126, 0.7152, 0.0722] as const;

/**
 * The tint the keys give for a sun direction and horizon dip, as `autoExposureCompensation` reads them: gains over
 * linear sRGB at unit luminance, joined channel by channel on a log scale. [1, 1, 1] where no key has a tint.
 */
export function autoExposureTint(
    keys: readonly AutoExposureKey[],
    sunDirection: readonly [number, number, number],
    horizonDip = 0,
): [number, number, number] {
    if (!keys.some(({ tint }) => tint)) return [1, 1, 1];
    // Each key's tint scaled to unit luminance, as log2 gains.
    const log2Gains = (tint: Tint | undefined) => {
        if (!tint) return [0, 0, 0];
        const luminance = tint.reduce((sum, g, i) => sum + g * (LUMINANCE[i] as number), 0);
        return tint.map((g) => Math.log2(Math.max(g / luminance, 1e-6)));
    };
    const gains = [0, 1, 2].map(
        (i) =>
            2 **
            ramp(keys, sunDirection, horizonDip, ({ tint }, phase) => {
                const t = tint && "rising" in tint ? tint[phase] : (tint as Tint | undefined);
                return log2Gains(t)[i] as number;
            }),
    );
    const luminance = gains.reduce((sum, g, i) => sum + g * (LUMINANCE[i] as number), 0);
    return gains.map((g) => g / luminance) as [number, number, number];
}

/** A value of the keys over the day, smooth in the sun's altitude, the rising and setting curves blended across the
 *  meridian within 30° of azimuth on either side, so noon and midnight do not jump. */
function ramp(
    keys: readonly AutoExposureKey[],
    sunDirection: readonly [number, number, number],
    horizonDip: number,
    value: (key: AutoExposureKey, phase: "rising" | "setting") => number,
): number {
    const [x, y, z] = sunDirection;
    const horizontal = Math.hypot(x, y);
    const altitude = (Math.atan2(z, horizontal) * 180) / Math.PI + horizonDip;
    const sorted = [...keys].sort((a, b) => a.sunAltitude - b.sunAltitude);
    const curve = (phase: "rising" | "setting") =>
        monotoneCubic(
            sorted.map((key) => [key.sunAltitude, value(key, phase)]),
            altitude,
        );
    const e = Math.min(Math.max((horizontal > 0 ? x / horizontal : 0) / 0.5 + 0.5, 0), 1);
    const rising = e * e * (3 - 2 * e);
    return rising * curve("rising") + (1 - rising) * curve("setting");
}

/** What the keys give for a Sun seen from `heightM` over a planet of `radiusKm`: stops to add, and a tint. */
export function rampAt(
    keys: readonly AutoExposureKey[],
    sunDirection: readonly [number, number, number],
    heightM: number,
    radiusKm = 6360,
) {
    const dip = (Math.acos(radiusKm / (radiusKm + Math.max(heightM, 1) / 1000)) * 180) / Math.PI;
    return {
        compensation: autoExposureCompensation(keys, sunDirection, dip),
        tint: autoExposureTint(keys, sunDirection, dip),
    };
}

/** A white balance with a tint laid over it: the matrix' rows scaled, red, green and blue. */
export function tinted(balance: WhiteBalance, [r, g, b]: Tint): WhiteBalance {
    const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = balance;
    return [m0 * r, m1 * g, m2 * b, m3 * r, m4 * g, m5 * b, m6 * r, m7 * g, m8 * b];
}

/** The EV100 the whole sky's mean exposes with, as a figure lit by the sky takes it: `compensation` stops brighter,
 *  held within `range`, which keeps the night dark. */
export function wholeSkyEV100(lights: Lights, compensation = 0, [min, max]: readonly [number, number] = [4, 20]) {
    return Math.min(Math.max(ev100FromLuminance(lights.meteredLuminance) - compensation, min), max);
}
