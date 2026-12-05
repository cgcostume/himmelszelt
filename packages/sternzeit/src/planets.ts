// Terms used here are explained in the himmelszelt site's glossary (site/src/data/glossary.json).
// The planets, Mercury to Neptune: where they stand, how large and how bright they are, after Meeus ch. 32, 33, 41
// and 45 and Mallama and Hilton 2018. A `Planet` carries its own data and chain; each planet's module in
// precise/planets/ and approximate/planets/ binds these functions to one, so a bundle carries only the planets it uses.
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
import * as earth from "./earth.js";
import {
    altitudeCrossingOf,
    body,
    type CrossingDirection,
    type RiseSetOptions,
    riseOrSet,
    transitOf,
} from "./events.js";
import {
    ASTRONOMICAL_UNIT_KM,
    angularSeparation,
    DEG_TO_RAD,
    normalizeDegrees,
    polynomial,
    RAD_TO_DEG,
} from "./math.js";
import * as moon from "./moon.js";
import { apparentSiderealTime, apparentSiderealTimeApprox } from "./siderealTime.js";
import * as sun from "./sun.js";
import { type AstronomicalTime, J2000, type JulianEphemerisDay, julianCenturies, julianEphemerisDay } from "./time.js";
import { EARTH_B, EARTH_L, EARTH_R, type VsopBody, vsopCut, vsopVector } from "./vsop87.js";

/** Light's travel time over one au, in days: Meeus 33.3's 0.0057755183. */
const LIGHT_DAYS_PER_AU = ASTRONOMICAL_UNIT_KM / 299_792.458 / 86_400;

const sub = (a: Vector3, b: Vector3): Vector3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vector3, b: Vector3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vector3, b: Vector3): Vector3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vector3) => Math.hypot(a[0], a[1], a[2]);
/** The angle between two vectors, in degrees, exact at every angle. */
const between = (a: Vector3, b: Vector3) => Math.atan2(length(cross(a, b)), dot(a, b)) * RAD_TO_DEG;
const unit = (longitude: number, latitude: number): Vector3 => {
    const [l, b] = [longitude * DEG_TO_RAD, latitude * DEG_TO_RAD];
    return [Math.cos(b) * Math.cos(l), Math.cos(b) * Math.sin(l), Math.sin(b)];
};
const rotateZ = (angle: number, [x, y, z]: Vector3): Vector3 => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [c * x - s * y, s * x + c * y, z];
};
const rotateX = (angle: number, [x, y, z]: Vector3): Vector3 => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [x, c * y + s * z, c * z - s * y];
};

/** From the ecliptic and equinox of J2000 to the mean ecliptic and equinox of the date, by the rigorous precession of
 *  Meeus 21.5 to 21.7 (η, Π and p from J2000.0), in radians. */
function precessEcliptic(jde: JulianEphemerisDay): (v: Vector3) => Vector3 {
    const t = julianCenturies(jde);
    const eta = (polynomial(t, 0, 47.0029, -0.03302, 0.00006) / 3600) * DEG_TO_RAD;
    const Pi = (174.876384 - polynomial(t, 0, 869.8089, -0.03536) / 3600) * DEG_TO_RAD;
    const p = (polynomial(t, 0, 5029.0966, 1.11113, -0.000006) / 3600) * DEG_TO_RAD;
    return (v) => rotateZ(Pi + p, rotateX(eta, rotateZ(-Pi, v)));
}

/** The mean obliquity of J2000.0, 84,381.448" (Meeus 22.2), in radians. */
const OBLIQUITY_J2000 = (84_381.448 / 3600) * DEG_TO_RAD;

/** A direction of the ICRF (J2000 equatorial), in degrees, turned into the ecliptic and mean equinox of the date. */
function icrfToDate(jde: JulianEphemerisDay, rightAscension: number, declination: number): Vector3 {
    return precessEcliptic(jde)(rotateX(OBLIQUITY_J2000, unit(rightAscension, declination)));
}

/** One moment of a planet: what its place, size, phase and magnitude come from. Vectors in au, of the ecliptic and
 *  mean equinox of the date. */
export interface Geometry {
    jde: JulianEphemerisDay;
    /** From the Sun to the planet when its light left it. */
    heliocentric: Vector3;
    /** From Earth's center at `jde` to the planet when its light left it: the geometric place, light time in. */
    geocentric: Vector3;
    /** The light's travel time, in days. */
    lightTime: number;
    /** The geocentric apparent longitude and latitude, in degrees, of the true equinox of the date. */
    apparent: EclipticalCoords;
}

/** The precise or the approximate chain under a planet: Earth's turn, its axis, and the Sun. */
interface Chain {
    siderealTime(time: AstronomicalTime | Date): number;
    trueObliquity(jde: JulianEphemerisDay): number;
    longitudeNutation(jde: JulianEphemerisDay): number;
    sunTrueLongitude(jde: JulianEphemerisDay): number;
    sunApparentPosition(jde: JulianEphemerisDay): EclipticalCoords;
    eccentricity(jde: JulianEphemerisDay): number;
    /** Whether the positions are of VSOP87's dynamical frame and want Meeus 32.3's correction to FK5. */
    fk5: boolean;
}

const PRECISE: Chain = {
    siderealTime: apparentSiderealTime,
    trueObliquity: earth.trueObliquity,
    longitudeNutation: earth.longitudeNutation,
    sunTrueLongitude: sun.trueLongitude,
    sunApparentPosition: sun.apparentEclipticalPosition,
    eccentricity: earth.orbitEccentricity,
    fk5: true,
};

const APPROX: Chain = {
    siderealTime: apparentSiderealTimeApprox,
    trueObliquity: earth.trueObliquityApprox,
    longitudeNutation: earth.longitudeNutationApprox,
    sunTrueLongitude: sun.trueLongitudeApprox,
    sunApparentPosition: sun.apparentEclipticalPositionApprox,
    eccentricity: earth.orbitEccentricityApprox,
    fk5: false,
};

/** A planet as these functions take it: its name for messages, its disc, its magnitude law and its chain. */
export interface Planet {
    readonly name: string;
    readonly equatorialRadiusKm: number;
    readonly magnitude: (geometry: Geometry) => number;
    readonly chain: Chain;
    readonly geometry: (jde: JulianEphemerisDay) => Geometry;
}

/**
 * The apparent place from the geometric one with light time in, per Meeus ch. 33: the correction to FK5 (32.3) for
 * VSOP87's frame, the annual aberration as Meeus 23.2 has it (κ = 20.49552", the terms in Earth's eccentricity
 * included), then the nutation in longitude. The bending of light by the Sun is left out.
 */
function apparentOf(jde: JulianEphemerisDay, geocentric: Vector3, chain: Chain): EclipticalCoords {
    const T = julianCenturies(jde);
    const [x, y, z] = geocentric;
    let longitude = Math.atan2(y, x) * RAD_TO_DEG;
    let latitude = Math.atan2(z, Math.hypot(x, y)) * RAD_TO_DEG;
    const tanB = Math.tan(latitude * DEG_TO_RAD);
    if (chain.fk5) {
        const l = (longitude - (1.397 + 0.00031 * T) * T) * DEG_TO_RAD;
        const [cosl, sinl] = [Math.cos(l), Math.sin(l)];
        longitude += (-0.09033 + 0.03916 * (cosl + sinl) * tanB) / 3600;
        latitude += (0.03916 * (cosl - sinl)) / 3600;
    }
    const kappa = 20.49552 / 3600;
    const e = chain.eccentricity(jde);
    const toSun = (chain.sunTrueLongitude(jde) - longitude) * DEG_TO_RAD;
    const toPerihelion = (polynomial(T, 102.93735, 1.71946, 0.00046) - longitude) * DEG_TO_RAD;
    const b = latitude * DEG_TO_RAD;
    longitude += (-kappa * Math.cos(toSun) + e * kappa * Math.cos(toPerihelion)) / Math.cos(b);
    latitude += -kappa * Math.sin(b) * (Math.sin(toSun) - e * Math.sin(toPerihelion));
    return { longitude: normalizeDegrees(longitude + chain.longitudeNutation(jde)), latitude };
}

/** Caches the last moment's geometry: one position asks for it several times. */
function cached(compute: (jde: JulianEphemerisDay) => Geometry): (jde: JulianEphemerisDay) => Geometry {
    let at = Number.NaN;
    let last: Geometry;
    return (jde) => {
        if (jde !== at) [at, last] = [jde, compute(jde)];
        return last;
    };
}

// Earth's place is the same for every planet at one moment, and its series is among the longest: the last one is kept.
let earthAt = Number.NaN;
let earthCached: Vector3 = [0, 0, 0];
function earthVector(tau: number): Vector3 {
    if (tau !== earthAt) [earthAt, earthCached] = [tau, vsopVector([EARTH_L, EARTH_B, EARTH_R], tau)];
    return earthCached;
}

/** The amplitude from which a term counts for the light's first travel time, in radians and au. */
export const LIGHT_TIME_FLOOR = 1e-5;

/**
 * A planet of the precise chain, per Meeus ch. 33: its heliocentric VSOP87D position at the light's departure, Earth's
 * at the arrival. The light time comes from a first distance by the series' largest terms alone, which is within
 * 0.003" of the whole series' (Mars, 1000 to 3000) and saves running it twice; another pass would move Mercury, the fastest, by under 0.02".
 */
export function precisePlanet(
    name: string,
    series: VsopBody,
    equatorialRadiusKm: number,
    magnitude: (geometry: Geometry) => number,
): Planet {
    const rough = vsopCut(series, LIGHT_TIME_FLOOR);
    const geometry = cached((jde) => {
        const tau = julianCenturies(jde) / 10;
        const toEarth = earthVector(tau);
        const first = LIGHT_DAYS_PER_AU * length(sub(vsopVector(rough, tau), toEarth));
        const heliocentric = vsopVector(series, tau - first / 365_250);
        const geocentric = sub(heliocentric, toEarth);
        const lightTime = LIGHT_DAYS_PER_AU * length(geocentric);
        return { jde, heliocentric, geocentric, lightTime, apparent: apparentOf(jde, geocentric, PRECISE) };
    });
    return { name, equatorialRadiusKm, magnitude, chain: PRECISE, geometry };
}

/** Keplerian elements at J2000.0 and their rates per Julian century, as Standish's table 2a lists them: a (au), e, I,
 *  L, ϖ and Ω (degrees), then the rates in the same order; Jupiter to Neptune add table 2b's b, c, s and f. */
export type KeplerianElements = readonly number[];

/** Earth and Moon's barycenter, Standish's table 2a. */
const EARTH_MOON_BARYCENTER: KeplerianElements = [
    1.00000018, 0.01673163, -0.00054346, 100.46691572, 102.93005885, -5.11260389, -0.00000003, -0.00003661, -0.01337178,
    35999.37306329, 0.3179526, -0.24123856,
];

// The planets' elements of Standish's table 2a, and of 2b for Jupiter to Neptune, as KeplerianElements lists them.
// biome-ignore format: six to a row, the elements and then their rates
export const MERCURY_ELEMENTS: KeplerianElements = [
    0.38709843, 0.20563661, 7.00559432, 252.25166724, 77.45771895, 48.33961819,
    0.0, 0.00002123, -0.00590158, 149472.67486623, 0.15940013, -0.12214182,
];
// biome-ignore format: six to a row
export const VENUS_ELEMENTS: KeplerianElements = [
    0.72332102, 0.00676399, 3.39777545, 181.9797085, 131.76755713, 76.67261496,
    -0.00000026, -0.00005107, 0.00043494, 58517.8156026, 0.05679648, -0.27274174,
];
// biome-ignore format: six to a row
export const MARS_ELEMENTS: KeplerianElements = [
    1.52371243, 0.09336511, 1.85181869, -4.56813164, -23.91744784, 49.71320984,
    0.00000097, 0.00009149, -0.00724757, 19140.29934243, 0.45223625, -0.26852431,
];
// biome-ignore format: six to a row, then b, c, s, f
export const JUPITER_ELEMENTS: KeplerianElements = [
    5.20248019, 0.0485359, 1.29861416, 34.33479152, 14.27495244, 100.29282654,
    -0.00002864, 0.00018026, -0.00322699, 3034.90371757, 0.18199196, 0.13024619,
    -0.00012452, 0.0606406, -0.35635438, 38.35125,
];
// biome-ignore format: six to a row, then b, c, s, f
export const SATURN_ELEMENTS: KeplerianElements = [
    9.54149883, 0.05550825, 2.49424102, 50.07571329, 92.86136063, 113.63998702,
    -0.00003065, -0.00032044, 0.00451969, 1222.11494724, 0.54179478, -0.25015002,
    0.00025899, -0.13434469, 0.87320147, 38.35125,
];
// biome-ignore format: six to a row, then b, c, s, f
export const URANUS_ELEMENTS: KeplerianElements = [
    19.18797948, 0.0468574, 0.77298127, 314.20276625, 172.43404441, 73.96250215,
    -0.00020455, -0.0000155, -0.00180155, 428.49512595, 0.09266985, 0.05739699,
    0.00058331, -0.97731848, 0.17689245, 7.67025,
];
// biome-ignore format: six to a row, then b, c, s, f
export const NEPTUNE_ELEMENTS: KeplerianElements = [
    30.06952752, 0.00895439, 1.7700552, 304.22289287, 46.68158724, 131.78635853,
    0.00006447, 0.00000818, 0.000224, 218.46515314, 0.01009938, -0.00606302,
    -0.00041348, 0.68346318, -0.10162547, 7.67025,
];

/** Earth's mass over the Moon's (IAU 2009). */
const EARTH_MOON_MASS_RATIO = 81.30056;

/** The heliocentric position, in au, of the ecliptic and equinox of J2000, from Keplerian elements at T centuries from
 *  J2000.0, solving Kepler's equation by Newton's method, as Standish's "Approximate Positions of the Planets". */
function keplerian(elements: KeplerianElements, T: number): Vector3 {
    const at = (k: number) => (elements[k] as number) + (elements[k + 6] as number) * T;
    const [a, e, I, L, perihelion, node] = [at(0), at(1), at(2), at(3), at(4), at(5)];
    let M = L - perihelion;
    if (elements.length > 12) {
        const [b, c, s, f] = elements.slice(12) as [number, number, number, number];
        M += b * T * T + c * Math.cos(f * T * DEG_TO_RAD) + s * Math.sin(f * T * DEG_TO_RAD);
    }
    M = (normalizeDegrees(M + 180) - 180) * DEG_TO_RAD;
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 8; i++) {
        const dE = (M - E + e * Math.sin(E)) / (1 - e * Math.cos(E));
        E += dE;
        if (Math.abs(dE) < 1e-12) break;
    }
    const orbit: Vector3 = [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), 0];
    const inPlane = rotateZ((perihelion - node) * DEG_TO_RAD, orbit);
    return rotateZ(node * DEG_TO_RAD, rotateX(-I * DEG_TO_RAD, inPlane));
}

/**
 * A planet of the approximate chain: Standish's Keplerian elements for 3000 BC to 3000 AD (table 2a, 2b) for it and for
 * Earth and Moon's barycenter, Earth set off from that by the approximate Moon, the light time, and the precession of
 * Meeus 21.5 from J2000's ecliptic to the date's.
 */
export function approxPlanet(
    name: string,
    elements: KeplerianElements,
    equatorialRadiusKm: number,
    magnitude: (geometry: Geometry) => number,
): Planet {
    const geometry = cached((jde) => {
        const T = julianCenturies(jde);
        const barycenter = keplerian(EARTH_MOON_BARYCENTER, T);
        const first = LIGHT_DAYS_PER_AU * length(sub(keplerian(elements, T), barycenter));
        const departure = keplerian(elements, T - first / 36_525);
        const toDate = precessEcliptic(jde);
        const m = moon.eclipticalPositionApprox(jde);
        const moonShare = moon.distanceApprox(jde) / ASTRONOMICAL_UNIT_KM / (1 + EARTH_MOON_MASS_RATIO);
        const [mx, my, mz] = unit(m.longitude, m.latitude);
        const [gx, gy, gz] = toDate(sub(departure, barycenter));
        const geocentric: Vector3 = [gx + mx * moonShare, gy + my * moonShare, gz + mz * moonShare];
        const lightTime = LIGHT_DAYS_PER_AU * length(geocentric);
        const heliocentric = toDate(departure);
        return { jde, heliocentric, geocentric, lightTime, apparent: apparentOf(jde, geocentric, APPROX) };
    });
    return { name, equatorialRadiusKm, magnitude, chain: APPROX, geometry };
}

/** Geocentric apparent ecliptical position, in degrees, of the true equinox of the date. */
export function apparentEclipticalPosition(planet: Planet, jde: JulianEphemerisDay): EclipticalCoords {
    const { longitude, latitude } = planet.geometry(jde).apparent;
    return { longitude, latitude };
}

/** Geocentric apparent equatorial position, in degrees: the apparent ecliptical position at the true obliquity. */
export function apparentPosition(planet: Planet, jde: JulianEphemerisDay): EquatorialCoords {
    return eclipticalToEquatorial(planet.geometry(jde).apparent, planet.chain.trueObliquity(jde));
}

/** Distance from Earth's center to the planet, in kilometers, the light's path: Meeus 33.4's Δ. */
export function distance(planet: Planet, jde: JulianEphemerisDay): number {
    return length(planet.geometry(jde).geocentric) * ASTRONOMICAL_UNIT_KM;
}

/** Equatorial horizontal parallax (π), in degrees: Earth's equatorial radius seen from the planet, Meeus 40.1. */
export function equatorialHorizontalParallax(planet: Planet, jde: JulianEphemerisDay): number {
    return Math.asin(EQUATORIAL_RADIUS_KM / distance(planet, jde)) * RAD_TO_DEG;
}

function topocentricAt(planet: Planet, jde: JulianEphemerisDay, siderealTime: number, observer: Observer) {
    const parallax = equatorialHorizontalParallax(planet, jde);
    return equatorialToTopocentric(apparentPosition(planet, jde), parallax, siderealTime, observer);
}

/** Topocentric apparent equatorial position, in degrees: the apparent position moved by the observer's parallax. */
export function topocentricPosition(
    planet: Planet,
    time: AstronomicalTime | Date,
    observer: Observer,
): EquatorialCoords {
    checkObserver(`planets.${planet.name}.topocentricPosition`, observer);
    return topocentricAt(planet, julianEphemerisDay(time), planet.chain.siderealTime(time), observer);
}

/** Horizontal position as seen by the observer, in degrees: the true altitude, without refraction. */
export function horizontalPosition(
    planet: Planet,
    time: AstronomicalTime | Date,
    observer: Observer,
    fn = "horizontalPosition",
): HorizontalCoords {
    checkObserver(`planets.${planet.name}.${fn}`, observer);
    const s = planet.chain.siderealTime(time);
    return equatorialToHorizontal(topocentricAt(planet, julianEphemerisDay(time), s, observer), s, observer);
}

/** Unit direction to the planet in the observer's ENU frame, true and unrefracted. */
export function direction(planet: Planet, time: AstronomicalTime | Date, observer: Observer): Direction {
    return horizontalToDirection(horizontalPosition(planet, time, observer, "direction"));
}

/** Geocentric angular diameter of the equator, in degrees: 2 asin(r / Δ). */
export function angularDiameter(planet: Planet, jde: JulianEphemerisDay): number {
    return 2 * Math.asin(planet.equatorialRadiusKm / distance(planet, jde)) * RAD_TO_DEG;
}

/** Geocentric phase angle (i), in degrees, 0 to 180: the angle Sun-planet-Earth at the light's departure. */
export function phaseAngle(planet: Planet, jde: JulianEphemerisDay): number {
    const { heliocentric, geocentric } = planet.geometry(jde);
    return between(heliocentric, geocentric);
}

/** Geocentric illuminated fraction of the disc (k), 0 to 1, per Meeus 41.1. */
export function illuminatedFraction(planet: Planet, jde: JulianEphemerisDay): number {
    return (1 + Math.cos(phaseAngle(planet, jde) * DEG_TO_RAD)) / 2;
}

/** The geocentric separation from the Sun on the sky, of the apparent places, in degrees, 0 to 180. */
export function elongation(planet: Planet, jde: JulianEphemerisDay): number {
    return angularSeparation(planet.geometry(jde).apparent, planet.chain.sunApparentPosition(jde));
}

/** The apparent longitude less the Sun's, in degrees, 0 to 360: east of the Sun below 180. */
export function elongationInLongitude(planet: Planet, jde: JulianEphemerisDay): number {
    return normalizeDegrees(planet.geometry(jde).apparent.longitude - planet.chain.sunApparentPosition(jde).longitude);
}

/** Apparent visual magnitude (V) seen from Earth's center, by the planet's law of Mallama and Hilton 2018. */
export function apparentMagnitude(planet: Planet, jde: JulianEphemerisDay): number {
    return planet.magnitude(planet.geometry(jde));
}

/** The planet as the searches of `events.ts` see it: a drift of 0.1° an hour bounds Mercury's, a year's window. */
function bodyOf(planet: Planet) {
    return body(
        (time, observer) => horizontalPosition(planet, time, observer),
        (time, observer) => topocentricPosition(planet, time, observer),
        planet.chain.siderealTime,
        (jd) => angularDiameter(planet, julianEphemerisDay(jd)) / 2,
        0.1,
        366,
    );
}

/** The next rising after `after`, as `sun.rising` defines it. */
export function rising(
    planet: Planet,
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet(`planets.${planet.name}.rising`, bodyOf(planet), after, observer, "rising", options);
}

/** The next setting after `after`, as `sun.setting` defines it. */
export function setting(
    planet: Planet,
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet(`planets.${planet.name}.setting`, bodyOf(planet), after, observer, "setting", options);
}

/** The next upper transit after `after`. */
export function transit(planet: Planet, after: AstronomicalTime | Date, observer: Observer): Date {
    return transitOf(`planets.${planet.name}.transit`, bodyOf(planet), after, observer);
}

/** The next moment the center crosses the true altitude `altitude`. */
export function altitudeCrossing(
    planet: Planet,
    after: AstronomicalTime | Date,
    observer: Observer,
    altitude: number,
    direction: CrossingDirection,
    withinDays?: number,
): Date | null {
    const fn = `planets.${planet.name}.altitudeCrossing`;
    return altitudeCrossingOf(fn, bodyOf(planet), after, observer, altitude, direction, withinDays);
}

// Magnitudes, after Mallama and Hilton 2018 (MH), within the phase angles Earth sees: each law takes the distances r
// (Sun to planet) and Δ (planet to Earth) in au and the phase angle i in degrees, then what else it needs.

/** 5 log10(r Δ), the part of every planet's magnitude that its distances make. */
const distanceModulus = (r: number, delta: number) => 5 * Math.log10(r * delta);

/** r, Δ and i of a geometry. */
function circumstances({ heliocentric, geocentric }: Geometry): [r: number, delta: number, i: number] {
    return [length(heliocentric), length(geocentric), between(heliocentric, geocentric)];
}

/** Mercury, MH eq. 2: a polynomial in i to the sixth power. */
export function mercuryLaw(r: number, delta: number, i: number): number {
    const phaseLaw = polynomial(i, -0.613, 6.328e-2, -1.6336e-3, 3.3644e-5, -3.4265e-7, 1.6893e-9, -3.0334e-12);
    return distanceModulus(r, delta) + phaseLaw;
}

/** Venus, MH eq. 3 to a phase angle of 163.7°, eq. 4 beyond, where sunlight scattered forward brightens it. */
export function venusLaw(r: number, delta: number, i: number): number {
    const phaseLaw =
        i <= 163.7
            ? polynomial(i, -4.384, -1.044e-3, 3.687e-4, -2.814e-6, 8.938e-9)
            : polynomial(i, 236.05828, -2.81914, 8.39034e-3);
    return distanceModulus(r, delta) + phaseLaw;
}

/** MH's tables for Mars' rotation, L(λe), and season, L(Ls), every 10° from -20° to 370°, from their Ap_Mag program. */
// biome-ignore format: ten to a row
const MARS_ROTATION = [
    0.024, 0.034, 0.036, 0.045, 0.038, 0.023, 0.015, 0.011, 0.0, -0.012,
    -0.018, -0.036, -0.044, -0.059, -0.06, -0.055, -0.043, -0.041, -0.041, -0.036,
    -0.036, -0.018, -0.038, -0.011, 0.002, 0.004, 0.018, 0.019, 0.035, 0.05,
    0.035, 0.027, 0.037, 0.048, 0.025, 0.022, 0.024, 0.034, 0.036, 0.045,
];
// biome-ignore format: ten to a row
const MARS_SEASON = [
    -0.03, -0.017, -0.029, -0.017, -0.014, -0.006, -0.018, -0.02, -0.014, -0.03,
    -0.008, -0.04, -0.024, -0.037, -0.036, -0.032, 0.01, 0.01, -0.001, 0.044,
    0.025, -0.004, -0.016, -0.008, 0.029, -0.054, -0.033, 0.055, 0.017, 0.052,
    0.006, 0.087, 0.006, 0.064, 0.03, 0.019, -0.03, -0.017, -0.029, -0.017,
];

/** `table` at `angle` (degrees) by Stirling's formula through the fourth differences, as MH interpolate (their
 *  program takes the last first difference as 0, which moves Mars' magnitude by up to 0.002). */
function stirling(table: readonly number[], angle: number): number {
    const k = Math.floor(normalizeDegrees(angle) / 10);
    const p = normalizeDegrees(angle) / 10 - k;
    const f = (i: number) => table[k + 2 + i] as number;
    const [d1, d2, d3, d4] = [f(-1) - f(-2), f(0) - f(-1), f(1) - f(0), f(2) - f(1)];
    const [s1, s2, s3] = [d2 - d1, d3 - d2, d4 - d3];
    const [c1, c2] = [s2 - s1, s3 - s2];
    const a4 = (c2 - c1) / 24;
    const a3 = (c1 + c2) / 12;
    return polynomial(p, f(0), (d2 + d3) / 2 - a3, s2 / 2 - a4, a3, a4);
}

/**
 * Mars, MH eq. 6, with the corrections for the face Earth sees, L(λe), by the mean of the west longitudes of the points
 * under Earth and the Sun, and for the season, L(Ls), by MH's heliocentric ecliptic longitude less 85°. All in degrees.
 */
export function marsLaw(
    r: number,
    delta: number,
    i: number,
    earthLongitude: number,
    sunLongitude: number,
    heliocentricLongitude: number,
): number {
    const phaseLaw = i <= 50 ? polynomial(i, -1.601, 0.02267, -0.0001302) : polynomial(i, -0.367, -0.02573, 0.0003445);
    const face = (earthLongitude + sunLongitude) / 2 + (Math.abs(earthLongitude - sunLongitude) > 180 ? 180 : 0);
    const corrections = stirling(MARS_ROTATION, face) + stirling(MARS_SEASON, heliocentricLongitude - 85);
    return distanceModulus(r, delta) + phaseLaw + corrections;
}

/** Jupiter, MH eq. 8: Earth sees it at phase angles of 12° at most. */
export function jupiterLaw(r: number, delta: number, i: number): number {
    return distanceModulus(r, delta) + polynomial(i, -9.395, -3.7e-4, 6.16e-4);
}

/** Saturn with its rings, MH eq. 10, from the rings' tilts to Earth and to the Sun, planetocentric, in degrees: their
 *  geometric mean is the effective tilt, 0 when the Sun lights the side Earth does not see. */
export function saturnLaw(r: number, delta: number, i: number, earthTilt: number, sunTilt: number): number {
    const tilt = earthTilt * sunTilt > 0 ? Math.sqrt(earthTilt * sunTilt) * DEG_TO_RAD : 0;
    const rings = -1.825 * Math.sin(tilt) + 0.026 * i - 0.378 * Math.sin(tilt) * Math.exp(-2.25 * i);
    return distanceModulus(r, delta) - 8.914 + rings;
}

/**
 * Uranus, MH eq. 14, from the planetographic latitudes of the points under Earth and the Sun, in degrees: brighter the
 * more of its poles they see. No dimming with the phase angle: MH find none below 3.1°, and Earth sees 3.2° at most.
 */
export function uranusLaw(r: number, delta: number, _i: number, earthLatitude: number, sunLatitude: number): number {
    return distanceModulus(r, delta) - 7.11 - 8.4e-4 * ((Math.abs(earthLatitude) + Math.abs(sunLatitude)) / 2);
}

/** Neptune, MH eq. 16 in the year `year`: 6.89 fainter than at 1 au before 1980, brightening to 7.00 by 2000,
 *  constant since. No dimming with the phase angle, below 2° from Earth. */
export function neptuneLaw(r: number, delta: number, _i: number, year: number): number {
    const own = year > 2000 ? -7.0 : year < 1980 ? -6.89 : -6.89 - 0.0054 * (year - 1980);
    return distanceModulus(r, delta) + own;
}

/** The west longitude of the point on a planet under `toward` (from its center), in degrees, for its prime meridian W
 *  measured from the node of its equator on the ICRF's, as the IAU defines it. */
function westLongitude(pole: Vector3, node: Vector3, W: number, toward: Vector3): number {
    const theta = Math.atan2(dot(toward, cross(pole, node)), dot(toward, node)) * RAD_TO_DEG;
    return normalizeDegrees(W - theta);
}

/** The planetocentric latitude of the point on a body under `toward` (from its center), in degrees, for its north
 *  pole `pole`. */
const subLatitude = (pole: Vector3, toward: Vector3) => Math.asin(dot(pole, toward) / length(toward)) * RAD_TO_DEG;
const negated = ([x, y, z]: Vector3): Vector3 => [-x, -y, -z];

export const mercuryMagnitude = (g: Geometry) => mercuryLaw(...circumstances(g));
export const venusMagnitude = (g: Geometry) => venusLaw(...circumstances(g));
export const jupiterMagnitude = (g: Geometry) => jupiterLaw(...circumstances(g));

/** Mars' magnitude at a geometry: its rotation and pole of IAU 2009 (Archinal et al. 2011) at the light's departure,
 *  the heliocentric longitude of J2000. */
export function marsMagnitude(g: Geometry): number {
    const T = julianCenturies(g.jde);
    const [ra, dec] = [317.68143 - 0.1061 * T, 52.8865 - 0.0609 * T];
    const pole = icrfToDate(g.jde, ra, dec);
    const node = icrfToDate(g.jde, ra + 90, 0);
    const W = 176.63 + 350.89198226 * (g.jde - g.lightTime - J2000);
    const earthAt = westLongitude(pole, node, W, negated(g.geocentric));
    const sunAt = westLongitude(pole, node, W, negated(g.heliocentric));
    const longitude = Math.atan2(g.heliocentric[1], g.heliocentric[0]) * RAD_TO_DEG - (5029.0966 * T) / 3600;
    return marsLaw(...circumstances(g), earthAt, sunAt, longitude);
}

/** The tilts of Saturn's rings to Earth and to the Sun (B and B' of Meeus ch. 45), planetocentric, in degrees: from
 *  the ring plane's inclination and node of the date, at the planet when its light left. */
export function saturnRingTilts(g: Geometry): [earth: number, sun: number] {
    const T = julianCenturies(g.jde);
    const i = polynomial(T, 28.075216, -0.012998, 0.000004) * DEG_TO_RAD;
    const node = polynomial(T, 169.50847, 1.394681, 0.000412) * DEG_TO_RAD;
    const pole: Vector3 = [Math.sin(i) * Math.sin(node), -Math.sin(i) * Math.cos(node), Math.cos(i)];
    return [subLatitude(pole, negated(g.geocentric)), subLatitude(pole, negated(g.heliocentric))];
}

/** Saturn's magnitude at a geometry. */
export const saturnMagnitude = (g: Geometry) => saturnLaw(...circumstances(g), ...saturnRingTilts(g));

/** Uranus' flattening and its pole, IAU 2015 (Archinal et al. 2018). */
const URANUS_FLATTENING = 0.0022927;
const URANUS_POLE = [257.311, -15.175] as const;

/** Uranus' magnitude at a geometry: the planetocentric latitudes under Earth and the Sun made planetographic (MH
 *  eq. 13). */
export function uranusMagnitude(g: Geometry): number {
    const pole = icrfToDate(g.jde, URANUS_POLE[0], URANUS_POLE[1]);
    const graphic = (toward: Vector3) =>
        Math.atan(Math.tan(subLatitude(pole, toward) * DEG_TO_RAD) / (1 - URANUS_FLATTENING) ** 2) * RAD_TO_DEG;
    return uranusLaw(...circumstances(g), graphic(negated(g.geocentric)), graphic(negated(g.heliocentric)));
}

/** Neptune's magnitude at a geometry, in its year of TT. */
export const neptuneMagnitude = (g: Geometry) => neptuneLaw(...circumstances(g), 2000 + (g.jde - J2000) / 365.25);
