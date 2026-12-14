import { type AirTable, type Seeing, seeingUniformData } from "@himmelszelt/dunstkreis";
import {
    blueNoiseTexture,
    type DisplayFormat,
    type DisplayOptions,
    NO_WHITE_BALANCE,
    nightVisionParams,
    TONE_CURVE_IDS,
    type WhiteBalance,
} from "@himmelszelt/helldunkel";
import { CAMERA_SIZE, type Camera, cameraData, cameraRay, type Rgb, type Vec3 } from "../../../reisszeug/hz.js";
import {
    COMPACT_STAR_WORDS,
    DEEP_STEPS,
    type DeepStars,
    isCompact,
    packedStarColors,
    STAR_FIELDS,
    type StarCatalog,
} from "./catalog.js";
import { type ConstellationLines, constellationMask, matchConstellations } from "./constellations.js";
import { cutoffMagnitude, illuminanceFromMagnitude } from "./light.js";
import { CELL_FROM, CELL_LEVELS, CELL_STEP, CELLS, type MilkyWay, type MilkyWayCells } from "./milkyway.js";
import { type QualityLevel, STARS_QUALITY } from "./quality.js";
import { depthDrawn, type StarDepth, type StarSet, type Stars, type StarTier, starSet } from "./tiers.js";
import * as wgsl from "./wgsl/internal.js";

/** A texture to write or read, or a view of one with its size: a cube map's face, a layer, a mip level. */
export type StarsTexture = GPUTexture | { view: GPUTextureView; width: number; height: number };

/** A stars pass' settings, fixed when it is made. */
export interface StarsPassOptions {
    /**
     * What the pass writes. "display", the default: a finished image, white balanced, tone mapped, sRGB encoded and
     * dithered by the `display` group, with alpha 1, for a canvas; nothing composes over it. "scene": the frame's
     * layer, light in cd/m² times the camera's exposure, linear and nothing else, with alpha 1, since stars hide
     * nothing behind them: for a Moon and clouds composed over it and one finish by helldunkel's display pass. A value
     * above 65504, the largest half float, is scaled down to it, color kept.
     */
    output?: "display" | "scene";
    /**
     * Format of the target, which needs `STORAGE_BINDING` usage. Display output: "rgba8unorm", the default;
     * "bgra8unorm" on a device with the "bgra8unorm-storage" feature; "rgba16float" for an HDR canvas with a
     * `headroom`. Scene output: "rgba16float", the default, or "rgba32float" for a frame kept in cd/m², its camera's
     * exposure at 1, an `ev100` of -log2(1.2), and `displayEV100` naming the exposure it is shown at.
     */
    format?: DisplayFormat | "rgba32float";
    /**
     * How display output is shown, helldunkel's display options: the tone curve, "neutral" by default; the display's
     * `headroom`, 1, above it only into "rgba16float"; `dither` against banding, on by default for an 8-bit target;
     * the `whiteBalance`, which `update` may change per frame; and `nightVision`, the sky as the eye sees it at night
     * rather than a camera, off by default, `true` for helldunkel's default model: each star judged by its own light,
     * so a bright one keeps its color at any exposure, the Milky Way and the background by each pixel's. Scene output
     * takes none.
     */
    display?: DisplayOptions;
    /** The blue noise to dither by, helldunkel's `blueNoiseTexture(device)` by default: one for a frame's passes. */
    blueNoise?: GPUTexture;
    /**
     * The frame's camera on the GPU, 128 bytes of `HzCamera` with `UNIFORM` usage, shared by a frame's passes: the pass
     * reads rays, size and exposure from it and never writes it, so an exposure metered on the GPU reaches the stars'
     * limit, cut-off, knee and spread without the CPU. `update` still takes the same `Camera`: its `ev100` is then a
     * hint, by which the CPU picks the cells of deep stars to draw, a magnitude deeper than it says. Without one the
     * pass keeps a camera of its own.
     */
    camera?: GPUBuffer;
    /** The stars to draw, `loadStars`: Tycho-2's tiers, the Yale catalog, or a list of one's own. Without, the Milky
     *  Way alone. `setStars` replaces them, as a deeper tier arrives. */
    stars?: Stars | null;
    /** The constellations' lines, `loadConstellations`, drawn between the stars held at their ends; without, none. */
    constellations?: ConstellationLines | null;
    /** The Milky Way, `loadMilkyWay`; without, the stars alone. */
    milkyWay?: MilkyWay | null;
    /** The quality level, `STARS_QUALITY`: "medium" by default. */
    quality?: QualityLevel;
    /** Advanced, over the level's: the tiles the stars are binned into, in pixels, 16 by default; how many stars a
     *  tile holds, a full one keeping its brightest, the same ones every frame; and the exposed luminance, in units of
     *  display white, below which a star's image is cut off. */
    tileSize?: number;
    capacity?: number;
    threshold?: number;
}

/** A point of light of the frame's own, drawn as the stars are: a planet, a satellite. */
export interface StarPoint {
    /** Towards it, the true direction, a unit vector in ENU: the pass lifts it by the air. */
    direction: Vec3;
    /** Its light at the eye above the air, in lux: `illuminanceFromMagnitude` of its apparent magnitude. */
    illuminance: number;
    /** Its color, linear sRGB at unit luminance, as `colorFromColorIndex` gives a star's; white by default. */
    color?: Rgb;
}

/** The constellations' lines as drawn: a hint on the display rather than light in the sky, the same at any exposure. */
export interface ConstellationStyle {
    /** The constellations to draw, by their abbreviations, "Ori" or `ZODIAC`; null, all of them, the default. */
    names: readonly string[] | null;
    /** How much of their color shows, 0 to 1; 0.1 by default. */
    opacity: number;
    /** Their color in linear sRGB, units of display white; a muted blue gray by default, [0.45, 0.6, 0.85]. */
    color: Rgb;
    /** Their width in pixels, times `pixelRatio`; 1.25 by default. */
    widthPixels: number;
    /** How many pixels from a star they stop, times `pixelRatio`; 4 by default. */
    gapPixels: number;
}

/** Everything that can change per frame. Every field has a default, so `update` takes any part of it. Directions ENU
 *  (x east, y north, z up). */
export interface StarsParams {
    /**
     * The frame's camera, as every himmelszelt pass takes it (`Camera`): the matrix that turns pixels back into rays,
     * the target's size, the bend towards a fisheye, and the exposure's `ev100`, from which the limiting magnitude, a
     * star's cut-off, its knee and its spread follow. By default a camera looking north with a 90° field of view at
     * EV100 14, a sunny day, at the target's own size: a night sky wants some -6.5.
     */
    camera: Camera;
    /** The rotation from the catalog's J2000 equatorial frame into ENU, nine numbers column major: sternzeit's
     *  `stars.horizontalMatrix` for the moment and the place. Identity by default: the equinox east on the horizon. */
    skyRotation: Float32Array;
    /** Years since J2000.0, for the stars' proper motion; 0 by default. */
    years: number;
    /**
     * For a frame kept in cd/m², whose camera holds an exposure of 1 and a later pass exposes ("rgba32float" scene
     * output): the EV100 the frame is finally shown at, for the limiting magnitude, the cut-off, the knee and the
     * spread light. Null by default: the camera's own exposure.
     */
    displayEV100: number | null;
    /** The white balance of display output, helldunkel's `whiteBalance(white)`, free per frame unlike the rest of the
     *  `display` group, whose own it is by default. Scene output takes none. */
    whiteBalance: WhiteBalance;
    /** The z below which a ray hits the ground. Null by default: from `observerHeightM` where it is set, else -1, the
     *  whole sphere. Set, it wins over `observerHeightM`, whatever height that gives. */
    horizonZ: number | null;
    /** The observer's height above the ground in meters, 0 or more, for `horizonZ` where that is null: the horizon of
     *  an eye that high over Earth's sphere, nachtgestirn's `horizonZ(observerHeightM)`. Null by default. */
    observerHeightM: number | null;
    /** The air: `@himmelszelt/dunstkreis`' air table for the observer's height, on the GPU as `createAirTexture`
     *  makes it and the same table on the CPU, `airTable`, whose `horizon` is the lowest ray that still reaches space;
     *  the same object as nachtgestirn's `air`. It lifts every star near the horizon, dims and reddens it and thins a point's
     *  light where it squeezes the sky, looks the Milky Way up along the unbent ray, dimmed alone, and hides what lies
     *  below that horizon. Null by default, no air. */
    air: { texture: GPUTexture; table: AirTable } | null;
    /** The width of a star's core on the target, in device pixels: the standard deviation of its Gaussian point spread,
     *  0.7 by default. Never under 0.6, so no star falls between pixels. On the sky the core narrows as the view zooms
     *  in, and the star brightens, as it does in a telescope. */
    psfPixels: number;
    /** The exposed luminance, in units of display white, at which a star's core stops brightening: the display's
     *  `headroom` by default, 1 in scene output. The core stays a point, and the light beyond goes into its spread. */
    knee: number;
    /** How much of the light beyond the knee its spread light shows, 1 by default, all of it, 0 for none, which also
     *  skips the spread passes and frees their memory. The spread moves that light, and adds none: it is a sign that a
     *  star is brighter than the display shows, as a glow in the eye or a lens around a bright light, and grows wider
     *  with the star's light. Quality "low" has none. */
    spread: number;
    /** A display's look for the spread light: the exposed luminance, in units of display white, it rises towards
     *  logarithmically, so a bright star's spread grows wider rather than whiter, and light leaves the frame, the more
     *  the longer the exposure. Infinity by default: linear, every star's light kept at any exposure, as `FRAME.md`'s
     *  layer holds light, as is null. 0.25 is the look of before 2026-12. Either output. */
    spreadKnee: number | null;
    /** The spread's width, in arcminutes of the viewer's field of view as `viewerFov` sets it: its light falls to a third
     *  at this radius and with the cube of the distance beyond. 0.1 by default, fitted to photographs: so narrow that the
     *  spread light is the finest level of its grid, some 1.2 pixels, and a bright star's image a wider disc. Some
     *  arcminutes, an eye's glare: the light past the knee leaves the star as a soft halo, and the star stays a point. */
    spreadWidth: number;
    /** How the air's turbulence makes the stars twinkle: `@himmelszelt/dunstkreis`' `Seeing`, with the observer's
     *  `speed` from above the atmosphere. Null by default, no twinkling; the stars twinkle through the `air` only. */
    seeing: Seeing | null;
    /** How strongly the stars twinkle, 1 for what the seeing gives, 0 for none: the variance of their flicker scales
     *  by its square. */
    scintillation: number;
    /** The time in seconds the twinkling runs on, which a renderer advances per frame; 0 by default. */
    timeS: number;
    /** The viewer's eye's veil around a bright star, CIE's glare equation by the angle on the viewer's own field of
     *  view, 1 for the eye's own, 0 for none, a camera, the default. */
    glare: number;
    /** How many degrees of the viewer's field of view the target's height spans, for the veil and the spread light: 30
     *  by default, a screen at arm's length. */
    viewerFov: number;
    /** Device pixels per CSS pixel, `devicePixelRatio`, so the constellations' lines keep their width on screen. 1 by
     *  default. */
    pixelRatio: number;
    /** Whether the stars are drawn, and the Milky Way: both true by default. */
    drawStars: boolean;
    drawMilkyWay: boolean;
    /** Artistic offsets in stops, 0 by default, which is physical: the stars' light and the Milky Way's multiplied by
     *  2^stops before the exposure, +1 twice as bright, -1 half. Anything else is a deliberate departure from the
     *  calibration, for a filmic or a designed sky. The stars' offset acts before the knee, so bright stars grow their
     *  spread light and fainter ones come up, as in a longer exposure; the camera's limiting magnitude follows it. */
    starCompensation: number;
    milkyWayCompensation: number;
    /** Stars fainter than this magnitude are left out, whatever the camera would reach; Infinity by default, as is null,
     *  no limit. */
    magnitudeLimit: number | null;
    /** The constellations' lines, where the pass got `constellations`: how they are drawn, any part of
     *  `ConstellationStyle`, the rest as before; `false` for none, the default. */
    constellations: ConstellationStyle | false;
    /** Points of light of the frame's own, the planets say, drawn as the stars are: lifted, dimmed and reddened by the
     *  air, with core, knee and spread, but without twinkling, as a planet's disc averages it out. 64 at most, in a
     *  pass with `stars`. None by default. */
    points: readonly StarPoint[];
}

/** What one `encode` takes besides its target. */
export interface StarsEncodeOptions {
    /** The frame's layer behind the stars, the sky's: light times the camera's exposure as scene output holds it, the
     *  target's size, a float texture with `TEXTURE_BINDING` usage. With one the pass writes the stars over it. */
    background?: StarsTexture;
    /** Timestamps of the pass: of the compute passes a call records, the beginning on its first and the end on its
     *  last. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/** What `StarsPass.report` tells of the last frame prepared. */
export interface StarsReport {
    counts: {
        /** The magnitude the camera's display cuts off at, `cutoffMagnitude`, from its exposure and field of view; with
         *  a shared camera buffer from the `ev100` `update` was given. */
        cutoffMagnitude: number;
        /** The magnitude drawn to: the camera's, held to what the stars are complete to and to `magnitudeLimit`. */
        drawnMagnitude: number;
        /** How many stars of the whole sky that takes. */
        stars: number;
        /** What the Milky Way's map is multiplied by over the whole sky, the light of the stars drawn taken out of it;
         *  1 without the map's cells. */
        milkyWay: number;
    };
}

/**
 * A stars pass: compute passes over the stars, binning every star's image into the tiles of the target it reaches,
 * over the deep stars, the constellations' lines and the spread pyramid, and over the pixels, summing them and the
 * Milky Way behind, over a background where one is given, into a target the caller owns. It creates no device, canvas
 * or context of its own, and owns only what it makes: the stars, maps, air table and blue noise stay the caller's.
 */
export interface StarsPass {
    /**
     * Takes the frame's parameters, any part of them, any number of times, and holds them for every `encode` until the
     * next. Nested `constellations` merge one level deep; arrays are replaced. It only stores: the lines' pipelines,
     * when the params first draw lines, compile in `prepare` or the next `encode`. Throws on a value that cannot take
     * effect.
     */
    update(
        params: Partial<Omit<StarsParams, "constellations">> & { constellations?: Partial<ConstellationStyle> | false },
    ): void;
    /** True while the next `encode` would first compile the constellations' lines' pipelines. */
    readonly dirty: boolean;
    /** Compiles ahead, without blocking, what the next `encode` would compile; resolves to false, as the stars keep no
     *  table or volume an output depends on. */
    prepare(): Promise<boolean>;
    /**
     * Records the stars into `target`, of the pass' format with `STORAGE_BINDING` usage and the camera's size. Several
     * calls before one submit each keep their own parameters, up to 64 different ones: the pass writes no buffer it
     * has bound before.
     */
    encode(encoder: GPUCommandEncoder, target: StarsTexture, options?: StarsEncodeOptions): void;
    /** Replaces the stars, drawn from the next `encode` on: the same with a deeper tier appended, or others. */
    setStars(stars: Stars | null): void;
    /** What the last frame prepared drew, from the CPU's side: how deep, how many stars. Null before a frame. */
    report(): StarsReport | null;
    /** The GPU memory the pass holds now, in bytes: its buffers and textures, sized by the stars, the target and the
     *  lines and spread light the last frames drew; not the caller's stars, maps, air table or target. 0 once destroyed. */
    readonly memoryBytes: number;
    /** Frees what the pass made; idempotent. Every other call throws after it. */
    destroy(): void;
}

/** One star as the last frame drew it, `readStars`: whether it was drawn, where on the target in pixels, its light at
 *  the eye in lux as a luminance, after the air, and the shares of that light its core and its spread light show. What is
 *  left, past the knee and not shown by the spread light, is not drawn. */
export interface StarImage {
    drawn: boolean;
    pixel: [number, number];
    light: number;
    core: number;
    spread: number;
}

/** A level of the spread grid, `inspect`: its size in texels, a texel spanning `scale` × 2^level pixels of the target,
 *  the light the bin pass put into it and what it holds added up with the levels above, exposed luminance in units of
 *  display white, four floats a texel, before `spreadKnee`'s curve. The finest level's own share is not in its sum: the
 *  compose pass draws it around each star. */
export interface SpreadLevel {
    width: number;
    height: number;
    own: Float32Array;
    sum: Float32Array;
}

/** What the last frame left between the passes, `inspect`, with the pass made with `debug`. */
export interface StarsInspection {
    width: number;
    height: number;
    /** The tiles, `columns` by `rows` of `size` pixels: per tile how many stars reach it, more than `capacity` where
     *  it keeps the brightest only, and how many pieces of the constellations' lines, of `lineCapacity` at most. */
    tiles: {
        size: number;
        columns: number;
        rows: number;
        capacity: number;
        stars: Uint32Array;
        lines: Uint32Array;
        lineCapacity: number;
    };
    /** How many stars the pass holds, how many it drew, and how many of those passed the knee into spread light. */
    stars: { count: number; drawn: number; spreading: number };
    /** The spread grid, finest level first, `margin` pixels past the target's edges, and the share each level took;
     *  null where the frame drew no spread light. */
    spread: { margin: number; scale: number; weights: number[]; levels: SpreadLevel[] } | null;
    /** Milliseconds per pass on the GPU's clock, by name, those that ran: "lines", "bin", "deep", "spread", "compose";
     *  null without "timestamp-query". */
    milliseconds: Record<string, number> | null;
}

/** What a pass made by `createStarsPassWith` adds, outside the public surface: for the tests and the site's figures
 *  that look inside a frame. */
export interface StarsDebug {
    /** The catalog's stars `first` to `first + count` as the last submitted frame drew them. */
    readStars(first?: number, count?: number): Promise<StarImage[]>;
    /** What the last submitted frame left between the passes; with `debug` only. */
    inspect(): Promise<StarsInspection>;
    /** The last submitted frame's milliseconds per pass, as `inspect` has them and nothing else, cheap enough to call
     *  per frame; null without `debug` or without "timestamp-query". */
    timings(): Promise<Record<string, number> | null>;
    /** The stars as the pass holds them: the catalog drawn through the tiles, with their proper motions. */
    catalog(): StarCatalog | null;
    /** Replaces the stars by a set as the pass holds them, as `setStars` does by `Stars`. */
    setStarSet(set: StarSet): void;
}

/** What `createStarsPassWith` takes that no public entry does. */
export interface StarsInternals {
    /** Keeps what the passes leave between them readable, for `inspect`, and times each pass on the GPU's clock where
     *  the device has "timestamp-query". */
    debug?: boolean;
    /** Which of the tiers held are drawn, all by default: for looking at each alone. */
    tiers?: readonly StarTier[];
    /** The stars as the pass holds them, in place of `stars`: for a test's own catalog, deep stars and depth. */
    set?: StarSet;
    /** A target format the public options do not take: "rgba32float" in display output, for a test to read. */
    format?: GPUTextureFormat;
}

/** Byte size of ShParams in params.wgsl: a padded mat3x3, seven rows of four, the seeing's two, the white balance,
 *  another padded mat3x3, and the spread's twelve weights. */
export const PARAMS_SIZE = (12 + 28 + 8 + 12 + 12) * 4;
/** The magnitudes before the limit over which a pass fades the stars out: the twinkling's margin. */
const FADE = 0.5;
/** Byte size of ShLineParams in lineparams.wgsl: the lines' color, opacity, width and gap, and the constellations. */
export const LINE_PARAMS_SIZE = 48;
const PIECE_SIZE = 48;
const LINE_PIECES = 8;
const LINE_CAPACITY = 16;
const SPLAT_SIZE = 48;
/** No star's image, veil included, grows past this radius in pixels. */
const MAX_RADIUS = 256;
/** How many points a frame may hold, `SH_MAX_POINTS`, and a point's bytes. */
const MAX_POINTS = 64;
const POINT_SIZE = 32;
/** The EV100 of an exposure of 1, at which a frame holds cd/m². */
const UNIT_EV100 = -Math.log2(1.2);

/** How many different frames may be encoded before a submit, and where a frame's uniforms lie in its slot, each at an
 *  offset a uniform binding may start at: the camera, the params, the lines', the deep stars' and the points. */
const SLOTS = 64;
const SLOT = { camera: 0, params: 256, lines: 768, deep: 1024, points: 1280, size: 1280 + MAX_POINTS * POINT_SIZE };

const DEFAULT_LINES: ConstellationStyle = {
    names: null,
    opacity: 0.1,
    color: [0.45, 0.6, 0.85],
    widthPixels: 1.25,
    gapPixels: 4,
};

/** The default camera: north, a 90° field of view, EV100 14; a size of 0, the target's own. */
const DEFAULT_CAMERA: Camera = {
    inverseViewProjection: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0],
    size: [0, 0],
};

const defaults = (knee: number, whiteBalance: WhiteBalance): StarsParams => ({
    camera: DEFAULT_CAMERA,
    skyRotation: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
    years: 0,
    displayEV100: null,
    whiteBalance,
    horizonZ: null,
    observerHeightM: null,
    air: null,
    psfPixels: 0.7,
    knee,
    spread: 1,
    spreadKnee: Number.POSITIVE_INFINITY,
    spreadWidth: 0.1,
    seeing: null,
    scintillation: 1,
    timeS: 0,
    glare: 0,
    viewerFov: 30,
    pixelRatio: 1,
    drawStars: true,
    drawMilkyWay: true,
    starCompensation: 0,
    milkyWayCompensation: 0,
    magnitudeLimit: Number.POSITIVE_INFINITY,
    constellations: false,
    points: [],
});

const SPREAD_SCALE = 2;
const SPREAD_MARGIN = 64;
const SPREAD_LEVELS = 12;
/** What the grid's finest level stores display white as, each coarser one four times that: SH_SPREAD_STORE. */
const SPREAD_STORE = 1 / 1024;

/** The spread grid for a target, as params.wgsl has it: its finest level half the target's size and a margin, and how
 *  many levels it has, each half the one before, rounded up. */
export function spreadGrid(width: number, height: number): { width: number; height: number; levels: number } {
    const size = (n: number) => Math.floor((n + 2 * SPREAD_MARGIN + SPREAD_SCALE - 1) / SPREAD_SCALE);
    const [w, h] = [size(width), size(height)];
    return { width: w, height: h, levels: Math.max(1, Math.min(SPREAD_LEVELS, Math.floor(Math.log2(Math.min(w, h))))) };
}

/** The error function, after Abramowitz and Stegun 7.1.26, within 1.5e-7. */
function erf(x: number): number {
    const t = 1 / (1 + 0.3275911 * Math.abs(x));
    const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    return Math.sign(x) * (1 - poly * Math.exp(-x * x));
}

/** A spread's width in pixels of a target `height` pixels high, from arcminutes of the viewer's field. */
function spreadPixels(params: Pick<StarsParams, "viewerFov" | "spreadWidth">, height: number): number {
    return (params.spreadWidth * height) / (60 * params.viewerFov);
}

/** How many of the grid's `most` levels spread light `width` pixels wide needs: up to one 64 times as wide, past which some
 *  1.5% of its light lies, which the last level takes, so a narrow spread halves the grid fewer times. */
export function spreadLevels(width: number, most: number): number {
    let levels = 1;
    while (levels < most && spreadLevelWidth(levels - 1) < 64 * width) levels++;
    return levels;
}

/** How wide a point of light ends up that the spread grid takes at `level`, in pixels: the standard deviation the
 *  splat, the halvings, the tents and the last lookup add up to. */
export function spreadLevelWidth(level: number): number {
    return SPREAD_SCALE * Math.sqrt((17 * 4 ** level - 5) / 36);
}

/**
 * The share of a spread's light each of the grid's `levels` takes, finest first, for spread light `width` pixels wide:
 * a Moffat profile (Moffat 1969) of β 3/2, (1 + r² / α²)^-3/2, which falls with the cube of the distance as the eye's glare does, written as
 * Gaussians of every width, α² / 2t for t of a gamma distribution of shape 1/2, whose CDF is erf √t. Each level takes
 * those nearest its own width, the finest also all narrower ones, the coarsest all wider ones: the shares add up to 1.
 */
export function spreadWeights(width: number, levels: number): Float64Array {
    const weights = new Float64Array(levels);
    let narrower = 1;
    for (let level = 0; level < levels; level++) {
        const edge = level + 1 < levels ? Math.sqrt(spreadLevelWidth(level) * spreadLevelWidth(level + 1)) : 0;
        const wider = edge > 0 && width > 0 ? erf(width / (Math.SQRT2 * edge)) : 0;
        weights[level] = narrower - wider;
        narrower = wider;
    }
    return weights;
}

/** The flags and sizes the pass sets per frame besides the parameters. */
export interface Frame {
    width: number;
    height: number;
    tileSize: number;
    capacity: number;
    threshold: number;
    /** How many stars the catalog holds, whether they are drawn, and how many faint ones follow them. */
    catalogCount: number;
    stars: boolean;
    faintCount: number;
    /** The luminance a texel of 1 of the Milky Way's map stands for, null without a map, and the stops it spans. */
    milkyWay: number | null;
    milkyWayStops: number;
    /** Whether the deep stars' sums hold this frame's light, and whether a background is read. */
    deepStars: boolean;
    background: boolean;
    /** How many bits a tile entry gives the star's index, `tileIndexBits`. */
    indexBits: number;
    /** The magnitude no star is drawn past, the camera's limit at an exposure of 1, 1e30 for none, and how many
     *  magnitudes before the limit the stars fade. */
    magnitudeLimit: number;
    limitAtUnit: number;
    magnitudeFade: number;
}

/** How many bits a tile entry gives the index of `stars` stars, the rest for their brightness, 8 at least. */
export function tileIndexBits(stars: number): number {
    const bits = Math.max(1, Math.ceil(Math.log2(Math.max(stars, 2))));
    if (bits > 24) throw new Error(`sternenheer: ${stars} stars are more than the tiles can tell apart, 2^24`);
    return bits;
}

type V3 = [number, number, number];

/** The view as a cone: its axis, the angle from it of the target's farthest corner in radians, and the most pixels a
 *  radian of sky spans anywhere on the target, along the radius and across it, as the shader measures a star's. */
export function viewCone(camera: Camera): {
    axis: V3;
    angle: number;
    pixelsPerRadian: number;
    acrossPerRadian: number;
} {
    const [width, height] = camera.size;
    const d = Math.min(Math.max(camera.projectionDistance ?? 0, 0), 1);
    // In clip space, whatever the jitter: the frame's corners and the middles of its edges.
    const still = { ...camera, jitter: [0, 0] as const };
    const ray = (x: number, y: number) => cameraRay(still, [((x + 1) / 2) * width, ((1 - y) / 2) * height]) as V3;
    const between = (a: V3, b: V3) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
    const axis = ray(0, 0);
    const corners: [number, number][] = [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
    ];
    const angle = Math.max(...corners.map(([x, y]) => between(axis, ray(x, y))));
    // Along the radius the image stretches most: rho' = (d + 1)(d cos θ + 1) / (d + cos θ)² times the center's scale.
    const cos = Math.cos(angle);
    // Across it, (d + 1) / (d + cos θ): the image's radius over the sine of the angle.
    const stretch = d + cos > 1e-3 ? ((d + 1) * (d * cos + 1)) / (d + cos) ** 2 : Number.POSITIVE_INFINITY;
    const across = d + cos > 1e-3 ? (d + 1) / (d + cos) : Number.POSITIVE_INFINITY;
    const center = 2 / between(axis, ray(0, 4 / height));
    return { axis, angle, pixelsPerRadian: stretch * center, acrossPerRadian: across * center };
}

/**
 * The blocks of deep stars a frame draws, into `blocks` from `first` on: those of the cells that reach into the view's
 * cone and above the horizon, as deep as the magnitude `limit` asks. Returns how many, and the cosine past which no
 * star shows.
 */
export function deepStarBlocks(
    stars: DeepStars,
    params: Pick<StarsParams, "camera" | "air" | "skyRotation"> & Horizon,
    limit: number,
    blocks: Uint32Array,
    first = 0,
): { count: number; axis: V3; cosCone: number } {
    const view = viewCone(params.camera);
    // Room for the air's lift near the horizon, and for a star's image past the target's edge.
    const margin = params.air ? 0.035 : 0.01;
    const cone = view.angle + margin;
    const lowest = Math.asin(Math.max(-1, Math.min(1, horizonOf(params))));
    const horizon = params.air ? Math.min(lowest, (params.air.table.horizon * Math.PI) / 180) - margin : lowest;
    const step = Math.floor((limit + 2) * 4);
    const [r, cones, [ax, ay, az]] = [params.skyRotation, stars.cellCones, view.axis];
    const at = (array: ArrayLike<number>, i: number) => array[i] ?? 0;
    let count = 0;
    for (let cell = 0; step >= 0 && cell < stars.cellBlocks.length - 1; cell++) {
        const start = at(stars.cellBlocks, cell);
        const drawn =
            step >= DEEP_STEPS
                ? at(stars.cellBlocks, cell + 1) - start
                : at(stars.cellDepths, cell * DEEP_STEPS + step);
        if (drawn === 0) continue;
        const x = at(cones, cell * 4);
        const y = at(cones, cell * 4 + 1);
        const z = at(cones, cell * 4 + 2);
        const radius = at(cones, cell * 4 + 3);
        const east = at(r, 0) * x + at(r, 3) * y + at(r, 6) * z;
        const north = at(r, 1) * x + at(r, 4) * y + at(r, 7) * z;
        const up = at(r, 2) * x + at(r, 5) * y + at(r, 8) * z;
        const off = Math.acos(Math.max(-1, Math.min(1, east * ax + north * ay + up * az)));
        if (off > cone + radius || Math.asin(Math.max(-1, Math.min(1, up))) + radius < horizon) continue;
        for (let block = 0; block < drawn; block++) blocks[first + count++] = start + block;
    }
    return { count, axis: view.axis, cosCone: cone >= Math.PI ? -2 : Math.cos(cone) };
}

/** Earth's mean radius, nachtgestirn's `EARTH_RADIUS_KM`. */
const EARTH_RADIUS_KM = 6371;

/** The z, in the observer's ENU frame, of the horizon as seen from `heightM` over a planet of `radiusKm`: rays below it
 *  hit the ground. nachtgestirn's `horizonZ`, to the bit. */
export function horizonZFromHeight(heightM: number, radiusKm = EARTH_RADIUS_KM): number {
    const r = radiusKm / (radiusKm + heightM / 1000);
    return -Math.sqrt(Math.max(1 - r * r, 0));
}

/** The horizon a frame draws to: `horizonZ` where set, else the one of `observerHeightM`, else -1. */
type Horizon = Pick<StarsParams, "horizonZ"> & Partial<Pick<StarsParams, "observerHeightM">>;
function horizonOf({ horizonZ, observerHeightM = null }: Horizon): number {
    return horizonZ ?? (observerHeightM === null ? -1 : horizonZFromHeight(observerHeightM));
}

/** Packs `params` as ShParams into `data`, `PARAMS_SIZE` bytes from `offset` on. */
export function paramsData(
    params: StarsParams,
    frame: Frame,
    data = new ArrayBuffer(PARAMS_SIZE),
    offset = 0,
): ArrayBuffer {
    const f = new Float32Array(data, offset, PARAMS_SIZE / 4);
    const u = new Uint32Array(data, offset, PARAMS_SIZE / 4);
    f.fill(0);
    for (let col = 0; col < 3; col++) f.set(params.skyRotation.subarray(col * 3, col * 3 + 3), col * 4);
    f[12] = params.years;
    f[13] = params.psfPixels;
    f[14] = horizonOf(params);
    f[15] = params.timeS;
    const { air, seeing } = params;
    const twinkle = air !== null && seeing !== null && params.scintillation > 0;
    u[16] = frame.indexBits;
    f[17] = frame.milkyWayStops;
    f[18] = params.glare;
    f[19] = 2 ** params.starCompensation;
    f[20] = 2 ** params.milkyWayCompensation;
    f[21] = Math.min(frame.magnitudeLimit, 99);
    f[22] = frame.limitAtUnit;
    f[23] = frame.magnitudeFade;
    u[24] =
        (air ? 1 : 0) |
        (frame.milkyWay !== null && params.drawMilkyWay ? 2 : 0) |
        (frame.stars && params.drawStars ? 4 : 0) |
        (frame.deepStars ? 8 : 0) |
        (twinkle ? 16 : 0) |
        (frame.background ? 32 : 0);
    u[25] = frame.tileSize;
    u[26] = Math.ceil(frame.width / frame.tileSize);
    u[27] = frame.capacity;
    f[28] = frame.threshold;
    f[29] = MAX_RADIUS;
    u[30] = frame.faintCount;
    u[31] = frame.stars ? Math.min(params.points.length, MAX_POINTS) : 0;
    f[32] = frame.milkyWay ?? 0;
    f[33] = params.viewerFov / frame.height;
    f[34] = params.displayEV100 === null ? 0 : 1 / (1.2 * 2 ** params.displayEV100);
    f[35] = params.knee;
    f[36] = params.spread;
    const width = spreadPixels(params, frame.height);
    const levels = spreadLevels(width, spreadGrid(frame.width, frame.height).levels);
    u[37] = levels;
    u[38] = frame.catalogCount;
    f[39] = params.spreadKnee !== null && Number.isFinite(params.spreadKnee) ? params.spreadKnee : 0;
    if (twinkle) {
        f.set(seeingUniformData(seeing), 40);
        f[41] = (f[41] ?? 0) * params.scintillation ** 2;
    }
    const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = params.whiteBalance;
    f.set([m0, m1, m2, 0, m3, m4, m5, 0, m6, m7, m8], 48);
    f.set(spreadWeights(width, levels), 60);
    return data;
}

/** Packs the constellations' lines of `params` as ShLineParams into `data`, from `offset` on. */
export function lineParamsData(params: StarsParams, data = new ArrayBuffer(LINE_PARAMS_SIZE), offset = 0): ArrayBuffer {
    const style = params.constellations || { ...DEFAULT_LINES, opacity: 0, names: [] };
    const f = new Float32Array(data, offset, LINE_PARAMS_SIZE / 4);
    f.set(style.color, 0);
    f[3] = style.opacity;
    f[4] = style.widthPixels * params.pixelRatio;
    f[5] = style.gapPixels * params.pixelRatio;
    new Uint32Array(data, offset + 32, 4).set(constellationMask(style.names));
    return data;
}

/** The passes a frame may run, in their order, as `inspect` names their times. */
const PASS_NAMES = ["lines", "bin", "deep", "spread", "compose"] as const;
const LUMINANCE = [0.2126, 0.7152, 0.0722] as const;

/** A half float's bits as a number. */
function fromHalf(bits: number): number {
    const exponent = (bits >> 10) & 0x1f;
    const mantissa = bits & 0x3ff;
    const sign = bits & 0x8000 ? -1 : 1;
    if (exponent === 0) return sign * 2 ** -14 * (mantissa / 1024);
    if (exponent === 31) return mantissa ? Number.NaN : sign * Number.POSITIVE_INFINITY;
    return sign * 2 ** (exponent - 15) * (1 + mantissa / 1024);
}

/** Per cell and limiting magnitude what the Milky Way's map gains, the stars it lacks less what those the pass draws
 *  take, over the map's light: 0 where a cell's map is black. */
function milkyWayTable(depth: StarDepth, cells: MilkyWayCells): Float32Array {
    if (cells.from !== CELL_FROM)
        throw new Error("sternenheer: the Milky Way's cells count the stars from another magnitude");
    const table = new Float32Array(CELLS * CELLS * CELL_LEVELS);
    for (let cell = 0; cell < CELLS * CELLS; cell++) {
        const map = cells.map[cell] ?? 0;
        if (map <= 0) continue;
        for (let level = 0; level < CELL_LEVELS; level++) {
            const at = cell * CELL_LEVELS + level;
            table[at] = ((cells.stars[cell] ?? 0) - (depth.cells[at] ?? 0)) / map;
        }
    }
    return table;
}

/** One view per texture, so the bind groups that name it can be kept. */
const views = new WeakMap<GPUTexture, GPUTextureView>();
function viewOf(t: GPUTexture): GPUTextureView {
    const view = views.get(t) ?? t.createView();
    views.set(t, view);
    return view;
}
const texture = (t: StarsTexture) => ("view" in t ? t : { view: viewOf(t), width: t.width, height: t.height });

/** Makes a stars pass: see `StarsPass`. Resolves once it can draw, its pipelines compiled without blocking. */
export function createStarsPass(device: GPUDevice, options: StarsPassOptions = {}): Promise<StarsPass> {
    return createStarsPassWith(device, options);
}

/** `createStarsPass` with what no public entry takes, and what the tests and the site's figures read back. */
export async function createStarsPassWith(
    device: GPUDevice,
    options: StarsPassOptions = {},
    internals: StarsInternals = {},
): Promise<StarsPass & StarsDebug> {
    const { output = "display", milkyWay = null, constellations = null, quality = "medium", tileSize = 16 } = options;
    const { debug = false } = internals;
    if (output !== "display" && output !== "scene")
        throw new Error(`sternenheer: output "${output}"; "display" or "scene"`);
    const scene = output === "scene";
    if (!(quality in STARS_QUALITY))
        throw new Error(`sternenheer: quality "${quality}"; "low", "medium", "high" or "ultra"`);
    const level = STARS_QUALITY[quality];
    const { capacity = level.capacity, threshold = level.threshold } = options;
    if (!(Number.isInteger(tileSize) && tileSize >= 4))
        throw new Error(`sternenheer: a tile size of ${tileSize}; whole pixels, 4 or more`);
    if (!(Number.isInteger(capacity) && capacity >= 1))
        throw new Error(`sternenheer: a capacity of ${capacity}; a whole number of stars, 1 or more`);
    if (!(threshold > 0)) throw new Error(`sternenheer: a threshold of ${threshold}; above 0, in display white`);
    const format = internals.format ?? options.format ?? (scene ? "rgba16float" : "rgba8unorm");
    const formats = scene ? ["rgba16float", "rgba32float"] : ["rgba8unorm", "bgra8unorm", "rgba16float"];
    if (!internals.format && !formats.includes(format)) {
        const allowed = formats.map((f) => `"${f}"`).join(", ");
        throw new Error(`sternenheer: format "${format}" for ${output} output; ${allowed}`);
    }
    if (format === "bgra8unorm" && !device.features.has("bgra8unorm-storage"))
        throw new Error(`sternenheer: format "bgra8unorm" on a device without "bgra8unorm-storage"; "rgba8unorm"`);
    if (scene && options.display)
        throw new Error("sternenheer: a `display` group in scene output; the finish is helldunkel's");
    const {
        toneMap = "neutral",
        headroom = 1,
        dither = format !== "rgba16float",
        nightVision = false,
        whiteBalance = NO_WHITE_BALANCE,
    } = options.display ?? {};
    if (!(toneMap in TONE_CURVE_IDS)) throw new Error(`sternenheer: tone curve "${toneMap}"; a ToneCurve`);
    if (headroom !== 1 && (!(headroom > 1) || format !== "rgba16float"))
        throw new Error(`sternenheer: a headroom of ${headroom}; 1, or more into an "rgba16float" target`);
    const sharedCamera = options.camera ?? null;
    if (sharedCamera && (sharedCamera.size < CAMERA_SIZE || !(sharedCamera.usage & GPUBufferUsage.UNIFORM)))
        throw new Error(
            `sternenheer: a camera buffer of ${sharedCamera.size} bytes; ${CAMERA_SIZE} with UNIFORM usage`,
        );
    const initial: StarSet | null = internals.set ?? (options.stars ? starSet(options.stars, internals.tiers) : null);
    if (initial?.deep && initial.deep.blockSize !== 64) throw new Error("sternenheer: deep stars come in blocks of 64");
    // Bound whatever `dither` says: the binding stays in the layout.
    const blueNoise = options.blueNoise ?? blueNoiseTexture(device);
    // With `debug`, what the passes leave between them can be copied out.
    const readable = debug ? GPUBufferUsage.COPY_SRC : 0;
    // Bind groups by what they bind: a frame's are mostly those of 64 frames before, as the ring's slots come round.
    const ids = new WeakMap<object, number>();
    let lastId = 0;
    function idOf(o: object): number {
        const id = ids.get(o) ?? ++lastId;
        ids.set(o, id);
        return id;
    }
    const groups = new Map<string, GPUBindGroup>();
    function bindGroup(pipeline: GPUComputePipeline, entries: GPUBindGroupEntry[], index = 0): GPUBindGroup {
        let key = `${idOf(pipeline)} ${index}`;
        for (const { binding, resource } of entries)
            key +=
                "buffer" in resource
                    ? ` ${binding}:${idOf(resource.buffer)}:${resource.offset ?? 0}:${resource.size ?? 0}`
                    : ` ${binding}:${idOf(resource)}`;
        let group = groups.get(key);
        if (!group) {
            if (groups.size >= 4096) groups.clear();
            group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(index), entries });
            groups.set(key, group);
        }
        return group;
    }
    const shared = [wgsl.air, wgsl.seeing, wgsl.params, wgsl.hz, wgsl.frame, wgsl.glare];
    const binModule = device.createShaderModule({
        label: "sternenheer:bin",
        code: [...shared, wgsl.whitebalance, wgsl.vision, wgsl.bin, wgsl.stars].join("\n"),
    });
    const composeCode = [
        wgsl.starsOutput(format),
        ...shared,
        wgsl.whitebalance,
        wgsl.tonemap,
        wgsl.vision,
        wgsl.compose,
        wgsl.stars,
    ];
    const composeModule = device.createShaderModule({ label: "sternenheer:compose", code: composeCode.join("\n") });
    const spreadModule = device.createShaderModule({
        label: "sternenheer:spread",
        code: [wgsl.air, wgsl.seeing, wgsl.params, wgsl.hz, wgsl.spread].join("\n"),
    });
    // Each catalog's layout, decoded by the branch its constant picks, the other folded away: compact for the stars of
    // `loadStars`, as given for a set of the internal entry's.
    const compactCatalog = initial?.catalog?.compact ?? true;
    const compactFaint = initial?.faint ? isCompact(initial.faint) : true;
    const compactDeep = initial?.deep?.compact !== false;
    const layouts = {
        SH_COMPACT_CATALOG: compactCatalog ? 1 : 0,
        SH_COMPACT_FAINT: compactFaint ? 1 : 0,
        SH_COMPACT_DEEP: compactDeep ? 1 : 0,
    };
    const vision = nightVisionParams(scene ? false : nightVision);
    const visionConstants = {
        SH_NIGHT_VISION: vision.model,
        SH_NIGHT_STRENGTH: vision.strength,
        SH_NIGHT_LOW_LOG10: vision.lowLog10,
        SH_NIGHT_DECADES: vision.decades,
    };
    const composeConstants = {
        SH_DISPLAY: scene ? 0 : 1,
        SH_TONE_MAP: TONE_CURVE_IDS[toneMap],
        SH_HEADROOM: headroom,
        SH_DITHER: !scene && dither ? 1 : 0,
        SH_CEILING: scene && format === "rgba16float" ? 65504 : 0,
        ...visionConstants,
    };
    const pipeline = (
        module: GPUShaderModule,
        entryPoint: string,
        constants: Record<string, number>,
        label = entryPoint,
    ) =>
        device.createComputePipelineAsync({
            label: `sternenheer:${label}`,
            layout: "auto",
            compute: { module, entryPoint, constants },
        });
    const cellModule = milkyWay?.cells
        ? device.createShaderModule({
              label: "sternenheer:cells",
              code: [wgsl.air, wgsl.seeing, wgsl.params, wgsl.hz, wgsl.frame, wgsl.cells].join("\n"),
          })
        : null;
    const [
        binPipeline,
        preparePipeline,
        placePipeline,
        deepPipeline,
        spreadDown,
        spreadUp,
        composePipeline,
        cellPipeline,
    ] = await Promise.all([
        pipeline(binModule, "shBin", { ...layouts, ...visionConstants }),
        pipeline(binModule, "shTilePrepare", {}),
        pipeline(binModule, "shTilePlace", {}),
        pipeline(binModule, "shDeepSplat", { ...layouts, ...visionConstants }, "deep"),
        pipeline(spreadModule, "shSpreadDown", {}),
        pipeline(spreadModule, "shSpreadUp", {}),
        pipeline(composeModule, "shCompose", composeConstants, "compose"),
        cellModule ? pipeline(cellModule, "shMilkyWayCells", {}, "milkyWayCells") : null,
    ]);
    // The frames' uniforms, a slot each: no buffer a recorded frame has bound is written again before 64 others.
    const ring = device.createBuffer({
        label: "sternenheer:frames",
        size: SLOTS * SLOT.size,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const scratch = new ArrayBuffer(SLOT.size);
    // The Milky Way's factors per cell of the sky, remade when the limit moves; one texel of 1 without its cells.
    const one = device.createTexture({
        label: "sternenheer:milkyWayWhole",
        size: [1, 1],
        format: "rgba16float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture({ texture: one }, new Uint16Array([0x3c00, 0, 0, 0x3c00]), {}, [1, 1]);
    const cellPass =
        cellPipeline && milkyWay?.cells
            ? {
                  pipeline: cellPipeline,
                  cells: milkyWay.cells,
                  factors: device.createTexture({
                      label: "sternenheer:milkyWayFactors",
                      size: [CELLS + 2, CELLS + 2],
                      format: "rgba16float",
                      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
                  }),
                  table: device.createBuffer({
                      label: "sternenheer:milkyWayTable",
                      size: CELLS * CELLS * CELL_LEVELS * 4,
                      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
                  }),
                  params: device.createBuffer({
                      label: "sternenheer:milkyWayCells",
                      size: 16,
                      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
                  }),
                  // What the factors were last made for: a frame's key.
                  madeFor: "",
              }
            : null;
    if (cellPass) {
        const data = new ArrayBuffer(16);
        new Float32Array(data, 0, 2).set([CELL_FROM, CELL_STEP]);
        new Uint32Array(data, 8, 2).set([CELL_LEVELS, CELLS]);
        device.queue.writeBuffer(cellPass.params, 0, data);
    }
    const faintColors = device.createBuffer({
        label: "sternenheer:faintColors",
        size: 512 * 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(faintColors, 0, packedStarColors());
    // Bound where there are no deep stars, and as the spread grid where there is no spread light: the passes name them
    // whatever the flags say.
    const noSums = device.createBuffer({ label: "sternenheer:noDeepSums", size: 16, usage: GPUBufferUsage.STORAGE });
    let sums: { buffer: GPUBuffer; width: number; height: number } | null = null;
    function sumsFor(width: number, height: number) {
        if (sums && sums.width === width && sums.height === height) return sums.buffer;
        sums?.buffer.destroy();
        sums = {
            width,
            height,
            buffer: device.createBuffer({
                label: "sternenheer:deepSums",
                size: width * height * 12,
                usage: GPUBufferUsage.STORAGE,
            }),
        };
        return sums.buffer;
    }

    // The stars held, on the GPU: the catalog and one splat per star, one star at least, so the buffers exist whatever
    // the stars; the faint stars after the catalog's, then room for the frame's points; the deep stars, and the
    // blocks of them frames draw, a ring four frames long.
    let held: StarSet = { catalog: null, faint: null, deep: null, depth: null };
    let catalogBuffer: GPUBuffer | null = null;
    let faintBuffer: GPUBuffer | null = null;
    let splats: GPUBuffer | null = null;
    let count = 0;
    let faintCount = 0;
    let indexBits = 1;
    let deep: { stars: GPUBuffer; blocks: GPUBuffer; list: Uint32Array; words: number; next: number } | null = null;
    let table: Float32Array | null = null;
    let matched: { count: number; data: Uint32Array } | null = null;
    let version = 0;
    const sized = (buffer: GPUBuffer | null, label: string, size: number, usage: number) => {
        if (buffer?.size === size) return buffer;
        buffer?.destroy();
        return device.createBuffer({ label, size, usage });
    };
    function takeStars(next: StarSet) {
        const { catalog, faint, deep: deepStars } = next;
        if (catalog && catalog.compact !== compactCatalog)
            throw new Error(`sternenheer: the pass was made for a ${compactCatalog ? "compact" : "full"} catalog`);
        if ((faint && isCompact(faint) !== compactFaint) || (deepStars && deepStars.compact !== compactDeep))
            throw new Error("sternenheer: the pass was made for stars of another layout");
        if (deepStars && deepStars.blockSize !== 64) throw new Error("sternenheer: deep stars come in blocks of 64");
        held = next;
        const { STORAGE, COPY_DST, COPY_SRC } = GPUBufferUsage;
        const words = compactCatalog ? COMPACT_STAR_WORDS : STAR_FIELDS;
        const stars = Math.max(catalog?.count ?? 0, 1);
        catalogBuffer = sized(catalogBuffer, "sternenheer:catalog", stars * words * 4, STORAGE | COPY_DST);
        if (catalog) device.queue.writeBuffer(catalogBuffer, 0, catalog.data, 0, catalog.count * words);
        // Of compact faint stars every place of their blocks, the empty ones too.
        faintCount = !catalog || !faint ? 0 : isCompact(faint) ? faint.blocks * 64 : faint.count;
        const faintBytes = Math.max(faint && faintCount > 0 ? faint.data.byteLength : 0, 16);
        faintBuffer = sized(faintBuffer, "sternenheer:faintStars", faintBytes, STORAGE | COPY_DST);
        if (faint && faintCount > 0) device.queue.writeBuffer(faintBuffer, 0, faint.data);
        count = stars + faintCount;
        indexBits = tileIndexBits(count + MAX_POINTS);
        splats = sized(splats, "sternenheer:splats", (count + MAX_POINTS) * SPLAT_SIZE, STORAGE | COPY_SRC);
        if (deepStars && catalog) {
            const size = deepStars.data.byteLength;
            // Each frame's list starts at a block of 64 words, where a storage binding may.
            const words = Math.ceil(Math.max(deepStars.blocks, 1) / 64) * 64 * 4;
            if (deep?.stars.size !== size || deep.words !== words) {
                deep?.stars.destroy();
                deep?.blocks.destroy();
                deep = {
                    stars: device.createBuffer({ label: "sternenheer:deepStars", size, usage: STORAGE | COPY_DST }),
                    blocks: device.createBuffer({
                        label: "sternenheer:deepBlocks",
                        size: words * 4,
                        usage: STORAGE | COPY_DST,
                    }),
                    list: new Uint32Array(words),
                    words,
                    next: 0,
                };
            }
            device.queue.writeBuffer(deep.stars, 0, deepStars.data);
        } else {
            deep?.stars.destroy();
            deep?.blocks.destroy();
            deep = null;
        }
        table = next.depth && cellPass ? milkyWayTable(next.depth, cellPass.cells) : null;
        if (table && cellPass) {
            device.queue.writeBuffer(cellPass.table, 0, table);
            cellPass.madeFor = "";
        }
        matched = constellations && catalog ? matchConstellations(constellations, catalog) : null;
        freeLines();
        lastReport = null;
        version++;
    }
    /** What the map is multiplied by over the whole sky at magnitude `limit`, as the cells pass makes it. */
    function milkyWaySky(limit: number): number {
        if (!table || !cellPass) return 1;
        const at = Math.min(Math.max((limit - CELL_FROM) / CELL_STEP, 0), CELL_LEVELS - 1);
        const level = Math.min(Math.floor(at), CELL_LEVELS - 2);
        let [shown, map] = [0, 0];
        for (let cell = 0; cell < CELLS * CELLS; cell++) {
            const m = cellPass.cells.map[cell] ?? 0;
            const a = table[cell * CELL_LEVELS + level] ?? 0;
            const b = table[cell * CELL_LEVELS + level + 1] ?? 0;
            shown += m * Math.max(1 + a + (b - a) * (at - level), 0);
            map += m;
        }
        return map > 0 ? shown / map : 1;
    }
    // The constellations' lines, made when a frame first draws them: their pipelines, kept once compiled, and their
    // buffers and tiles, freed when a frame draws none. Off, nothing of theirs exists, nor any of their code in compose.
    type LinePipelines = { pieces: GPUComputePipeline; compose: GPUComputePipeline };
    let linePipelines: LinePipelines | null = null;
    let linesCompiling: Promise<void> | null = null;
    function lineDescriptors(): [GPUComputePipelineDescriptor, GPUComputePipelineDescriptor] {
        const piecesModule = device.createShaderModule({
            label: "sternenheer:lines",
            code: [...shared, wgsl.lineParams, wgsl.lines, wgsl.stars].join("\n"),
        });
        const composeLinesModule = device.createShaderModule({
            label: "sternenheer:composeLines",
            code: [...composeCode, wgsl.lineParams, wgsl.composeLines].join("\n"),
        });
        return [
            {
                label: "sternenheer:lines",
                layout: "auto",
                compute: { module: piecesModule, entryPoint: "shLinePieces", constants: layouts },
            },
            {
                label: "sternenheer:composeLines",
                layout: "auto",
                compute: { module: composeLinesModule, entryPoint: "shComposeLines", constants: composeConstants },
            },
        ];
    }
    /** Whether the params draw lines, whatever the target. */
    function wantsLines(): boolean {
        const style = params.constellations;
        return (
            held.catalog !== null &&
            matched !== null &&
            matched.count > 0 &&
            style !== false &&
            style.opacity > 0 &&
            (style.names === null || style.names.length > 0)
        );
    }
    type Lines = {
        data: GPUBuffer;
        pieces: GPUBuffer;
        counts: GPUBuffer;
        entries: GPUBuffer;
        count: number;
        width: number;
        height: number;
    };
    let lines: Lines | null = null;
    function freeLines() {
        for (const buffer of lines ? [lines.data, lines.pieces, lines.counts, lines.entries] : []) buffer.destroy();
        lines = null;
    }
    function linesFor(width: number, height: number, set: { count: number; data: Uint32Array }): Lines {
        if (lines && lines.width === width && lines.height === height) return lines;
        freeLines();
        if (!linePipelines) {
            const [pieces, compose] = lineDescriptors().map((d) => device.createComputePipeline(d));
            linePipelines = { pieces: pieces as GPUComputePipeline, compose: compose as GPUComputePipeline };
        }
        const n = Math.ceil(width / tileSize) * Math.ceil(height / tileSize);
        const buffer = (label: string, size: number, usage: number) => device.createBuffer({ label, size, usage });
        const { STORAGE, COPY_DST } = GPUBufferUsage;
        lines = {
            width,
            height,
            count: set.count,
            data: buffer("sternenheer:lines", set.data.byteLength, STORAGE | COPY_DST),
            pieces: buffer("sternenheer:linePieces", set.count * LINE_PIECES * PIECE_SIZE, STORAGE),
            counts: buffer("sternenheer:lineCounts", n * 4, STORAGE | COPY_DST | readable),
            entries: buffer("sternenheer:lineEntries", n * LINE_CAPACITY * 4, STORAGE),
        };
        device.queue.writeBuffer(lines.data, 0, set.data);
        return lines;
    }
    // Bound where there is no map, or no background, or no spread light: the bindings stay in the layout whatever the
    // flags say.
    const blank = device.createTexture({
        label: "sternenheer:blank",
        size: [1, 1],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING,
    });
    const noAir = device.createTexture({
        label: "sternenheer:noAir",
        size: [1, 1],
        format: "rgba32float",
        usage: GPUTextureUsage.TEXTURE_BINDING,
    });
    const noBackground = device.createTexture({
        label: "sternenheer:noBackground",
        size: [1, 1],
        format: "rgba16float",
        usage: GPUTextureUsage.TEXTURE_BINDING,
    });
    const sampler = milkyWay?.sampler ?? device.createSampler({ magFilter: "linear", minFilter: "linear" });
    type Tiles = {
        counts: GPUBuffer;
        placed: GPUBuffer;
        entries: GPUBuffer;
        tiles: number;
        width: number;
        height: number;
    };
    let tiles: Tiles | null = null;
    // The spread grid: the finest level summed by the bin pass, the coarser ones halved from it, and each level added up
    // with those above it, the finest of those what compose reads; and which level each dispatch writes, a uniform's
    // alignment apart. Made when a frame first draws spread light, freed when one draws none.
    type SpreadGrid = {
        key: string;
        sums: GPUBuffer;
        down: GPUTexture[];
        up: GPUTexture[];
        steps: GPUBuffer;
        levels: number;
    };
    let pyramid: SpreadGrid | null = null;
    const spreadSampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    const STEP = 256;

    function freeSpread() {
        pyramid?.sums.destroy();
        for (const texture of [...(pyramid?.down.slice(1) ?? []), ...(pyramid?.up ?? [])]) texture.destroy();
        pyramid?.steps.destroy();
        pyramid = null;
    }
    /** Every buffer and texture the pass holds now, which `destroy` frees and `memoryBytes` sums. */
    function owned(): { buffers: GPUBuffer[]; textures: GPUTexture[] } {
        const buffers = [ring, catalogBuffer, faintBuffer, splats, faintColors, noSums, sums?.buffer];
        buffers.push(tiles?.counts, tiles?.placed, tiles?.entries, deep?.stars, deep?.blocks, clock?.resolved);
        buffers.push(lines?.data, lines?.pieces, lines?.counts, lines?.entries, pyramid?.sums, pyramid?.steps);
        buffers.push(cellPass?.table, cellPass?.params);
        const textures = [blank, noAir, noBackground, one, cellPass?.factors, ...(pyramid?.down.slice(1) ?? [])];
        textures.push(...(pyramid?.up ?? []));
        return {
            buffers: buffers.filter((b): b is GPUBuffer => b != null),
            textures: textures.filter((t): t is GPUTexture => t != null),
        };
    }
    function spreadFor(width: number, height: number): SpreadGrid {
        const key = `${width} ${height}`;
        if (pyramid?.key === key) return pyramid;
        freeSpread();
        const grid = spreadGrid(width, height);
        const size = (level: number) => [Math.ceil(grid.width / 2 ** level), Math.ceil(grid.height / 2 ** level)];
        const usage =
            GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | (debug ? GPUTextureUsage.COPY_SRC : 0);
        const level = (label: string, at: number) =>
            device.createTexture({ label, size: size(at), format: "rgba16float", usage });
        const levels = Array.from({ length: grid.levels }, (_, at) => at);
        const steps = device.createBuffer({
            label: "sternenheer:spreadSteps",
            size: STEP * grid.levels,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
        });
        const numbers = new Uint32Array((STEP / 4) * grid.levels);
        for (const at of levels) numbers[(STEP / 4) * at] = at;
        device.queue.writeBuffer(steps, 0, numbers);
        pyramid = {
            key,
            levels: grid.levels,
            sums: device.createBuffer({
                label: "sternenheer:spreadSums",
                size: grid.width * grid.height * 12,
                usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | readable,
            }),
            // The first level is the sums themselves: no texture of its own to halve from.
            down: levels.map((at) => (at === 0 ? noBackground : level("sternenheer:spreadDown", at))),
            up: levels.map((at) => level("sternenheer:spreadUp", at)),
            steps,
        };
        return pyramid;
    }

    /** A frame's camera and params, as its passes bind them. */
    const cameraOf = (slot: number): GPUBufferBinding =>
        sharedCamera
            ? { buffer: sharedCamera, size: CAMERA_SIZE }
            : { buffer: ring, offset: slot * SLOT.size, size: CAMERA_SIZE };
    const paramsOf = (slot: number): GPUBufferBinding => ({
        buffer: ring,
        offset: slot * SLOT.size + SLOT.params,
        size: PARAMS_SIZE,
    });

    /** The spread grid halved level by level, as far as `levels`, then added back up, each level its share. */
    function encodeSpread(pass: GPUComputePassEncoder, h: SpreadGrid, levels: number, slot: number) {
        const run = (pipeline: GPUComputePipeline, entries: GPUBindGroupEntry[], target: GPUTexture, at: number) => {
            pass.setPipeline(pipeline);
            const step = { binding: 6, resource: { buffer: h.steps, offset: STEP * at, size: 16 } };
            pass.setBindGroup(0, bindGroup(pipeline, [...entries, step]));
            pass.dispatchWorkgroups(Math.ceil(target.width / 8), Math.ceil(target.height / 8));
        };
        const common = [
            { binding: 1, resource: { buffer: h.sums } },
            { binding: 7, resource: cameraOf(slot) },
        ];
        for (let at = 1; at < levels; at++) {
            const target = h.down[at] as GPUTexture;
            run(
                spreadDown,
                [
                    ...common,
                    { binding: 2, resource: viewOf(target) },
                    { binding: 3, resource: viewOf(h.down[at - 1] ?? noBackground) },
                ],
                target,
                at,
            );
        }
        for (let at = levels - 1; at >= 0; at--) {
            const target = h.up[at] as GPUTexture;
            run(
                spreadUp,
                [
                    { binding: 0, resource: paramsOf(slot) },
                    { binding: 2, resource: viewOf(target) },
                    { binding: 3, resource: viewOf(h.down[at] ?? noBackground) },
                    { binding: 4, resource: viewOf(h.up[at + 1] ?? noBackground) },
                    { binding: 5, resource: spreadSampler },
                ],
                target,
                at,
            );
        }
    }
    const params: StarsParams = defaults(scene ? 1 : headroom, whiteBalance);

    function tilesFor(width: number, height: number) {
        if (tiles && tiles.width === width && tiles.height === height) return tiles;
        tiles?.counts.destroy();
        tiles?.placed.destroy();
        tiles?.entries.destroy();
        const n = Math.ceil(width / tileSize) * Math.ceil(height / tileSize);
        const counter = (label: string, read = 0) =>
            device.createBuffer({ label, size: n * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | read });
        tiles = {
            width,
            height,
            tiles: n,
            counts: counter("sternenheer:tileCounts", readable),
            placed: counter("sternenheer:tilePlaced"),
            entries: device.createBuffer({
                label: "sternenheer:tileEntries",
                size: n * capacity * 4,
                usage: GPUBufferUsage.STORAGE,
            }),
        };
        return tiles;
    }

    // A frame as prepared: its slot of uniforms, written once for the parameters, the stars, the target's size and
    // whether a background is read, and what its passes need to know of it.
    type Prepared = {
        key: string;
        slot: number;
        levels: number;
        deepFirst: number;
        deepCount: number;
        drawsLines: boolean;
        spreads: boolean;
        pointCount: number;
    };
    let prepared: Prepared | null = null;
    let nextSlot = 0;
    let lastReport: StarsReport | null = null;
    function prepare(width: number, height: number, background: boolean): Prepared {
        const key = `${version} ${width} ${height} ${background}`;
        if (prepared?.key === key) return prepared;
        const given = params.camera.size;
        if (given[0] !== 0 && (given[0] !== width || given[1] !== height))
            throw new Error(
                `sternenheer: a target of ${width} by ${height}; the camera's size, ${given[0]} by ${given[1]}`,
            );
        const camera: Camera = { ...params.camera, size: [width, height] };
        // Without the grid no spread light at all, so none is drawn around the stars either.
        const frame = { ...params, camera, ...(!level.spread && { spread: 0 }) };
        const slot = nextSlot;
        nextSlot = (nextSlot + 1) % SLOTS;
        const { catalog, depth } = held;
        const cone = viewCone(camera);
        // On the CPU the exposure is the camera's as `update` got it: exact with a camera of the pass' own, a hint with
        // a shared one, which the GPU may have moved since.
        const ev100 = params.displayEV100 ?? camera.ev100 ?? 14;
        const view = { pixelsPerRadian: cone.acrossPerRadian, psfPixels: params.psfPixels, threshold };
        const limit = (at: number) =>
            cutoffMagnitude({ ...view, ev100: at, starCompensation: params.starCompensation });
        const cutoff = depth ? limit(ev100) : Number.POSITIVE_INFINITY;
        const most = Math.min(
            depth?.completeTo ?? Number.POSITIVE_INFINITY,
            params.magnitudeLimit ?? Number.POSITIVE_INFINITY,
        );
        const drawnMagnitude = Math.min(cutoff, most);
        // The blocks of deep stars the frame draws: none where neither the brightest of them alone nor all of the
        // richest cell together, four times over, reach a sixteenth of the threshold, by day, say. With a shared camera
        // a magnitude deeper than the hint, so an exposure that moved since costs time, never a star.
        let [deepFirst, deepCount] = [0, 0];
        const deepData = new Float32Array(scratch, SLOT.deep, 4);
        if (deep && held.deep && catalog && params.drawStars) {
            const margin = sharedCamera && params.displayEV100 === null ? 1 : 0;
            const exposure = (2 ** params.starCompensation * 10 ** (0.4 * margin)) / (1.2 * 2 ** ev100);
            const sigma = Math.max(params.psfPixels, 0.6);
            const peak = cone.pixelsPerRadian ** 2 / (2 * Math.PI * sigma * sigma);
            const shows =
                Math.max(illuminanceFromMagnitude(held.deep.brightest) * peak, 4 * held.deep.luminance) * exposure;
            if (shows >= threshold / 16) {
                const blocks = deepStarBlocks(held.deep, frame, Math.min(drawnMagnitude + margin, most), deep.list);
                if (blocks.count > 0) {
                    if (deep.next + blocks.count > deep.words) deep.next = 0;
                    deepFirst = deep.next;
                    deepCount = blocks.count;
                    device.queue.writeBuffer(deep.blocks, deepFirst * 4, deep.list, 0, deepCount);
                    deep.next = Math.ceil((deepFirst + deepCount) / 64) * 64;
                    deepData.set([...blocks.axis, blocks.cosCone]);
                }
            }
        }
        if (!sharedCamera) cameraData(camera, new Float32Array(scratch, SLOT.camera, CAMERA_SIZE / 4));
        paramsData(
            frame,
            {
                width,
                height,
                tileSize,
                capacity,
                threshold,
                catalogCount: catalog?.count ?? 0,
                stars: catalog !== null,
                faintCount,
                milkyWay: milkyWay?.luminance ?? null,
                milkyWayStops: milkyWay?.stops ?? 0,
                deepStars: deepCount > 0,
                background,
                indexBits,
                magnitudeLimit: most,
                limitAtUnit: depth ? limit(UNIT_EV100) : 1e30,
                magnitudeFade: depth ? FADE : 0,
            },
            scratch,
            SLOT.params,
        );
        lineParamsData(frame, scratch, SLOT.lines);
        const pointCount = catalog ? params.points.length : 0;
        const points = new Float32Array(scratch, SLOT.points, pointCount * (POINT_SIZE / 4));
        for (const [i, point] of params.points.entries()) {
            if (i >= pointCount) break;
            const [x, y, z] = point.direction;
            const length = Math.hypot(x, y, z);
            const [r, g, b] = point.color ?? [1, 1, 1];
            const lux = point.illuminance;
            points.set([x / length, y / length, z / length, 0, r * lux, g * lux, b * lux, 0], i * 8);
        }
        const bytes = pointCount > 0 ? SLOT.points + pointCount * POINT_SIZE : SLOT.points;
        device.queue.writeBuffer(ring, slot * SLOT.size, scratch, 0, bytes);
        const drawsLines = wantsLines();
        if (depth)
            lastReport = {
                counts: {
                    cutoffMagnitude: cutoff,
                    drawnMagnitude,
                    stars: depthDrawn(depth, drawnMagnitude, FADE).stars,
                    milkyWay: milkyWaySky(drawnMagnitude),
                },
            };
        prepared = {
            key,
            slot,
            levels: spreadLevels(spreadPixels(params, height), spreadGrid(width, height).levels),
            deepFirst,
            deepCount,
            drawsLines,
            spreads: catalog !== null && level.spread && params.spread > 0 && params.drawStars,
            pointCount,
        };
        return prepared;
    }

    // With `debug` and the device's clock: two timestamps per pass, resolved after the last.
    const clock =
        debug && device.features.has("timestamp-query")
            ? {
                  queries: device.createQuerySet({ type: "timestamp", count: PASS_NAMES.length * 2 }),
                  resolved: device.createBuffer({
                      label: "sternenheer:timestamps",
                      size: PASS_NAMES.length * 16,
                      usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
                  }),
              }
            : null;
    // What the last frame drew, for `inspect`.
    let last: {
        width: number;
        height: number;
        ran: Set<string>;
        pyramid: SpreadGrid | null;
        lines: Lines | null;
        levels: number;
    } | null = null;

    async function read(copies: (encoder: GPUCommandEncoder, buffer: GPUBuffer) => void, size: number) {
        const buffer = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        const encoder = device.createCommandEncoder({ label: "sternenheer:read" });
        copies(encoder, buffer);
        device.queue.submit([encoder.finish()]);
        await buffer.mapAsync(GPUMapMode.READ);
        const bytes = buffer.getMappedRange().slice(0);
        buffer.unmap();
        buffer.destroy();
        return bytes;
    }

    let destroyed = false;
    const alive = () => {
        if (destroyed) throw new Error("sternenheer: the stars pass was destroyed");
    };
    takeStars(initial ?? held);

    return {
        update(patch) {
            alive();
            const { constellations: style, ...rest } = patch;
            if (scene && rest.whiteBalance !== undefined)
                throw new Error("sternenheer: a `whiteBalance` in scene output; the finish is helldunkel's");
            if (rest.points && rest.points.length > MAX_POINTS)
                throw new Error(`sternenheer: ${rest.points.length} points; ${MAX_POINTS} at most`);
            if (rest.points && rest.points.length > 0 && !held.catalog)
                throw new Error("sternenheer: points in a pass without stars; they are drawn as the stars are");
            if (rest.camera && rest.camera.inverseViewProjection.length < 16)
                throw new Error("sternenheer: a camera without its 16 numbers of `inverseViewProjection`");
            if (rest.spreadKnee != null && !(rest.spreadKnee > 0))
                throw new Error(`sternenheer: a spread knee of ${rest.spreadKnee}; above 0, Infinity or null for none`);
            if (rest.spreadWidth !== undefined && !(rest.spreadWidth > 0))
                throw new Error(`sternenheer: a spread width of ${rest.spreadWidth} arcminutes; above 0`);
            if (rest.observerHeightM != null && !(rest.observerHeightM >= 0))
                throw new Error(`sternenheer: an observer height of ${rest.observerHeightM} m; 0 or more, or null`);
            if (rest.skyRotation && rest.skyRotation.length < 9)
                throw new Error(`sternenheer: a sky rotation of ${rest.skyRotation.length} numbers; 9, column major`);
            for (const [name, value] of Object.entries(rest))
                if (value === undefined) delete (rest as Record<string, unknown>)[name];
            Object.assign(params, rest);
            if (style !== undefined) {
                if (style !== false && style.names) constellationMask(style.names);
                params.constellations =
                    style === false ? false : { ...(params.constellations || DEFAULT_LINES), ...style };
            }
            version++;
        },
        get dirty() {
            return !destroyed && linePipelines === null && wantsLines();
        },
        async prepare() {
            alive();
            while (!destroyed && linePipelines === null && wantsLines()) {
                linesCompiling ??= Promise.all(lineDescriptors().map((d) => device.createComputePipelineAsync(d)))
                    .then(([pieces, compose]) => {
                        if (pieces && compose) linePipelines ??= { pieces, compose };
                    })
                    .finally(() => {
                        linesCompiling = null;
                    });
                await linesCompiling;
            }
            return false;
        },
        report: () => {
            alive();
            return lastReport;
        },
        setStars(next) {
            alive();
            takeStars(next ? starSet(next, internals.tiers) : { catalog: null, faint: null, deep: null, depth: null });
        },
        catalog: () => held.catalog,
        setStarSet(set) {
            alive();
            takeStars(set);
        },
        async readStars(first = 0, length = 1) {
            alive();
            const from = Math.max(0, Math.min(first, count));
            const n = Math.max(0, Math.min(length, count - from));
            if (n === 0 || !splats) return [];
            const source = splats;
            const bytes = await read(
                (encoder, buffer) => encoder.copyBufferToBuffer(source, from * SPLAT_SIZE, buffer, 0, n * SPLAT_SIZE),
                n * SPLAT_SIZE,
            );
            const f = new Float32Array(bytes);
            return Array.from({ length: n }, (_, i) => {
                const at = (i * SPLAT_SIZE) / 4;
                const whole = f[at + 8] ?? 0;
                const [kept, top] = [f[at + 9] ?? 0, f[at + 10] ?? 0];
                // The core's light, as compose.comp.wgsl takes it from the star's: its color whitened by the knee.
                const core =
                    LUMINANCE.reduce((sum, y, c) => sum + y * (top + kept * ((f[at + 4 + c] ?? 0) - top)), 0) * kept;
                const drawn = (f[at + 3] ?? 0) > 0 && whole > 0;
                return {
                    drawn,
                    pixel: [f[at] ?? 0, f[at + 1] ?? 0] as [number, number],
                    light: drawn ? whole : 0,
                    core: drawn ? core / whole : 0,
                    spread: drawn ? (f[at + 11] ?? 0) / whole : 0,
                };
            });
        },
        async timings() {
            alive();
            if (!clock || !last) return null;
            const { resolved } = clock;
            const ran = last.ran;
            const bytes = await read(
                (encoder, buffer) => encoder.copyBufferToBuffer(resolved, 0, buffer, 0, resolved.size),
                resolved.size,
            );
            const ns = new BigInt64Array(bytes);
            const milliseconds: Record<string, number> = {};
            for (const [i, name] of PASS_NAMES.entries())
                if (ran.has(name)) milliseconds[name] = Number((ns[i * 2 + 1] ?? 0n) - (ns[i * 2] ?? 0n)) / 1e6;
            return milliseconds;
        },
        async inspect() {
            alive();
            if (!debug) throw new Error("sternenheer: inspect needs a pass made with debug");
            if (!last || !tiles || !splats) throw new Error("sternenheer: no frame drawn to inspect");
            const t = tiles;
            const frame = last;
            const h = frame.pyramid;
            const starBytes = count * SPLAT_SIZE;
            // What each piece takes of the read-back buffer: textures by rows of 256 bytes.
            const rowBytes = (texture: GPUTexture) => Math.ceil((texture.width * 8) / 256) * 256;
            const used = frame.levels;
            const textures = h ? [...h.down.slice(1, used), ...h.up.slice(0, used)] : [];
            const parts = [t.tiles * 4, t.tiles * 4, starBytes, h ? h.sums.size : 0, clock ? clock.resolved.size : 0];
            const offsets = parts.map((_, i) => parts.slice(0, i).reduce((sum, n) => sum + n, 0));
            let size = parts.reduce((sum, n) => sum + n, 0);
            const textureOffsets = textures.map((texture) => {
                const at = size;
                size += rowBytes(texture) * texture.height;
                return at;
            });
            const source = splats;
            const bytes = await read((encoder, buffer) => {
                encoder.copyBufferToBuffer(t.counts, 0, buffer, offsets[0] ?? 0, t.tiles * 4);
                if (frame.lines)
                    encoder.copyBufferToBuffer(frame.lines.counts, 0, buffer, offsets[1] ?? 0, t.tiles * 4);
                encoder.copyBufferToBuffer(source, 0, buffer, offsets[2] ?? 0, starBytes);
                if (h) encoder.copyBufferToBuffer(h.sums, 0, buffer, offsets[3] ?? 0, h.sums.size);
                if (clock) encoder.copyBufferToBuffer(clock.resolved, 0, buffer, offsets[4] ?? 0, clock.resolved.size);
                for (const [i, texture] of textures.entries()) {
                    const layout = { buffer, offset: textureOffsets[i] ?? 0, bytesPerRow: rowBytes(texture) };
                    encoder.copyTextureToBuffer({ texture }, layout, [texture.width, texture.height]);
                }
            }, size);
            const splat = new Float32Array(bytes, offsets[2], starBytes / 4);
            let [drawn, spreading] = [0, 0];
            for (let i = 0; i < count; i++) {
                if ((splat[i * 12 + 3] ?? 0) <= 0) continue;
                drawn++;
                if ((splat[i * 12 + 11] ?? 0) > 0) spreading++;
            }
            // A level's texels as stored, `shSpreadStore`, back in display white.
            const rgba = (texture: GPUTexture, at: number, level: number) => {
                const halves = new Uint16Array(bytes, at, (rowBytes(texture) * texture.height) / 2);
                const out = new Float32Array(texture.width * texture.height * 4);
                const unstore = 1 / (SPREAD_STORE * 4 ** level);
                for (let y = 0; y < texture.height; y++)
                    for (let x = 0; x < texture.width * 4; x++)
                        out[y * texture.width * 4 + x] =
                            fromHalf(halves[(y * rowBytes(texture)) / 2 + x] ?? 0) * (x % 4 === 3 ? 1 : unstore);
                return out;
            };
            let spread: StarsInspection["spread"] = null;
            if (h) {
                const finest = new Float32Array(bytes, offsets[3], h.sums.size / 4);
                const first = h.up[0] as GPUTexture;
                const own = new Float32Array(first.width * first.height * 4);
                for (let i = 0; i < first.width * first.height; i++) {
                    own.set(finest.subarray(i * 3, i * 3 + 3), i * 4);
                    own[i * 4 + 3] = 1;
                }
                const downs = used - 1;
                spread = {
                    margin: SPREAD_MARGIN,
                    scale: SPREAD_SCALE,
                    weights: Array.from(spreadWeights(spreadPixels(params, frame.height), used)),
                    levels: h.up.slice(0, used).map((texture, level) => ({
                        width: texture.width,
                        height: texture.height,
                        own:
                            level === 0
                                ? own
                                : rgba(h.down[level] as GPUTexture, textureOffsets[level - 1] ?? 0, level),
                        sum: rgba(texture, textureOffsets[downs + level] ?? 0, level),
                    })),
                };
            }
            let milliseconds: Record<string, number> | null = null;
            if (clock) {
                const ns = new BigInt64Array(bytes, offsets[4], PASS_NAMES.length * 2);
                milliseconds = {};
                for (const [i, name] of PASS_NAMES.entries())
                    if (frame.ran.has(name))
                        milliseconds[name] = Number((ns[i * 2 + 1] ?? 0n) - (ns[i * 2] ?? 0n)) / 1e6;
            }
            return {
                width: frame.width,
                height: frame.height,
                tiles: {
                    size: tileSize,
                    columns: Math.ceil(frame.width / tileSize),
                    rows: Math.ceil(frame.height / tileSize),
                    capacity,
                    stars: new Uint32Array(bytes.slice(offsets[0] ?? 0, (offsets[0] ?? 0) + t.tiles * 4)),
                    lines: new Uint32Array(bytes.slice(offsets[1] ?? 0, (offsets[1] ?? 0) + t.tiles * 4)),
                    lineCapacity: LINE_CAPACITY,
                },
                stars: { count: held.catalog ? count : 0, drawn, spreading },
                spread,
                milliseconds,
            };
        },
        encode(encoder, target, encodeOptions = {}) {
            alive();
            const { view: targetView, width, height } = texture(target);
            const background = encodeOptions.background ? texture(encodeOptions.background) : null;
            if (background && (background.width !== width || background.height !== height))
                throw new Error(
                    `sternenheer: a background of ${background.width} by ${background.height}; the target's ${width} by ${height}`,
                );
            if (deep && width * height * 12 > device.limits.maxStorageBufferBindingSize)
                throw new Error(
                    `sternenheer: a target of ${width} by ${height} with tier 2 and deeper needs a maxStorageBufferBindingSize of ${width * height * 12}, the device has ${device.limits.maxStorageBufferBindingSize}; see sternenheerRequirements`,
                );
            const frame = prepare(width, height, background !== null);
            const { slot } = frame;
            const t = tilesFor(width, height);
            const ran = new Set<string>();
            // The caller's timestamps: the beginning on the first pass recorded, the end on the last, compose.
            const stamps = encodeOptions.timestampWrites;
            let first = true;
            const begin = (name: (typeof PASS_NAMES)[number] | "milkyWayCells") => {
                const at = PASS_NAMES.indexOf(name as (typeof PASS_NAMES)[number]) * 2;
                if (at >= 0) ran.add(name);
                const lastPass = name === "compose";
                const writes: GPUComputePassTimestampWrites | undefined = stamps
                    ? first || lastPass
                        ? {
                              querySet: stamps.querySet,
                              ...(first && stamps.beginningOfPassWriteIndex !== undefined
                                  ? { beginningOfPassWriteIndex: stamps.beginningOfPassWriteIndex }
                                  : {}),
                              ...(lastPass && stamps.endOfPassWriteIndex !== undefined
                                  ? { endOfPassWriteIndex: stamps.endOfPassWriteIndex }
                                  : {}),
                          }
                        : undefined
                    : clock && at >= 0
                      ? { querySet: clock.queries, beginningOfPassWriteIndex: at, endOfPassWriteIndex: at + 1 }
                      : undefined;
                first = false;
                const stamped =
                    writes &&
                    (writes.beginningOfPassWriteIndex !== undefined || writes.endOfPassWriteIndex !== undefined);
                return encoder.beginComputePass({
                    label: `sternenheer:${name}`,
                    ...(stamped ? { timestampWrites: writes } : {}),
                });
            };
            const uniform = paramsOf(slot);
            const camera = { binding: 19, resource: cameraOf(slot) };
            const air = { binding: 15, resource: viewOf(params.air?.texture ?? noAir) };
            const stars = catalogBuffer as GPUBuffer;
            const faint = faintBuffer as GPUBuffer;
            const splatBuffer = splats as GPUBuffer;
            const lineParams = { buffer: ring, offset: slot * SLOT.size + SLOT.lines, size: LINE_PARAMS_SIZE };
            const l = frame.drawsLines && matched ? linesFor(width, height, matched) : null;
            if (!l) freeLines();
            if (l && linePipelines) {
                encoder.clearBuffer(l.counts);
                const bind = bindGroup(linePipelines.pieces, [
                    { binding: 0, resource: uniform },
                    { binding: 1, resource: { buffer: stars } },
                    { binding: 2, resource: { buffer: l.data } },
                    { binding: 3, resource: { buffer: l.pieces } },
                    { binding: 4, resource: { buffer: l.counts } },
                    { binding: 5, resource: { buffer: l.entries } },
                    { binding: 6, resource: { buffer: faint } },
                    air,
                    { binding: 17, resource: lineParams },
                    camera,
                ]);
                const pass = begin("lines");
                pass.setPipeline(linePipelines.pieces);
                pass.setBindGroup(0, bind);
                pass.dispatchWorkgroups(Math.ceil((l.count * LINE_PIECES) / 64));
                pass.end();
            }
            encoder.clearBuffer(t.counts);
            encoder.clearBuffer(t.placed);
            // The spread light only where a frame draws it: none, and nothing of its is made or run.
            const h = frame.spreads ? spreadFor(width, height) : null;
            if (!h) freeSpread();
            if (h) encoder.clearBuffer(h.sums);
            const spreadSums = h ? h.sums : noSums;
            if (held.catalog) {
                const buffers: Record<number, GPUBindingResource> = {
                    0: uniform,
                    1: { buffer: stars },
                    2: { buffer: splatBuffer },
                    3: { buffer: t.counts },
                    4: { buffer: t.entries },
                    5: { buffer: spreadSums },
                    6: { buffer: faint },
                    7: { buffer: faintColors },
                    12: { buffer: t.placed },
                    15: air.resource,
                    19: camera.resource,
                    20: { buffer: ring, offset: slot * SLOT.size + SLOT.points, size: MAX_POINTS * POINT_SIZE },
                };
                const entries = (...bindings: number[]) =>
                    bindings.map((binding) => ({ binding, resource: buffers[binding] as GPUBindingResource }));
                const threads = Math.max(held.catalog.count, 0) + faintCount + frame.pointCount;
                // The tile of each star counted first, so a full one is known before any star is placed into it.
                const steps: [GPUComputePipeline, GPUBindGroupEntry[], number][] = [
                    [binPipeline, entries(0, 1, 2, 3, 5, 6, 7, 15, 19, 20), threads],
                    [preparePipeline, entries(0, 3, 4, 19), t.tiles],
                    [placePipeline, entries(0, 2, 3, 4, 12, 19), threads],
                ];
                const pass = begin("bin");
                for (const [pipeline, bound, n] of steps) {
                    pass.setPipeline(pipeline);
                    pass.setBindGroup(0, bindGroup(pipeline, bound));
                    pass.dispatchWorkgroups(Math.ceil(n / 64));
                }
                pass.end();
            }
            if (deep && frame.deepCount > 0) {
                // The compose pass empties the sums as it reads them: nothing to clear.
                const deepSums = sumsFor(width, height);
                const bind = bindGroup(deepPipeline, [
                    { binding: 0, resource: uniform },
                    { binding: 5, resource: { buffer: spreadSums } },
                    { binding: 7, resource: { buffer: faintColors } },
                    { binding: 8, resource: { buffer: ring, offset: slot * SLOT.size + SLOT.deep, size: 16 } },
                    { binding: 9, resource: { buffer: deep.stars } },
                    {
                        binding: 10,
                        resource: {
                            buffer: deep.blocks,
                            offset: frame.deepFirst * 4,
                            size: Math.ceil(frame.deepCount / 64) * 256,
                        },
                    },
                    { binding: 11, resource: { buffer: deepSums } },
                    air,
                    camera,
                ]);
                const pass = begin("deep");
                pass.setPipeline(deepPipeline);
                pass.setBindGroup(0, bind);
                pass.dispatchWorkgroups(frame.deepCount);
                pass.end();
            }
            if (h) {
                const pass = begin("spread");
                encodeSpread(pass, h, frame.levels, slot);
                pass.end();
            }
            // The Milky Way's factors for the frame's limit: made again where the frame is another, and with a shared
            // camera every time, as its exposure may have moved on the GPU.
            const factors = cellPass && table && milkyWay ? cellPass.factors : one;
            if (cellPass && table && milkyWay && (sharedCamera || cellPass.madeFor !== frame.key)) {
                cellPass.madeFor = frame.key;
                const pass = begin("milkyWayCells");
                pass.setPipeline(cellPass.pipeline);
                pass.setBindGroup(
                    0,
                    bindGroup(cellPass.pipeline, [
                        { binding: 0, resource: { buffer: cellPass.params } },
                        { binding: 1, resource: { buffer: cellPass.table } },
                        { binding: 2, resource: viewOf(cellPass.factors) },
                        { binding: 3, resource: uniform },
                        { binding: 4, resource: cameraOf(slot) },
                    ]),
                );
                pass.dispatchWorkgroups(Math.ceil((CELLS + 2) / 8), Math.ceil((CELLS + 2) / 8));
                pass.end();
            }
            // The compose pass reads no catalog, so its layout, derived from the shader, has no binding for it.
            const compose = l && linePipelines ? linePipelines.compose : composePipeline;
            const lineEntries = l
                ? [
                      { binding: 9, resource: { buffer: l.pieces } },
                      { binding: 10, resource: { buffer: l.counts } },
                      { binding: 11, resource: { buffer: l.entries } },
                      { binding: 17, resource: lineParams },
                  ]
                : [];
            const bind = bindGroup(compose, [
                { binding: 0, resource: uniform },
                { binding: 2, resource: { buffer: splatBuffer } },
                { binding: 3, resource: { buffer: t.counts } },
                { binding: 4, resource: { buffer: t.entries } },
                { binding: 5, resource: viewOf(milkyWay?.texture ?? blank) },
                { binding: 6, resource: sampler },
                { binding: 7, resource: background?.view ?? viewOf(noBackground) },
                { binding: 8, resource: viewOf(h ? (h.up[0] as GPUTexture) : noBackground) },
                ...lineEntries,
                { binding: 14, resource: { buffer: frame.deepCount > 0 && sums ? sums.buffer : noSums } },
                air,
                { binding: 16, resource: viewOf(blueNoise) },
                { binding: 18, resource: viewOf(factors) },
                camera,
            ]);
            const out = bindGroup(compose, [{ binding: 0, resource: targetView }], 1);
            const pass = begin("compose");
            pass.setPipeline(compose);
            pass.setBindGroup(0, bind);
            pass.setBindGroup(1, out);
            pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
            pass.end();
            if (clock && !stamps) encoder.resolveQuerySet(clock.queries, 0, PASS_NAMES.length * 2, clock.resolved, 0);
            if (debug) last = { width, height, ran, pyramid: h, lines: l, levels: frame.levels };
        },
        get memoryBytes() {
            if (destroyed) return 0;
            const { buffers, textures } = owned();
            const texel: Record<string, number> = { rgba8unorm: 4, rgba16float: 8, rgba32float: 16 };
            return (
                buffers.reduce((sum, b) => sum + b.size, 0) +
                textures.reduce((sum, t) => sum + t.width * t.height * (texel[t.format] ?? 0), 0)
            );
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            const { buffers, textures } = owned();
            for (const resource of [...buffers, ...textures]) resource.destroy();
            lines = null;
            pyramid = null;
            groups.clear();
            clock?.queries.destroy();
        },
    };
}
