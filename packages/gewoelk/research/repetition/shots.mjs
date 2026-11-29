// The views the study is shown by, and the pass every picture is drawn with unless it says otherwise.
import { labelClouds } from "./labels.mjs";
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

/** Each idea: the overrides its pass is made with, and what it changes of a shot's cloudscape. */
export const IDEAS = {
    today: { study: {} },
    bend: { study: { GW_STUDY_BEND: 1.6, GW_STUDY_BEND_ACROSS: 60 } },
    // Four clouds in ten left out of every copy, the rest up to a quarter smaller; more of them built, so as many stay.
    drop: {
        study: { GW_STUDY_DROP: 0.4, GW_STUDY_SHRINK: 0.25 },
        label: labelClouds,
        cloudscape: (c) => ({ coverage: Math.min(c.coverage * 1.1, 0.95) }),
    },
    // The volume read twice, the second time 1.37 times larger: fewer clouds built, so the two together cover as much.
    twice: {
        study: { GW_STUDY_READINGS: 2, GW_STUDY_SECOND_SCALE: 1.37 },
        cloudscape: (c) => ({ coverage: c.coverage < 0.6 ? c.coverage * 0.72 : c.coverage }),
    },
    // Both: two readings, each leaving clouds out by the copy.
    both: {
        study: { GW_STUDY_READINGS: 2, GW_STUDY_SECOND_SCALE: 1.37, GW_STUDY_DROP: 0.35, GW_STUDY_SHRINK: 0.25 },
        label: labelClouds,
        cloudscape: (c) => ({ coverage: c.coverage < 0.6 ? c.coverage * 0.85 : c.coverage }),
    },
    // A volume four times as far across with as many voxels, so each is four times as wide: the same clouds, 256 of
    // them where there were 16, and no copy within 64 km.
    wide: {
        pass: { mapSize: 2048 },
        cloudscape: () => ({ extentKm: 64, cells: 16 }),
    },
    // The same with twice the voxels across, half as fine as today's: four times the memory.
    wideFine: {
        pass: { mapSize: 2048, grid: { size: 512, layers: 64 } },
        cloudscape: () => ({ extentKm: 64, cells: 16 }),
    },
    // Twice as far across with as many voxels, each twice as wide.
    wide32: {
        pass: { mapSize: 1024 },
        cloudscape: () => ({ extentKm: 32, cells: 8 }),
    },
    // Twice as far across with as many voxels, and read twice.
    wideTwice: {
        pass: { mapSize: 1024 },
        study: { GW_STUDY_READINGS: 2, GW_STUDY_SECOND_SCALE: 1.37 },
        cloudscape: (c) => ({ extentKm: 32, cells: 8, coverage: c.coverage < 0.6 ? c.coverage * 0.72 : c.coverage }),
    },
};
