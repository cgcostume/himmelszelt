// Terms used here are explained in the himmelszelt site's glossary (site/src/data/glossary.json).
// Where a catalog star stands tonight: proper motion and precession carry its J2000 position to the date (Meeus ch. 21),
// and one rotation carries the whole catalog from the J2000 equatorial frame into the observer's ENU frame, for a
// renderer that draws thousands of stars on the GPU (`@himmelszelt/sternenheer`). The catalog itself ships with that
// package; here is the math only.
import {
    type EquatorialCoords,
    equatorialToHorizontal,
    equatorialToHorizontalMatrix,
    equatorialToVector,
    type HorizontalCoords,
    type Matrix3,
    type Observer,
    type Vector3,
    vectorToEquatorial,
} from "./coords.js";
import * as earth from "./earth.js";
import { DEG_TO_RAD, normalizeDegrees } from "./math.js";
import { apparentSiderealTime, apparentSiderealTimeApprox } from "./siderealTime.js";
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
/** `a` times `b`, both column major: `b` applied first. */
export function multiplyMatrix3(a: ArrayLike<number>, b: ArrayLike<number>): Matrix3 {
    const m = new Float32Array(9);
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
    const { zeta, z, theta } = precessionAngles(jde);
    return multiplyMatrix3(
        multiplyMatrix3(rotationZ(z * DEG_TO_RAD), rotationY(-theta * DEG_TO_RAD)),
        rotationZ(zeta * DEG_TO_RAD),
    );
}

/** `precessionMatrix` with the angles as Jensen et al. 2001 approximate them, linear in the centuries: ζ and z as
 *  0.01118 T, θ as 0.00972 T, in radians. Within an arcsecond of Meeus' over a century. */
export function precessionMatrixApprox(jde: JulianEphemerisDay): Matrix3 {
    const T = julianCenturies(jde);
    return multiplyMatrix3(multiplyMatrix3(rotationZ(0.01118 * T), rotationY(-0.00972 * T)), rotationZ(0.01118 * T));
}

/** The rotation from the mean equator and equinox of the date to the true ones, by the nutation, per Meeus ch. 23: to
 *  the ecliptic at the mean obliquity (ε0), along it by Δψ, and back at the true obliquity (ε). Up to about 17". */
function nutationMatrix(meanObliquity: number, longitudeNutation: number, trueObliquity: number): Matrix3 {
    const [e0, psi, e] = [meanObliquity * DEG_TO_RAD, longitudeNutation * DEG_TO_RAD, trueObliquity * DEG_TO_RAD];
    return multiplyMatrix3(multiplyMatrix3(rotationX(e), rotationZ(psi)), rotationX(-e0));
}

/** From J2000 to the true equator and equinox of the date: the precession, then the nutation. */
function trueOfDateMatrix(jde: JulianEphemerisDay): Matrix3 {
    const nutation = nutationMatrix(earth.meanObliquity(jde), earth.longitudeNutation(jde), earth.trueObliquity(jde));
    return multiplyMatrix3(nutation, precessionMatrix(jde));
}

/** Approximation of {@link trueOfDateMatrix}, from the approximate chain. */
function trueOfDateMatrixApprox(jde: JulianEphemerisDay): Matrix3 {
    const e0 = earth.meanObliquityApprox(jde);
    const nutation = nutationMatrix(e0, earth.longitudeNutationApprox(jde), earth.trueObliquityApprox(jde));
    return multiplyMatrix3(nutation, precessionMatrixApprox(jde));
}

/** A catalog star's J2000 position moved by its proper motion to the date, in degrees. */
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
 * Where a catalog star stands at the date: its proper motion applied, then the precession from J2000.0 to the mean
 * equinox of the date, per Meeus ch. 21, in degrees. Nutation and aberration, up to 20 arcseconds each, are left out,
 * as a renderer's pixels are coarser than that; `equatorialToHorizontal` with the apparent sidereal time then puts the
 * star in the sky. A whole catalog is better moved at once by `horizontalMatrix`.
 */
export function apparentPosition(star: CatalogStar, jde: JulianEphemerisDay): EquatorialCoords {
    return vectorToEquatorial(applyMatrix3(precessionMatrix(jde), equatorialToVector(properMotion(star, jde))));
}

/** `apparentPosition` with the approximate precession. */
export function apparentPositionApprox(star: CatalogStar, jde: JulianEphemerisDay): EquatorialCoords {
    return vectorToEquatorial(applyMatrix3(precessionMatrixApprox(jde), equatorialToVector(properMotion(star, jde))));
}

/** A catalog star's azimuth and altitude at the time and place, in degrees, azimuth 0 to 360, altitude -90 to 90: its
 *  `apparentPosition` moved on by the nutation to the true equinox, which the apparent sidereal time counts from.
 *  Aberration, up to 20.5", is left out. The true altitude, without refraction. */
export function horizontalPosition(
    star: CatalogStar,
    time: AstronomicalTime | Date,
    observer: Observer,
): HorizontalCoords {
    const jde = julianEphemerisDay(time);
    const ofDate = applyMatrix3(trueOfDateMatrix(jde), equatorialToVector(properMotion(star, jde)));
    return equatorialToHorizontal(vectorToEquatorial(ofDate), apparentSiderealTime(time), observer);
}

/** `horizontalPosition` with the approximate precession, nutation and sidereal time. */
export function horizontalPositionApprox(
    star: CatalogStar,
    time: AstronomicalTime | Date,
    observer: Observer,
): HorizontalCoords {
    const jde = julianEphemerisDay(time);
    const ofDate = applyMatrix3(trueOfDateMatrixApprox(jde), equatorialToVector(properMotion(star, jde)));
    return equatorialToHorizontal(vectorToEquatorial(ofDate), apparentSiderealTimeApprox(time), observer);
}

/**
 * The one rotation that turns a J2000 catalog into tonight's sky: the precession to the date, the nutation to the true
 * equator and equinox, then the turn of Earth by the apparent sidereal time, into the observer's ENU frame. A star's
 * J2000 vector (`equatorialToVector`) times it is the direction to look in, as `horizontalToDirection` gives it for a
 * single star. Proper motion is the star's own and stays per star; aberration, up to 20.5", is left out.
 */
export function horizontalMatrix(time: AstronomicalTime | Date, observer: Observer): Matrix3 {
    const jde = julianEphemerisDay(time);
    return multiplyMatrix3(equatorialToHorizontalMatrix(apparentSiderealTime(time), observer), trueOfDateMatrix(jde));
}

/** `horizontalMatrix` with the approximate precession, nutation and sidereal time. */
export function horizontalMatrixApprox(time: AstronomicalTime | Date, observer: Observer): Matrix3 {
    const jde = julianEphemerisDay(time);
    const s = apparentSiderealTimeApprox(time);
    return multiplyMatrix3(equatorialToHorizontalMatrix(s, observer), trueOfDateMatrixApprox(jde));
}
