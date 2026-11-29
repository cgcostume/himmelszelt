// The views the cloudscape's repetition is shown by, and the pass a picture is drawn with unless it says otherwise.
import { gw } from "./lib.mjs";

const { mediocris, stratocumulus } = gw.CLOUDSCAPE_TYPES;

/** The medium quality's volume, at the full frame: the clouds as the hero's desktop has them, without the high sheet. */
export const PASS = { grid: { size: 256, layers: 64 }, maxSteps: 256, nearLightSamples: 2, scale: 1 };

export const SHOTS = {
    /** From a rooftop towards the horizon, the sun behind the left shoulder: the rows the owner saw. */
    horizon: {
        camera: { azimuth: 0, altitude: 13, fov: 75, heightM: 20 },
        sun: [220, 40],
        ev100: 14.5,
        cloudscape: mediocris.shape,
    },
    /** From an airliner's height down onto the field. */
    above: {
        camera: { azimuth: 20, altitude: -14, fov: 60, heightM: 10000 },
        sun: [220, 40],
        ev100: 14.5,
        cloudscape: mediocris.shape,
    },
    /** A closed deck of stratocumulus, from below. */
    overcast: {
        camera: { azimuth: 20, altitude: 9, fov: 75, heightM: 20 },
        sun: [220, 40],
        ev100: 13,
        cloudscape: stratocumulus.shape,
    },
    /** The same deck from above, where its lumps show. */
    deck: {
        camera: { azimuth: 20, altitude: -12, fov: 60, heightM: 6000 },
        sun: [220, 40],
        ev100: 14.5,
        cloudscape: stratocumulus.shape,
    },
    /** A low sun from the side, from a little above the tops: long shadows of cloud on cloud. */
    sunset: {
        camera: { azimuth: 20, altitude: -9, fov: 70, heightM: 6000 },
        sun: [285, 5],
        ev100: 12.5,
        cloudscape: mediocris.shape,
    },
};

export const OUT =
    process.env.OUT ??
    "/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/gw-tiling/";
