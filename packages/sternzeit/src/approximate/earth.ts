// Earth: its radii, nutation and the obliquity of the ecliptic, the eccentricity of its orbit, and refraction and the
// horizon's dip at the observer. Approximate, with the same names and signatures as `../precise/earth.ts`.
export { EQUATORIAL_RADIUS_KM } from "../coords.js";
export {
    airDensityRatio,
    airPressureRatio,
    altitudeAboveVisibleHorizon,
    apparentAltitude,
    atmosphericRefraction,
    atmosphericRefractionFromApparent,
    horizonDipApprox as horizonDip,
    longitudeNutationApprox as longitudeNutation,
    MEAN_RADIUS_KM,
    meanObliquityApprox as meanObliquity,
    obliquityNutationApprox as obliquityNutation,
    orbitEccentricityApprox as orbitEccentricity,
    PRESSURE_SCALE_HEIGHT_M,
    refractedHorizonDip,
    trueObliquityApprox as trueObliquity,
    visibleHorizonTrueAltitude,
} from "../earth.js";
export { GEOMETRIC_ALBEDO } from "../earthshine.js";
