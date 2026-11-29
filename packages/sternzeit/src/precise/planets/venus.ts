// Venus, precise: VSOP87D truncated (src/data/README.md), placed per Meeus ch. 33, magnitudes after Mallama and
// Hilton 2018 (MH). The functions are `../../planets.ts`'s, bound to Venus' data.
import type { Direction, EclipticalCoords, EquatorialCoords, HorizontalCoords, Observer } from "../../coords.js";
import table from "../../data/vsop87-venus.json" with { type: "json" };
import type { CrossingDirection, RiseSetOptions } from "../../events.js";
import * as planet from "../../planets.js";
import type { AstronomicalTime, JulianEphemerisDay } from "../../time.js";
import { vsopBody } from "../../vsop87.js";

/** Venus' equatorial radius, in kilometers, IAU 2015 (Archinal et al. 2018), as JPL's Horizons takes it. */
export const EQUATORIAL_RADIUS_KM = 6051.8;
/** Venus' polar radius, in kilometers, IAU 2015 (Archinal et al. 2018). */
export const POLAR_RADIUS_KM = 6051.8;

const VENUS = /* @__PURE__ */ planet.precisePlanet(
    "venus",
    /* @__PURE__ */ vsopBody(table),
    EQUATORIAL_RADIUS_KM,
    planet.venusMagnitude,
);

/**
 * Geocentric apparent ecliptical position of Venus, in degrees, of the true equinox of the date, per Meeus ch. 33:
 * VSOP87D for Venus at the light's departure and for Earth at its arrival, the light time, the correction to FK5
 * (32.3), the annual aberration (23.2) and the nutation in longitude.
 */
export function apparentEclipticalPosition(jde: JulianEphemerisDay): EclipticalCoords {
    return planet.apparentEclipticalPosition(VENUS, jde);
}

/**
 * Geocentric apparent equatorial position of Venus, in degrees: {@link apparentEclipticalPosition} at the true
 * obliquity, within 1.7" of JPL's from 1900 to 2100 and 3.7" from -1000 to 3000. The bending of its light by the Sun is
 * left out: up to 1.75" at the Sun's limb, 0.47" a degree from it, 0.09" at 5°. The observer's twin is
 * {@link topocentricPosition}.
 */
export function apparentPosition(jde: JulianEphemerisDay): EquatorialCoords {
    return planet.apparentPosition(VENUS, jde);
}

/**
 * Distance from Earth's center to Venus', in kilometers, along the light's path, Meeus 33.4's Δ: from Venus when the
 * light left it to Earth when it arrives, within 400 km of JPL's from 1900 to 2100.
 */
export function distance(jde: JulianEphemerisDay): number {
    return planet.distance(VENUS, jde);
}

/**
 * Equatorial horizontal parallax (π) of Venus, in degrees, per Meeus 40.1: Earth's equatorial radius seen from it, up
 * to 33.3".
 */
export function equatorialHorizontalParallax(jde: JulianEphemerisDay): number {
    return planet.equatorialHorizontalParallax(VENUS, jde);
}

/**
 * Venus' topocentric apparent equatorial position, in degrees: {@link apparentPosition} moved by the observer's
 * parallax, up to 33.3" (35.4" from 408 km), per Meeus 40.2, 40.3. The geocentric twin is {@link apparentPosition}.
 */
export function topocentricPosition(time: AstronomicalTime | Date, observer: Observer): EquatorialCoords {
    return planet.topocentricPosition(VENUS, time, observer);
}

/**
 * Horizontal position of Venus as seen by the observer, in degrees, azimuth 0 to 360, altitude -90 to 90: the
 * topocentric position turned by the local apparent sidereal time (Meeus 13.5, 13.6). The true altitude, without
 * refraction.
 */
export function horizontalPosition(time: AstronomicalTime | Date, observer: Observer): HorizontalCoords {
    return planet.horizontalPosition(VENUS, time, observer);
}

/**
 * Unit direction to Venus in the observer's ENU frame (x east, y north, z up). The true direction, topocentric and
 * unrefracted: on the horizon it appears 0.57° higher at sea level and up to 1.15° from high up
 * (`earth.apparentAltitude`).
 */
export function direction(time: AstronomicalTime | Date, observer: Observer): Direction {
    return planet.direction(VENUS, time, observer);
}

/**
 * Geocentric angular diameter of Venus' equator, in degrees, 0.0027 to 0.0176 (9.6" to 63.2"): 2 asin(r / Δ) of
 * {@link EQUATORIAL_RADIUS_KM} at {@link distance}, as almanacs give it. From the observer it is larger by at most a
 * 6,200th, a 5,800th from 408 km.
 */
export function angularDiameter(jde: JulianEphemerisDay): number {
    return planet.angularDiameter(VENUS, jde);
}

/**
 * Geocentric phase angle (i) of Venus, in degrees, 0 to 180: the angle Sun-Venus-Earth, at Venus when its light left,
 * as Meeus 41.2 has it from the distances; within 0.004° of JPL's from 1900 to 2100.
 */
export function phaseAngle(jde: JulianEphemerisDay): number {
    return planet.phaseAngle(VENUS, jde);
}

/**
 * Geocentric illuminated fraction of Venus' disc (k), 0 to 1, per Meeus 41.1: (1 + cos i) / 2 of the
 * {@link phaseAngle}.
 */
export function illuminatedFraction(jde: JulianEphemerisDay): number {
    return planet.illuminatedFraction(VENUS, jde);
}

/**
 * Venus' geocentric elongation, its separation from the Sun on the sky, of the apparent places, in degrees, 0 to 48:
 * the almanacs' elongation, as the Explanatory Supplement to the Astronomical Almanac defines it. Tells neither east
 * from west nor evening from morning: that is {@link elongationInLongitude}.
 */
export function elongation(jde: JulianEphemerisDay): number {
    return planet.elongation(VENUS, jde);
}

/**
 * Venus' geocentric elongation in longitude, its apparent longitude less the Sun's, in degrees, 0 to 360, as
 * `moon.elongationInLongitude` counts it: below 180 Venus stands east of the Sun, in the evening sky, above it west, in
 * the morning sky. Not the almanacs' {@link elongation}, 0 to 48.
 */
export function elongationInLongitude(jde: JulianEphemerisDay): number {
    return planet.elongationInLongitude(VENUS, jde);
}

/**
 * Venus' apparent visual magnitude (V) seen from Earth's center, -4.9 to -3.0 from 1900 to 2100, by Mallama and Hilton
 * 2018 (MH): a quartic in the phase angle to 163.7° (MH eq. 3) and a quadratic beyond (eq. 4), where light scattered
 * forward by its clouds brightens the thin crescent. Within 0.002 of JPL's Horizons, which takes the same law, from
 * 1900 to 2100.
 */
export function apparentMagnitude(jde: JulianEphemerisDay): number {
    return planet.apparentMagnitude(VENUS, jde);
}

/**
 * The next rising of Venus after `after`, as a `Date`: its upper limb over the visible horizon, parallax in its
 * topocentric altitude, as `sun.rising` defines it. Null with none within `options.withinDays`, 366 by default.
 */
export function rising(after: AstronomicalTime | Date, observer: Observer, options: RiseSetOptions = {}): Date | null {
    return planet.rising(VENUS, after, observer, options);
}

/** The next setting of Venus after `after`, as a `Date`, as {@link rising} defines it. */
export function setting(after: AstronomicalTime | Date, observer: Observer, options: RiseSetOptions = {}): Date | null {
    return planet.setting(VENUS, after, observer, options);
}

/** Venus' next upper transit after `after`, as a `Date`: its topocentric local hour angle 0. */
export function transit(after: AstronomicalTime | Date, observer: Observer): Date {
    return planet.transit(VENUS, after, observer);
}

/**
 * The next moment Venus' center crosses the true topocentric altitude `altitude`, as `sun.altitudeCrossing` for the
 * Sun; within 366 days by default.
 */
export function altitudeCrossing(
    after: AstronomicalTime | Date,
    observer: Observer,
    altitude: number,
    direction: CrossingDirection,
    withinDays?: number,
): Date | null {
    return planet.altitudeCrossing(VENUS, after, observer, altitude, direction, withinDays);
}
