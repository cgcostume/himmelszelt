// Terms used here are explained in the himmelszelt site's glossary (site/src/data/glossary.json).
import nutationTable from "./data/nutation.json" with { type: "json" };
import { arcsecondsToDegrees, DEG_TO_RAD, flatTable, polynomial, RAD_TO_DEG } from "./math.js";
import * as moon from "./moon.js";
import * as sun from "./sun.js";
import { type JulianEphemerisDay, julianCenturies } from "./time.js";

/** Mean radius of the Earth, in kilometers. https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html */
export const MEAN_RADIUS_KM = 6371.0;

/** Eccentricity of Earth's orbit around the Sun, dimensionless (0 for a circle), per Meeus 25.4. */
export function orbitEccentricity(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    return polynomial(T, 0.016708634, -0.000042037, -0.0000001267);
}

/** Constant regardless of `jde` in this approximation, but with `orbitEccentricity`'s signature, so switching the
 *  import is the only change a caller makes. https://nssdc.gsfc.nasa.gov/planetary/factsheet/earthfact.html */
export function orbitEccentricityApprox(_jde: JulianEphemerisDay): number {
    return 0.01671022;
}

/** The 63 periodic terms of the IAU 1980 nutation (Meeus table 22.A), nine numbers each: the multiples of D, M, M', F
 *  and Ω in the argument, then the coefficients of sin (Δψ) and cos (Δε), in 0.0001", each with its T term. */
const NUTATION_TERMS = /* @__PURE__ */ flatTable(nutationTable);

// The last result: a position asks for both Δψ and Δε at the same instant, and the series is the costly part.
let nutationAt = Number.NaN;
let nutationCached = { longitude: 0, obliquity: 0 };

/** Nutation in longitude (Δψ) and in obliquity (Δε), in degrees, summed over {@link NUTATION_TERMS} with the
 *  arguments of Meeus ch. 22, which differ slightly from the Moon's own mean elements of ch. 47. */
function nutation(jde: JulianEphemerisDay): { longitude: number; obliquity: number } {
    if (jde === nutationAt) return nutationCached;
    const T = julianCenturies(jde);
    const D = polynomial(T, 297.85036, 445267.11148, -0.0019142, 1 / 189474) * DEG_TO_RAD;
    const M = polynomial(T, 357.52772, 35999.05034, -0.0001603, -1 / 300000) * DEG_TO_RAD;
    const Mm = polynomial(T, 134.96298, 477198.867398, 0.0086972, 1 / 56250) * DEG_TO_RAD;
    const F = polynomial(T, 93.27191, 483202.017538, -0.0036825, 1 / 327270) * DEG_TO_RAD;
    const O = polynomial(T, 125.04452, -1934.136261, 0.0020708, 1 / 450000) * DEG_TO_RAD;

    const n = (i: number) => NUTATION_TERMS[i] as number;
    let psi = 0;
    let eps = 0;
    for (let i = 0; i < NUTATION_TERMS.length; i += 9) {
        const argument = n(i) * D + n(i + 1) * M + n(i + 2) * Mm + n(i + 3) * F + n(i + 4) * O;
        psi += (n(i + 5) + n(i + 6) * T) * Math.sin(argument);
        eps += (n(i + 7) + n(i + 8) * T) * Math.cos(argument);
    }

    nutationAt = jde;
    nutationCached = { longitude: arcsecondsToDegrees(psi * 0.0001), obliquity: arcsecondsToDegrees(eps * 0.0001) };
    return nutationCached;
}

/** Nutation in longitude (Δψ), in degrees, per Meeus table 22.A: within ±0.0053 (19.0") from 1900 to 2100, its
 *  largest term 17.2". */
export function longitudeNutation(jde: JulianEphemerisDay): number {
    return nutation(jde).longitude;
}

/** Approximate nutation in longitude (Δψ), in degrees, from its four largest terms, per Meeus ch. 22: within 0.5".
 *  L and L' are the Sun's and the Moon's mean longitudes. */
export function longitudeNutationApprox(jde: JulianEphemerisDay): number {
    const L = sun.meanLongitudeApprox(jde) * DEG_TO_RAD;
    const Lm = moon.meanLongitudeApprox(jde) * DEG_TO_RAD;
    const O = moon.meanAscendingNodeLongitudeApprox(jde) * DEG_TO_RAD;

    return arcsecondsToDegrees(
        -17.2 * Math.sin(O) - 1.32 * Math.sin(2 * L) - 0.23 * Math.sin(2 * Lm) + 0.21 * Math.sin(2 * O),
    );
}

/** Nutation in obliquity (Δε), in degrees, per Meeus table 22.A: within ±0.0028 (9.96") from 1900 to 2100, its
 *  largest term 9.2". */
export function obliquityNutation(jde: JulianEphemerisDay): number {
    return nutation(jde).obliquity;
}

/** Approximate nutation in obliquity (Δε), in degrees, from the same four terms: within 0.1". */
export function obliquityNutationApprox(jde: JulianEphemerisDay): number {
    const L = sun.meanLongitudeApprox(jde) * DEG_TO_RAD;
    const Lm = moon.meanLongitudeApprox(jde) * DEG_TO_RAD;
    const O = moon.meanAscendingNodeLongitudeApprox(jde) * DEG_TO_RAD;

    return arcsecondsToDegrees(
        9.2 * Math.cos(O) + 0.57 * Math.cos(2 * L) + 0.1 * Math.cos(2 * Lm) - 0.09 * Math.cos(2 * O),
    );
}

/** True obliquity of the ecliptic (ε = ε0 + Δε), in degrees, about 23.44 today: the mean one plus the nutation in
 *  obliquity, per Meeus ch. 22. */
export function trueObliquity(jde: JulianEphemerisDay): number {
    return meanObliquity(jde) + obliquityNutation(jde);
}

/** Approximation of {@link trueObliquity}, from the approximate chain. */
export function trueObliquityApprox(jde: JulianEphemerisDay): number {
    return meanObliquityApprox(jde) + obliquityNutationApprox(jde);
}

/** Mean obliquity of the ecliptic (ε0), the inclination of Earth's axis of rotation, in degrees, about 23.44 today, per
 *  Meeus 22.3 from Laskar 1986. Valid for `|U| < 1`, i.e. within 10,000 years of J2000. */
export function meanObliquity(jde: JulianEphemerisDay): number {
    const U = julianCenturies(jde) * 0.01;

    const e0 = polynomial(U, 0, -4680.93, -1.55, 1999.25, -51.38, -249.67, -39.05, 7.12, 27.87, 5.79, 2.45);

    return arcsecondsToDegrees(23 * 3600 + 26 * 60 + 21.448) + arcsecondsToDegrees(e0);
}

/** Approximation of {@link meanObliquity} per Jensen et al. 2001. */
export function meanObliquityApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    return (0.409093 - 0.000227 * T) * RAD_TO_DEG;
}

// The U.S. Standard Atmosphere 1976 up to 86 km, isothermal above: each layer's base in geopotential meters and its
// temperature gradient in kelvins per meter, from 288.15 K at sea level.
// biome-ignore format: one layer to a column
const LAYER_BASE_M = [0, 11_000, 20_000, 32_000, 47_000, 51_000, 71_000, 84_852];
// biome-ignore format: one layer to a column
const LAYER_LAPSE_K_PER_M = [-0.0065, 0, 0.001, 0.0028, 0, -0.0028, -0.002, 0];
/** g₀ M₀ / R*, in kelvins per meter: 9.80665 · 0.0289644 / 8.31432. */
const HYDROSTATIC_K_PER_M = (9.80665 * 0.0289644) / 8.31432;
/** The radius the standard atmosphere turns geometric heights into geopotential ones with, in meters. */
const GEOPOTENTIAL_RADIUS_M = 6_356_766;
/** The lowest height the standard atmosphere is defined at, in meters: the air there stands for any height below. */
const LOWEST_AIR_M = -5000;

/**
 * Air density at a given height above sea level, relative to sea level's, in the U.S. Standard Atmosphere 1976: 0.338
 * at 10 km, 0.015 at 30 km, 5.7e-6 at 86 km; below sea level its first layer runs on, 1.043 at -430 m, down to -5 km,
 * where it is defined to (1.60), and holds there below. The scale refraction takes with height, as the refractive index
 * less one goes with the density.
 */
export function airDensityRatio(heightM: number): number {
    const h = Math.max(heightM, LOWEST_AIR_M);
    const H = (GEOPOTENTIAL_RADIUS_M * h) / (GEOPOTENTIAL_RADIUS_M + h);
    let [T, p] = [288.15, 1];
    for (let i = 0; i < LAYER_BASE_M.length; i++) {
        const base = LAYER_BASE_M[i] as number;
        const lapse = LAYER_LAPSE_K_PER_M[i] as number;
        const dh = Math.min(H, LAYER_BASE_M[i + 1] ?? Number.POSITIVE_INFINITY) - base;
        if (lapse === 0) p *= Math.exp((-HYDROSTATIC_K_PER_M * dh) / T);
        else p *= ((T + lapse * dh) / T) ** (-HYDROSTATIC_K_PER_M / lapse);
        T += lapse * dh;
        if (H <= (LAYER_BASE_M[i + 1] ?? Number.POSITIVE_INFINITY)) break;
    }
    return (p * 288.15) / T;
}

/** Conditions at the observer, an `Observer` among them. The air's default to the ones both refraction fits of Meeus
 *  assume at sea level, 10 °C and 1010 hPa; with height, the standard atmosphere carries them up. */
export interface RefractionConditions {
    /** Height above sea level, in meters, as `Observer` carries it (not to be confused with `altitude`, a sky angle).
     *  Below sea level the air follows the standard atmosphere down to -5 km, held there below, and the dip is 0. */
    heightM?: number;
    /** The air's temperature at sea level, in degrees Celsius; the observer's own at sea level. */
    temperatureC?: number;
    /** The air's pressure at sea level, in hectopascals; the observer's own at sea level. */
    pressureHPa?: number;
}

/** Meeus' `P/1010 · 283/(273+T)` scaling (ch. 16) shared by both fits, as a plain multiplier that is 1 by default. */
function refractionConditionFactor({ temperatureC = 10, pressureHPa = 1010 }: RefractionConditions): number {
    return (pressureHPa / 1010) * (283 / (273 + temperatureC));
}

/** Refractivity n - 1 of air around 550 nm at Meeus' 10 °C and 1010 hPa: Edlén's 2.778e-4 at 15 °C and 1013.25 hPa,
 *  scaled by the density. */
const SEA_LEVEL_REFRACTIVITY = (2.778e-4 * (1010 / 1013.25) * 288.15) / 283.15;

/** The radius of the sphere the horizon is a tangent to, in meters, as {@link horizonDip} takes it. */
const EARTH_RADIUS_M = MEAN_RADIUS_KM * 1000;

/** n r at a height, for Bouguer's invariant n r cos(a), constant along a ray in layered air. */
function refractiveRadius(heightM: number, refractivity: number): number {
    return (1 + refractivity * airDensityRatio(heightM)) * (EARTH_RADIUS_M + heightM);
}

/** Bennett's fit (Meeus 16.3) at an apparent altitude of 0 and above, in degrees, at Meeus' standard conditions. */
function bennett(apparentAltitude: number): number {
    const h = Math.max(apparentAltitude, 0);
    // The constant zeroes R at the zenith rather than leaving the fit's ~-0.0014' there.
    return (1 / Math.tan((h + 7.31 / (h + 4.4)) * DEG_TO_RAD) + 0.0013515216737563) / 60;
}

/** The height of a ray's lowest point, in meters, by Bouguer's invariant, `invariant` being n r cos(a) at the observer. */
function lowestPoint(invariant: number, heightM: number, refractivity: number): number {
    let x = heightM;
    for (let i = 0; i < 40; i++) {
        const next = invariant / (1 + refractivity * airDensityRatio(x)) - EARTH_RADIUS_M;
        if (Math.abs(next - x) < 1e-3) return Math.max(next, 0);
        x = Math.max(next, 0);
    }
    return x;
}

/**
 * Dip of the visible horizon, in degrees: how far below the astronomical horizontal it is seen from `heightM` above sea
 * level, refraction included, from Bouguer's invariant for air in spherical layers, cos(dip) = n₀ R / (n(h) (R + h)),
 * with the standard atmosphere's density: 0.29° from 100 m, 3.0° from 10 km, 19.9° from 408 km. Terrestrial refraction
 * lifts it above the geometric {@link horizonDip} by about a tenth near the ground, by 0.2 % from orbit. 0 below sea
 * level, where the horizon is the terrain's, which the library does not know.
 */
export function refractedHorizonDip(conditions: RefractionConditions = {}): number {
    const h = Math.max(conditions.heightM ?? 0, 0);
    const refractivity = SEA_LEVEL_REFRACTIVITY * refractionConditionFactor(conditions);
    return Math.acos(Math.min(refractiveRadius(0, refractivity) / refractiveRadius(h, refractivity), 1)) * RAD_TO_DEG;
}

/**
 * Effect of atmospheric refraction, in degrees, as a function of the *apparent* altitude it produced, the one a camera
 * ray has: subtracting this from the ray's apparent altitude gives the true altitude to look the sky up at. At sea
 * level Bennett's fit (Meeus 16.3), ~34.5' at the horizon, slightly more than the Sun's own diameter, which is why a Sun
 * that looks like it is touching the horizon has geometrically already set.
 *
 * With height, after the standard atmosphere: a ray that leaves the observer upwards meets only the air above, so the
 * fit is scaled by the density there ({@link airDensityRatio}). A ray below the horizontal dips to a lowest point and
 * climbs out again, symmetric about it, so it is bent twice the horizontal refraction there, found by Bouguer's
 * invariant, less the part above the observer: 2 R(h_p, 0) - R(h, |a|). Below sea level the fit is scaled by the denser
 * air there and, as at sea level, a ray below the horizontal keeps the value on it. On the visible horizon of 10 km that is 64',
 * from 30 km up 69', within 1.5' of a ray traced through the same air at 10 °C and 1010 hPa and 2.2' at 15 °C and
 * 1013.25 hPa. Below the visible horizon a ray meets the ground,
 * and the value on the horizon is kept; at sea level that is any ray below the horizontal.
 *
 * Meeus scales both fits by the pressure and temperature (ch. 16): `temperatureC` and `pressureHPa`, the sea level's.
 * `@himmelszelt/dunstkreis` traces its own rays and pins its sea level to this by a test.
 */
export function atmosphericRefractionFromApparent(
    apparentAltitude: number,
    conditions: RefractionConditions = {},
): number {
    const factor = refractionConditionFactor(conditions);
    const below = Math.min(conditions.heightM ?? 0, 0);
    // Below sea level the horizon is the horizontal, as at sea level, and the air is denser.
    if (below < 0) return airDensityRatio(below) * bennett(apparentAltitude) * factor;
    const h = Math.max(conditions.heightM ?? 0, 0);
    if (apparentAltitude >= 0 || h === 0) return airDensityRatio(h) * bennett(apparentAltitude) * factor;
    const refractivity = SEA_LEVEL_REFRACTIVITY * factor;
    const dip = refractedHorizonDip(conditions);
    const a = Math.max(apparentAltitude, -dip);
    const invariant = refractiveRadius(h, refractivity) * Math.cos(a * DEG_TO_RAD);
    const lowest = lowestPoint(invariant, h, refractivity);
    return (2 * airDensityRatio(lowest) * bennett(0) - airDensityRatio(h) * bennett(-a)) * factor;
}

// Sæmundsson's fit peaks at -1.9° and turns back down below it, so under -1° its value there is kept.
const REFRACTION_FLOOR_DEG = -1;

/**
 * Effect of atmospheric refraction on the *true* altitude, in degrees: what lifts a body there to its apparent altitude.
 * At sea level Sæmundsson's fit, Meeus 16.4, ~29' at a true altitude of 0, consistent with Bennett's within 5"; below
 * -1°, where the fit turns, its value there; below sea level scaled by the denser air. With height, the inverse of
 * {@link atmosphericRefractionFromApparent}'s model, found by bisection; below the visible horizon the value on it.
 *
 * Note this is unrelated to the scattering coefficients a renderer uses: refraction comes from air's refractive index,
 * absorption and scattering from its cross-sections, and neither follows from the other.
 */
export function atmosphericRefraction(trueAltitude: number, conditions: RefractionConditions = {}): number {
    const h = Math.max(conditions.heightM ?? 0, 0);
    if (h === 0) {
        const t = Math.max(trueAltitude, REFRACTION_FLOOR_DEG);
        // The constant zeroes R at the zenith, which the bare fit misses by ~0.0019'.
        const R = 1.02 / Math.tan((t + 10.3 / (t + 5.11)) * DEG_TO_RAD) + 0.0019279;
        const below = Math.min(conditions.heightM ?? 0, 0);
        const density = below < 0 ? airDensityRatio(below) : 1;
        return density * (R / 60) * refractionConditionFactor(conditions);
    }
    const horizon = -refractedHorizonDip(conditions);
    const onHorizon = atmosphericRefractionFromApparent(horizon, conditions);
    if (trueAltitude <= horizon - onHorizon) return onHorizon;
    // a - R(a) rises with the apparent altitude a, so the one where it is the true altitude lies within a bracket.
    let [low, high] = [Math.max(trueAltitude, horizon), Math.min(trueAltitude + 2 * onHorizon + 0.01, 90)];
    for (let i = 0; i < 50 && high - low > 1e-9; i++) {
        const middle = (low + high) / 2;
        if (middle - atmosphericRefractionFromApparent(middle, conditions) < trueAltitude) low = middle;
        else high = middle;
    }
    return (low + high) / 2 - trueAltitude;
}

/**
 * The apparent altitude of a body at `trueAltitude`, in degrees: the true altitude lifted by
 * {@link atmosphericRefraction}, against the astronomical horizontal as the true one is.
 * {@link altitudeAboveVisibleHorizon} counts from the horizon line instead.
 */
export function apparentAltitude(trueAltitude: number, conditions: RefractionConditions = {}): number {
    return trueAltitude + atmosphericRefraction(trueAltitude, conditions);
}

/**
 * How far above the observer's visible horizon a body at `trueAltitude` (degrees) is seen, in degrees: its
 * {@link apparentAltitude} plus the {@link refractedHorizonDip}. An angle above the horizon line, not an altitude: the
 * body stays at its apparent altitude and the line sinks by the dip. Rising and setting are where this crosses 0 for
 * the body's upper limb.
 */
export function altitudeAboveVisibleHorizon(trueAltitude: number, conditions: RefractionConditions = {}): number {
    return apparentAltitude(trueAltitude, conditions) + refractedHorizonDip(conditions);
}

/** The true altitude of the observer's visible horizon, in degrees: the dip and the refraction on the horizon below the
 *  horizontal. A body's true altitude reaches it as the body touches the horizon line. */
export function visibleHorizonTrueAltitude(conditions: RefractionConditions = {}): number {
    const horizon = -refractedHorizonDip(conditions);
    return horizon - atmosphericRefractionFromApparent(horizon, conditions);
}

/**
 * Dip of the horizon, geometric, in degrees: how far below the true horizontal the tangent to a sphere of
 * {@link MEAN_RADIUS_KM} lies for an observer `heightM` meters above it, `acos(R / (R + h))`, without the terrestrial
 * refraction that {@link refractedHorizonDip} adds. 0 below sea level.
 */
export function horizonDip(heightM: number): number {
    return Math.acos(EARTH_RADIUS_M / (EARTH_RADIUS_M + Math.max(heightM, 0))) * RAD_TO_DEG;
}

/** The small-angle form of `horizonDip`, `sqrt(2h / R)`: within 0.01 % of it up to 1 km, 0.07 % at 10 km, 0.7 % at
 *  100 km and 2.6 % (0.53°) at 408 km. */
export function horizonDipApprox(heightM: number): number {
    return Math.sqrt((2 * Math.max(heightM, 0)) / EARTH_RADIUS_M) * RAD_TO_DEG;
}
