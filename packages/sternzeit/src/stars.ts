// Terms used here are explained in the himmelszelt site's glossary (site/src/data/glossary.json).
// Where a catalog star stands tonight: proper motion, precession and nutation carry its J2000 position to the date and
// aberration to where it is seen (Meeus ch. 21 and 23), and one rotation carries the whole catalog from the J2000
// equatorial frame into the observer's ENU frame, for a renderer that draws thousands of stars on the GPU
// (`@himmelszelt/sternenheer`). The catalog itself ships with that package; here is the math only.
import { checkObserver } from "./checks.js";
import {
    EQUATORIAL_RADIUS_KM,
    type EquatorialCoords,
    equatorialToHorizontal,
    equatorialToVector,
    type HorizontalCoords,
    horizonRotation,
    type Matrix3,
    type Observer,
    observerGeocentric,
    type Vector3,
    vectorToEquatorial,
} from "./coords.js";
import * as earth from "./earth.js";
import { DEG_TO_RAD, normalizeDegrees } from "./math.js";
import { apparentSiderealTime, apparentSiderealTimeApprox } from "./siderealTime.js";
import * as sun from "./sun.js";
import { type AstronomicalTime, J2000, type JulianEphemerisDay, julianCenturies, julianEphemerisDay } from "./time.js";

/** A star as a catalog lists it: its position at equinox J2000.0 and its own motion across the sky. */
export interface CatalogStar extends EquatorialCoords {
    /** Annual proper motion in right ascension, in arcseconds per year, on the sky (μα cos δ), as the Yale Bright
     *  Star Catalogue and Hipparcos list it. */
    properMotionRightAscension: number;
    /** Annual proper motion in declination, in arcseconds per year. */
    properMotionDeclination: number;
}

const rotationZ = (angle: number): number[] => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [c, s, 0, -s, c, 0, 0, 0, 1];
};
const rotationY = (angle: number): number[] => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [c, 0, -s, 0, 1, 0, s, 0, c];
};
const rotationX = (angle: number): number[] => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [1, 0, 0, 0, c, s, 0, -s, c];
};
/** `a` times `b`, both column major: `b` applied first. In double precision: a `Matrix3`'s single precision would cost
 *  up to 0.2" over a chain of rotations, so only the matrices handed out are rounded to it. */
export function multiplyMatrix3(a: ArrayLike<number>, b: ArrayLike<number>): number[] {
    const m = new Array<number>(9);
    for (let column = 0; column < 3; column++) {
        for (let row = 0; row < 3; row++) {
            let sum = 0;
            for (let k = 0; k < 3; k++) sum += (a[k * 3 + row] ?? 0) * (b[column * 3 + k] ?? 0);
            m[column * 3 + row] = sum;
        }
    }
    return m;
}
/** `m`, column major, applied to a vector. */
export function applyMatrix3(m: ArrayLike<number>, [x, y, z]: Vector3): Vector3 {
    return [
        (m[0] ?? 0) * x + (m[3] ?? 0) * y + (m[6] ?? 0) * z,
        (m[1] ?? 0) * x + (m[4] ?? 0) * y + (m[7] ?? 0) * z,
        (m[2] ?? 0) * x + (m[5] ?? 0) * y + (m[8] ?? 0) * z,
    ];
}

/**
 * The three angles of the precession from J2000.0 to the mean equinox of the date, ζ, z and θ, in degrees, per Meeus
 * 21.2: the slow turning of Earth's axis, about 50 arcseconds a year, which moves every star's coordinates by far more
 * than its own motion does.
 */
export function precessionAngles(jde: JulianEphemerisDay): { zeta: number; z: number; theta: number } {
    const T = julianCenturies(jde);
    const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) / 3600;
    const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) / 3600;
    const theta = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) / 3600;
    return { zeta, z, theta };
}

/** The rotation from the J2000.0 equatorial frame to the mean equator and equinox of the date, Meeus 21.4 as a
 *  matrix: a J2000 catalog vector times it points where the star's precessed coordinates say. */
export function precessionMatrix(jde: JulianEphemerisDay): Matrix3 {
    return new Float32Array(precession(jde));
}

function precession(jde: JulianEphemerisDay): number[] {
    const { zeta, z, theta } = precessionAngles(jde);
    return multiplyMatrix3(
        multiplyMatrix3(rotationZ(z * DEG_TO_RAD), rotationY(-theta * DEG_TO_RAD)),
        rotationZ(zeta * DEG_TO_RAD),
    );
}

/** `precessionMatrix` with the angles as Jensen et al. 2001 approximate them, linear in the centuries: ζ and z as
 *  0.01118 T, θ as 0.00972 T, in radians. Within 1.1" of Meeus' at 1900 and 2.1" at 2100. */
export function precessionMatrixApprox(jde: JulianEphemerisDay): Matrix3 {
    return new Float32Array(precessionApprox(jde));
}

function precessionApprox(jde: JulianEphemerisDay): number[] {
    const T = julianCenturies(jde);
    return multiplyMatrix3(multiplyMatrix3(rotationZ(0.01118 * T), rotationY(-0.00972 * T)), rotationZ(0.01118 * T));
}

/** The rotation from the mean equator and equinox of the date to the true ones, by the nutation, per Meeus ch. 23: to
 *  the ecliptic at the mean obliquity (ε0), along it by Δψ, and back at the true obliquity (ε). Up to 19". */
function nutationMatrix(meanObliquity: number, longitudeNutation: number, trueObliquity: number): number[] {
    const [e0, psi, e] = [meanObliquity * DEG_TO_RAD, longitudeNutation * DEG_TO_RAD, trueObliquity * DEG_TO_RAD];
    return multiplyMatrix3(multiplyMatrix3(rotationX(e), rotationZ(psi)), rotationX(-e0));
}

/** From J2000 to the true equator and equinox of the date: the precession, then the nutation. */
function trueOfDateMatrix(jde: JulianEphemerisDay): number[] {
    const nutation = nutationMatrix(earth.meanObliquity(jde), earth.longitudeNutation(jde), earth.trueObliquity(jde));
    return multiplyMatrix3(nutation, precession(jde));
}

/** Approximation of {@link trueOfDateMatrix}, from the approximate chain. */
function trueOfDateMatrixApprox(jde: JulianEphemerisDay): number[] {
    const e0 = earth.meanObliquityApprox(jde);
    const nutation = nutationMatrix(e0, earth.longitudeNutationApprox(jde), earth.trueObliquityApprox(jde));
    return multiplyMatrix3(nutation, precessionApprox(jde));
}

/** A catalog star's J2000 position moved by its proper motion to the date, in degrees, linearly in right ascension and
 *  declination as Meeus ch. 21 applies it: exact enough for some centuries away from the poles. */
export function properMotion(star: CatalogStar, jde: JulianEphemerisDay): EquatorialCoords {
    const years = (jde - J2000) / 365.25;
    const cosDeclination = Math.cos(star.declination * DEG_TO_RAD);
    return {
        rightAscension: normalizeDegrees(
            star.rightAscension + (star.properMotionRightAscension * years) / 3600 / Math.max(cosDeclination, 1e-9),
        ),
        declination: star.declination + (star.properMotionDeclination * years) / 3600,
    };
}

/**
 * The mean place of a catalog star at the date, in degrees: its proper motion applied, then the precession from J2000.0
 * to the mean equator and equinox of the date, per Meeus ch. 21. Without the nutation (up to 19.0") and the aberration
 * (up to 20.5"), so it goes with neither sidereal time: the mean one is off by up to 9.9", the apparent one by up to
 * 19.0". {@link apparentPosition} adds both; a whole catalog is better turned at once by `horizontalMatrix`.
 */
export function meanPosition(star: CatalogStar, jde: JulianEphemerisDay): EquatorialCoords {
    return vectorToEquatorial(applyMatrix3(precession(jde), equatorialToVector(properMotion(star, jde))));
}

/** `meanPosition` with the approximate precession. */
export function meanPositionApprox(star: CatalogStar, jde: JulianEphemerisDay): EquatorialCoords {
    return vectorToEquatorial(applyMatrix3(precessionApprox(jde), equatorialToVector(properMotion(star, jde))));
}

/** Earth's velocity over the speed of light in the equatorial frame of the date, up to 1.0e-4: what annual aberration
 *  adds to a unit vector towards a star. */
function annualAberration(jde: JulianEphemerisDay): Vector3 {
    return eclipticToEquator(sun.earthVelocityOverLight(jde), earth.trueObliquity(jde));
}

function annualAberrationApprox(jde: JulianEphemerisDay): Vector3 {
    return eclipticToEquator(sun.earthVelocityOverLightApprox(jde), earth.trueObliquityApprox(jde));
}

function eclipticToEquator([x, y, z]: Vector3, obliquity: number): Vector3 {
    const [c, s] = [Math.cos(obliquity * DEG_TO_RAD), Math.sin(obliquity * DEG_TO_RAD)];
    return [x, c * y - s * z, s * y + c * z];
}

/** `v` plus `a`, normalized: a direction moved by aberration, to first order in `a`, which is within 1e-8 here. */
function aberrated(v: Vector3, [ax, ay, az]: Vector3): Vector3 {
    const [x, y, z] = [v[0] + ax, v[1] + ay, v[2] + az];
    const length = Math.hypot(x, y, z);
    return [x / length, y / length, z / length];
}

/**
 * The apparent place of a catalog star at the date, in degrees, as seen from Earth's center: its {@link meanPosition}
 * moved to the true equator and equinox by the nutation, then by the annual aberration, Earth's velocity over the
 * speed of light, per Meeus ch. 23 (as a vector, the eccentricity terms included): within 0.06" of Ron and Vondrák's
 * series there. The place the apparent sidereal time goes with. Parallax (under 0.8") and the bending of light by the
 * Sun (under 0.01" away from it) are left out.
 */
export function apparentPosition(star: CatalogStar, jde: JulianEphemerisDay): EquatorialCoords {
    const trueOfDate = applyMatrix3(trueOfDateMatrix(jde), equatorialToVector(properMotion(star, jde)));
    return vectorToEquatorial(aberrated(trueOfDate, annualAberration(jde)));
}

/** `apparentPosition` with the approximate precession, nutation and Sun. */
export function apparentPositionApprox(star: CatalogStar, jde: JulianEphemerisDay): EquatorialCoords {
    const trueOfDate = applyMatrix3(trueOfDateMatrixApprox(jde), equatorialToVector(properMotion(star, jde)));
    return vectorToEquatorial(aberrated(trueOfDate, annualAberrationApprox(jde)));
}

/** A catalog star's azimuth and altitude at the time and place, in degrees, azimuth 0 to 360, altitude -90 to 90: its
 *  {@link apparentPosition} turned by the apparent sidereal time. The true altitude, without refraction, and without
 *  the diurnal aberration (under 0.33"). */
export function horizontalPosition(
    star: CatalogStar,
    time: AstronomicalTime | Date,
    observer: Observer,
): HorizontalCoords {
    checkObserver("stars.horizontalPosition", observer);
    return equatorialToHorizontal(
        apparentPosition(star, julianEphemerisDay(time)),
        apparentSiderealTime(time),
        observer,
    );
}

/** `horizontalPosition` with the approximate precession, nutation, Sun and sidereal time. */
export function horizontalPositionApprox(
    star: CatalogStar,
    time: AstronomicalTime | Date,
    observer: Observer,
): HorizontalCoords {
    checkObserver("stars.horizontalPosition", observer);
    const at = apparentPositionApprox(star, julianEphemerisDay(time));
    return equatorialToHorizontal(at, apparentSiderealTimeApprox(time), observer);
}

/** Earth's rotation, in radians per second of UT1 (IERS Conventions): the observer's own speed over the light's. */
const EARTH_ROTATION_RAD_PER_S = 7.292115e-5;
const LIGHT_KM_PER_S = 299_792.458;

/**
 * Aberration as a vector in the observer's ENU frame (x east, y north, z up): the observer's velocity over the speed of
 * light, Earth's around the Sun (annual, up to 20.5") and the observer's around Earth's axis (diurnal, up to 0.32" on
 * the equator, 0.34" at 408 km, for an observer turning with Earth: one in orbit, at 7.7 km/s, has up to 5.3" of its
 * own, which this leaves out). Aberration moves every star towards the point the observer moves to, by a different
 * angle for each, so it cannot be part of `horizontalMatrix`; a shader adds this to a star's direction before
 * normalizing, `normalize(M * s + a)`, exact to a thousandth of an arc second. About 1e-4 long. Between stars it is
 * invisible, 0.36" per degree of field at most; it shows only against the Sun and the Moon, whose places have no annual
 * aberration of their own: a ninetieth of the Moon's diameter.
 */
export function aberration(time: AstronomicalTime | Date, observer: Observer): Vector3 {
    checkObserver("stars.aberration", observer);
    return aberrationAt(annualAberration(julianEphemerisDay(time)), apparentSiderealTime(time), observer);
}

/** Approximation of {@link aberration}, from the approximate chain. */
export function aberrationApprox(time: AstronomicalTime | Date, observer: Observer): Vector3 {
    checkObserver("stars.aberration", observer);
    return aberrationAt(annualAberrationApprox(julianEphemerisDay(time)), apparentSiderealTimeApprox(time), observer);
}

function aberrationAt(annual: Vector3, siderealTime: number, observer: Observer): Vector3 {
    const [x, y, z] = applyMatrix3(horizonRotation(siderealTime, observer), annual);
    // The observer moves east at ω times the distance from the axis, ρ cos φ' equatorial radii.
    const { rhoCosPhi } = observerGeocentric(observer.latitude, observer.heightM ?? 0);
    const diurnal = (EARTH_ROTATION_RAD_PER_S * rhoCosPhi * EQUATORIAL_RADIUS_KM) / LIGHT_KM_PER_S;
    return [x + diurnal, y, z];
}

/**
 * The one rotation that turns a J2000 catalog into tonight's sky: the precession to the date, the nutation to the true
 * equator and equinox, then the turn of Earth by the apparent sidereal time, into the observer's ENU frame. A star's
 * J2000 vector (`equatorialToVector`) times it is the direction to look in, as `horizontalToDirection` gives it for a
 * single star. Proper motion is the star's own and stays per star; aberration, up to 20.5", cannot be a rotation and is
 * `aberration`'s, added per star.
 */
export function horizontalMatrix(time: AstronomicalTime | Date, observer: Observer): Matrix3 {
    checkObserver("stars.horizontalMatrix", observer);
    const turn = horizonRotation(apparentSiderealTime(time), observer);
    return new Float32Array(multiplyMatrix3(turn, trueOfDateMatrix(julianEphemerisDay(time))));
}

/** `horizontalMatrix` with the approximate precession, nutation and sidereal time. */
export function horizontalMatrixApprox(time: AstronomicalTime | Date, observer: Observer): Matrix3 {
    checkObserver("stars.horizontalMatrix", observer);
    const s = apparentSiderealTimeApprox(time);
    return new Float32Array(
        multiplyMatrix3(horizonRotation(s, observer), trueOfDateMatrixApprox(julianEphemerisDay(time))),
    );
}
