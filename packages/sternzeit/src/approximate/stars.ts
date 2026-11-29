// Stars: proper motion, precession, nutation and aberration from a J2000 catalog to the date, the one rotation that
// turns a whole catalog into the observer's sky, and the aberration a shader adds per star. Approximate, with the same
// names and signatures as `../precise/stars.ts`.
export {
    aberrationApprox as aberration,
    apparentPositionApprox as apparentPosition,
    applyMatrix3,
    horizontalMatrixApprox as horizontalMatrix,
    horizontalPositionApprox as horizontalPosition,
    meanPositionApprox as meanPosition,
    precessionAngles,
    precessionMatrixApprox as precessionMatrix,
    properMotion,
} from "../stars.js";
