import { type AirTable, liftedDirection as liftedThrough, unbentDirection } from "@himmelszelt/dunstkreis";
import {
    blueNoiseTexture,
    type DisplayFormat,
    type DisplayOptions,
    type NightVisionOption,
    NO_WHITE_BALANCE,
    nightVisionParams,
    TONE_CURVE_IDS,
    type WhiteBalance,
} from "@himmelszelt/helldunkel";
import { CAMERA_SIZE, type Camera, cameraData, cameraRay, projectDirection } from "../../../reisszeug/hz.js";
import { MOON_COLOR, type MoonMaps } from "./maps.js";
import {
    EARTH_RADIUS_KM,
    earthshineIlluminance,
    MOON_GEOMETRIC_ALBEDO,
    MOON_RADIUS_KM,
    moonOrientation,
    REFRACTION_SAMPLES,
    type RefractionTable,
    type Rgb,
    sunlight,
    tableBend,
    type Vec3,
    viewFrame,
} from "./orientation.js";
import { MOON_QUALITY, type MoonQuality, type QualityLevel } from "./quality.js";
import { planShadows, type ShadowWindow, shadowsHold } from "./shadows.js";
import { defaultUmbra, shadowGeometry, UMBRA_LIGHT, UMBRA_SAMPLES } from "./umbra.js";
import * as wgsl from "./wgsl/internal.js";

/** A texture to write or read, or a view of one with its size: a cube map's face, a layer, a mip level. */
export type MoonTexture = GPUTexture | { view: GPUTextureView; width: number; height: number };

/** A Moon pass' settings, fixed when it is made. Each has a default: `createMoonPass(device, { maps })` draws the Moon
 *  finished for a canvas. */
export interface MoonPassOptions extends Partial<MoonQuality> {
    /**
     * What the pass writes. "display", the default: a finished image, white balanced, tone mapped, sRGB encoded and
     * dithered by the `display` group, with alpha 1, for a canvas; nothing composes over it. "scene": the frame's
     * layer, the Moon's light in cd/m² times the camera's exposure, linear and premultiplied, and in alpha what the
     * disc leaves of what lies behind it, 1 minus its coverage of the pixel: for a renderer that composes the frame
     * and finishes it once, by helldunkel's display pass. A value above 65504, the largest half float, is scaled down
     * to it, color kept.
     */
    output?: "display" | "scene";
    /**
     * Format of the target, which needs `STORAGE_BINDING` usage. Display output: "rgba8unorm", the default;
     * "bgra8unorm" on a device with the "bgra8unorm-storage" feature; "rgba16float" for an HDR canvas with a
     * `headroom`. Scene output: "rgba16float", the default, or "rgba32float" for a frame kept in cd/m², its camera's
     * exposure at 1, an `ev100` of -log2(1.2).
     */
    format?: DisplayFormat | "rgba32float";
    /**
     * How display output is shown, helldunkel's display options: the tone curve, "neutral" by default; the display's
     * `headroom`, 1, above it only into "rgba16float"; `dither` against banding, on by default for an 8-bit target;
     * the `whiteBalance`, which `update` may change per frame; and `nightVision`, the Moon and what lies around it as
     * the eye sees them at night rather than a camera, off by default, `true` for helldunkel's default model: judged by
     * the light as it is, before `exposureCompensation` dims the disc, so the sunlit disc keeps its colors. Scene
     * output takes none.
     */
    display?: DisplayOptions;
    /** The blue noise to dither by, helldunkel's `blueNoiseTexture(device)` by default: one for a frame's passes. */
    blueNoise?: GPUTexture;
    /**
     * The frame's camera on the GPU, 128 bytes of `HzCamera` with `UNIFORM` usage, shared by a frame's passes: the pass
     * reads rays, size and exposure from it and never writes it. `update` still takes the same `Camera`, by which the
     * CPU finds the disc's box and plans the shadow map. Without one the pass keeps a camera of its own.
     */
    camera?: GPUBuffer;
    /** The Moon's maps, from `loadMoonMaps` or `createMoonMaps`; without, a disc of even albedo in the Moon's color. */
    maps?: MoonMaps | null;
    /** The quality level, `MOON_QUALITY`: "medium" by default. Each of its numbers is an option too, which overrides
     *  the level's: `samples`, `terminatorSamples`, `shadows`, `displacement`, `softShadows`,
     *  `shadowMapTexels`. */
    quality?: QualityLevel;
}

/** How the maps are filtered, for the site's comparison: "nearest" and "bilinear" read the full size alone,
 *  "trilinear" between its levels; "anisotropic", the pass' own, up to sixteen taps along the footprint, and by a cubic
 *  B-spline where the footprint's shorter axis magnifies the maps. */
export type MapFilter = "nearest" | "bilinear" | "trilinear" | "anisotropic";

/** What `createMoonPassWith` takes that no public entry does: for the tests and the site's figures. */
export interface MoonInternals {
    /** The reflectance law, as WGSL that defines `fn ngReflectance(mu0: f32, mu: f32, cosG: f32) -> f32`: luminance
     *  over the illuminance arriving along the light, for normal albedo 1. By default `wgsl.reflectance`. */
    reflectance?: string;
    filter?: MapFilter;
    /** A target format the public options do not take: an 8-bit one in scene output, for a figure that measures. */
    format?: GPUTextureFormat;
    /** The `background` and `behind` hold cd/m², not light times the camera's exposure: for a frame whose passes
     *  before the Moon ran at an exposure of 1 and whose Moon pass exposes. */
    unexposedInputs?: boolean;
    /** Night vision in scene output, on the composed light with the disc's gain after it: what helldunkel's display
     *  pass does once it knows a frame's sources. */
    nightVision?: NightVisionOption;
}

/**
 * Earth's shadow, for a lunar eclipse: its geometry, yours to hand over, with the radii `eclipse.lunar` of
 * `@himmelszelt/sternzeit` gives. The pass draws the shadow's edges where the radii put them: the Sun's last light
 * ends `umbraKm` from the axis and is whole from `penumbraKm` on.
 */
export interface EarthShadow {
    /** The shadow's axis, away from the Sun, unit, ENU: the Sun's direction negated. */
    axis: Vec3;
    /** The Moon's center from Earth's center, in km, in the ENU axes: the geocentric direction times the distance. The
     *  topocentric one is up to a degree off, more than the umbra is wide. */
    moonCenterKm: Vec3;
    /** The umbra's and the penumbra's radii at the Moon's distance, in km, as given: enlarged for Earth's air after
     *  Danjon where `eclipse.lunar` gives them. The pass takes Earth's size, its air included, and the Sun's from the
     *  two. */
    umbraKm: number;
    penumbraKm: number;
    /** How bright the umbra's refracted light is, over its table's: more after a clear stratosphere, less after a
     *  volcano. 0.25 by default, for the clouds and dust a table of clear air leaves out; 1 draws the table as it is. */
    umbraLight?: number;
    /** The sunlight Earth's air bends into its shadow, from `refractedSunlight` for these radii, its layout the
     *  package's own; by default the same over dunstkreis' default air at the Moon's mean distance. */
    refracted?: Float32Array;
}

/** Everything that can change per frame. Every field has a default, so `update` takes any part of it. Directions ENU
 *  (x east, y north, z up), unit length. Each acts in the pass alone ("pass only"); a part of the Moon fused into
 *  another shader, when it comes, will say which it honors. */
export interface MoonParams {
    /**
     * The frame's camera, as every himmelszelt pass takes it (`Camera`): the matrix that turns pixels back into rays,
     * the target's size, the bend towards a fisheye, the eye's height, and the exposure's `ev100`. By default a camera
     * looking north with a 90° field of view at EV100 14, where a sunlit Moon belongs (`moonEV100`), at the target's
     * own size.
     */
    camera: Camera;
    /** Towards the Moon's center, the true direction, topocentric: the pass lifts it by the `air` or the `refraction`
     *  it is given. North on the horizon by default, in the default camera's view. */
    direction: Vec3;
    /** The Moon's apparent angular diameter, in degrees: `moon.topocentricAngularDiameter`. 0.518 by default. */
    angularDiameter: number;
    /** From the Moon's center towards the Sun: `moon.sunDirection`, the light direction for shading the disc. East by
     *  default, a half Moon. */
    sunDirectionFromMoon: Vec3;
    /** The Sun's illuminance at the Moon per channel of linear sRGB, in lux: `sunlight()` by default, 128,000 lux a
     *  little warmer than D65, as dunstkreis lights its sky. [0, 0, 0] draws a dark disc that still hides what lies
     *  behind it. */
    sunIlluminance: Rgb;
    /** Earth's illuminance at the Moon per channel, in lux, on the half turned to Earth. "auto", the default:
     *  `earthshineIlluminance` of the Moon's phase from `sunDirectionFromMoon` and Earth's direction, of its distance and of
     *  `sunIlluminance`. [0, 0, 0] for none. */
    earthshine: Rgb | "auto";
    /** The rotation from ENU into the Moon's own frame, nine numbers column major, from `moonOrientation`: which part
     *  of its face shows, and how it is turned. By default the Moon's 0° meridian faces a viewer looking north, its
     *  north up. */
    orientation: Float32Array;
    /** Stops the disc's own light is stored brighter by, what lies around it left alone; 0 by default, one exposure
     *  for both as a camera has. Negative for the eye, which adapts to the Moon it looks at: helldunkel's
     *  `localAdaptation` of the frame's EV100 and `moonEV100`. In scene output the disc is stored with it. */
    exposureCompensation: number;
    /** The white balance of display output, helldunkel's `whiteBalance(white)`, free per frame unlike the rest of the
     *  `display` group, whose own it is by default: `whiteBalance(MOON_WHITE)` shows the Moon neutral where it stands
     *  high, as photographs and the eye do. Scene output takes none. */
    whiteBalance: WhiteBalance;
    /** The air: `@himmelszelt/dunstkreis`' air table for the observer's height, on the GPU as `createAirTexture` makes
     *  it and the same table on the CPU, `airTable`. Each ray is turned down by the air's bend before it meets the Moon,
     *  which lifts and squeezes the disc near the horizon, and dimmed and reddened by what the air lets through; below
     *  the table's horizon the ground hides the Moon. Null by default, no air: the Moon shows where it truly stands,
     *  wherever that is. */
    air: { texture: GPUTexture; table: AirTable } | null;
    /** The air without dunstkreis: a `refractionTable` for the Moon where it stands, by any refraction formula. It
     *  does what `air` does, from 32 entries over the disc. Null by default; not together with `air`. */
    refraction: RefractionTable | null;
    /** Draw the color map, true by default where there is one, the relief from the heights, and the shadows the relief
     *  casts, soft by the Sun's disc and harder towards what casts them. */
    albedoMap: boolean;
    relief: boolean;
    shadows: boolean;
    /** A roughness map, from `loadMoonRoughness`, the caller's: with the relief, the slopes it does not resolve where a
     *  pixel is finer than its texels, octaves of noise as steep as Rosenburg et al. 2011's LOLA statistics say the
     *  ground is at each scale. Null by default, none. */
    roughnessMap: GPUTexture | null;
    /** Earth's shadow on the Moon, null for none. The pass draws it only while the Moon touches the penumbra, and
     *  leaves it out of the pipeline otherwise. */
    eclipse: EarthShadow | null;
    /** The Sun's angular diameter in degrees, as the Moon sees it: how soft the relief's shadows are. 0.533 by
     *  default. */
    sunAngularDiameter: number;
    /** The Moon's distance from the observer, in km, `moon.topocentricDistance` or about it: where Earth's center lies
     *  from the Moon, which earthshine comes from. 384,400 by default. */
    distanceKm: number;
    /** From the Moon's center towards Earth's, unit, ENU, for a viewer who is not on Earth: earthshine lights the half
     *  of the Moon turned to it. Null by default, Earth taken from `direction`, `distanceKm` and the camera's height. */
    earthDirection: Vec3 | null;
}

/** What `update` of a pass made by `createMoonPassWith` takes besides. */
export interface MoonInternalParams {
    /** How the color map is read: tinted to the Moon's own color, the default; as published, the map's own, nearly
     *  neutral color; or as gray, its luminance alone, the way most renderers use it. */
    mapColor: "tinted" | "untinted" | "gray";
}

/** What one `encode` takes besides its target. Reserved, to come: `depth`, an engine's depth texture. */
export interface MoonEncodeOptions {
    /** The sky's layer, the frame's backmost: light times the camera's exposure as scene output holds it, the target's
     *  size, a float texture with `TEXTURE_BINDING` usage. Its light is the air's, in front of the Moon, so the pass
     *  adds it whole, and its alpha, 0 where the ground hides the sky, hides the Moon too. */
    background?: MoonTexture;
    /** What lies behind the Moon, the stars' layer, as `background` holds its light: shown by what the disc leaves, 1
     *  minus its coverage of each pixel. */
    behind?: MoonTexture;
    /** Timestamps of the pass. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/**
 * A Moon pass: a compute pass that writes the Moon's disc along every pixel's ray into a target the caller owns, and
 * up to two more that run only when needed, the relief's shadow map and the roughness' noise. It composes as a frame
 * orders its layers, `over(background, over(moon, behind))`, each input left out an empty layer. It creates no device,
 * canvas or context of its own, and owns only what it makes: the maps, the air table, the roughness map and the blue
 * noise stay the caller's.
 */
export interface MoonPass {
    /**
     * Takes the frame's parameters, any part of them, any number of times, and holds them for every `encode` until the
     * next; `null` clears an optional input. It only stores them: the relief's shadow map, remade where the view or the
     * Sun moved past what it holds, and the roughness' noise, made once, come in `prepare` or the next `encode`.
     * Throws on a value that cannot take effect.
     */
    update(params: Partial<MoonParams>): void;
    /** True while the next `encode` would first remake the shadow map or make the noise, or a pipeline fitted to the
     *  frame's flags is still compiling. The size is the camera's, or else the last target's. */
    readonly dirty: boolean;
    /** Does ahead what the next `encode` would: compiles without blocking, the pipeline fitted to the frame's flags
     *  too, and submits the shadow map and noise itself. Resolves to true when it made either anew. */
    prepare(): Promise<boolean>;
    /**
     * Records the Moon into `target`, of the pass' format with `STORAGE_BINDING` usage and the camera's size. In scene
     * output without `background` and `behind` it writes the disc's `box` alone and leaves the rest of the target as it
     * is, to be read as the empty layer, (0, 0, 0, 1); otherwise every pixel. Several calls before one submit each
     * keep their own parameters, up to 64 different ones: the pass writes no buffer it has bound before.
     */
    encode(encoder: GPUCommandEncoder, target: MoonTexture, options?: MoonEncodeOptions): void;
    /** The pixels of the target the disc may reach, [x, y, width, height]: for the parameters as `update` left them
     *  where the camera has its size, else as the last `encode` found them. Null where the Moon is out of view. */
    readonly box: readonly [x: number, y: number, width: number, height: number] | null;
    /** The GPU bytes the pass owns now: its uniforms' ring of 160 KiB, the shadow map while the relief casts shadows,
     *  up to 16 MiB by the default budget, and the roughness' noise, 1 MiB, once made. Not the maps, layers, air or
     *  blue noise, which are the caller's. 0 after `destroy`. */
    readonly memoryBytes: number;
    /** Frees what the pass made; idempotent. Every other call but `memoryBytes` throws after it. */
    destroy(): void;
}

/** A pass made by `createMoonPassWith`. */
export interface MoonPassWith extends MoonPass {
    update(params: Partial<MoonParams & MoonInternalParams>): void;
}

const DEG = Math.PI / 180;
const LUMINANCE = [0.2126, 0.7152, 0.0722];

// The shadow map up to this many texels across a texel of the relief where the view magnifies it: a shadow's edge falls
// between the relief's texels, where the march from each of the map's texels starts, and would show their stairs.
const SHADOW_SUBTEXELS = 4;

/** The roughness' noise, `noise.comp.wgsl`'s: 64 texels across each way, 4 to a cell, 1 MiB. */
const NOISE_SIZE = 64;
const NOISE_FORMAT: GPUTextureFormat = "rgba8snorm";
/** The shadow map's format: the share of the Sun's disc a texel sees, in red, filtered when read. */
const SHADOW_FORMAT: GPUTextureFormat = "rgba8unorm";
/** Byte size of NgParams in params.wgsl: 23 rows of 16 bytes. */
export const PARAMS_SIZE = 368;
/** Byte size of NgTables in params.wgsl: the bends four to a row, the air's transmittances and the umbra's table. */
export const TABLES_SIZE = (REFRACTION_SAMPLES / 4 + REFRACTION_SAMPLES + UMBRA_SAMPLES) * 16;
/** How many different frames may be encoded before a submit, and where a frame's uniforms lie in its slot, each at an
 *  offset a uniform binding may start at. */
const SLOTS = 64;
const SLOT = { camera: 0, params: 256, tables: 768, size: 2560 };
/** The flags of NgParams, as params.wgsl names them NG_FLAG_*. */
const FLAG = {
    color: 1,
    relief: 2,
    shadows: 4,
    displace: 8,
    earthshine: 16,
    refraction: 32,
    eclipse: 64,
    roughness: 128,
    air: 256,
    background: 512,
    behind: 1024,
    box: 2048,
} as const;

/** The default camera: north, a 90° field of view, EV100 14; a size of 0, the target's own. */
const DEFAULT_CAMERA: Camera = {
    inverseViewProjection: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0],
    size: [0, 0],
};

const defaults = (whiteBalance: WhiteBalance): MoonParams & MoonInternalParams => ({
    camera: DEFAULT_CAMERA,
    direction: [0, 1, 0],
    angularDiameter: 0.518,
    sunDirectionFromMoon: [1, 0, 0],
    sunIlluminance: sunlight(),
    earthshine: "auto",
    orientation: moonOrientation({
        direction: [0, 1, 0],
        libration: { longitude: 0, latitude: 0 },
        positionAngleOfAxis: 0,
        parallacticAngle: 0,
    }),
    exposureCompensation: 0,
    whiteBalance,
    air: null,
    refraction: null,
    albedoMap: true,
    relief: true,
    shadows: true,
    roughnessMap: null,
    mapColor: "tinted",
    eclipse: null,
    sunAngularDiameter: 0.533,
    distanceKm: 384_400,
    earthDirection: null,
});

/** What the pass decides per frame from the view: the shadow map's window, if one is bound, whether to displace, and
 *  whether the roughness' map and noise are bound. */
export interface MoonDetail {
    shadows: ShadowWindow | null;
    displace: boolean;
    roughness: boolean;
}

/** What a frame's slot holds besides its parameters: the pixels the disc may reach, where the dispatch starts, and
 *  what the encode reads. */
export interface MoonSlot {
    box: readonly [number, number, number, number];
    origin: readonly [number, number];
    background: boolean;
    behind: boolean;
    boxOnly: boolean;
}

/** Whether the Moon touches Earth's penumbra, with a little room: the eclipse is drawn only then. */
function inPenumbra({ axis, moonCenterKm, penumbraKm }: EarthShadow) {
    const along = moonCenterKm[0] * axis[0] + moonCenterKm[1] * axis[1] + moonCenterKm[2] * axis[2];
    const across = Math.hypot(...moonCenterKm.map((c, i) => c - along * (axis[i] ?? 0)));
    return along > 0 && across < 1.02 * (penumbraKm + MOON_RADIUS_KM);
}

/** The eye's height above the ground in km, as `cameraData` holds it: within 1 m and 408 km. */
function eyeHeightKm(camera: Camera) {
    const z = (camera.originKm?.[2] ?? 0.001) + ((camera.position?.[2] ?? 0) * (camera.metersPerUnit ?? 1)) / 1000;
    return Math.min(Math.max(z, 0.001), 408);
}

/** Earth's center from the Moon's, in km: given, or the observer on Earth, the camera's height above its surface. */
function earthFrom(params: MoonParams): Vec3 {
    const [dx, dy, dz] = params.direction;
    const d = params.distanceKm;
    if (params.earthDirection) return params.earthDirection.map((c) => c * d) as unknown as Vec3;
    return [-dx * d, -dy * d, -dz * d - EARTH_RADIUS_KM - (eyeHeightKm(params.camera) - 0.001)];
}

/** Earth's light at the Moon, in lux per channel: as given, or from the Moon's phase as Earth lights it. */
function earthshineOf(params: MoonParams): Rgb {
    if (params.earthshine !== "auto") return params.earthshine;
    const earth = earthFrom(params);
    const distanceKm = Math.hypot(...earth);
    const [sx, sy, sz] = params.sunDirectionFromMoon;
    const cosine = (sx * earth[0] + sy * earth[1] + sz * earth[2]) / distanceKm;
    const phaseAngle = Math.acos(Math.min(Math.max(cosine, -1), 1)) / DEG;
    return earthshineIlluminance(phaseAngle, distanceKm, params.sunIlluminance);
}

/** Packs `params` as NgParams into `target`, 92 floats: without `detail`, no shadows, no displacement and no roughness,
 *  which need the pass' shadow map, its view of the disc and its noise. */
export function paramsData(
    params: MoonParams & Partial<MoonInternalParams>,
    maps: MoonMaps | null,
    detail: MoonDetail | null,
    slot: MoonSlot,
    target: ArrayBuffer = new ArrayBuffer(PARAMS_SIZE),
    offset = 0,
): ArrayBuffer {
    const f = new Float32Array(target, offset, PARAMS_SIZE / 4);
    const u = new Uint32Array(target, offset, PARAMS_SIZE / 4);
    f.fill(0);
    const { refraction, eclipse, air } = params;
    const mapColor = params.mapColor ?? "tinted";

    // The Moon and its light.
    for (let col = 0; col < 3; col++) f.set(params.orientation.subarray(col * 3, col * 3 + 3), col * 4);
    f.set(params.direction, 12);
    f[15] = (params.angularDiameter / 2) * DEG;
    f.set(params.sunDirectionFromMoon, 16);
    f[19] = (params.sunAngularDiameter / 2) * DEG;
    f.set(params.sunIlluminance, 20);
    f[23] = MOON_RADIUS_KM;
    const earth = earthFrom(params);
    const earthLength = Math.hypot(...earth);
    f.set(
        earth.map((c) => c / earthLength),
        24,
    );
    f[27] = 2 ** params.exposureCompensation;
    const earthshine = earthshineOf(params);
    f.set(earthshine, 28);
    f[31] = MOON_GEOMETRIC_ALBEDO;

    // The color map made normal albedo: scaled, and tinted to the Moon's color, as published, or gray. Without the map
    // the uniform albedo takes the Moon's color itself, its luminance kept, so a white balance on the Moon leaves it gray.
    const mapped = params.albedoMap && maps;
    const scale = mapped ? maps.albedoScale : 1;
    const plain = MOON_COLOR.map((c) => c / (0.2126 * MOON_COLOR[0] + 0.7152 * MOON_COLOR[1] + 0.0722 * MOON_COLOR[2]));
    const tint = mapColor === "tinted" ? (mapped ? maps.albedoTint : plain) : [1, 1, 1];
    for (let col = 0; col < 3; col++) {
        for (let row = 0; row < 3; row++) {
            const gray = (LUMINANCE[col] ?? 0) * scale;
            f[32 + col * 4 + row] = mapColor === "gray" ? gray : row === col ? scale * (tint[row] ?? 1) : 0;
        }
    }

    // What the frame draws.
    const relief = params.relief && maps?.relief;
    const shadowed = eclipse && inPenumbra(eclipse);
    u[44] =
        (params.albedoMap && maps ? FLAG.color : 0) |
        (relief ? FLAG.relief : 0) |
        (relief && params.shadows && detail?.shadows ? FLAG.shadows : 0) |
        (relief && detail?.displace ? FLAG.displace : 0) |
        (earthshine.some((c) => c > 0) ? FLAG.earthshine : 0) |
        (refraction ? FLAG.refraction : 0) |
        (shadowed ? FLAG.eclipse : 0) |
        (relief && detail?.roughness ? FLAG.roughness : 0) |
        (air ? FLAG.air : 0) |
        (slot.background ? FLAG.background : 0) |
        (slot.behind ? FLAG.behind : 0) |
        (slot.boxOnly ? FLAG.box : 0);
    f[45] = refraction ? Math.sin(refraction.horizon * DEG) : -1;
    f[46] = (refraction?.from ?? 0) * DEG;
    f[47] = (refraction?.step ?? 1) * DEG;

    // The shadow map's window.
    const window = detail?.shadows;
    if (window) {
        f.set([...window.sun, window.texel, ...window.east, window.longitude], 48);
        f.set([window.theta, window.width, window.height, (window.sunDiameter / 2) * DEG], 56);
    }

    // Earth's shadow, as its radii give Earth and the Sun.
    f.set(eclipse?.axis ?? [0, 0, -1], 60);
    f[63] = eclipse?.umbraLight ?? UMBRA_LIGHT;
    f.set(eclipse?.moonCenterKm ?? [0, 0, 384_400], 64);
    f[67] = eclipse?.penumbraKm ?? 0;
    if (eclipse) {
        const [ax, ay, az] = eclipse.axis;
        const [mx, my, mz] = eclipse.moonCenterKm;
        const shadow = shadowGeometry(eclipse.umbraKm, eclipse.penumbraKm, Math.max(ax * mx + ay * my + az * mz, 1));
        f.set([shadow.earthRadiusKm, shadow.sunAngularRadius], 68);
    } else f.set([EARTH_RADIUS_KM, (params.sunAngularDiameter / 2) * DEG], 68);

    // The white balance, a column to a row, and where the pass writes.
    for (let col = 0; col < 3; col++) f.set(params.whiteBalance.slice(col * 3, col * 3 + 3), 72 + col * 4);
    u.set(slot.box, 84);
    u.set(slot.origin, 88);
    return target;
}

let umbra: Float32Array | null = null;

/** Packs the tables of `params` as NgTables into `target`: the refraction table's bends and transmittances, in radians,
 *  and the umbra's light. */
export function tablesData(
    params: Pick<MoonParams, "refraction" | "eclipse">,
    target: ArrayBuffer = new ArrayBuffer(TABLES_SIZE),
    offset = 0,
): ArrayBuffer {
    const f = new Float32Array(target, offset, TABLES_SIZE / 4);
    const { refraction, eclipse } = params;
    const transmittances = REFRACTION_SAMPLES / 4;
    if (refraction) {
        for (let i = 0; i < REFRACTION_SAMPLES; i++) {
            f[i] = (refraction.bends[i] ?? 0) * DEG;
            f.set(refraction.transmittances?.subarray(i * 3, i * 3 + 3) ?? [1, 1, 1], (transmittances + i) * 4);
        }
    }
    umbra ??= defaultUmbra();
    f.set((eclipse?.refracted ?? umbra).subarray(0, UMBRA_SAMPLES * 4), (transmittances + REFRACTION_SAMPLES) * 4);
    return target;
}

const altitudeOf = ([x, y, z]: Vec3) => Math.atan2(z, Math.hypot(x, y));

/** A direction at another altitude, in radians, its azimuth kept. */
function atAltitude([x, y, z]: Vec3, altitude: number): Vec3 {
    const horizontal = Math.hypot(x, y);
    if (horizontal < 1e-9) return [x, y, z];
    return [(x / horizontal) * Math.cos(altitude), (y / horizontal) * Math.cos(altitude), Math.sin(altitude)];
}

/** The pass' `ngThroughAir` by the refraction table: a ray as seen, as it left the air. */
function unbentByTable(table: RefractionTable, view: Vec3): Vec3 {
    if (table.step <= 0 || Math.hypot(view[0], view[1]) < 1e-6) return view;
    const apparent = altitudeOf(view);
    return atAltitude(view, apparent - tableBend(table, apparent / DEG) * DEG);
}

/** Where the table shows a true direction: the apparent altitude whose ray leaves the air towards it, by bisection
 *  over the table's band. */
function liftedByTable(table: RefractionTable, direction: Vec3): Vec3 {
    const altitude = altitudeOf(direction) / DEG;
    let [low, high] = [table.from, table.from + (REFRACTION_SAMPLES - 1) * table.step];
    for (let i = 0; i < 40; i++) {
        const middle = (low + high) / 2;
        if (middle - tableBend(table, middle) < altitude) low = middle;
        else high = middle;
    }
    return atAltitude(direction, high * DEG);
}

/**
 * The pixels of the camera's target a disc of `radius` degrees around `center` may reach, first and one past the last
 * each way, or null where it is out of view: a cone 1.3 times as wide, the pass' own reach for a disc the air squeezes,
 * projected at sixteen points of its rim, with a few pixels of room.
 */
export function discBox(camera: Camera, center: Vec3, radius: number): [number, number, number, number] | null {
    const [width, height] = camera.size;
    const { right, up } = viewFrame(center);
    const reach = 1.3 * radius * DEG;
    const [cosine, sine] = [Math.cos(reach), Math.sin(reach)];
    const points = [projectDirection(camera, center)];
    for (let i = 0; i < 16; i++) {
        const [c, s] = [Math.cos((i * Math.PI) / 8) * sine, Math.sin((i * Math.PI) / 8) * sine];
        points.push(
            projectDirection(camera, [
                center[0] * cosine + right[0] * c + up[0] * s,
                center[1] * cosine + right[1] * c + up[1] * s,
                center[2] * cosine + right[2] * c + up[2] * s,
            ]),
        );
    }
    const shown = points.filter((point) => point !== null);
    if (shown.length === 0) return null;
    // Partly past what the projection reaches: anywhere.
    if (shown.length < points.length) return [0, 0, width, height];
    const xs = shown.map((point) => point[0]);
    const ys = shown.map((point) => point[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const room = 4 + 0.03 * Math.max(x1 - x0, y1 - y0);
    const box: [number, number, number, number] = [
        Math.max(Math.floor(x0 - room), 0),
        Math.max(Math.floor(y0 - room), 0),
        Math.min(Math.ceil(x1 + room), width),
        Math.min(Math.ceil(y1 + room), height),
    ];
    return box[2] > box[0] && box[3] > box[1] ? box : null;
}

/** Makes a Moon pass, its pipelines compiled without blocking. Pipelines fitted to what a frame draws are made in the
 *  background as frames ask for them; until one is ready, the pipeline for every frame draws the same picture, but
 *  for the last bits. */
export function createMoonPass(device: GPUDevice, options: MoonPassOptions = {}): Promise<MoonPass> {
    return createMoonPassWith(device, options);
}

/** `createMoonPass` with what no public entry takes, `MoonInternals`: for the tests and the site's figures. */
export async function createMoonPassWith(
    device: GPUDevice,
    options: MoonPassOptions = {},
    internals: MoonInternals = {},
): Promise<MoonPassWith> {
    const output = options.output ?? "display";
    if (output !== "display" && output !== "scene")
        throw new Error(`nachtgestirn: output "${output}"; "display" or "scene"`);
    const scene = output === "scene";
    const format: GPUTextureFormat = internals.format ?? options.format ?? (scene ? "rgba16float" : "rgba8unorm");
    const allowed = scene ? ["rgba16float", "rgba32float"] : ["rgba8unorm", "bgra8unorm", "rgba16float"];
    if (!internals.format && !allowed.includes(format))
        throw new Error(`nachtgestirn: format "${format}" for ${output} output; ${allowed.join(", ")}`);
    if (format === "bgra8unorm" && !device.features.has("bgra8unorm-storage"))
        throw new Error(`nachtgestirn: format "bgra8unorm" on a device without "bgra8unorm-storage"; "rgba8unorm"`);
    if (scene && options.display)
        throw new Error("nachtgestirn: a `display` group in scene output; the finish is helldunkel's");
    const {
        toneMap = "neutral",
        headroom = 1,
        dither = format !== "rgba16float",
        whiteBalance = NO_WHITE_BALANCE,
    } = options.display ?? {};
    if (!(toneMap in TONE_CURVE_IDS)) throw new Error(`nachtgestirn: tone curve "${toneMap}"; a ToneCurve`);
    if (headroom !== 1 && (!(headroom > 1) || format !== "rgba16float"))
        throw new Error(`nachtgestirn: a headroom of ${headroom}; 1, or more into an "rgba16float" target`);
    const vision = nightVisionParams(
        scene ? (internals.nightVision ?? false) : (options.display?.nightVision ?? false),
    );
    const sharedCamera = options.camera ?? null;
    if (sharedCamera && (sharedCamera.size < CAMERA_SIZE || !(sharedCamera.usage & GPUBufferUsage.UNIFORM)))
        throw new Error(
            `nachtgestirn: a camera buffer of ${sharedCamera.size} bytes; ${CAMERA_SIZE} with UNIFORM usage`,
        );
    const quality = options.quality ?? "medium";
    if (!(quality in MOON_QUALITY))
        throw new Error(`nachtgestirn: quality "${quality}"; ${Object.keys(MOON_QUALITY).join(", ")}`);
    const chosen = {
        ...MOON_QUALITY[quality],
        ...Object.fromEntries(
            Object.entries(options).filter(([name, value]) => name in MOON_QUALITY.low && value !== undefined),
        ),
    } as MoonQuality;
    const { samples, terminatorSamples, shadowMapTexels } = chosen;
    // Each switch as the disc's size in pixels it starts from: 0 always, Infinity never.
    const from = (name: "shadows" | "displacement" | "softShadows") => {
        const value = chosen[name];
        if (typeof value === "boolean") return value ? 0 : Number.POSITIVE_INFINITY;
        if (!(value >= 0)) throw new Error(`nachtgestirn: ${name} ${value}; true, false or pixels from 0`);
        return value;
    };
    const shadowsFrom = from("shadows");
    const displacementFrom = from("displacement");
    const softShadowsFrom = from("softShadows");
    if (!(Number.isInteger(samples) && samples >= 1))
        throw new Error(`nachtgestirn: ${samples} rays per pixel; a whole number from 1`);
    if (!Number.isInteger(terminatorSamples))
        throw new Error(`nachtgestirn: ${terminatorSamples} rays per pixel along the terminator; a whole number`);
    if (!(shadowMapTexels >= 1)) throw new Error(`nachtgestirn: a shadow map of ${shadowMapTexels} texels; 1 or more`);
    const maps = options.maps ?? null;
    const relief = maps?.relief ?? null;
    const filter = internals.filter ?? "anisotropic";
    // Bound whatever `dither` says: the binding stays in the layout.
    const blueNoise = options.blueNoise ?? blueNoiseTexture(device);
    const shared = [
        wgsl.params,
        wgsl.surface,
        internals.reflectance ?? wgsl.reflectance,
        wgsl.hz,
        wgsl.air,
        wgsl.whitebalance,
        wgsl.tonemap,
        wgsl.vision,
        wgsl.moon,
    ].join("\n");
    const constants = {
        NG_TONE_MAP: scene ? 0 : TONE_CURVE_IDS[toneMap],
        NG_HEADROOM: headroom,
        NG_DITHER: !scene && dither ? 1 : 0,
        NG_HALF: scene && format === "rgba16float" ? 1 : 0,
        NG_NIGHT_VISION: vision.model,
        NG_NIGHT_STRENGTH: vision.strength,
        NG_NIGHT_LOW_LOG10: vision.lowLog10,
        NG_NIGHT_DECADES: vision.decades,
        NG_UNEXPOSED_INPUTS: internals.unexposedInputs ? 1 : 0,
        NG_SAMPLES: samples,
        NG_TERMINATOR_SAMPLES: Math.max(terminatorSamples, samples),
        NG_MAP_BSPLINE: filter === "anisotropic" ? 1 : 0,
    };
    // One layout for the inputs, which the Moon pass and the shadow map's share, the uniforms each at an offset into
    // the ring, and one for each one's output.
    const visibility = GPUShaderStage.COMPUTE;
    const texture = (binding: number, sampleType: GPUTextureSampleType = "float"): GPUBindGroupLayoutEntry => ({
        binding,
        visibility,
        texture: { sampleType },
    });
    const uniformAt = (binding: number): GPUBindGroupLayoutEntry => ({
        binding,
        visibility,
        buffer: { type: "uniform", hasDynamicOffset: true },
    });
    const inputs = device.createBindGroupLayout({
        label: "nachtgestirn:inputs",
        entries: [
            uniformAt(0),
            uniformAt(1),
            uniformAt(2),
            texture(3),
            texture(4),
            { binding: 5, visibility, sampler: {} },
            texture(6),
            texture(7, "unfilterable-float"),
            texture(8, "unfilterable-float"),
            texture(9),
            { binding: 10, visibility, texture: { viewDimension: "3d" } },
            { binding: 11, visibility, sampler: {} },
            texture(12, "unfilterable-float"),
            texture(13),
        ],
    });
    const outputs = new Map<GPUTextureFormat, GPUBindGroupLayout>();
    const outputOf = (target: GPUTextureFormat) => {
        let layout = outputs.get(target);
        if (!layout) {
            layout = device.createBindGroupLayout({
                label: `nachtgestirn:output ${target}`,
                entries: [
                    {
                        binding: 0,
                        visibility,
                        storageTexture: { access: "write-only", format: target, viewDimension: "2d" },
                    },
                ],
            });
            outputs.set(target, layout);
        }
        return layout;
    };
    const pipelineOf = (
        target: GPUTextureFormat,
        code: string,
        entryPoint: string,
        label: string,
        overrides: Record<string, number> = {},
    ) =>
        device.createComputePipelineAsync({
            label,
            layout: device.createPipelineLayout({ label, bindGroupLayouts: [inputs, outputOf(target)] }),
            compute: {
                module: device.createShaderModule({ label, code: [wgsl.moonOutput(target), code].join("\n") }),
                entryPoint,
                constants: { ...constants, ...overrides },
            },
        });
    const [compose, shadowPass] = await Promise.all([
        pipelineOf(format, shared, "ngCompose", "nachtgestirn:moon"),
        relief && Number.isFinite(shadowsFrom)
            ? pipelineOf(SHADOW_FORMAT, [shared, wgsl.shadow].join("\n"), "ngShadows", "nachtgestirn:shadows")
            : null,
    ]);
    // The frames' uniforms, a slot each: no buffer a recorded frame has bound is written again before 64 others.
    const ring = device.createBuffer({
        label: "nachtgestirn:frames",
        size: SLOTS * SLOT.size,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const scratch = new ArrayBuffer(SLOT.size);
    let nextSlot = 0;
    // Bound where there is no map, no layer, no air or no shadow map: the bindings stay in the layout whatever the flags.
    const stand = (label: string, textureFormat: GPUTextureFormat, dimension: GPUTextureDimension = "2d") =>
        device.createTexture({
            label: `nachtgestirn:${label}`,
            size: dimension === "3d" ? [1, 1, 1] : [1, 1],
            dimension,
            format: textureFormat,
            usage: GPUTextureUsage.TEXTURE_BINDING,
        });
    const blank = stand("blank", "rgba8unorm");
    const blank3d = stand("blank3d", NOISE_FORMAT, "3d");
    const noLayer = stand("noLayer", "rgba16float");
    const linear = filter !== "nearest";
    const sampler =
        maps && filter === "anisotropic"
            ? maps.sampler
            : device.createSampler({
                  label: `nachtgestirn:maps ${filter}`,
                  addressModeU: "repeat",
                  addressModeV: "clamp-to-edge",
                  magFilter: linear ? "linear" : "nearest",
                  minFilter: linear ? "linear" : "nearest",
                  mipmapFilter: filter === "trilinear" ? "linear" : "nearest",
                  // The full size alone, for the filters without levels.
                  ...(filter === "trilinear" ? {} : { lodMaxClamp: 0 }),
              });
    const noiseSampler = device.createSampler({
        label: "nachtgestirn:noise",
        addressModeU: "repeat",
        addressModeV: "repeat",
        addressModeW: "repeat",
        magFilter: "linear",
        minFilter: "linear",
    });
    // The relief's finest texel, as an angle.
    const finest = relief ? (2 * Math.PI) / relief.width : Number.POSITIVE_INFINITY;
    // Pipelines fixed to a frame's flags, what they leave out left out of the shader, made in the background the first
    // time a frame asks for them; until one is ready, the pipeline for every frame draws.
    const fixed = new Map<number, GPUComputePipeline | null>();
    const compiling = new Set<Promise<unknown>>();
    const fixedFor = (flags: number) => {
        if (!fixed.has(flags)) {
            fixed.set(flags, null);
            const made = pipelineOf(format, shared, "ngCompose", "nachtgestirn:moon", {
                NG_FIXED: 1,
                NG_FIXED_FLAGS: flags,
            }).then(
                (pipeline) => {
                    if (!destroyed) fixed.set(flags, pipeline);
                },
                () => {},
            );
            compiling.add(made);
            made.finally(() => compiling.delete(made));
        }
        return fixed.get(flags) ?? null;
    };
    // The roughness' noise, made on the GPU the first time a frame has a roughness map to draw with, and kept.
    let noise: GPUTexture | null = null;
    let noisePass: GPUComputePipeline | null = null;
    const noiseDescriptor = (): GPUComputePipelineDescriptor => ({
        label: "nachtgestirn:noise",
        layout: "auto",
        compute: { module: device.createShaderModule({ label: "nachtgestirn:noise", code: wgsl.noise }) },
    });
    const makeNoise = (encoder: GPUCommandEncoder, noisePass: GPUComputePipeline) => {
        noise = device.createTexture({
            label: "nachtgestirn:noise",
            size: [NOISE_SIZE, NOISE_SIZE, NOISE_SIZE],
            dimension: "3d",
            format: NOISE_FORMAT,
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
        });
        const pass = encoder.beginComputePass({ label: "nachtgestirn:noise" });
        pass.setPipeline(noisePass);
        pass.setBindGroup(
            0,
            device.createBindGroup({
                layout: noisePass.getBindGroupLayout(0),
                entries: [{ binding: 0, resource: noise.createView() }],
            }),
        );
        pass.dispatchWorkgroups(NOISE_SIZE / 4, NOISE_SIZE / 4, NOISE_SIZE / 4);
        pass.end();
    };

    // The inputs' bind groups by what they bind, and the outputs' by their target.
    const names = new WeakMap<object, number>();
    let named = 0;
    const nameOf = (resource: object) => {
        let name = names.get(resource);
        if (name === undefined) {
            name = ++named;
            names.set(resource, name);
        }
        return name;
    };
    const viewOf = (resource: MoonTexture) => ("view" in resource ? resource.view : resource.createView());
    const keyOf = (resource: MoonTexture) => nameOf("view" in resource ? resource.view : resource);
    const groups = new Map<string, GPUBindGroup>();
    const groupWith = (
        shadows: GPUTexture,
        background: MoonTexture,
        behind: MoonTexture,
        roughness: GPUTexture,
        air: GPUTexture,
    ) => {
        const key = [shadows, roughness, air, noise ?? blank3d]
            .map(nameOf)
            .concat(keyOf(background), keyOf(behind))
            .join();
        let group = groups.get(key);
        if (!group) {
            if (groups.size >= 64) groups.clear();
            const slotOf = (offset: number, size: number) => ({ buffer: ring, offset, size });
            group = device.createBindGroup({
                label: "nachtgestirn:inputs",
                layout: inputs,
                entries: [
                    { binding: 0, resource: slotOf(0, PARAMS_SIZE) },
                    { binding: 1, resource: slotOf(0, TABLES_SIZE) },
                    {
                        binding: 2,
                        resource: sharedCamera ? { buffer: sharedCamera, size: CAMERA_SIZE } : slotOf(0, CAMERA_SIZE),
                    },
                    { binding: 3, resource: (maps?.color ?? blank).createView() },
                    { binding: 4, resource: (relief ?? blank).createView() },
                    { binding: 5, resource: sampler },
                    { binding: 6, resource: shadows.createView() },
                    { binding: 7, resource: viewOf(background) },
                    { binding: 8, resource: viewOf(behind) },
                    { binding: 9, resource: roughness.createView() },
                    { binding: 10, resource: (noise ?? blank3d).createView() },
                    { binding: 11, resource: noiseSampler },
                    { binding: 12, resource: air.createView() },
                    { binding: 13, resource: blueNoise.createView() },
                ],
            });
            groups.set(key, group);
        }
        return group;
    };
    /** Where a slot's uniforms lie in the ring, as the inputs' dynamic offsets, in the order of their bindings. */
    const offsetsOf = (slot: number) => [
        slot * SLOT.size + SLOT.params,
        slot * SLOT.size + SLOT.tables,
        sharedCamera ? 0 : slot * SLOT.size + SLOT.camera,
    ];
    const targets = new WeakMap<object, GPUBindGroup>();
    const targetGroup = (target: MoonTexture, targetFormat: GPUTextureFormat) => {
        const key = "view" in target ? target.view : target;
        let group = targets.get(key);
        if (!group) {
            group = device.createBindGroup({
                layout: outputOf(targetFormat),
                entries: [{ binding: 0, resource: viewOf(target) }],
            });
            targets.set(key, group);
        }
        return group;
    };

    const params = defaults(whiteBalance);
    let version = 0;
    // The shadow map and the window it was made for.
    let shadowMap: GPUTexture | null = null;
    let made: ShadowWindow | null = null;
    let destroyed = false;
    const alive = () => {
        if (destroyed) throw new Error("nachtgestirn: the Moon pass was destroyed");
    };

    /** Writes a frame's uniforms into the ring's next slot. */
    function write(camera: Camera, detail: MoonDetail | null, slot: MoonSlot) {
        const at = nextSlot;
        nextSlot = (nextSlot + 1) % SLOTS;
        if (!sharedCamera) cameraData(camera, new Float32Array(scratch, SLOT.camera, CAMERA_SIZE / 4));
        paramsData(params, maps, detail, slot, scratch, SLOT.params);
        // The tables only where the frame reads them.
        const tabled =
            (new Uint32Array(scratch, SLOT.params, PARAMS_SIZE / 4)[44] ?? 0) & (FLAG.refraction | FLAG.eclipse);
        if (tabled) tablesData(params, scratch, SLOT.tables);
        device.queue.writeBuffer(ring, at * SLOT.size, scratch, 0, tabled ? SLOT.size : SLOT.tables);
        return at;
    }

    // Where the disc shows, lifted by the air, and the pixels it may reach, for a camera with its size.
    type Boxed = { key: string; camera: Camera; discPixels: number; box: [number, number, number, number] | null };
    let boxed: Boxed | null = null;
    function boxFor(width: number, height: number) {
        const key = `${version} ${width} ${height}`;
        if (boxed?.key === key) return boxed;
        const camera: Camera = { ...params.camera, size: [width, height] };
        const { air, refraction } = params;
        const lifted: Vec3 = air
            ? liftedThrough(air.table, params.direction)
            : refraction
              ? liftedByTable(refraction, params.direction)
              : params.direction;
        // The disc's size on the target, by the pixel where its center shows: Infinity where it is out of view.
        const at = projectDirection(camera, lifted);
        const [here, next] = at ? [cameraRay(camera, at), cameraRay(camera, [at[0] + 1, at[1]])] : [lifted, lifted];
        const pixel = Math.hypot(here[0] - next[0], here[1] - next[1], here[2] - next[2]);
        const discPixels = pixel > 0 ? (params.angularDiameter * DEG) / pixel : Number.POSITIVE_INFINITY;
        boxed = { key, camera, discPixels, box: discBox(camera, lifted, params.angularDiameter / 2) };
        return boxed;
    }

    // A frame as planned from the view, on the CPU: the disc's box, and the shadow map's window the relief takes.
    type Planned = {
        key: string;
        camera: Camera;
        box: [number, number, number, number] | null;
        window: ShadowWindow | null;
        displace: boolean;
        roughness: boolean;
    };
    let planned: Planned | null = null;
    function plan(width: number, height: number): Planned {
        const { key, camera, box, discPixels } = boxFor(width, height);
        if (planned?.key === key) return planned;
        const { air, refraction } = params;
        const wanted = relief !== null && params.relief;
        // The view is cast over the disc only where it may be large enough for shadows or displacement: at half the
        // size either starts from, by its center's pixel, it is not.
        const large = discPixels >= 0.5 * Math.min(shadowsFrom, displacementFrom);
        const shadows =
            wanted && large
                ? planShadows(
                      {
                          camera,
                          direction: params.direction,
                          angularDiameter: params.angularDiameter,
                          sunDirectionFromMoon: params.sunDirectionFromMoon,
                          sunAngularDiameter: params.sunAngularDiameter,
                          orientation: params.orientation,
                          unbend: air
                              ? (view) => unbentDirection(air.table, view)
                              : refraction
                                ? (view) => unbentByTable(refraction, view)
                                : (view) => view,
                      },
                      shadowsFrom,
                      finest / SHADOW_SUBTEXELS,
                      shadowMapTexels,
                      softShadowsFrom,
                  )
                : null;
        planned = {
            key,
            camera,
            box,
            window: shadowPass && params.shadows ? (shadows?.window ?? null) : null,
            displace: Boolean(wanted && shadows && shadows.discPixels >= displacementFrom),
            roughness: Boolean(wanted && params.roughnessMap),
        };
        return planned;
    }
    const remakes = (frame: Planned) => frame.window !== null && !shadowsHold(made, frame.window);
    const needsNoise = () => relief !== null && params.relief && params.roughnessMap !== null && noise === null;
    /** The size a frame is planned at: the camera's, else the last target's. */
    let lastSize: [number, number] = [0, 0];
    const sizeOf = (): [number, number] | null => {
        const [width, height] = params.camera.size[0] > 0 ? params.camera.size : lastSize;
        return width > 0 && height > 0 ? [width, height] : null;
    };
    /** Records what `frame` needs before the Moon into `encoder`: the noise, and the shadow map where it no longer
     *  serves. True when it made either. */
    function resolve(frame: Planned, encoder: GPUCommandEncoder): boolean {
        let changed = false;
        if (frame.roughness && needsNoise()) {
            noisePass ??= device.createComputePipeline(noiseDescriptor());
            makeNoise(encoder, noisePass);
            changed = true;
        }
        const window = frame.window;
        if (!window || !remakes(frame) || !shadowPass) return changed;
        made = window;
        if (!shadowMap || shadowMap.width < window.width || shadowMap.height < window.height) {
            // Frames recorded and not yet submitted may still read the one before: freed once they are through.
            const before = shadowMap;
            if (before) device.queue.onSubmittedWorkDone().then(() => before.destroy());
            shadowMap = device.createTexture({
                label: "nachtgestirn:shadowMap",
                // Rounded up, so a window that grows a little does not make it anew.
                size: [Math.ceil(window.width / 256) * 256, Math.ceil(window.height / 64) * 64],
                format: SHADOW_FORMAT,
                usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
            });
        }
        // The shadow map's own pass writes it, so binds the blank in its place.
        const slot = write(
            frame.camera,
            { shadows: window, displace: false, roughness: false },
            { box: [0, 0, 0, 0], origin: [0, 0], background: false, behind: false, boxOnly: false },
        );
        const pass = encoder.beginComputePass({ label: "nachtgestirn:shadows" });
        pass.setPipeline(shadowPass);
        pass.setBindGroup(0, groupWith(blank, noLayer, noLayer, blank, noLayer), offsetsOf(slot));
        pass.setBindGroup(1, targetGroup(shadowMap, SHADOW_FORMAT));
        pass.dispatchWorkgroups(Math.ceil(window.width / 8), Math.ceil(window.height / 8));
        pass.end();
        return true;
    }
    const detailOf = (frame: Planned): MoonDetail => ({
        shadows: frame.window ? made : null,
        displace: frame.displace,
        roughness: frame.roughness && noise !== null,
    });
    // What the last encode read besides the target, by which `prepare` foresees the frame's flags.
    let lastShape = { background: false, behind: false, boxOnly: scene };
    const flagsData = new ArrayBuffer(PARAMS_SIZE);
    /** The flags of the next frame at `size`, read as the last encode did. */
    function flagsAt(size: [number, number]): number {
        const frame = plan(...size);
        const detail = { shadows: frame.window, displace: frame.displace, roughness: frame.roughness };
        const slot = { ...lastShape, box: [0, 0, 0, 0] as const, origin: [0, 0] as const };
        paramsData(params, maps, detail, slot, flagsData);
        return new Uint32Array(flagsData)[44] ?? 0;
    }

    // A frame's slot, written once for its plan and what its encode reads.
    let slotted: { key: string; slot: number; flags: number } | null = null;

    return {
        update(patch) {
            alive();
            const rest = { ...patch };
            for (const [name, value] of Object.entries(rest))
                if (value === undefined) delete (rest as Record<string, unknown>)[name];
            if (scene && rest.whiteBalance !== undefined)
                throw new Error("nachtgestirn: a `whiteBalance` in scene output; the finish is helldunkel's");
            if (rest.camera && rest.camera.inverseViewProjection.length < 16)
                throw new Error("nachtgestirn: a camera without its 16 numbers of `inverseViewProjection`");
            if (rest.orientation && rest.orientation.length < 9)
                throw new Error(`nachtgestirn: an orientation of ${rest.orientation.length} numbers; 9, column major`);
            if (typeof rest.earthshine === "string" && rest.earthshine !== "auto")
                throw new Error(`nachtgestirn: earthshine "${rest.earthshine}"; lux per channel, or "auto"`);
            if (rest.eclipse?.refracted && rest.eclipse.refracted.length < UMBRA_SAMPLES * 4)
                throw new Error(
                    `nachtgestirn: an umbra table of ${rest.eclipse.refracted.length} numbers; refractedSunlight's ${UMBRA_SAMPLES * 4}`,
                );
            if (rest.eclipse && !(rest.eclipse.penumbraKm > rest.eclipse.umbraKm))
                throw new Error(
                    `nachtgestirn: an umbra of ${rest.eclipse.umbraKm} km in a penumbra of ${rest.eclipse.penumbraKm} km; the penumbra the wider`,
                );
            if (rest.refraction && rest.refraction.bends.length < REFRACTION_SAMPLES)
                throw new Error(
                    `nachtgestirn: a refraction table of ${rest.refraction.bends.length} bends; refractionTable's ${REFRACTION_SAMPLES}`,
                );
            if (rest.roughnessMap && !relief)
                throw new Error(
                    "nachtgestirn: a roughness map in a pass without the relief's heights; maps with heights",
                );
            const next = { ...params, ...rest };
            if (next.air && next.refraction)
                throw new Error("nachtgestirn: `air` and `refraction` together; one air, the other null");
            Object.assign(params, rest);
            version++;
        },
        get dirty() {
            if (destroyed) return false;
            if (compiling.size > 0 || needsNoise()) return true;
            const size = sizeOf();
            return size !== null && (remakes(plan(...size)) || !fixed.has(flagsAt(size)));
        },
        async prepare() {
            alive();
            let changed = false;
            for (;;) {
                if (destroyed) return changed;
                const size = sizeOf();
                if (size) fixedFor(flagsAt(size));
                if (needsNoise() && !noisePass) {
                    const made = device.createComputePipelineAsync(noiseDescriptor()).then((pipeline) => {
                        noisePass ??= pipeline;
                    });
                    compiling.add(made);
                    made.finally(() => compiling.delete(made));
                }
                if (compiling.size > 0) {
                    await Promise.all(compiling);
                    continue;
                }
                const frame = size ? plan(...size) : null;
                if (!needsNoise() && !(frame && remakes(frame))) return changed;
                const encoder = device.createCommandEncoder({ label: "nachtgestirn:prepare" });
                if (frame) changed = resolve(frame, encoder) || changed;
                else if (noisePass) {
                    makeNoise(encoder, noisePass);
                    changed = true;
                }
                device.queue.submit([encoder.finish()]);
            }
        },
        encode(encoder, target, encodeOptions = {}) {
            alive();
            const { width, height } = target;
            if (!("view" in target) && target.format !== format)
                throw new Error(`nachtgestirn: a target of format "${target.format}"; this pass writes "${format}"`);
            const given = params.camera.size;
            if (given[0] !== 0 && (given[0] !== width || given[1] !== height))
                throw new Error(
                    `nachtgestirn: a target of ${width} by ${height}; the camera's size, ${given[0]} by ${given[1]}`,
                );
            const { background, behind, timestampWrites } = encodeOptions;
            for (const [name, layer] of Object.entries({ background, behind }))
                if (layer && (layer.width !== width || layer.height !== height))
                    throw new Error(
                        `nachtgestirn: a ${name} of ${layer.width} by ${layer.height}; the target's ${width} by ${height}`,
                    );
            lastSize = [width, height];
            lastShape = {
                background: Boolean(background),
                behind: Boolean(behind),
                boxOnly: scene && !background && !behind,
            };
            const frame = plan(width, height);
            resolve(frame, encoder);
            const detail = detailOf(frame);
            // The box alone where nothing lies around the disc that the pass would have to write.
            const boxOnly = scene && !background && !behind;
            const [x0, y0, x1, y1] = frame.box ?? [0, 0, 0, 0];
            const stamps = timestampWrites ? { timestampWrites } : {};
            if (boxOnly && !frame.box) {
                // Nothing to write; the caller's timestamps still are.
                if (timestampWrites) encoder.beginComputePass({ label: "nachtgestirn:moon", ...stamps }).end();
                return;
            }
            const key = `${frame.key} ${Boolean(background)} ${Boolean(behind)}`;
            if (slotted?.key !== key) {
                const slot = write(frame.camera, detail, {
                    box: [x0, y0, x1, y1],
                    origin: boxOnly ? [x0, y0] : [0, 0],
                    background: Boolean(background),
                    behind: Boolean(behind),
                    boxOnly,
                });
                const flags = new Uint32Array(scratch, SLOT.params, PARAMS_SIZE / 4)[44] ?? 0;
                slotted = { key, slot, flags };
            }
            const shadows = detail.shadows && shadowMap ? shadowMap : blank;
            const roughness = detail.roughness && params.roughnessMap ? params.roughnessMap : blank;
            const pass = encoder.beginComputePass({ label: "nachtgestirn:moon", ...stamps });
            pass.setPipeline(fixedFor(slotted.flags) ?? compose);
            pass.setBindGroup(
                0,
                groupWith(shadows, background ?? noLayer, behind ?? noLayer, roughness, params.air?.texture ?? noLayer),
                offsetsOf(slotted.slot),
            );
            pass.setBindGroup(1, targetGroup(target, format));
            if (boxOnly) pass.dispatchWorkgroups(Math.ceil((x1 - x0) / 8), Math.ceil((y1 - y0) / 8));
            else pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
            pass.end();
        },
        get memoryBytes() {
            if (destroyed) return 0;
            const textures = [blank, blank3d, noLayer, noise, shadowMap].filter((t) => t !== null);
            const texel = (format: GPUTextureFormat) => (format === "rgba16float" ? 8 : 4);
            return textures.reduce(
                (sum, t) => sum + t.width * t.height * t.depthOrArrayLayers * texel(t.format),
                ring.size,
            );
        },
        get box() {
            alive();
            const [width, height] = params.camera.size;
            const box = width > 0 && height > 0 ? boxFor(width, height).box : boxed?.box;
            return box ? ([box[0], box[1], box[2] - box[0], box[3] - box[1]] as const) : null;
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            ring.destroy();
            blank.destroy();
            blank3d.destroy();
            noLayer.destroy();
            noise?.destroy();
            shadowMap?.destroy();
            groups.clear();
        },
    };
}
