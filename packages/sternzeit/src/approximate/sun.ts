// The Sun: its orbital elements, apparent position, distance and size, and where it stands in the observer's sky.
// Approximate, with the same names and signatures as `../precise/sun.ts`.

export {
    ASTRONOMICAL_TWILIGHT,
    CIVIL_TWILIGHT,
    NAUTICAL_TWILIGHT,
    sunAltitudeCrossingApprox as altitudeCrossing,
    sunRisingApprox as rising,
    sunSettingApprox as setting,
    sunTransitApprox as transit,
} from "../events.js";
export {
    angularDiameterApprox as angularDiameter,
    apparentEclipticalPositionApprox as apparentEclipticalPosition,
    apparentLongitudeApprox as apparentLongitude,
    apparentPositionApprox as apparentPosition,
    directionApprox as direction,
    distanceApprox as distance,
    equationOfCenterApprox as equationOfCenter,
    equatorialHorizontalParallaxApprox as equatorialHorizontalParallax,
    horizontalPositionApprox as horizontalPosition,
    MEAN_RADIUS_KM,
    meanAnomalyApprox as meanAnomaly,
    meanLongitudeApprox as meanLongitude,
    topocentricPositionApprox as topocentricPosition,
    trueAnomalyApprox as trueAnomaly,
    trueLongitudeApprox as trueLongitude,
} from "../sun.js";
