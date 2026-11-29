// Terms used here are explained in the himmelszelt site's glossary (site/src/data/glossary.json).
import { checkObserver } from "./checks.js";
import { EQUATORIAL_RADIUS_KM, type HorizontalCoords, type Observer } from "./coords.js";
import * as earth from "./earth.js";
import { angularSeparation, DEG_TO_RAD, normalizeDegrees, positionAngle } from "./math.js";
import * as moon from "./moon.js";
import { apparentSiderealTime, apparentSiderealTimeApprox } from "./siderealTime.js";
import * as sun from "./sun.js";
import { type AstronomicalTime, type JulianEphemerisDay, julianEphemerisDay } from "./time.js";

/**
 * The eclipse phase: a distance from the center, piecewise linear so that `[0, inner]` maps to `[0, 0.5]` and `[inner,
 * outer]` to `[0.5, 1]`, unclamped beyond. Per Limberger et al. 2012 (VMV, Sec. 3.2): inner and outer vary from eclipse
 * to eclipse, but a renderer looking the eclipse's colors up in a texture needs the boundary between them at the same
 * coordinate every time.
 */
function phase(distance: number, inner: number, outer: number): number {
    return distance <= inner ? 0.5 * (distance / inner) : 0.5 + (0.5 * (distance - inner)) / (outer - inner);
}

/** How the Moon stands over the Sun's disc for one observer at one moment, as `eclipse.solar` returns it. */
export interface SolarEclipseState {
    /** Apparent center-to-center separation between Sun and Moon as seen by the observer, in degrees, 0 to 180. */
    separation: number;
    /** Direction from the Sun's center to the Moon's center in the observer's local sky, in degrees, 0 to 360: from up
     *  (the zenith point of the Sun's disc) counterclockwise as the observer sees it, i.e. towards decreasing azimuth,
     *  as `moon.brightLimbAngle` counts. NASA's local circumstances give it as V, beside P from the north point. Which
     *  side of the Sun the Moon covers it from. */
    zenithPositionAngle: number;
    /**
     * How deep the eclipse is, not the Moon's phase (see `moon.phaseAngle` for that).
     * 0 (centered, deepest total/annular eclipse) to 1 (Sun/Moon discs just touching, first/last contact),
     * 0.5 exactly where the discs' edges align (the total/annular-to-partial boundary); above 1 means no
     * eclipse. The coordinate for a lookup texture, see `phase` above. Whether it is total or annular
     * depends on which disc is larger: compare `sun.angularDiameter` with `moon.topocentricAngularDiameter`.
     */
    phase: number;
    /**
     * The eclipse magnitude, as NASA's local circumstances give it: the fraction of the Sun's diameter the Moon covers,
     * along the line through both centers. 0 as the discs touch, 1 from totality on, (1 + k) / 2 at its center with k
     * the ratio of the diameters; negative with no eclipse. The catalogs' magnitude of a central eclipse is k itself.
     */
    magnitude: number;
}

function classifySolarEclipse(
    separation: number,
    positionAngleDeg: number,
    sunRadius: number,
    moonRadius: number,
): SolarEclipseState {
    const inner = Math.abs(sunRadius - moonRadius);
    const outer = sunRadius + moonRadius;

    return {
        separation,
        zenithPositionAngle: positionAngleDeg,
        phase: phase(separation, inner, outer),
        magnitude: (outer - separation) / (2 * sunRadius),
    };
}

/** The position angle from `a` to `b` in the observer's view, counterclockwise from the zenith: azimuth grows clockwise
 *  on the sky, so it runs negated. */
function counterclockwise(a: HorizontalCoords, b: HorizontalCoords): number {
    return positionAngle(-a.azimuth, a.altitude, -b.azimuth, b.altitude);
}

/**
 * Whether, and how much, the Moon apparently covers the Sun as seen by the observer.
 * Purely angular (apparent positions and angular diameters); doesn't predict eclipse *paths*, only whether
 * one is visible from a given place at a given time.
 */
export function solarEclipseState(time: AstronomicalTime | Date, observer: Observer): SolarEclipseState {
    checkObserver("eclipse.solar", observer);
    const [jde, s] = [julianEphemerisDay(time), apparentSiderealTime(time)];
    const sh = sun.horizontalAt(jde, s, observer);
    const { horizontal: mh, angularDiameter } = moon.horizontalAndDiameterAt(jde, s, observer);
    const separation = angularSeparation(sh.azimuth, sh.altitude, mh.azimuth, mh.altitude);
    return classifySolarEclipse(
        separation,
        counterclockwise(sh, mh),
        sun.angularDiameter(jde) / 2,
        angularDiameter / 2,
    );
}

/** Approximation of {@link solarEclipseState}, from the approximate chain. */
export function solarEclipseStateApprox(time: AstronomicalTime | Date, observer: Observer): SolarEclipseState {
    checkObserver("eclipse.solar", observer);
    const [jde, s] = [julianEphemerisDay(time), apparentSiderealTimeApprox(time)];
    const sh = sun.horizontalAtApprox(jde, s, observer);
    const { horizontal: mh, angularDiameter } = moon.horizontalAndDiameterAtApprox(jde, s, observer);
    const separation = angularSeparation(sh.azimuth, sh.altitude, mh.azimuth, mh.altitude);
    return classifySolarEclipse(
        separation,
        counterclockwise(sh, mh),
        sun.angularDiameterApprox(jde) / 2,
        angularDiameter / 2,
    );
}

/** Where the Moon stands in Earth's shadow at one moment, seen from Earth's center, as `eclipse.lunar` returns it. The
 *  shadow is the catalogs', enlarged by Earth's air after Danjon; the geometric one is given beside it. */
export interface LunarEclipseState {
    /** The Moon's angular distance from the axis of Earth's shadow, as seen geocentrically, in degrees, 0 to 180. */
    separation: number;
    /** The Moon's linear distance from the axis of Earth's shadow at the Moon's own distance, in kilometers. */
    axisOffsetKm: number;
    /** Direction from the shadow axis to the Moon, in ecliptical degrees measured from ecliptic north through
     *  increasing longitude, 0 to 360: which side of Earth's shadow the Moon is biased toward. */
    eclipticPositionAngle: number;
    /** How deep the eclipse is, not the Moon's phase (see `moon.phaseAngle` for that).
     *  0 (Moon centered on the shadow axis, deepest possible eclipse) to 1 (Moon at the outer edge of the
     *  penumbra), 0.5 exactly at the umbra/penumbra boundary; above 1 outside the penumbra (no eclipse). The
     *  coordinate for a lookup texture of the eclipse's colors, see `phase` above. */
    phase: number;
    /** The umbral magnitude as NASA's catalog gives it: the fraction of the Moon's diameter inside the umbra. 1 or more
     *  is total, below 0 the Moon is outside it. */
    umbralMagnitude: number;
    /** The penumbral magnitude: the fraction of the Moon's diameter inside the penumbra. */
    penumbralMagnitude: number;
    /** Radius of Earth's umbra (core shadow) at the Moon's distance, in kilometers, enlarged after Danjon. */
    umbraRadiusKm: number;
    /** Radius of Earth's penumbra (partial shadow) at the Moon's distance, in kilometers, enlarged after Danjon. */
    penumbraRadiusKm: number;
    /** Radius of the umbra cast by a sphere of Earth's mean radius without air, in kilometers. */
    geometricUmbraRadiusKm: number;
    /** Radius of the penumbra cast by a sphere of Earth's mean radius without air, in kilometers. */
    geometricPenumbraRadiusKm: number;
}

/** Danjon's 1 + 1/85 - 1/594: Earth's air taken as an opaque layer, and its flattening at 45° of latitude. */
const DANJON_ENLARGEMENT = 1 + 1 / 85 - 1 / 594;

/**
 * Earth's umbra and penumbra at the Moon's distance, in kilometers. Enlarged after Danjon, as NASA's Five Millennium
 * Catalog of Lunar Eclipses takes them (https://eclipse.gsfc.nasa.gov/LEcat5/shadow.html): the angular radii
 * 1.01 π_M ∓ s_S + π_S, with π_M and π_S the Moon's and the Sun's equatorial horizontal parallax and s_S the Sun's
 * semidiameter. Geometric: the cones the Sun casts behind a sphere of Earth's mean radius.
 */
function shadowRadii(sunDistanceKm: number, moonDistanceKm: number) {
    const moonParallax = Math.asin(EQUATORIAL_RADIUS_KM / moonDistanceKm);
    const sunParallax = Math.asin(EQUATORIAL_RADIUS_KM / sunDistanceKm);
    const sunSemidiameter = Math.asin(sun.MEAN_RADIUS_KM / sunDistanceKm);
    const umbraHalfAngle = Math.atan((sun.MEAN_RADIUS_KM - earth.MEAN_RADIUS_KM) / sunDistanceKm);
    const penumbraHalfAngle = Math.atan((sun.MEAN_RADIUS_KM + earth.MEAN_RADIUS_KM) / sunDistanceKm);
    return {
        umbraKm: (DANJON_ENLARGEMENT * moonParallax - sunSemidiameter + sunParallax) * moonDistanceKm,
        penumbraKm: (DANJON_ENLARGEMENT * moonParallax + sunSemidiameter + sunParallax) * moonDistanceKm,
        geometricUmbraKm: earth.MEAN_RADIUS_KM - moonDistanceKm * Math.tan(umbraHalfAngle),
        geometricPenumbraKm: earth.MEAN_RADIUS_KM + moonDistanceKm * Math.tan(penumbraHalfAngle),
    };
}

function classifyLunarEclipse(
    separation: number,
    axisOffsetKm: number,
    positionAngleDeg: number,
    radii: ReturnType<typeof shadowRadii>,
): LunarEclipseState {
    const r = moon.MEAN_RADIUS_KM;
    const { umbraKm, penumbraKm } = radii;

    return {
        separation,
        axisOffsetKm,
        eclipticPositionAngle: positionAngleDeg,
        phase: phase(axisOffsetKm / r, umbraKm / r, penumbraKm / r),
        umbralMagnitude: (umbraKm + r - axisOffsetKm) / (2 * r),
        penumbralMagnitude: (penumbraKm + r - axisOffsetKm) / (2 * r),
        umbraRadiusKm: umbraKm,
        penumbraRadiusKm: penumbraKm,
        geometricUmbraRadiusKm: radii.geometricUmbraKm,
        geometricPenumbraRadiusKm: radii.geometricPenumbraKm,
    };
}

/**
 * Whether, and how much, the Moon passes through Earth's shadow, enlarged after Danjon as NASA's catalog takes it: the
 * kind of all 228 eclipses of 2001 to 2100 as the catalog has it, the magnitudes within 0.003. Purely geocentric:
 * unlike solarEclipseState, whether a lunar eclipse *occurs* doesn't depend on the observer, only whether it's
 * *visible* does (the Moon needs to be above the local horizon, see moon.horizontalPosition).
 */
export function lunarEclipseState(jde: JulianEphemerisDay): LunarEclipseState {
    // The shadow points away from the apparent Sun: aberration is the light time the shadow's light was underway, and
    // both longitudes are then referred to the true equinox of the date.
    const shadowAxisLongitude = normalizeDegrees(sun.apparentLongitude(jde) + 180);
    const shadowAxisLatitude = -sun.apparentEclipticalPosition(jde).latitude;
    const moonPosition = moon.apparentEclipticalPosition(jde);
    const { longitude, latitude } = moonPosition;
    const offsetDeg = angularSeparation(longitude, latitude, shadowAxisLongitude, shadowAxisLatitude);
    const direction = positionAngle(shadowAxisLongitude, shadowAxisLatitude, longitude, latitude);

    const moonDistanceKm = moon.distance(jde);
    const radii = shadowRadii(sun.distance(jde), moonDistanceKm);

    return classifyLunarEclipse(offsetDeg, offsetDeg * DEG_TO_RAD * moonDistanceKm, direction, radii);
}

/** Approximation of {@link lunarEclipseState}, from the approximate chain. */
export function lunarEclipseStateApprox(jde: JulianEphemerisDay): LunarEclipseState {
    const shadowAxisLongitude = normalizeDegrees(sun.apparentLongitudeApprox(jde) + 180);
    const { longitude, latitude } = moon.apparentEclipticalPositionApprox(jde);
    const offsetDeg = angularSeparation(longitude, latitude, shadowAxisLongitude, 0);
    const direction = positionAngle(shadowAxisLongitude, 0, longitude, latitude);

    const moonDistanceKm = moon.distanceApprox(jde);
    const radii = shadowRadii(sun.distanceApprox(jde), moonDistanceKm);

    return classifyLunarEclipse(offsetDeg, offsetDeg * DEG_TO_RAD * moonDistanceKm, direction, radii);
}
