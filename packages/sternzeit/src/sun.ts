// Terms used here are explained in the himmelszelt site's glossary (site/src/data/glossary.json).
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
} from "./coords.js";
import * as earth from "./earth.js";
import { ASTRONOMICAL_UNIT_KM, DEG_TO_RAD, normalizeDegrees, polynomial, RAD_TO_DEG } from "./math.js";
import { apparentSiderealTime, apparentSiderealTimeApprox } from "./siderealTime.js";
import { type AstronomicalTime, type JulianEphemerisDay, julianCenturies, julianEphemerisDay } from "./time.js";

/** Mean radius of the Sun, in kilometers. https://nssdc.gsfc.nasa.gov/planetary/factsheet/sunfact.html */
export const MEAN_RADIUS_KM = 696_000;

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

/** Equation of the center (C), in degrees, within ±1.92, per Meeus ch. 25: how far the elliptic orbit puts the Sun
 *  ahead of or behind its mean position. */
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

/** True anomaly (v = M + C), in degrees, 0 to 360, per Meeus ch. 25: the Sun's actual angle along its orbit from
 *  perigee. */
export function trueAnomaly(jde: JulianEphemerisDay): number {
    return normalizeDegrees(meanAnomaly(jde) + equationOfCenter(jde));
}

/** Approximation of {@link trueAnomaly}, from the approximate chain. */
export function trueAnomalyApprox(jde: JulianEphemerisDay): number {
    return normalizeDegrees(meanAnomalyApprox(jde) + equationOfCenterApprox(jde));
}

/** True geometric longitude (Θ = L0 + C), in degrees, 0 to 360, referred to the mean equinox of the date, per Meeus
 *  ch. 25. */
export function trueLongitude(jde: JulianEphemerisDay): number {
    return normalizeDegrees(meanLongitude(jde) + equationOfCenter(jde));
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

/** Apparent geocentric ecliptical position: the apparent longitude, and a latitude of 0, the Sun's staying below 1.2". */
export function apparentEclipticalPosition(jde: JulianEphemerisDay): EclipticalCoords {
    return { longitude: apparentLongitude(jde), latitude: 0 };
}

/** Approximation of {@link apparentEclipticalPosition}, from the approximate chain. */
export function apparentEclipticalPositionApprox(jde: JulianEphemerisDay): EclipticalCoords {
    return { longitude: apparentLongitudeApprox(jde), latitude: 0 };
}

/** Apparent equatorial position: the apparent ecliptical position at the true obliquity, per Meeus ch. 25. */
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

/** The Sun's topocentric equatorial position: apparentPosition corrected for an observer's parallax. See
 *  moon.ts's topocentricPosition for the same shape; the Sun's shift is only ~8.8" but nonzero. Feeds
 *  horizontalPosition below, so that comparing sun/moon horizontal positions (e.g. for eclipses) compares
 *  positions from the same observer-centered frame instead of mixing a geocentric Sun with a topocentric Moon. */
export function topocentricPosition(time: AstronomicalTime | Date, observer: Observer): EquatorialCoords {
    return topocentricAt(julianEphemerisDay(time), apparentSiderealTime(time), observer);
}

/** Approximation of {@link topocentricPosition}, from the approximate chain. */
export function topocentricPositionApprox(time: AstronomicalTime | Date, observer: Observer): EquatorialCoords {
    return topocentricAtApprox(julianEphemerisDay(time), apparentSiderealTimeApprox(time), observer);
}

/** Horizontal position as seen by the observer, in degrees, azimuth 0 to 360, altitude -90 to 90: the topocentric
 *  position turned by the local apparent sidereal time (Meeus 13.5, 13.6). The true altitude, without refraction. */
export function horizontalPosition(time: AstronomicalTime | Date, observer: Observer): HorizontalCoords {
    return horizontalAt(julianEphemerisDay(time), apparentSiderealTime(time), observer);
}

/** Approximation of {@link horizontalPosition}, from the approximate chain. */
export function horizontalPositionApprox(time: AstronomicalTime | Date, observer: Observer): HorizontalCoords {
    return horizontalAtApprox(julianEphemerisDay(time), apparentSiderealTimeApprox(time), observer);
}

/** Unit direction to the Sun in the observer's ENU frame (x east, y north, z up): a renderer's light direction. The
 *  true direction, unrefracted: near the horizon the Sun appears up to about 0.5° higher. */
export function direction(time: AstronomicalTime | Date, observer: Observer): Direction {
    return horizontalToDirection(horizontalPosition(time, observer));
}

/** Approximation of {@link direction}, from the approximate chain. */
export function directionApprox(time: AstronomicalTime | Date, observer: Observer): Direction {
    return horizontalToDirection(horizontalPositionApprox(time, observer));
}

/** Distance from the center of the Sun to the center of the Earth, in kilometers, per Meeus 25.5. */
export function distance(jde: JulianEphemerisDay): number {
    const e = earth.orbitEccentricity(jde);
    const R = (1.000001018 * (1.0 - e * e)) / (1.0 + e * Math.cos(trueAnomaly(jde) * DEG_TO_RAD));

    return R * ASTRONOMICAL_UNIT_KM;
}

/** Approximation of {@link distance} per Jensen et al. 2001. */
export function distanceApprox(jde: JulianEphemerisDay): number {
    const T = julianCenturies(jde);
    const M = 6.24 + 628.302 * T;

    const R = 1.00014 - (0.016708 - 0.000042 * T) * Math.cos(M) - 0.000141 * Math.cos(2 * M);

    return R * ASTRONOMICAL_UNIT_KM;
}

/** The Sun's apparent angular diameter as seen from Earth's center, in degrees, 0.524 to 0.542: a sphere of
 *  `MEAN_RADIUS_KM` at `distance`, 2 atan(r / Δ), as Meeus ch. 55 takes it. */
export function apparentAngularDiameter(jde: JulianEphemerisDay): number {
    return 2 * Math.atan(MEAN_RADIUS_KM / distance(jde)) * RAD_TO_DEG;
}

/** Approximation of {@link apparentAngularDiameter}, from the approximate chain. */
export function apparentAngularDiameterApprox(jde: JulianEphemerisDay): number {
    return 2 * Math.atan(MEAN_RADIUS_KM / distanceApprox(jde)) * RAD_TO_DEG;
}
