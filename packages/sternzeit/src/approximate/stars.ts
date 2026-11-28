// Stars: proper motion and precession from a J2000 catalog to the date, and the one rotation that turns a whole catalog
// into the observer's sky. Approximate, with the same names and signatures as `../precise/stars.ts`.
export {
    apparentPositionApprox as apparentPosition,
    applyMatrix3,
    horizontalMatrixApprox as horizontalMatrix,
    horizontalPositionApprox as horizontalPosition,
    precessionAngles,
    precessionMatrixApprox as precessionMatrix,
    properMotion,
} from "../stars.js";
