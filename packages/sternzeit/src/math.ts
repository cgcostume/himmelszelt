import type { EclipticalCoords, EquatorialCoords, HorizontalCoords } from "./coords.js";

/** c0 + c1·t + c2·t² + ..., evaluated by Horner's scheme: the coefficients in the order the sources print them. */
export function polynomial(t: number, ...coefficients: number[]): number {
    return coefficients.reduceRight((sum, c) => sum * t + c, 0);
}

/** A table's rows, as its JSON lists them under `terms`, flattened into one Float64Array for fast strided loops. */
export function flatTable({ terms }: { terms: readonly (readonly number[])[] }): Float64Array {
    return Float64Array.from(terms.flat());
}

/** Multiply degrees by this for radians, and radians by {@link RAD_TO_DEG} for degrees. */
export const DEG_TO_RAD = Math.PI / 180;
/** Multiply radians by this for degrees. */
export const RAD_TO_DEG = 180 / Math.PI;

/** Normalizes an angle in degrees to the range [0, 360). */
export function normalizeDegrees(deg: number): number {
    return deg - Math.floor(deg / 360) * 360;
}

/** Fraction of a day represented by an hour/minute/second triple. */
export function dayFraction(hour: number, minute: number, second: number): number {
    return (hour + (minute + second / 60) / 60) / 24;
}

/** Arcseconds to degrees. */
export function arcsecondsToDegrees(arcseconds: number): number {
    return arcseconds / 3600;
}

/** A coordinate object read as a longitude and a latitude. */
type Spherical = EquatorialCoords | EclipticalCoords | HorizontalCoords;

function lonLat(p: Spherical): [number, number] {
    if ("rightAscension" in p) return [p.rightAscension, p.declination];
    if ("azimuth" in p) return [p.azimuth, p.altitude];
    return [p.longitude, p.latitude];
}

/** Calls `f` with both points as four numbers, from either call form. */
function spherical(f: (l1: number, b1: number, l2: number, b2: number) => number) {
    return (a: number | Spherical, b: number | Spherical, c = 0, d = 0): number => {
        if (typeof a === "number") return f(a, b as number, c, d);
        const [l1, b1] = lonLat(a);
        const [l2, b2] = lonLat(b as Spherical);
        return f(l1, b1, l2, b2);
    };
}

// Meeus 17.1's cosine loses all precision near 0 and 180 and rounds past 1 to NaN for equal points; the same angle by
// atan2 of its sine and cosine (Vincenty's form) holds at every separation.
const separation = /* @__PURE__ */ spherical((longitude1, latitude1, longitude2, latitude2) => {
    const lat1 = latitude1 * DEG_TO_RAD;
    const lat2 = latitude2 * DEG_TO_RAD;
    const dLon = (longitude2 - longitude1) * DEG_TO_RAD;
    const [sin1, cos1, sin2, cos2] = [Math.sin(lat1), Math.cos(lat1), Math.sin(lat2), Math.cos(lat2)];

    const y = Math.hypot(cos2 * Math.sin(dLon), cos1 * sin2 - sin1 * cos2 * Math.cos(dLon));
    return Math.atan2(y, sin1 * sin2 + cos1 * cos2 * Math.cos(dLon)) * RAD_TO_DEG;
});

const bearing = /* @__PURE__ */ spherical((longitude1, latitude1, longitude2, latitude2) => {
    const lat1 = latitude1 * DEG_TO_RAD;
    const lat2 = latitude2 * DEG_TO_RAD;
    const dLon = (longitude2 - longitude1) * DEG_TO_RAD;

    const y = Math.sin(dLon) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

    return normalizeDegrees(Math.atan2(y, x) * RAD_TO_DEG);
});

/** Great-circle angular separation between two spherical points, in degrees, 0 to 180. Works for any coordinate system
 *  sharing an origin (equatorial, ecliptical, horizontal): two coordinate objects of the same kind, or four numbers. */
export function angularSeparation<T extends Spherical>(point1: T, point2: NoInfer<T>): number;
export function angularSeparation(longitude1: number, latitude1: number, longitude2: number, latitude2: number): number;
export function angularSeparation(a: number | Spherical, b: number | Spherical, c?: number, d?: number): number {
    return separation(a, b, c, d);
}

/** Direction from point 1 to point 2, in degrees, 0 to 360, measured from point 1's "north" (increasing latitude)
 *  through "east" (increasing longitude): on the sky counterclockwise for equatorial and ecliptical coordinates, as
 *  Meeus counts position angles, but clockwise for horizontal ones, whose azimuth grows the other way. Together with
 *  angularSeparation it locates point 2 relative to point 1. Two coordinate objects of the same kind, or four
 *  numbers. */
export function positionAngle<T extends Spherical>(point1: T, point2: NoInfer<T>): number;
export function positionAngle(longitude1: number, latitude1: number, longitude2: number, latitude2: number): number;
export function positionAngle(a: number | Spherical, b: number | Spherical, c?: number, d?: number): number {
    return bearing(a, b, c, d);
}

/** The astronomical unit in kilometers, exactly, as the IAU defined it in 2012 and JPL's Horizons takes it: multiply a
 *  length in au by this for kilometers. A defined unit, not Earth's mean distance from the Sun. */
export const ASTRONOMICAL_UNIT_KM = 149_597_870.7;
