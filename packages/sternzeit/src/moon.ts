// Terms used here are explained in the himmelszelt site's glossary (site/src/data/glossary.json).
import { checkObserver } from "./checks.js";
import {
    type Direction,
    type EclipticalCoords,
    EQUATORIAL_RADIUS_KM,
    type EquatorialCoords,
    eclipticalToEquatorial,
    equatorialToHorizontal,
    equatorialToTopocentric,
    type HorizontalCoords,
    horizontalToDirection,
    type Observer,
    observerGeocentric,
} from "./coords.js";
import moonTables from "./data/moon.json" with { type: "json" };
import * as earth from "./earth.js";
import { earthshineRatioOf, GEOMETRIC_ALBEDO } from "./earthshine.js";
import {
    angularSeparation,
    DEG_TO_RAD,
    flatTable,
    normalizeDegrees,
    polynomial,
    positionAngle,
    RAD_TO_DEG,
} from "./math.js";
import { apparentSiderealTime, apparentSiderealTimeApprox } from "./siderealTime.js";
import * as sun from "./sun.js";
import {
    type AstronomicalTime,
    type JulianCenturies,
    type JulianEphemerisDay,
    julianCenturies,
    julianEphemerisDay,
} from "./time.js";

/** Volumetric mean radius of the Moon, in kilometers. https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html */
export const MEAN_RADIUS_KM = 1737.4;

/**
 * Mean length of a lunation, new moon to new moon, in days, per Meeus 49.1. The true interval runs from 29.26 to 29.80
 * days (NASA's phase tables), some 6.5 hours either side, and a true phase strays up to some 14 hours from the mean one:
 * so it locates a phase rather than timing it, stepping from `MEAN_NEW_MOON` to within a day of every new moon.
 */
export const MEAN_SYNODIC_MONTH = 29.530588861;

/**
 * The mean new moon of 2000 January 6, from which lunations are counted (Meeus 49.1): lunation k is at
 * `MEAN_NEW_MOON + k * MEAN_SYNODIC_MONTH`, a full moon half a lunation later. A Julian Ephemeris Day, like every
 * Julian Day these functions take.
 */
export const MEAN_NEW_MOON = 2451550.09766;

/** Inclination of the Moon's mean equator to the ecliptic (I), in degrees, per Meeus ch. 53. */
const MEAN_EQUATOR_INCLINATION = 1.54242;

/** Mean longitude, referred to the mean equinox of the date, in degrees, per Meeus 47.1. */
export function meanLongitude(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);

    const L0 = polynomial(T, 218.3164477, 481267.88123421, -0.0015786, 1 / 538841, -1 / 65194000);

    return normalizeDegrees(L0);
}

/** Approximation of {@link meanLongitude} per Jensen et al. 2001. */
export function meanLongitudeApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const L0 = (3.8104 + 8399.7091 * T) * RAD_TO_DEG;

    return normalizeDegrees(L0);
}

/** Mean elongation, in degrees, per Meeus 47.2. */
export function meanElongation(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);

    const D = polynomial(T, 297.8501921, 445267.1114034, -0.0018819, 1 / 545868, -1 / 113065000);

    return normalizeDegrees(D);
}

/** Approximation of {@link meanElongation} per Jensen et al. 2001. */
export function meanElongationApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const D = (5.1985 + 7771.3772 * T) * RAD_TO_DEG;

    return normalizeDegrees(D);
}

/** Mean anomaly, in degrees, per Meeus 47.4. */
export function meanAnomaly(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);

    const M = polynomial(T, 134.9633964, 477198.8675055, 0.0087414, 1 / 69699, -1 / 14712000);

    return normalizeDegrees(M);
}

/** Approximation of {@link meanAnomaly} per Jensen et al. 2001. */
export function meanAnomalyApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const M = (2.3554 + 8328.6911 * T) * RAD_TO_DEG;

    return normalizeDegrees(M);
}

/** Mean distance of the Moon from its ascending node, in degrees, per Meeus 47.5. */
export function meanArgumentOfLatitude(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);

    const F = polynomial(T, 93.272095, 483202.0175233, -0.0036539, -1 / 3526000, 1 / 863310000);

    return normalizeDegrees(F);
}

/** Approximation of {@link meanArgumentOfLatitude} per Jensen et al. 2001. */
export function meanArgumentOfLatitudeApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const F = (1.628 + 8433.4663 * T) * RAD_TO_DEG;

    return normalizeDegrees(F);
}

/** Longitude of the mean ascending node (Ω), in degrees, per Meeus 47.7. */
export function meanAscendingNodeLongitude(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const O = polynomial(T, 125.0445479, -1934.1362891, 0.0020754, 1 / 467441, -1 / 60616000);

    return normalizeDegrees(O);
}

/** {@link meanAscendingNodeLongitude} to two decimals, as Meeus' low-accuracy solar position takes it (Meeus
 *  ch. 25). */
export function meanAscendingNodeLongitudeApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const O = 125.04 + T * -1934.136;

    return normalizeDegrees(O);
}

/** E of Meeus 47.6: Earth's orbital eccentricity over its value at J2000, which the terms with the Sun's anomaly M take
 *  once per multiple of M, as the eccentricity decreases. */
function eccentricityCorrection(T: JulianCenturies): number {
    return polynomial(T, 1, -0.002516, -0.0000074);
}

/** Meeus' tables 47.A (D, M, M', F, then Σl and Σr) and 47.B (D, M, M', F, then Σb), flattened. */
// The tables by name, not by property, so that a bundle without the Moon drops them whole.
const tableOf = (tables: typeof moonTables, name: "longitudeDistance" | "latitude") => flatTable(tables[name]);
const LONGITUDE_DISTANCE_TERMS = /* @__PURE__ */ tableOf(moonTables, "longitudeDistance");
const LATITUDE_TERMS = /* @__PURE__ */ tableOf(moonTables, "latitude");

/**
 * Sums a periodic series over a flattened table: each row's argument from D, M, M', F, times the factor E or E² its
 * multiple of M carries (47.6), times the coefficient in column `column` of rows `stride` long; cosines or sines.
 */
function periodicSum(
    jde: JulianEphemerisDay,
    table: Float64Array,
    stride: number,
    column: number,
    cosine: boolean,
): number {
    const E = eccentricityCorrection(julianCenturies(jde));
    const EE = E * E;
    const D = meanElongation(jde) * DEG_TO_RAD;
    const M = sun.meanAnomaly(jde) * DEG_TO_RAD;
    const Mm = meanAnomaly(jde) * DEG_TO_RAD;
    const F = meanArgumentOfLatitude(jde) * DEG_TO_RAD;
    const at = (i: number) => table[i] as number;

    let sum = 0;
    for (let i = 0; i < table.length; i += stride) {
        const coefficient = at(i + column);
        if (coefficient === 0) continue;
        const m = at(i + 1);
        const argument = at(i) * D + m * M + at(i + 2) * Mm + at(i + 3) * F;
        sum +=
            coefficient *
            (m === 0 ? 1 : m === 1 || m === -1 ? E : EE) *
            (cosine ? Math.cos(argument) : Math.sin(argument));
    }
    return sum;
}

// The last position and distance: what is built on them asks for the same instant again and again, and the series
// are the costly part. Off, every call sums them anew, to measure what the cache saves.
const CACHE_SERIES = true;
let positionAt = Number.NaN;
let positionCached: EclipticalCoords = { longitude: 0, latitude: 0 };
let distanceAt = Number.NaN;
let distanceCached = 0;

/** Geocentric ecliptical position, in degrees, longitude 0 to 360, referred to the mean equinox of the date, per Meeus
 *  ch. 47 (tables 47.A and 47.B): the light time is in it, as the mean longitude carries its constant part, 0.7".
 *  {@link apparentEclipticalPosition} adds the nutation. */
export function eclipticalPosition(jde: JulianEphemerisDay): EclipticalCoords {
    // A copy, so a caller changing it cannot change the cache.
    if (CACHE_SERIES && jde === positionAt) return { ...positionCached };
    const T = julianCenturies(jde);
    let Sl = periodicSum(jde, LONGITUDE_DISTANCE_TERMS, 6, 4, false);
    let Sb = periodicSum(jde, LATITUDE_TERMS, 5, 4, false);

    // Venus (A1), Jupiter (A2) and Earth's flattening (L', A3), in the same 0.000001°.
    const L = meanLongitude(jde) * DEG_TO_RAD;
    const Mm = meanAnomaly(jde) * DEG_TO_RAD;
    const F = meanArgumentOfLatitude(jde) * DEG_TO_RAD;
    const A1 = (119.75 + 131.849 * T) * DEG_TO_RAD;
    const A2 = (53.09 + 479264.29 * T) * DEG_TO_RAD;
    const A3 = (313.45 + 481266.484 * T) * DEG_TO_RAD;
    Sl += 3958 * Math.sin(A1) + 1962 * Math.sin(L - F) + 318 * Math.sin(A2);
    Sb += -2235 * Math.sin(L) + 382 * Math.sin(A3) + 175 * Math.sin(A1 - F) + 175 * Math.sin(A1 + F);
    Sb += 127 * Math.sin(L - Mm) - 115 * Math.sin(L + Mm);

    positionAt = jde;
    positionCached = { longitude: normalizeDegrees(meanLongitude(jde) + Sl / 1e6), latitude: Sb / 1e6 };
    return { ...positionCached };
}

/** Approximation of {@link eclipticalPosition} per Jensen et al. 2001. */
export function eclipticalPositionApprox(jde: JulianEphemerisDay): EclipticalCoords {
    const sM = sun.meanAnomalyApprox(jde) * DEG_TO_RAD;

    const mL = meanLongitudeApprox(jde) * DEG_TO_RAD;
    const mM = meanAnomalyApprox(jde) * DEG_TO_RAD;
    const mD = meanElongationApprox(jde) * DEG_TO_RAD;
    const mF = meanArgumentOfLatitudeApprox(jde) * DEG_TO_RAD;

    let Sl = mL;

    Sl += 0.1098 * Math.sin(mM);
    Sl += 0.0222 * Math.sin(2 * mD - mM);
    Sl += 0.0115 * Math.sin(2 * mD);
    Sl += 0.0037 * Math.sin(2 * mM);
    Sl -= 0.0032 * Math.sin(sM);
    Sl -= 0.002 * Math.sin(2 * mF);
    Sl += 0.001 * Math.sin(2 * mD - 2 * mM);
    Sl += 0.001 * Math.sin(2 * mD - sM - mM);
    Sl += 0.0009 * Math.sin(2 * mD + mM);
    Sl += 0.0008 * Math.sin(2 * mD - sM);
    Sl -= 0.0007 * Math.sin(sM - mM);
    Sl -= 0.0006 * Math.sin(mD);
    Sl -= 0.0005 * Math.sin(sM + mM);

    let Sb = 0.0;

    Sb += 0.0895 * Math.sin(mF);
    Sb += 0.0049 * Math.sin(mM + mF);
    Sb += 0.0048 * Math.sin(mM - mF);
    Sb += 0.003 * Math.sin(2 * mD - mF);
    Sb += 0.001 * Math.sin(2 * mD - mM + mF);
    Sb += 0.0008 * Math.sin(2 * mD - mM - mF);
    Sb += 0.0006 * Math.sin(2 * mD + mF);

    return { longitude: normalizeDegrees(Sl * RAD_TO_DEG), latitude: Sb * RAD_TO_DEG };
}

/** Geocentric apparent ecliptical position, in degrees, per Meeus ch. 47: {@link eclipticalPosition} moved to the true
 *  equinox of the date by the nutation in longitude (Δψ). The observer's twin is {@link topocentricPosition}. */
export function apparentEclipticalPosition(jde: JulianEphemerisDay): EclipticalCoords {
    const { longitude, latitude } = eclipticalPosition(jde);
    return { longitude: normalizeDegrees(longitude + earth.longitudeNutation(jde)), latitude };
}

/** Approximation of {@link apparentEclipticalPosition}, from the approximate chain. */
export function apparentEclipticalPositionApprox(jde: JulianEphemerisDay): EclipticalCoords {
    const { longitude, latitude } = eclipticalPositionApprox(jde);
    return { longitude: normalizeDegrees(longitude + earth.longitudeNutationApprox(jde)), latitude };
}

/** Geocentric apparent equatorial position, in degrees: the apparent ecliptical position at the true obliquity, per
 *  Meeus ch. 47. The observer's twin is {@link topocentricPosition}. */
export function apparentPosition(jde: JulianEphemerisDay): EquatorialCoords {
    return eclipticalToEquatorial(apparentEclipticalPosition(jde), earth.trueObliquity(jde));
}

/** Approximation of {@link apparentPosition}, from the approximate chain. */
export function apparentPositionApprox(jde: JulianEphemerisDay): EquatorialCoords {
    return eclipticalToEquatorial(apparentEclipticalPositionApprox(jde), earth.trueObliquityApprox(jde));
}

/** Equatorial horizontal parallax (π), in degrees: the angle Earth's equatorial radius spans at the Moon's distance,
 *  per Meeus ch. 47. The observer's place on the ellipsoid enters in `equatorialToTopocentric`. */
export function equatorialHorizontalParallax(jde: JulianEphemerisDay): number {
    return Math.asin(EQUATORIAL_RADIUS_KM / distance(jde)) * RAD_TO_DEG;
}

/** Approximation of {@link equatorialHorizontalParallax}, from the approximate chain. */
export function equatorialHorizontalParallaxApprox(jde: JulianEphemerisDay): number {
    return Math.asin(EQUATORIAL_RADIUS_KM / distanceApprox(jde)) * RAD_TO_DEG;
}

/** The Moon's topocentric apparent equatorial position, in degrees: {@link apparentPosition} moved by the observer's
 *  parallax, up to 1.03° (1.09° from 408 km), per Meeus 40.2, 40.3. The geocentric twin is {@link apparentPosition}. */
export function topocentricPosition(time: AstronomicalTime | Date, observer: Observer): EquatorialCoords {
    checkObserver("moon.topocentricPosition", observer);
    return topocentricAt(julianEphemerisDay(time), apparentSiderealTime(time), observer);
}

/** Approximation of {@link topocentricPosition}, from the approximate chain. */
export function topocentricPositionApprox(time: AstronomicalTime | Date, observer: Observer): EquatorialCoords {
    checkObserver("moon.topocentricPosition", observer);
    return topocentricAtApprox(julianEphemerisDay(time), apparentSiderealTimeApprox(time), observer);
}

/** The topocentric position at `jde` for Greenwich's apparent sidereal time `siderealTime`, in degrees. */
function topocentricAt(jde: JulianEphemerisDay, siderealTime: number, observer: Observer): EquatorialCoords {
    return equatorialToTopocentric(apparentPosition(jde), equatorialHorizontalParallax(jde), siderealTime, observer);
}

/** Approximation of {@link topocentricAt}, from the approximate chain. */
function topocentricAtApprox(jde: JulianEphemerisDay, siderealTime: number, observer: Observer): EquatorialCoords {
    const parallax = equatorialHorizontalParallaxApprox(jde);
    return equatorialToTopocentric(apparentPositionApprox(jde), parallax, siderealTime, observer);
}

/** The horizontal position at `jde` for Greenwich's apparent sidereal time `siderealTime`, in degrees. */
function horizontalAt(jde: JulianEphemerisDay, siderealTime: number, observer: Observer): HorizontalCoords {
    return equatorialToHorizontal(topocentricAt(jde, siderealTime, observer), siderealTime, observer);
}

/** Approximation of {@link horizontalAt}, from the approximate chain. */
function horizontalAtApprox(jde: JulianEphemerisDay, siderealTime: number, observer: Observer): HorizontalCoords {
    return equatorialToHorizontal(topocentricAtApprox(jde, siderealTime, observer), siderealTime, observer);
}

/** Horizontal position as seen by the observer, in degrees, azimuth 0 to 360, altitude -90 to 90: the topocentric
 *  position turned by the local apparent sidereal time (Meeus 13.5, 13.6). The true altitude, without refraction. */
export function horizontalPosition(time: AstronomicalTime | Date, observer: Observer): HorizontalCoords {
    checkObserver("moon.horizontalPosition", observer);
    return horizontalAt(julianEphemerisDay(time), apparentSiderealTime(time), observer);
}

/** Approximation of {@link horizontalPosition}, from the approximate chain. */
export function horizontalPositionApprox(time: AstronomicalTime | Date, observer: Observer): HorizontalCoords {
    checkObserver("moon.horizontalPosition", observer);
    return horizontalAtApprox(julianEphemerisDay(time), apparentSiderealTimeApprox(time), observer);
}

/** Distance from the center of the Moon to the center of the Earth, in kilometers, per Meeus ch. 47 (table 47.A). */
export function distance(jde: JulianEphemerisDay): number {
    if (CACHE_SERIES && jde === distanceAt) return distanceCached;
    distanceAt = jde;
    distanceCached = 385_000.56 + periodicSum(jde, LONGITUDE_DISTANCE_TERMS, 6, 5, true) / 1000;
    return distanceCached;
}

/** Approximation of {@link distance} per Jensen et al. 2001. */
export function distanceApprox(jde: JulianEphemerisDay): number {
    const sM = sun.meanAnomalyApprox(jde) * DEG_TO_RAD;

    const mM = meanAnomalyApprox(jde) * DEG_TO_RAD;
    const mD = meanElongationApprox(jde) * DEG_TO_RAD;

    let Sr = 0.016593;

    Sr += 0.000904 * Math.cos(mM);
    Sr += 0.000166 * Math.cos(2 * mD - mM);
    Sr += 0.000137 * Math.cos(2 * mD);
    Sr += 0.000049 * Math.cos(2 * mM);
    Sr += 0.000015 * Math.cos(2 * mD + mM);
    Sr += 0.000009 * Math.cos(2 * mD - sM);

    // Sr is the sine of the equatorial horizontal parallax, so it measures the equatorial radius, not the mean one.
    return EQUATORIAL_RADIUS_KM / Sr;
}

/** Geocentric angular diameter of the Moon, in degrees, 0.49 to 0.56: the angle a sphere of `MEAN_RADIUS_KM` at
 *  `distance` spans, 2 asin(r / Δ). The observer's twin is {@link topocentricAngularDiameter}. */
export function angularDiameter(jde: JulianEphemerisDay): number {
    return 2 * Math.asin(MEAN_RADIUS_KM / distance(jde)) * RAD_TO_DEG;
}

/** Approximation of {@link angularDiameter}, from the approximate chain. */
export function angularDiameterApprox(jde: JulianEphemerisDay): number {
    return 2 * Math.asin(MEAN_RADIUS_KM / distanceApprox(jde)) * RAD_TO_DEG;
}

/** The observer's distance to the body at `position` over Earth's center's, from the body's equatorial horizontal
 *  parallax and the observer's place on the ellipsoid and at their height: |u - ρ sin π|, as in Meeus 40.2, 40.3. */
function topocentricDistanceRatio(
    position: EquatorialCoords,
    parallax: number,
    siderealTime: number,
    { latitude, longitude, heightM = 0 }: Observer,
): number {
    const H = (siderealTime + longitude - position.rightAscension) * DEG_TO_RAD;
    const { rhoSinPhi, rhoCosPhi } = observerGeocentric(latitude, heightM);
    const d = position.declination * DEG_TO_RAD;
    const sinPi = Math.sin(parallax * DEG_TO_RAD);
    const along = rhoCosPhi * Math.cos(d) * Math.cos(H) + rhoSinPhi * Math.sin(d);
    const rho2 = rhoCosPhi * rhoCosPhi + rhoSinPhi * rhoSinPhi;
    return Math.sqrt(1 - 2 * sinPi * along + sinPi * sinPi * rho2);
}

/**
 * The Moon's angular diameter as seen by the observer, in degrees: 2 asin(r / Δ') with the observer's own distance to
 * it, at any height. Larger than from Earth's center by up to 1.8 % when it stands high at sea level, 1.9 % from
 * 408 km (at the closest perigees, 356,400 km), as the observer is then that much closer to it.
 */
export function topocentricAngularDiameter(time: AstronomicalTime | Date, observer: Observer): number {
    checkObserver("moon.topocentricAngularDiameter", observer);
    const jde = julianEphemerisDay(time);
    const s = apparentSiderealTime(time);
    return diameterAt(apparentPosition(jde), equatorialHorizontalParallax(jde), s, observer, distance(jde));
}

/** Approximation of {@link topocentricAngularDiameter}, from the approximate chain. */
export function topocentricAngularDiameterApprox(time: AstronomicalTime | Date, observer: Observer): number {
    checkObserver("moon.topocentricAngularDiameter", observer);
    const jde = julianEphemerisDay(time);
    const s = apparentSiderealTimeApprox(time);
    return diameterAt(
        apparentPositionApprox(jde),
        equatorialHorizontalParallaxApprox(jde),
        s,
        observer,
        distanceApprox(jde),
    );
}

/** 2 asin(r / Δ') from the geocentric place, parallax and distance. */
function diameterAt(
    position: EquatorialCoords,
    parallax: number,
    siderealTime: number,
    observer: Observer,
    distanceKm: number,
): number {
    const ratio = topocentricDistanceRatio(position, parallax, siderealTime, observer);
    return 2 * Math.asin(MEAN_RADIUS_KM / (distanceKm * ratio)) * RAD_TO_DEG;
}

/** The horizontal position and the topocentric angular diameter from one chain, as a solar eclipse needs both. */
export function horizontalAndDiameterAt(jde: JulianEphemerisDay, siderealTime: number, observer: Observer) {
    const [position, parallax] = [apparentPosition(jde), equatorialHorizontalParallax(jde)];
    const topocentric = equatorialToTopocentric(position, parallax, siderealTime, observer);
    return {
        horizontal: equatorialToHorizontal(topocentric, siderealTime, observer),
        angularDiameter: diameterAt(position, parallax, siderealTime, observer, distance(jde)),
    };
}

/** Approximation of {@link horizontalAndDiameterAt}, from the approximate chain. */
export function horizontalAndDiameterAtApprox(jde: JulianEphemerisDay, siderealTime: number, observer: Observer) {
    const [position, parallax] = [apparentPositionApprox(jde), equatorialHorizontalParallaxApprox(jde)];
    const topocentric = equatorialToTopocentric(position, parallax, siderealTime, observer);
    return {
        horizontal: equatorialToHorizontal(topocentric, siderealTime, observer),
        angularDiameter: diameterAt(position, parallax, siderealTime, observer, distanceApprox(jde)),
    };
}

/** Which part of the Moon's face is turned towards the viewer: the selenographic point at the disc's center, per Meeus
 *  ch. 53. */
export interface MoonLibration {
    /** Libration in longitude, in degrees, -180 to 180, in practice within ±8.2: positive shows more of the Moon's
     *  eastern limb. */
    longitude: number;
    /** Libration in latitude, in degrees, within about ±7: positive shows more of the Moon's north. */
    latitude: number;
}

/** Wraps an angle in degrees into [-180, 180). */
const wrap180 = (deg: number) => normalizeDegrees(deg + 180) - 180;

/**
 * Optical libration (l', b') from the Moon's geometric ecliptical position, per Meeus 53.1, where W = λ - Δψ - Ω on the
 * apparent longitude is λ - Ω on the geometric one. Also returns the angle A the physical libration takes, in radians.
 * All inputs in degrees.
 */
function optical(ecl: EclipticalCoords, node: number, argumentOfLatitude: number) {
    const la = ecl.latitude * DEG_TO_RAD;
    const W = (ecl.longitude - node) * DEG_TO_RAD;
    const cosI = Math.cos(MEAN_EQUATOR_INCLINATION * DEG_TO_RAD);
    const sinI = Math.sin(MEAN_EQUATOR_INCLINATION * DEG_TO_RAD);

    const A = Math.atan2(Math.sin(W) * Math.cos(la) * cosI - Math.sin(la) * sinI, Math.cos(W) * Math.cos(la));
    const b = Math.asin(-Math.sin(W) * Math.cos(la) * sinI - Math.sin(la) * cosI);

    return { longitude: wrap180(A * RAD_TO_DEG - argumentOfLatitude), latitude: b * RAD_TO_DEG, A };
}

/** Optical librations: the tilt and the varying speed of the orbit alone, per Meeus 53.1. */
export function opticalLibrations(jde: JulianEphemerisDay): MoonLibration {
    const { longitude, latitude } = optical(
        eclipticalPosition(jde),
        meanAscendingNodeLongitude(jde),
        meanArgumentOfLatitude(jde),
    );
    return { longitude, latitude };
}

/** Approximation of {@link opticalLibrations} per Jensen et al. 2001. */
export function opticalLibrationsApprox(jde: JulianEphemerisDay): MoonLibration {
    const node = meanAscendingNodeLongitudeApprox(jde);
    const { longitude, latitude } = optical(eclipticalPositionApprox(jde), node, meanArgumentOfLatitudeApprox(jde));
    return { longitude, latitude };
}

/**
 * The physical libration's ρ, σ and τ, in degrees: the Moon's own wobble about its mean rotation, driven by Earth's and
 * the Sun's pull on its uneven mass, per Meeus ch. 53. Each below 0.04°; together they move the librations by up to
 * 0.06°.
 */
function physicalTerms(jde: JulianEphemerisDay): { rho: number; sigma: number; tau: number } {
    const T = julianCenturies(jde);
    const D = meanElongation(jde) * DEG_TO_RAD;
    const M = sun.meanAnomaly(jde) * DEG_TO_RAD;
    const Mm = meanAnomaly(jde) * DEG_TO_RAD;
    const F = meanArgumentOfLatitude(jde) * DEG_TO_RAD;
    const O = meanAscendingNodeLongitude(jde) * DEG_TO_RAD;
    const E = eccentricityCorrection(T);
    const K1 = (119.75 + 131.849 * T) * DEG_TO_RAD;
    const K2 = (72.56 + 20.186 * T) * DEG_TO_RAD;

    // biome-ignore format: the series as Meeus prints it, wrapped by hand
    const rho =
        -0.02752 * Math.cos(Mm) - 0.02245 * Math.sin(F) + 0.00684 * Math.cos(Mm - 2 * F) - 0.00293 * Math.cos(2 * F) -
        0.00085 * Math.cos(2 * F - 2 * D) - 0.00054 * Math.cos(Mm - 2 * D) - 0.0002 * Math.sin(Mm + F) -
        0.0002 * Math.cos(Mm + 2 * F) - 0.0002 * Math.cos(Mm - F) + 0.00014 * Math.cos(Mm + 2 * F - 2 * D);

    // biome-ignore format: the series as Meeus prints it, wrapped by hand
    const sigma =
        -0.02816 * Math.sin(Mm) + 0.02244 * Math.cos(F) - 0.00682 * Math.sin(Mm - 2 * F) - 0.00279 * Math.sin(2 * F) -
        0.00083 * Math.sin(2 * F - 2 * D) + 0.00069 * Math.sin(Mm - 2 * D) + 0.0004 * Math.cos(Mm + F) -
        0.00025 * Math.sin(2 * Mm) - 0.00023 * Math.sin(Mm + 2 * F) + 0.0002 * Math.cos(Mm - F) +
        0.00019 * Math.sin(Mm - F) + 0.00013 * Math.sin(Mm + 2 * F - 2 * D) - 0.0001 * Math.cos(Mm - 3 * F);

    // biome-ignore format: the series as Meeus prints it, wrapped by hand
    const tau =
        0.0252 * E * Math.sin(M) + 0.00473 * Math.sin(2 * Mm - 2 * F) - 0.00467 * Math.sin(Mm) +
        0.00396 * Math.sin(K1) + 0.00276 * Math.sin(2 * Mm - 2 * D) + 0.00196 * Math.sin(O) -
        0.00183 * Math.cos(Mm - F) + 0.00115 * Math.sin(Mm - 2 * D) - 0.00096 * Math.sin(Mm - D) +
        0.00046 * Math.sin(2 * F - 2 * D) - 0.00039 * Math.sin(Mm - F) - 0.00032 * Math.sin(Mm - M - D) +
        0.00027 * Math.sin(2 * Mm - M - 2 * D) + 0.00023 * Math.sin(K2) - 0.00014 * Math.sin(2 * D) +
        0.00014 * Math.cos(2 * Mm - 2 * F) - 0.00012 * Math.sin(Mm - 2 * F) - 0.00012 * Math.sin(2 * Mm) +
        0.00011 * Math.sin(2 * Mm - 2 * M - 2 * D);

    return { rho, sigma, tau };
}

/**
 * Geocentric total librations, optical plus physical (53.2), per Meeus ch. 53: which part of the Moon's face is turned
 * towards Earth's center. The observer's twin is {@link topocentricLibrations}, up to 0.96° away.
 */
export function librations(jde: JulianEphemerisDay): MoonLibration {
    return totalLibrations(jde, eclipticalPosition(jde), physicalTerms(jde));
}

/** The total librations (Meeus 53.2) of the Moon at `ecl`, ecliptical of the mean equinox of the date, with the
 *  physical libration's terms `physical`. */
function totalLibrations(
    jde: JulianEphemerisDay,
    ecl: EclipticalCoords,
    { rho, sigma, tau }: ReturnType<typeof physicalTerms>,
): MoonLibration {
    const o = optical(ecl, meanAscendingNodeLongitude(jde), meanArgumentOfLatitude(jde));
    const [cosA, sinA] = [Math.cos(o.A), Math.sin(o.A)];
    return {
        longitude: wrap180(o.longitude - tau + (rho * cosA + sigma * sinA) * Math.tan(o.latitude * DEG_TO_RAD)),
        latitude: o.latitude + sigma * cosA - rho * sinA,
    };
}

/** The optical librations alone: the physical part moves them by up to 0.06°. */
export function librationsApprox(jde: JulianEphemerisDay): MoonLibration {
    return opticalLibrationsApprox(jde);
}

/**
 * Parallactic angle (q), in degrees, -180 to 180, per Meeus 14.1: the angle at the Moon between the directions to the
 * celestial north pole and to the zenith, from the Moon's topocentric position, as the observer sees it. Negative
 * before the Moon crosses the meridian, positive after.
 */
export function parallacticAngle(time: AstronomicalTime | Date, observer: Observer): number {
    checkObserver("moon.parallacticAngle", observer);
    const s = apparentSiderealTime(time);
    return parallactic(topocentricAt(julianEphemerisDay(time), s, observer), s, observer);
}

/** Approximation of {@link parallacticAngle}, from the approximate chain. */
export function parallacticAngleApprox(time: AstronomicalTime | Date, observer: Observer): number {
    checkObserver("moon.parallacticAngle", observer);
    const s = apparentSiderealTimeApprox(time);
    return parallactic(topocentricAtApprox(julianEphemerisDay(time), s, observer), s, observer);
}

/**
 * Which way the Moon's bright limb faces in the observer's sky, in degrees counterclockwise from the zenith, 0 to 360:
 * the position angle of the bright limb (Meeus 48.5), from the Moon's topocentric place towards the Sun's, turned from
 * the sky's north to the observer's up by the parallactic angle. What a crescent drawn over a horizon is rotated by.
 */
export function brightLimbAngle(time: AstronomicalTime | Date, observer: Observer): number {
    checkObserver("moon.brightLimbAngle", observer);
    const [jde, s] = [julianEphemerisDay(time), apparentSiderealTime(time)];
    return brightLimb(topocentricAt(jde, s, observer), sun.topocentricAt(jde, s, observer), s, observer);
}

/** Approximation of {@link brightLimbAngle}, from the approximate chain. */
export function brightLimbAngleApprox(time: AstronomicalTime | Date, observer: Observer): number {
    checkObserver("moon.brightLimbAngle", observer);
    const [jde, s] = [julianEphemerisDay(time), apparentSiderealTimeApprox(time)];
    return brightLimb(topocentricAtApprox(jde, s, observer), sun.topocentricAtApprox(jde, s, observer), s, observer);
}

function brightLimb(m: EquatorialCoords, s: EquatorialCoords, siderealTime: number, observer: Observer): number {
    const chi = positionAngle(m.rightAscension, m.declination, s.rightAscension, s.declination);
    return normalizeDegrees(chi - parallactic(m, siderealTime, observer));
}

/** Meeus 14.1 from the local hour angle H = θ + L - α (Meeus ch. 13), all in degrees. */
function parallactic(pos: EquatorialCoords, siderealTime: number, { latitude, longitude }: Observer): number {
    const la = latitude * DEG_TO_RAD;
    const de = pos.declination * DEG_TO_RAD;
    const H = (siderealTime + longitude - pos.rightAscension) * DEG_TO_RAD;

    const q = Math.atan2(
        Math.sin(H) * Math.cos(la),
        Math.sin(la) * Math.cos(de) - Math.sin(de) * Math.cos(la) * Math.cos(H),
    );
    return q * RAD_TO_DEG;
}

/**
 * Geocentric position angle of the Moon's axis of rotation (P), in degrees, from the north point of the disc through
 * east, per Meeus ch. 53, with the physical libration: within about ±25, the obliquity plus the tilt of the Moon's
 * equator. The observer's twin is {@link topocentricPositionAngleOfAxis}, up to 0.31° away.
 */
export function positionAngleOfAxis(jde: JulianEphemerisDay): number {
    const physical = physicalTerms(jde);
    const { latitude } = totalLibrations(jde, eclipticalPosition(jde), physical);
    return axisOfDate(jde, physical, apparentPosition(jde), earth.trueObliquity(jde), latitude);
}

/** P with the physical libration, per Meeus ch. 53, for the Moon seen at `seen` with the libration in latitude `b`. */
function axisOfDate(
    jde: JulianEphemerisDay,
    { rho, sigma }: ReturnType<typeof physicalTerms>,
    seen: EquatorialCoords,
    obliquity: number,
    b: number,
): number {
    const sinI = Math.sin(MEAN_EQUATOR_INCLINATION * DEG_TO_RAD);
    const node = meanAscendingNodeLongitude(jde) + earth.longitudeNutation(jde) + sigma / sinI;
    return axisAngle(node, MEAN_EQUATOR_INCLINATION + rho, obliquity, seen, b);
}

/** Approximation per Jensen et al. 2001, without the physical libration. */
export function positionAngleOfAxisApprox(jde: JulianEphemerisDay): number {
    const node = meanAscendingNodeLongitudeApprox(jde) + earth.longitudeNutationApprox(jde);
    const b = opticalLibrationsApprox(jde).latitude;

    return axisAngle(node, MEAN_EQUATOR_INCLINATION, earth.trueObliquityApprox(jde), apparentPositionApprox(jde), b);
}

/** P from V, the inclination, the obliquity, α and the libration in latitude b, all in degrees, per Meeus ch. 53. */
function axisAngle(V: number, inclination: number, obliquity: number, pos: EquatorialCoords, b: number): number {
    const [v, e, i] = [V * DEG_TO_RAD, obliquity * DEG_TO_RAD, inclination * DEG_TO_RAD];
    const X = Math.sin(i) * Math.sin(v);
    const Y = Math.sin(i) * Math.cos(v) * Math.cos(e) - Math.cos(i) * Math.sin(e);
    const w = Math.atan2(X, Y);

    return (
        Math.asin((Math.hypot(X, Y) * Math.cos(pos.rightAscension * DEG_TO_RAD - w)) / Math.cos(b * DEG_TO_RAD)) *
        RAD_TO_DEG
    );
}

/** Ecliptical coordinates from equatorial ones at the obliquity `obliquity`, all in degrees, per Meeus 13.1, 13.2. */
function equatorialToEcliptical(
    { rightAscension, declination }: EquatorialCoords,
    obliquity: number,
): EclipticalCoords {
    const [a, d, e] = [rightAscension * DEG_TO_RAD, declination * DEG_TO_RAD, obliquity * DEG_TO_RAD];
    return {
        longitude: normalizeDegrees(
            Math.atan2(Math.sin(a) * Math.cos(e) + Math.tan(d) * Math.sin(e), Math.cos(a)) * RAD_TO_DEG,
        ),
        latitude: Math.asin(Math.sin(d) * Math.cos(e) - Math.cos(d) * Math.sin(e) * Math.sin(a)) * RAD_TO_DEG,
    };
}

/**
 * The librations and the axis' position angle seen along the observer's own line of sight, per Meeus ch. 53 with the
 * topocentric place in for the geocentric one: the selenographic point the observer looks at, exactly, at any height.
 */
function topocentricAxis(time: AstronomicalTime | Date, observer: Observer) {
    const jde = julianEphemerisDay(time);
    const s = apparentSiderealTime(time);
    const seen = topocentricAt(jde, s, observer);
    const obliquity = earth.trueObliquity(jde);
    const ecl = equatorialToEcliptical(seen, obliquity);
    const ofMeanEquinox = { longitude: ecl.longitude - earth.longitudeNutation(jde), latitude: ecl.latitude };
    const physical = physicalTerms(jde);
    const { longitude, latitude } = totalLibrations(jde, ofMeanEquinox, physical);
    return { longitude, latitude, positionAngleOfAxis: axisOfDate(jde, physical, seen, obliquity, latitude) };
}

function topocentricAxisApprox(time: AstronomicalTime | Date, observer: Observer) {
    const jde = julianEphemerisDay(time);
    const seen = topocentricAtApprox(jde, apparentSiderealTimeApprox(time), observer);
    const obliquity = earth.trueObliquityApprox(jde);
    const ecl = equatorialToEcliptical(seen, obliquity);
    const ofMeanEquinox = { longitude: ecl.longitude - earth.longitudeNutationApprox(jde), latitude: ecl.latitude };
    const o = optical(ofMeanEquinox, meanAscendingNodeLongitudeApprox(jde), meanArgumentOfLatitudeApprox(jde));
    const node = meanAscendingNodeLongitudeApprox(jde) + earth.longitudeNutationApprox(jde);
    const P = axisAngle(node, MEAN_EQUATOR_INCLINATION, obliquity, seen, o.latitude);
    return { longitude: o.longitude, latitude: o.latitude, positionAngleOfAxis: P };
}

/**
 * Topocentric librations, per Meeus ch. 53 along the observer's line of sight, at any height: which part of the Moon's
 * face is turned towards the observer rather than Earth's center. Standing an Earth radius off the line between the two
 * centers, the observer looks around the Moon by up to its parallax, some 0.95°, and back over a day as Earth turns:
 * the diurnal libration. The geocentric twin is {@link librations}.
 */
export function topocentricLibrations(time: AstronomicalTime | Date, observer: Observer): MoonLibration {
    checkObserver("moon.topocentricLibrations", observer);
    const { longitude, latitude } = topocentricAxis(time, observer);
    return { longitude, latitude };
}

/** Approximation of {@link topocentricLibrations}, from the approximate chain. */
export function topocentricLibrationsApprox(time: AstronomicalTime | Date, observer: Observer): MoonLibration {
    checkObserver("moon.topocentricLibrations", observer);
    const { longitude, latitude } = topocentricAxisApprox(time, observer);
    return { longitude, latitude };
}

/** The position angle of the Moon's axis as the observer sees it, in degrees, within about ±25, per Meeus ch. 53 along
 *  the observer's line of sight: P turned by the diurnal libration, by up to some 0.5°. The geocentric twin is
 *  {@link positionAngleOfAxis}. */
export function topocentricPositionAngleOfAxis(time: AstronomicalTime | Date, observer: Observer): number {
    checkObserver("moon.topocentricPositionAngleOfAxis", observer);
    return topocentricAxis(time, observer).positionAngleOfAxis;
}

/** Approximation of {@link topocentricPositionAngleOfAxis}, from the approximate chain. */
export function topocentricPositionAngleOfAxisApprox(time: AstronomicalTime | Date, observer: Observer): number {
    checkObserver("moon.topocentricPositionAngleOfAxis", observer);
    return topocentricAxisApprox(time, observer).positionAngleOfAxis;
}

function separationFromSun(moonPosition: EquatorialCoords, sunPosition: EquatorialCoords): number {
    const { rightAscension: a, declination: d } = moonPosition;

    return angularSeparation(sunPosition.rightAscension, sunPosition.declination, a, d);
}

/**
 * The Moon's geocentric elongation (ψ), its separation from the Sun on the sky, in degrees, 0 to 180, from their
 * apparent places per Meeus 48.2: the almanacs' elongation, as the Explanatory Supplement to the Astronomical Almanac
 * defines it for any body. 90 at the quarters; at new and full moon the Moon's latitude keeps it up to 5.3° from 0 and
 * 180, closer only near an eclipse. Tells neither waxing from waning nor east from west: that is
 * {@link elongationInLongitude}.
 */
export function elongation(jde: JulianEphemerisDay): number {
    return separationFromSun(apparentPosition(jde), sun.apparentPosition(jde));
}

/** Approximation of {@link elongation}, from the approximate chain: within 0.11° of it from 1900 to 2100. */
export function elongationApprox(jde: JulianEphemerisDay): number {
    return separationFromSun(apparentPositionApprox(jde), sun.apparentPositionApprox(jde));
}

/**
 * Geocentric phase angle (i), in degrees, 0 to 180: the angle Sun-Moon-Earth, 0 at full moon and 180 at new moon, per
 * Meeus 48.3. Drives how much of the disc is lit (`illuminatedFraction`). Seen from the observer it differs by up to
 * the Moon's parallax, about 1°; there is no topocentric twin.
 */
export function phaseAngle(jde: JulianEphemerisDay): number {
    const psi = elongation(jde) * DEG_TO_RAD;
    const R = sun.distance(jde);

    return Math.atan2(R * Math.sin(psi), distance(jde) - R * Math.cos(psi)) * RAD_TO_DEG;
}

/** Phase angle from the mean elements alone, per Meeus 48.4, folded back into 0-180, where {@link phaseAngle} stays:
 *  the series runs a little past 0 at full moon and past 180 at new moon. Within 0.71° of 48.3 between 30° and 150°,
 *  1.1° down to 15°, 2.9° down to 6°, and up to 5.1° inside, where the Moon's latitude keeps the precise angle from 0
 *  and 180; the illuminated fraction hardly notices, within 0.005 throughout. */
export function phaseAngleApprox(jde: JulianEphemerisDay): number {
    const D = meanElongationApprox(jde) * DEG_TO_RAD;
    const M = sun.meanAnomalyApprox(jde) * DEG_TO_RAD;
    const Mm = meanAnomalyApprox(jde) * DEG_TO_RAD;

    const i =
        180 -
        D * RAD_TO_DEG -
        6.289 * Math.sin(Mm) +
        2.1 * Math.sin(M) -
        1.274 * Math.sin(2 * D - Mm) -
        0.658 * Math.sin(2 * D) -
        0.214 * Math.sin(2 * Mm) -
        0.11 * Math.sin(D);

    return Math.abs(wrap180(i));
}

/**
 * The Moon's geocentric elongation in longitude, its apparent longitude less the Sun's, in degrees, 0 to 360: 0 at new
 * moon, 90 at first quarter, 180 at full moon and 270 at last quarter, as Meeus ch. 49 defines the phases. Below 180 the
 * Moon is waxing, east of the Sun in the evening sky, above it waning. Not the almanacs' {@link elongation}, the
 * separation on the sky, 0 to 180. The true counterpart of {@link meanElongation}.
 */
export function elongationInLongitude(jde: JulianEphemerisDay): number {
    return normalizeDegrees(apparentEclipticalPosition(jde).longitude - sun.apparentLongitude(jde));
}

/** Approximation of {@link elongationInLongitude}, from the approximate chain. */
export function elongationInLongitudeApprox(jde: JulianEphemerisDay): number {
    return normalizeDegrees(apparentEclipticalPositionApprox(jde).longitude - sun.apparentLongitudeApprox(jde));
}

/** Geocentric illuminated fraction of the Moon's disc (k), 0 at new moon to 1 at full moon, per Meeus 48.1: up to
 *  0.009 off the observer's. */
export function illuminatedFraction(jde: JulianEphemerisDay): number {
    return (1 + Math.cos(phaseAngle(jde) * DEG_TO_RAD)) / 2;
}

/** Approximation of {@link illuminatedFraction}, from the approximate chain. */
export function illuminatedFractionApprox(jde: JulianEphemerisDay): number {
    return (1 + Math.cos(phaseAngleApprox(jde) * DEG_TO_RAD)) / 2;
}

/** Unit direction to the Moon in the observer's ENU frame (x east, y north, z up), for placing it in a scene. The true
 *  direction, topocentric and unrefracted: on the horizon the Moon appears 0.57° higher at sea level and up to 1.15°
 *  from high up (`earth.apparentAltitude`). */
export function direction(time: AstronomicalTime | Date, observer: Observer): Direction {
    checkObserver("moon.direction", observer);
    return horizontalToDirection(horizontalPosition(time, observer));
}

/** Approximation of {@link direction}, from the approximate chain. */
export function directionApprox(time: AstronomicalTime | Date, observer: Observer): Direction {
    checkObserver("moon.direction", observer);
    return horizontalToDirection(horizontalPositionApprox(time, observer));
}

/** Unit direction from Earth's center to the Moon's, in the observer's ENU frame (x east, y north, z up): the
 *  geocentric apparent position without the observer's parallax, the axis Earth's shadow is measured from. */
export function geocentricDirection(time: AstronomicalTime | Date, observer: Observer): Direction {
    checkObserver("moon.geocentricDirection", observer);
    const jde = julianEphemerisDay(time);
    return horizontalToDirection(equatorialToHorizontal(apparentPosition(jde), apparentSiderealTime(time), observer));
}

/** Approximation of {@link geocentricDirection}, from the approximate chain. */
export function geocentricDirectionApprox(time: AstronomicalTime | Date, observer: Observer): Direction {
    checkObserver("moon.geocentricDirection", observer);
    const jde = julianEphemerisDay(time);
    const s = apparentSiderealTimeApprox(time);
    return horizontalToDirection(equatorialToHorizontal(apparentPositionApprox(jde), s, observer));
}

/**
 * Unit direction from the Moon's center towards the Sun, in the observer's local ENU frame (x east, y north, z up):
 * the light direction for shading the Moon's disc. Not quite the Sun's own direction as seen from Earth: the Moon
 * sits ~384,000 km off to the side, which turns the vector by up to 0.16°.
 */
export function sunDirection(time: AstronomicalTime | Date, observer: Observer): Direction {
    checkObserver("moon.sunDirection", observer);
    const [jde, s] = [julianEphemerisDay(time), apparentSiderealTime(time)];
    const moonAt = horizontalToDirection(horizontalAt(jde, s, observer));
    return between(moonAt, distance(jde), horizontalToDirection(sun.horizontalAt(jde, s, observer)), sun.distance(jde));
}

/** Approximation of {@link sunDirection}, from the approximate chain. */
export function sunDirectionApprox(time: AstronomicalTime | Date, observer: Observer): Direction {
    checkObserver("moon.sunDirection", observer);
    const [jde, s] = [julianEphemerisDay(time), apparentSiderealTimeApprox(time)];
    const moonAt = horizontalToDirection(horizontalAtApprox(jde, s, observer));
    const sunAt = horizontalToDirection(sun.horizontalAtApprox(jde, s, observer));
    return between(moonAt, distanceApprox(jde), sunAt, sun.distanceApprox(jde));
}

/** Unit vector from point `a` to point `b`, both given as a direction and a distance from the same origin. */
function between(a: Direction, aDistance: number, b: Direction, bDistance: number): Direction {
    const x = b[0] * bDistance - a[0] * aDistance;
    const y = b[1] * bDistance - a[1] * aDistance;
    const z = b[2] * bDistance - a[2] * aDistance;
    const length = Math.hypot(x, y, z);

    return [x / length, y / length, z / length];
}

/**
 * Geocentric earthshine on the Moon as a share of the sunlight on it, dimensionless, some 1.2e-4 at new moon and 0 at
 * full moon: {@link earthshineRatioOf} at Earth's phase angle seen from the Moon, which is the Moon's separation from the
 * Sun seen from Earth (ψ, Meeus 48.2), and at the Moon's distance. Times the Sun's illuminance it is earthshine's, the
 * ashen light on the Moon's night side.
 */
export function earthshineRatio(jde: JulianEphemerisDay, geometricAlbedo = GEOMETRIC_ALBEDO): number {
    return earthshineRatioOf(elongation(jde), distance(jde), geometricAlbedo);
}

/** Approximation of {@link earthshineRatio}, from the approximate chain: within 4e-7 of it, 0.3 % of the peak. */
export function earthshineRatioApprox(jde: JulianEphemerisDay, geometricAlbedo = GEOMETRIC_ALBEDO): number {
    return earthshineRatioOf(elongationApprox(jde), distanceApprox(jde), geometricAlbedo);
}
