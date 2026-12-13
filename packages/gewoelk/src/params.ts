import { NO_WHITE_BALANCE, type WhiteBalance } from "@himmelszelt/helldunkel";
import type { Contrail } from "./contrails.js";
import { type Corona, DEFAULT_CORONA } from "./corona.js";
import type { DeepLayer, HighSheet } from "./layers.js";
import { edgeScale, PROFILE_KM } from "./softness.js";

/**
 * What the clouds are made of and lit by, as plain numbers: a cloudscape of low clouds in a voxel volume, the layered
 * model's high sheet and deep layer with it, and the light. Lengths in km unless named otherwise, directions ENU (x east,
 * y north, z up), the sun's light in lux, luminance in cd/m².
 */

/** The voxel volume the low clouds live in: a slab repeating east and north, modeled from the cloud map. */
export interface CloudscapeParams {
    enabled: boolean;
    /** The slab repeats every `extentKm` east and north, 16 to 64, lies `baseKm` above the ground and is `heightKm`
     *  tall, its ordinary clouds' layer. The grid's voxels are `extentKm` over its size across: a smaller tile is
     *  finer, a larger one shows fewer copies of itself. */
    extentKm: number;
    baseKm: number;
    heightKm: number;
    coverage: number;
    /** How soft the clouds' edges are, 0 to 1: the crispest edge the march resolves to the softest that still reads as a
     *  cloud, the same in both models, whose edges are about as wide at the same softness and distance. */
    softness: number;
    /** How steeply the clouds rise from their outlines, 0 to 1: flat, spread clouds to steep walls, a shape, not the
     *  edge's width. */
    sharpness: number;
    /** The share of the height the bottoms dip below the base level, 0 to 0.9: a quarter keeps them flat. */
    offset: number;
    wind: readonly [number, number];
    evolution: number;
    /** Where the drift and the evolution start from at time 0, for continuity when the wind or the evolution change. */
    driftOffsetKm?: readonly [number, number];
    evolutionOffset?: number;
    seed: number;
    octaves: number;
    /** A lattice cell of the map's first octave, in km: the clouds' size across, whatever the tile's. A tile holds a
     *  whole number of cells, `extentKm / cellKm` rounded. */
    cellKm: number;
    /** Extinction per km of full density, 20 to 100 for water clouds, and the single scattering albedo, near 1. */
    extinction: number;
    albedo: number;
    /** One tile of the detail noise, in km. */
    noiseScaleKm: number;
    /** How far outside a cloud the distance field reaches, at most a quarter of the extent. */
    sdfRangeKm: number;
    /** The smallest step inside a cloud, in km, and the growth of steps with the square root of the distance. */
    stepMinKm: number;
    stepGrowth: number;
    /** The phase function's forward and backward lobes, four parts to one, and each further order of scattering's share
     *  of the one before, 0 for single scattering alone: the octaves of Wrenninge and Hillaire, each through
     *  max(0.5, multiScatter) of the depth of the one before, so they keep energy. The pass' deep layer takes the same
     *  `multiScatter`. */
    forwardG: number;
    backwardG: number;
    multiScatter: number;
    /** How far the detail noise erodes the profile: 0 leaves the voxels' shape, 1 is Nubis3's full erosion. Small
     *  structure, not the edge's width. */
    detail: number;
    /** Where the clouds have cleared away, in km over the ground from the observer: a clear horizon, under which a low
     *  sun lights them. 0 lets them reach the horizon. Within `clearingFromKm` they are all there, half of
     *  `clearingKm` by default; beyond, they grow fewer steadily towards it. */
    clearingKm?: number;
    clearingFromKm?: number;
    /** Where the clearing is centered, in km east and north of the observer, [0, 0] by default: a patch of clouds that
     *  stays where it is while a camera moves about it. */
    clearingCenterKm?: readonly [number, number];
    /** How much of the cloudscape grows into towers that rise through the slab and spread at the top, 0 to 1, and how
     *  deep billows heap up its surface, 0 to 1, of the deepest heap, 1.2 billows wide: each about `billowKm` across, 0
     *  keeps the map's smooth mounds. Deeper heaps would come loose as crumbs. */
    towers?: number;
    billows?: number;
    billowKm?: number;
    /** How many times taller than `heightKm` the towers may grow, 1 to 4: the slab grows with them, its voxels coarser. */
    towerScale?: number;
    /** How much larger the clouds are, every length of them but the base's height: 1 as given. Their extinction
     *  falls by as much, so a cloud as a whole lets as much light through. */
    size?: number;
    /** How far the detail noise has moved up through the clouds, in km: the billows' own motion, which costs nothing,
     *  as no volume is rebuilt for it. The caller adds to it over time, at half a meter a second, say. */
    detailShiftKm?: number;
}

/** The tile's bounds, in km: below, the copies crowd the sky; above, the voxels of any grid are too coarse for a cloud. */
export const EXTENT_KM = [16, 64] as const;

/** Lattice cells of the map's first octave across the tile: its extent over a cell, a whole number of them. */
export const mapCells = (c: CloudscapeParams) => Math.max(1, Math.round(c.extentKm / c.cellKm));

/**
 * The coverage each reading of the volume is built with, so that the two readings of a pass that reads it twice cover
 * as much of the sky together as one reading does at `coverage`: one reading's as it is. Two readings that cover a
 * share f each cover 1 - (1 - f)² together, as they are a different scale and place apart, so each is built to cover
 * 1 - √(1 - f), by `COVERED`, the share of the sky's columns a map covers at each twentieth of the coverage.
 */
export function coverageBuilt(coverage: number, readTwice: boolean): number {
    if (!readTwice) return coverage;
    const at = (table: readonly number[], x: number) => {
        const i = Math.min(Math.floor(x), table.length - 2);
        return (table[i] as number) + ((table[i + 1] as number) - (table[i] as number)) * (x - i);
    };
    const each = 1 - Math.sqrt(1 - at(COVERED, Math.max(0, Math.min(1, coverage)) * (COVERED.length - 1)));
    const above = COVERED.findIndex((f) => f >= each);
    if (above <= 0) return 0;
    const [low, high] = [COVERED[above - 1] as number, COVERED[above] as number];
    return (above - 1 + (each - low) / Math.max(high - low, 1e-9)) / (COVERED.length - 1);
}

// Measured on the volumes of the default cloudscape, the mean of four seeds (`research/repetition/covered.mjs`).
const COVERED: readonly number[] = [
    ...[0, 0, 0.001, 0.008, 0.031, 0.073, 0.131, 0.205, 0.292, 0.386, 0.493],
    ...[0.603, 0.705, 0.798, 0.877, 0.934, 0.973, 0.993, 1, 1, 1],
];

/** The slab's height, in km: the ordinary clouds' layer, times the towers' scale. Of a cloudscape already sized. */
export const slabHeightKm = (c: CloudscapeParams) => c.heightKm * Math.max(1, c.towerScale ?? 1);

/** A cloudscape as the passes take it: sized, and its softness as the profile's soft edge, `edgeScale` times as wide as
 *  the crispest, `profileDepthKm`. */
export interface SizedCloudscape extends CloudscapeParams {
    edgeScale: number;
    profileDepthKm: number;
}

// The cloudscapes `sizedCloudscape` made, handed back as they are when sized again.
const SIZED = new WeakSet<object>();

/** The cloudscape with every length of its clouds times its `size`, its base and the distances in sight kept, and
 *  its extinction divided by it, so each cloud lets as much light through as before. */
export function sizedCloudscape(c: CloudscapeParams | SizedCloudscape): SizedCloudscape {
    if (SIZED.has(c)) return c as SizedCloudscape;
    const s = c.size ?? 1;
    const scale = edgeScale("voxel", c.softness);
    const soft = { edgeScale: scale, profileDepthKm: PROFILE_KM * scale * s };
    const sized: SizedCloudscape =
        s === 1
            ? { ...c, ...soft }
            : {
                  ...c,
                  ...soft,
                  size: 1,
                  extentKm: c.extentKm * s,
                  cellKm: c.cellKm * s,
                  heightKm: c.heightKm * s,
                  noiseScaleKm: c.noiseScaleKm * s,
                  sdfRangeKm: c.sdfRangeKm * s,
                  stepMinKm: c.stepMinKm * s,
                  billowKm: (c.billowKm ?? 0.5) * s,
                  extinction: c.extinction / s,
              };
    SIZED.add(sized);
    return sized;
}

type Rgb = readonly [number, number, number];

/** Everything that may change per frame. */
export interface CloudParams {
    /** Unit vector towards the sun in the observer's ENU frame, as `@himmelszelt/sternzeit`'s `sun.direction`. */
    sunDirection: readonly [number, number, number];
    /** The sun's illuminance at the observer, per channel in lux, as the lights of
     *  `@himmelszelt/dunstkreis`' sky pass hold it: what lights the clouds without a `sunlight` table. */
    sunIlluminance: Rgb;
    /** The sun's illuminance aloft, in lux, at the altitudes and elevations `sunlightRows` names, row after row,
     *  32 each: clouds far towards the sun stay lit after the near ones, reddened, and the planet's
     *  shadow climbs them at dusk. Without it, `sunIlluminance` where the sun clears the horizon, cut off beyond: an
     *  update keeps what it is not given, `null` clears it. */
    sunlight?: readonly Rgb[] | null;
    /** The rows `sunlight` was made for, so a table that comes late, after the sun moved on, keeps its values at their
     *  elevations rather than stretched over the current rows. The current ones where left out. */
    sunlightRows?: readonly SunlightRow[] | null;
    /** Unit vector towards the Moon, as `@himmelszelt/sternzeit`'s `moon.direction`, and its illuminance at the observer,
     *  per channel in lux, as the lights of `@himmelszelt/dunstkreis`' sky pass hold it: what its `corona` is lit
     *  by. The clouds themselves are lit by the sun alone. None by default. */
    moonDirection?: readonly [number, number, number];
    moonIlluminance?: Rgb;
    /** The corona thin cloud lays around the Sun and the Moon, its droplets diffracting their light into a glow with a
     *  red rim, where the cloud lets some of it through: `DEFAULT_CORONA` by default, `false` for none. */
    corona?: Corona | false;
    /** The sky's luminance along the horizon, in cd/m²: what far clouds fade into. */
    horizonLuminance: readonly [number, number, number];
    /** The sky's irradiance on a surface facing up and the lit ground's on one facing down, in lux. */
    skyIrradiance: readonly [number, number, number];
    groundIrradiance: readonly [number, number, number];
    observerHeightM: number;
    /** As `@himmelszelt/dunstkreis`' sky pass takes them: the clouds then sit on the same rays as the sky. */
    inverseViewProjection: Float32Array;
    projectionDistance: number;
    /** Exposure in EV100, applied when the pass composes; the cloud layer itself stays in cd/m². */
    ev100: number;
    /** A white balance, helldunkel's `whiteBalance(white)`, applied with the exposure to clouds and background alike:
     *  `NO_WHITE_BALANCE` by default, the identity. A background from dunstkreis' sky pass is then written without one. */
    whiteBalance?: WhiteBalance;
    /** Seconds, for the wind's drift and the evolution: any epoch, the same every frame. */
    timeS: number;
    /** The distance at which a cloud has faded to 1/e into the sky behind it, in km: the air in between. */
    horizonFadeKm: number;
    planetRadiusKm: number;
    /** How far the first step is jittered, 0 to 1 step, against banding. */
    jitter: number;
    cloudscape: CloudscapeParams;
    /** The layered model's sheet of high cloud over the cloudscape, for a pass made with `high`: none by default, and
     *  `null` takes it away. With it, its wind, east and north in m/s, how fast its map changes, in changes per hour,
     *  and its seed; it clears towards the horizon as the cloudscape does. */
    high?: HighSheet | null;
    highWind?: readonly [number, number];
    /** Where the observer stands over the ground the high sheet was laid out on, in km east and north, [0, 0] by
     *  default: an observer who moves passes under it. */
    observerKm?: readonly [number, number];
    highEvolution?: number;
    highSeed?: number;
    /** Contrails at the high sheet's altitude, for a pass made with `high`: none by default, drawn with a sheet or without. */
    contrails?: readonly Contrail[];
    /** The layered model's deep layer with the cloudscape, for a pass made with `deep`: a front or towers, none by
     *  default, and `null` takes it away. It drifts with the cloudscape's wind and clears with it; `deepSeed` is
     *  another layer of the same kind. A front stands where its numbers place it at `deepSinceS`, a time as `timeS`,
     *  0 by default, and has come on with the wind since. */
    deep?: DeepLayer | null;
    deepSeed?: number;
    deepSinceS?: number;
}

export const DEFAULT_CLOUDSCAPE: CloudscapeParams = {
    enabled: true,
    extentKm: 32,
    baseKm: 1.2,
    heightKm: 2.4,
    coverage: 0.42,
    softness: 0.24,
    sharpness: 0.35,
    offset: 0.25,
    wind: [8, 2],
    evolution: 0,
    seed: 7,
    octaves: 5,
    cellKm: 4,
    extinction: 32,
    albedo: 0.97,
    noiseScaleKm: 0.6,
    sdfRangeKm: 2,
    stepMinKm: 0.015,
    stepGrowth: 0.01,
    forwardG: 0.8,
    backwardG: -0.15,
    multiScatter: 0.7,
    detail: 0.55,
    towers: 0.3,
    billows: 0.48,
    billowKm: 0.5,
};

export const DEFAULT_CLOUD_PARAMS: CloudParams = {
    sunDirection: [0, 0.5, 0.866],
    sunIlluminance: [100_000, 100_000, 100_000],
    skyIrradiance: [15_000, 18_000, 25_000],
    horizonLuminance: [5_000, 5_500, 7_000],
    groundIrradiance: [8_000, 8_000, 8_000],
    observerHeightM: 1,
    inverseViewProjection: new Float32Array([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0]),
    projectionDistance: 0,
    ev100: 14,
    whiteBalance: NO_WHITE_BALANCE,
    timeS: 0,
    horizonFadeKm: 60,
    planetRadiusKm: 6360,
    jitter: 1,
    cloudscape: DEFAULT_CLOUDSCAPE,
};

/** The map's evolution coordinate loops at this value: `evolution * hours` wraps by it. */
export const EVOLUTION_PERIOD = 8;

/** Byte sizes of the uniform structs in params.wgsl. */
export const PARAMS_SIZE = 368;
export const SUNLIGHT_SIZE = 64 + 128 * 16;
export const CLOUDSCAPE_SIZE = 104;
export const MODEL_SIZE = 48;
const CLOUDSCAPE_OFFSET = 160;
/** Where the cloudscape's `aerial` lies in `GwParams`, which the pass writes when it encodes. */
export const AERIAL_OFFSET = CLOUDSCAPE_OFFSET + 88;
/** Where the cloudscape's `lightElevations` lie in `GwParams`: the light grid's, which may lag the sun's. */
export const LIGHT_ELEVATIONS_OFFSET = CLOUDSCAPE_OFFSET + 72;
const WHITE_BALANCE_OFFSET = 272;
const MOON_OFFSET = 320;
const CLEARING_CENTER_OFFSET = 352;

const wrap = (value: number, period: number) => ((value % period) + period) % period;

/** Where the drift wraps, in km: far beyond any tile, so the noises of other periods never jump, and still within
 *  what 32-bit floats resolve to a meter. At 8 m/s it wraps once in twelve days. */
export const DRIFT_PERIOD_KM = 8192;

/** Where a layer has drifted to with its wind by `timeS`, in km, from `offsetKm`, wrapped by `DRIFT_PERIOD_KM`. */
export function drift(wind: readonly [number, number], timeS: number, offsetKm: readonly [number, number] = [0, 0]) {
    const at = (i: 0 | 1) => wrap(offsetKm[i] + (wind[i] * timeS) / 1000, DRIFT_PERIOD_KM);
    return [at(0), at(1)] as [number, number];
}

/** `timeS` held at the last of the moments `everyS` apart, or as it is without a step. */
export const steppedS = (timeS: number, everyS = 0) => (everyS > 0 ? Math.floor(timeS / everyS) * everyS : timeS);

/** The map's third coordinate at `timeS` for a layer evolving at `evolution` changes per hour, from `offset`. */
export const evolutionAt = (evolution: number, timeS: number, offset = 0) =>
    wrap(offset + (evolution * timeS) / 3600, EVOLUTION_PERIOD);

/** What moves a layer: its wind and evolution and where they start from. */
export interface LayerMotion {
    wind: readonly [number, number];
    evolution: number;
    driftOffsetKm?: readonly [number, number];
    evolutionOffset?: number;
}

/**
 * The offsets that let a layer go on from where `previous` had it at `timeS` with the wind and evolution of `next`:
 * drift and evolution are functions of the time, so a new rate alone would move the clouds by all the time since the
 * epoch at once. Spread into the next layer, `{ ...next, ...continuedMotion(previous, next, timeS) }`.
 */
export function continuedMotion(previous: LayerMotion, next: LayerMotion, timeS: number) {
    const at = drift(previous.wind, timeS, previous.driftOffsetKm);
    const from = drift(next.wind, timeS);
    const evolution = evolutionAt(previous.evolution, timeS, previous.evolutionOffset);
    return {
        driftOffsetKm: [wrap(at[0] - from[0], DRIFT_PERIOD_KM), wrap(at[1] - from[1], DRIFT_PERIOD_KM)] as [
            number,
            number,
        ],
        evolutionOffset: wrap(evolution - evolutionAt(next.evolution, timeS), EVOLUTION_PERIOD),
    };
}

/** `GwModel` packed, for the cloud map of `layer`: the cloudscape's shaping. */
export function modelData(
    layer: number,
    model: { coverage: number; sharpness: number; seed: number; octaves: number; cells: number },
    evolution: number,
    offset = 0,
    growth: { towers: number; billows: number; billowCells: number; towerScale?: number } = {
        towers: 0,
        billows: 0,
        billowCells: 1,
    },
): ArrayBuffer {
    const buffer = new ArrayBuffer(MODEL_SIZE);
    const f = new Float32Array(buffer);
    const u = new Uint32Array(buffer);
    f.set([model.coverage, model.sharpness, offset, evolution], 0);
    u.set([model.seed >>> 0, model.octaves, layer, model.cells], 4);
    f.set([growth.towers, growth.billows], 8);
    u[10] = growth.billowCells;
    f[11] = growth.towerScale ?? 1;
    return buffer;
}

/** Entries per row of the sunlight table, evenly over the row's elevations. */
export const SUNLIGHT_ENTRIES = 32;

/** A row of the sunlight table: an altitude, and the sun's elevations above the local horizon it runs over. */
export interface SunlightRow {
    altitudeKm: number;
    fromRad: number;
    toRad: number;
}

/**
 * The observer's height the sunlight's rows and the light grid take, in m: the next step up a ladder of the square root
 * of 2, so they hold while an observer climbs or descends and change, with a rebuild of the light, twice per doubling.
 * Higher than the true height at most by that step: the rows reach a little farther than they must.
 */
export const steppedHeightM = (heightM: number) => 2 ** (Math.ceil(Math.log2(Math.max(heightM, 1)) * 2) / 2);

/**
 * Where the clouds want the sun's illuminance: four rows, the cloudscape's base and top, the high sheet's altitude where
 * there is one, and the top again, over the elevations the sun has above the horizon of anything at that altitude in sight. It stands higher over a
 * cloud towards it, by the angle the planet curves through in between.
 */
export function sunlightRows(p: CloudParams): SunlightRow[] {
    const r = p.planetRadiusKm;
    const elevation = Math.asin(Math.max(-1, Math.min(1, p.sunDirection[2])));
    const observer = Math.sqrt((2 * r * steppedHeightM(p.observerHeightM)) / 1000);
    const row = (altitudeKm: number, farKm = altitudeKm): SunlightRow => {
        const reach = (observer + Math.sqrt(2 * r * Math.max(farKm, 0.01))) / r;
        const fromRad = Math.max(-Math.PI / 2, elevation - reach);
        return { altitudeKm, fromRad, toRad: Math.min(Math.PI / 2, elevation + reach) };
    };
    const sized = sizedCloudscape(p.cloudscape);
    const top = sized.baseKm + slabHeightKm(sized);
    return [row(sized.baseKm, top), row(top), row(p.high?.altitudeKm ?? top), row(top)];
}

/** The sun's illuminance without a table: the observer's, where the sun clears the horizon at that altitude. */
function sunCleared(sun: Rgb, row: SunlightRow, elevation: number, planetRadiusKm: number): Rgb {
    const dip = -Math.acos(planetRadiusKm / (planetRadiusKm + Math.max(row.altitudeKm, 0)));
    const disc = 0.0047;
    const t = Math.max(0, Math.min(1, (elevation - dip + disc) / (2 * disc)));
    const seen = t * t * (3 - 2 * t);
    return [sun[0] * seen, sun[1] * seen, sun[2] * seen];
}

/** `GwSunlight` packed: the rows' elevations and the table, `p.sunlight` or the observer's sun cut off by horizons. */
export function sunlightData(p: CloudParams): ArrayBuffer {
    const buffer = new ArrayBuffer(SUNLIGHT_SIZE);
    const f = new Float32Array(buffer);
    const rows = (p.sunlight && p.sunlightRows) || sunlightRows(p);
    rows.forEach((row, i) => {
        f.set([row.fromRad, row.toRad], i * 4);
        for (let k = 0; k < SUNLIGHT_ENTRIES; k++) {
            const at = i * SUNLIGHT_ENTRIES + k;
            const elevation = row.fromRad + ((row.toRad - row.fromRad) * k) / (SUNLIGHT_ENTRIES - 1);
            const rgb = p.sunlight?.[at] ?? sunCleared(p.sunIlluminance, row, elevation, p.planetRadiusKm);
            f.set([...rgb, Math.sin(elevation)], 16 + at * 4);
        }
    });
    return buffer;
}

/** `GwCloudscape` packed, at `timeS`, its light grid's slices over `lightElevations` radians. */
export function cloudscapeData(
    cloudscape: CloudscapeParams,
    timeS: number,
    lightElevations: readonly [number, number],
): ArrayBuffer {
    const c = sizedCloudscape(cloudscape);
    const buffer = new ArrayBuffer(CLOUDSCAPE_SIZE);
    const f = new Float32Array(buffer);
    const u = new Uint32Array(buffer);
    f.set(drift(c.wind, timeS, c.driftOffsetKm), 0);
    f.set([c.extentKm, c.baseKm, slabHeightKm(c), c.extinction, c.albedo, c.noiseScaleKm, c.profileDepthKm], 2);
    f.set([c.sdfRangeKm, c.stepMinKm, c.stepGrowth, c.forwardG, c.backwardG, c.multiScatter], 9);
    u[15] = c.enabled ? 1 : 0;
    f[16] = c.detail;
    f[17] = c.edgeScale;
    f.set(lightElevations, 18);
    const clearing = c.clearingKm ?? 0;
    f.set([clearing, Math.min(c.clearingFromKm ?? clearing / 2, clearing)], 20);
    // Wrapped by the noise's tile, which it repeats by, so 32-bit floats keep it to the millimeter.
    f[23] = wrap(c.detailShiftKm ?? 0, c.noiseScaleKm);
    f.set([c.offset, Math.max(1, c.towerScale ?? 1)], 24);
    return buffer;
}

/** `GwParams` packed: `exposure` is 1 / (1.2 · 2^EV100), `frame` animates the jitter. `layersHighKm` is the altitude
 *  the layers' march takes the sunlight's third row at, the layered model's high sheet's, 0 for none. */
export function paramsData(p: CloudParams, frame: number, layersHighKm = 0): ArrayBuffer {
    const buffer = new ArrayBuffer(PARAMS_SIZE);
    const f = new Float32Array(buffer);
    const u = new Uint32Array(buffer);
    f.set([...p.sunDirection, p.observerHeightM / 1000], 0);
    f.set(p.inverseViewProjection, 4);
    f.set([...p.sunIlluminance, p.projectionDistance], 20);
    f.set([...p.skyIrradiance, p.planetRadiusKm], 24);
    f.set([...p.groundIrradiance, 1 / (1.2 * 2 ** p.ev100)], 28);
    f.set([p.horizonFadeKm, p.jitter], 32);
    u[34] = frame >>> 0;
    f[35] = layersHighKm;
    f.set(p.horizonLuminance, 36);
    const corona = p.corona ?? DEFAULT_CORONA;
    f[39] = corona ? corona.dropletRadiusUm : 0;
    const { fromRad, toRad } = sunlightRows(p)[0] as SunlightRow;
    const cloudscape = cloudscapeData(p.cloudscape, p.timeS, [fromRad, toRad]);
    new Uint8Array(buffer, CLOUDSCAPE_OFFSET).set(new Uint8Array(cloudscape));
    const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = p.whiteBalance ?? NO_WHITE_BALANCE;
    f.set([m0, m1, m2, 0, m3, m4, m5, 0, m6, m7, m8], WHITE_BALANCE_OFFSET / 4);
    f.set([...(p.moonDirection ?? [0, 0, 1]), corona ? corona.spread : 0], MOON_OFFSET / 4);
    f.set(p.moonIlluminance ?? [0, 0, 0], MOON_OFFSET / 4 + 4);
    f.set(p.cloudscape.clearingCenterKm ?? [0, 0], CLEARING_CENTER_OFFSET / 4);
    return buffer;
}
