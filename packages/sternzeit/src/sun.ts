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
    type Vector3,
} from "./coords.js";
import vsop87 from "./data/vsop87.json" with { type: "json" };
import * as earth from "./earth.js";
import { ASTRONOMICAL_UNIT_KM, DEG_TO_RAD, normalizeDegrees, polynomial, RAD_TO_DEG } from "./math.js";
import { apparentSiderealTime, apparentSiderealTimeApprox } from "./siderealTime.js";
import { type AstronomicalTime, type JulianEphemerisDay, julianCenturies, julianEphemerisDay } from "./time.js";

/** Volumetric mean radius of the Sun, in kilometers. https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html */
export const MEAN_RADIUS_KM = 695_700;

/** Mean anomaly (M), in degrees, 0 to 360, per Meeus 47.3, the one the Moon's series take too. */
export function meanAnomaly(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const M = polynomial(T, 357.5291092, 35999.0502909, -0.0001536, 1 / 24490000);

    return normalizeDegrees(M);
}

/** Approximation of {@link meanAnomaly} per Jensen et al. 2001. */
export function meanAnomalyApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const M = (6.24 + 628.302 * T) * RAD_TO_DEG;

    return normalizeDegrees(M);
}

/** Geometric mean longitude (L0), referred to the mean equinox of the date, in degrees, 0 to 360, per Meeus 25.2. */
export function meanLongitude(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const L0 = polynomial(T, 280.46646, 36000.76983, 0.0003032);

    return normalizeDegrees(L0);
}

/** {@link meanLongitude} to four decimals, as Meeus' short nutation formula takes it (Meeus ch. 22). */
export function meanLongitudeApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const L0 = 280.4665 + T * 36000.7698;

    return normalizeDegrees(L0);
}

/** Equation of the center (C), in degrees, within ±1.92, per Meeus ch. 25's low accuracy method: how far the elliptic
 *  orbit puts the Sun ahead of or behind its mean position, without the planets' pulls. */
export function equationOfCenter(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const M = meanAnomaly(jde) * DEG_TO_RAD;

    return (
        polynomial(T, 1.914602, -0.004817, -0.000014) * Math.sin(M) +
        (0.019993 - T * 0.000101) * Math.sin(2.0 * M) +
        0.000289 * Math.sin(3.0 * M)
    );
}

/** Approximation of {@link equationOfCenter} per Jensen et al. 2001. */
export function equationOfCenterApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const M = meanAnomalyApprox(jde) * DEG_TO_RAD;

    return ((0.033417 - 0.000084 * T) * Math.sin(M) + 0.000351 * Math.sin(2 * M)) * RAD_TO_DEG;
}

/** True anomaly (v = M + C), in degrees, 0 to 360, per Meeus ch. 25's low accuracy method: the Sun's actual angle
 *  along its orbit from perigee. */
export function trueAnomaly(jde: JulianEphemerisDay): number {
    return normalizeDegrees(meanAnomaly(jde) + equationOfCenter(jde));
}

/** Approximation of {@link trueAnomaly}, from the approximate chain. */
export function trueAnomalyApprox(jde: JulianEphemerisDay): number {
    return normalizeDegrees(meanAnomalyApprox(jde) + equationOfCenterApprox(jde));
}

/** One coordinate of VSOP87: per power of τ, the terms' A, B and C in a row. */
type VsopSeries = readonly Float64Array[];

function vsopSeries(table: typeof vsop87, coordinate: "L" | "B" | "R"): VsopSeries {
    return table.series[coordinate].map((terms) => Float64Array.from(terms.flat()));
}

/** Earth's heliocentric longitude, latitude (radians) and radius (au) of VSOP87D, truncated (see data/README.md). */
const EARTH_L = /* @__PURE__ */ vsopSeries(vsop87, "L");
const EARTH_B = /* @__PURE__ */ vsopSeries(vsop87, "B");
const EARTH_R = /* @__PURE__ */ vsopSeries(vsop87, "R");

/** Σ τ^α Σ A cos(B + C τ), by Horner's scheme over the powers. */
function vsopSum(series: VsopSeries, tau: number): number {
    let sum = 0;
    for (let a = series.length - 1; a >= 0; a--) {
        const terms = series[a] as Float64Array;
        let x = 0;
        for (let i = 0; i < terms.length; i += 3) {
            x += (terms[i] as number) * Math.cos((terms[i + 1] as number) + (terms[i + 2] as number) * tau);
        }
        sum = sum * tau + x;
    }
    return sum;
}

// The last result: a position asks for the longitude, the latitude and the distance at the same instant.
let geometricAt = Number.NaN;
let geometricCached = { longitude: 0, latitude: 0, distance: 1 };

/**
 * The Sun's geometric geocentric longitude and latitude, in degrees, of the mean equinox of the date in the FK5 frame,
 * and its distance in au: Earth's VSOP87D position turned around, per Meeus ch. 25's higher accuracy method, with the
 * conversion to FK5 of Meeus 32.3.
 */
function geometric(jde: JulianEphemerisDay): { longitude: number; latitude: number; distance: number } {
    if (jde === geometricAt) return geometricCached;
    const T = julianCenturies(jde);
    const tau = T / 10;
    const longitude = vsopSum(EARTH_L, tau) * RAD_TO_DEG + 180;
    const latitude = -vsopSum(EARTH_B, tau) * RAD_TO_DEG;
    const l = (longitude - (1.397 + 0.00031 * T) * T) * DEG_TO_RAD;
    const [cosl, sinl] = [Math.cos(l), Math.sin(l)];
    geometricAt = jde;
    geometricCached = {
        longitude: normalizeDegrees(
            longitude + (-0.09033 + 0.03916 * (cosl + sinl) * Math.tan(latitude * DEG_TO_RAD)) / 3600,
        ),
        latitude: latitude + (0.03916 * (cosl - sinl)) / 3600,
        distance: vsopSum(EARTH_R, tau),
    };
    return geometricCached;
}

/** Earth's velocity over the speed of light, in the ecliptical frame of the date: x towards the mean equinox, z
 *  towards the ecliptic's north pole. The Sun's geocentric motion turned around, by a central difference over a day. */
export function earthVelocityOverLight(jde: JulianEphemerisDay): Vector3 {
    return velocity(jde, (t) => {
        const g = geometric(t);
        return spherical(g.longitude, g.latitude, g.distance);
    });
}

/** Approximation of {@link earthVelocityOverLight}, from the approximate chain. */
export function earthVelocityOverLightApprox(jde: JulianEphemerisDay): Vector3 {
    return velocity(jde, (t) => spherical(trueLongitudeApprox(t), 0, distanceApprox(t) / ASTRONOMICAL_UNIT_KM));
}

/** The speed of light in au per day: 299,792.458 km/s over the au. */
const LIGHT_AU_PER_DAY = (299_792.458 * 86_400) / ASTRONOMICAL_UNIT_KM;

function spherical(longitude: number, latitude: number, r: number): Vector3 {
    const [l, b] = [longitude * DEG_TO_RAD, latitude * DEG_TO_RAD];
    return [r * Math.cos(b) * Math.cos(l), r * Math.cos(b) * Math.sin(l), r * Math.sin(b)];
}

function velocity(jde: JulianEphemerisDay, sunAt: (jde: JulianEphemerisDay) => Vector3): Vector3 {
    const [a, b] = [sunAt(jde - 0.5), sunAt(jde + 0.5)];
    const scale = -1 / LIGHT_AU_PER_DAY;
    return [(b[0] - a[0]) * scale, (b[1] - a[1]) * scale, (b[2] - a[2]) * scale];
}

/** True geometric longitude (Θ), in degrees, 0 to 360, referred to the mean equinox of the date, per Meeus ch. 25's
 *  higher accuracy method: from VSOP87D, within 0.6" of JPL's from 1900 to 2100. Not {@link meanLongitude} plus
 *  {@link equationOfCenter}, which are the low accuracy method's and miss the planets' pulls by up to 37". */
export function trueLongitude(jde: JulianEphemerisDay): number {
    return geometric(jde).longitude;
}

/** Approximation of {@link trueLongitude}, from the approximate chain. Jensen et al.'s own mean longitude is Meeus'
 *  short one to a ten-thousandth of a degree, so the chain holds together: L0 + C, as in the precise one. */
export function trueLongitudeApprox(jde: JulianEphemerisDay): number {
    return normalizeDegrees(meanLongitudeApprox(jde) + equationOfCenterApprox(jde));
}

/**
 * Apparent longitude (λ), in degrees, 0 to 360: the true longitude moved to the true equinox of the date by the
 * nutation in longitude and back by the aberration, 20.4898" / R with R in AU, per Meeus ch. 25.
 */
export function apparentLongitude(jde: JulianEphemerisDay): number {
    const R = distance(jde) / ASTRONOMICAL_UNIT_KM;
    return normalizeDegrees(trueLongitude(jde) + earth.longitudeNutation(jde) - 20.4898 / 3600 / R);
}

/** {@link apparentLongitude} from the approximate true longitude and nutation. */
export function apparentLongitudeApprox(jde: JulianEphemerisDay): number {
    const R = distanceApprox(jde) / ASTRONOMICAL_UNIT_KM;
    return normalizeDegrees(trueLongitudeApprox(jde) + earth.longitudeNutationApprox(jde) - 20.4898 / 3600 / R);
}

/** Geocentric apparent ecliptical position, in degrees: the apparent longitude and the latitude of VSOP87D, which stays
 *  within 1.3" of the ecliptic. */
export function apparentEclipticalPosition(jde: JulianEphemerisDay): EclipticalCoords {
    return { longitude: apparentLongitude(jde), latitude: geometric(jde).latitude };
}

/** Approximation of {@link apparentEclipticalPosition}, from the approximate chain, on the ecliptic: latitude 0. */
export function apparentEclipticalPositionApprox(jde: JulianEphemerisDay): EclipticalCoords {
    return { longitude: apparentLongitudeApprox(jde), latitude: 0 };
}

/** Geocentric apparent equatorial position, in degrees: the apparent ecliptical position at the true obliquity, per
 *  Meeus ch. 25. The observer's twin is {@link topocentricPosition}, 8.8" away at most. */
export function apparentPosition(jde: JulianEphemerisDay): EquatorialCoords {
    return eclipticalToEquatorial(apparentEclipticalPosition(jde), earth.trueObliquity(jde));
}

/** Approximation of {@link apparentPosition}, from the approximate chain. */
export function apparentPositionApprox(jde: JulianEphemerisDay): EquatorialCoords {
    return eclipticalToEquatorial(apparentEclipticalPositionApprox(jde), earth.trueObliquityApprox(jde));
}

/** Equatorial horizontal parallax (π), in degrees, per Meeus 40.1: 8.794" at 1 AU, 8.65" to 8.94" over the year.
 *  Tiny compared to the Moon's, but applying it keeps sun/moon topocentric positions on the same footing. */
export function equatorialHorizontalParallax(jde: JulianEphemerisDay): number {
    return Math.asin(EQUATORIAL_RADIUS_KM / distance(jde)) * RAD_TO_DEG;
}

/** Approximation of {@link equatorialHorizontalParallax}, from the approximate chain. */
export function equatorialHorizontalParallaxApprox(jde: JulianEphemerisDay): number {
    return Math.asin(EQUATORIAL_RADIUS_KM / distanceApprox(jde)) * RAD_TO_DEG;
}

/** The topocentric position at `jde` for Greenwich's apparent sidereal time `siderealTime`, in degrees. */
export function topocentricAt(jde: JulianEphemerisDay, siderealTime: number, observer: Observer): EquatorialCoords {
    return equatorialToTopocentric(apparentPosition(jde), equatorialHorizontalParallax(jde), siderealTime, observer);
}

/** Approximation of {@link topocentricAt}, from the approximate chain. */
export function topocentricAtApprox(
    jde: JulianEphemerisDay,
    siderealTime: number,
    observer: Observer,
): EquatorialCoords {
    const parallax = equatorialHorizontalParallaxApprox(jde);
    return equatorialToTopocentric(apparentPositionApprox(jde), parallax, siderealTime, observer);
}

/** The horizontal position at `jde` for Greenwich's apparent sidereal time `siderealTime`, in degrees. */
export function horizontalAt(jde: JulianEphemerisDay, siderealTime: number, observer: Observer): HorizontalCoords {
    return equatorialToHorizontal(topocentricAt(jde, siderealTime, observer), siderealTime, observer);
}

/** Approximation of {@link horizontalAt}, from the approximate chain. */
export function horizontalAtApprox(
    jde: JulianEphemerisDay,
    siderealTime: number,
    observer: Observer,
): HorizontalCoords {
    return equatorialToHorizontal(topocentricAtApprox(jde, siderealTime, observer), siderealTime, observer);
}

/** The Sun's topocentric apparent equatorial position, in degrees: {@link apparentPosition} moved by the observer's
 *  parallax, at most 8.9" (9.5" from 408 km), per Meeus 40.2, 40.3, so that the Sun and the Moon are compared from the
 *  same place. The geocentric twin is {@link apparentPosition}. */
export function topocentricPosition(time: AstronomicalTime | Date, observer: Observer): EquatorialCoords {
    checkObserver("sun.topocentricPosition", observer);
    return topocentricAt(julianEphemerisDay(time), apparentSiderealTime(time), observer);
}

/** Approximation of {@link topocentricPosition}, from the approximate chain. */
export function topocentricPositionApprox(time: AstronomicalTime | Date, observer: Observer): EquatorialCoords {
    checkObserver("sun.topocentricPosition", observer);
    return topocentricAtApprox(julianEphemerisDay(time), apparentSiderealTimeApprox(time), observer);
}

/** Horizontal position as seen by the observer, in degrees, azimuth 0 to 360, altitude -90 to 90: the topocentric
 *  position turned by the local apparent sidereal time (Meeus 13.5, 13.6). The true altitude, without refraction. */
export function horizontalPosition(time: AstronomicalTime | Date, observer: Observer): HorizontalCoords {
    checkObserver("sun.horizontalPosition", observer);
    return horizontalAt(julianEphemerisDay(time), apparentSiderealTime(time), observer);
}

/** Approximation of {@link horizontalPosition}, from the approximate chain. */
export function horizontalPositionApprox(time: AstronomicalTime | Date, observer: Observer): HorizontalCoords {
    checkObserver("sun.horizontalPosition", observer);
    return horizontalAtApprox(julianEphemerisDay(time), apparentSiderealTimeApprox(time), observer);
}

/** Unit direction to the Sun in the observer's ENU frame (x east, y north, z up): a renderer's light direction. The
 *  true direction, unrefracted: on the horizon the Sun appears 0.57° higher at sea level and up to 1.15° from high up
 *  (`earth.apparentAltitude`). */
export function direction(time: AstronomicalTime | Date, observer: Observer): Direction {
    checkObserver("sun.direction", observer);
    return horizontalToDirection(horizontalPosition(time, observer));
}

/** Approximation of {@link direction}, from the approximate chain. */
export function directionApprox(time: AstronomicalTime | Date, observer: Observer): Direction {
    checkObserver("sun.direction", observer);
    return horizontalToDirection(horizontalPositionApprox(time, observer));
}

/** Distance from the center of the Sun to the center of the Earth, in kilometers, from VSOP87D per Meeus ch. 25's
 *  higher accuracy method: within 310 km of JPL's from 1900 to 2100. */
export function distance(jde: JulianEphemerisDay): number {
    return geometric(jde).distance * ASTRONOMICAL_UNIT_KM;
}

/** Approximation of {@link distance} per Jensen et al. 2001. */
export function distanceApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const M = 6.24 + 628.302 * T;

    const R = 1.00014 - (0.016708 - 0.000042 * T) * Math.cos(M) - 0.000141 * Math.cos(2 * M);

    return R * ASTRONOMICAL_UNIT_KM;
}

/** Geocentric angular diameter of the Sun, in degrees, 0.524 to 0.542: the angle a sphere of `MEAN_RADIUS_KM` at
 *  `distance` spans, 2 asin(r / Δ). From the observer it is larger by at most a 23,000th, a 21,600th from 408 km. */
export function angularDiameter(jde: JulianEphemerisDay): number {
    return 2 * Math.asin(MEAN_RADIUS_KM / distance(jde)) * RAD_TO_DEG;
}

/** Approximation of {@link angularDiameter}, from the approximate chain. */
export function angularDiameterApprox(jde: JulianEphemerisDay): number {
    return 2 * Math.asin(MEAN_RADIUS_KM / distanceApprox(jde)) * RAD_TO_DEG;
}
