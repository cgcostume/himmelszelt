// biome-ignore-all assist/source/organizeImports: exports are hand-grouped by domain, not alphabetical
// The precise entry, after Meeus, the Sun by VSOP87. `./approx` exports the same names with the same signatures, after
// Jensen et al.

// Math auxiliaries, generic enough to be useful to any consumer, not just internally.
export {
    angularSeparation,
    ASTRONOMICAL_UNIT_KM,
    DEG_TO_RAD,
    normalizeDegrees,
    positionAngle,
    RAD_TO_DEG,
} from "./math.js";

// Coordinate systems.
export type {
    Direction,
    EclipticalCoords,
    EquatorialCoords,
    HorizontalCoords,
    Matrix3,
    Observer,
    Vector3,
} from "./coords.js";
export type { RefractionConditions } from "./earth.js";
export {
    eclipticalToEquatorial,
    equatorialToHorizontal,
    equatorialToHorizontalMatrix,
    equatorialToTopocentric,
    equatorialToVector,
    horizontalToDirection,
    vectorToEquatorial,
} from "./coords.js";

// Time and Julian Day.
export type { AstronomicalTime, JulianCenturies, JulianDay, JulianEphemerisDay } from "./time.js";
export {
    J2000,
    dateFromJulianDay,
    fromDate,
    fromJulianDay,
    julianDay,
    julianDay0UT,
    julianDayFromDate,
    julianEphemerisDay,
    deltaT,
    modifiedJulianDay,
    toDate,
    toUTC,
} from "./time.js";

// Sidereal time.
export { meanSiderealTime as siderealTime, apparentSiderealTime } from "./siderealTime.js";

export type { MoonLibration } from "./moon.js";
export type { SolarEclipseState, LunarEclipseState } from "./eclipse.js";
export type {
    CrossingDirection,
    EclipseSearchOptions,
    Lunation,
    LunarEclipse,
    LunarEclipseKind,
    MoonPhase,
    RiseSetOptions,
    SolarEclipse,
    SolarEclipseKind,
} from "./events.js";
export type { CatalogStar } from "./stars.js";

/** Earth: its radii, nutation and the obliquity of the ecliptic, the eccentricity of its orbit, and refraction and the
 *  horizon's dip at the observer. */
export * as earth from "./precise/earth.js";
/** The Sun: its orbital elements, apparent position, distance and size, and where it stands in the observer's sky. */
export * as sun from "./precise/sun.js";
/** The Moon: its mean elements, position, distance and size, librations, phase, and where it stands in the observer's
 *  sky. */
export * as moon from "./precise/moon.js";
/** Eclipses: how deep a solar eclipse is for one observer (`solar`), and how deep the Moon stands in Earth's shadow
 *  (`lunar`). */
export * as eclipse from "./precise/eclipse.js";
/** Stars: proper motion and precession from a J2000 catalog to the date, and the one rotation that turns a whole
 *  catalog into the observer's sky. */
export * as stars from "./precise/stars.js";
/** The planets, Mercury to Neptune, each its own namespace (`planets.mars`): position, distance and size, phase,
 *  magnitude, and where each stands in the observer's sky. */
export * as planets from "./precise/planets.js";
