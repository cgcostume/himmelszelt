// Stars: proper motion, precession, nutation and aberration from a J2000 catalog to the date, the one rotation that
// turns a whole catalog into the observer's sky, and the aberration a shader adds per star.
export {
    aberration,
    apparentPosition,
    applyMatrix3,
    horizontalMatrix,
    horizontalPosition,
    meanPosition,
    precessionAngles,
    precessionMatrix,
    properMotion,
} from "../stars.js";
