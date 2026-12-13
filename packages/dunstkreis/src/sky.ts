import {
    blueNoiseTexture,
    type DisplayFormat,
    type DisplayOptions,
    NO_WHITE_BALANCE,
    TONE_CURVE_IDS,
} from "@himmelszelt/helldunkel";
import { createCubeMipPass } from "@himmelszelt/rundbild";
import {
    CAMERA_OFFSETS,
    CAMERA_SIZE,
    type Camera,
    cameraData,
    LIGHTS_SIZE,
    type Lights,
    lightsFromData,
    type Vec3,
} from "../../../reisszeug/hz.js";
import { solarEclipse } from "./eclipse.js";
import { bytesOf, createLut, dispatch, type PrecomputeOptions, precomputeAtmosphere } from "./luts.js";
import { inFrame, meterWeight, veilUnder } from "./meter.js";
import { clampObserverHeight, type QualityLevel } from "./model.js";
import type {
    AerialPerspectivePass,
    AerialPerspectiveVolume,
    AerialPerspectiveVolumeOptions,
    AtmosphereLUTs,
    SkyCubePass,
    SkyCubePassOptions,
    SkyEncodeOptions,
    SkyParams,
    SkyPass,
} from "./pass.js";
import {
    type Aureole,
    aureoleConstants,
    DEFAULT_AUREOLE,
    type Features,
    featureConstants,
    LENS_VEIL,
    pipelineConstants,
    refractionConstants,
    SKY_QUALITY,
    scatteringConstants,
} from "./quality.js";
import { apparentDirection } from "./refraction.js";
import * as wgsl from "./wgsl/internal.js";

/** What a sky pass is made for, fixed for its life. Every option is optional. */
export interface SkyPassOptions {
    /** The tables of `precomputeAtmosphere`, which stay the caller's. Without them the pass makes its own from `model`,
     *  `aerosols` and `quality`, and its `destroy()` frees them; with them, `model` and `aerosols` throw. */
    luts?: AtmosphereLUTs;
    /** The air and the planet of the tables the pass makes itself, `precomputeAtmosphere`'s `model`. Not with `luts`. */
    model?: PrecomputeOptions["model"];
    /** The haze of the tables the pass makes itself, `precomputeAtmosphere`'s `aerosols`. Not with `luts`. */
    aerosols?: PrecomputeOptions["aerosols"];
    /**
     * What the pass writes. "display", the default: a finished image, white balanced, tone mapped, sRGB encoded and
     * dithered by the `display` group, with alpha 1, for a canvas; nothing composes over it. "scene": the frame's
     * layer, light in cd/m² times the camera's exposure, linear and nothing else, with what of each pixel is sky in
     * alpha, 0 where the ground hides what lies behind: for stars, a Moon and clouds composed over it and one finish
     * by helldunkel's display pass. A value above 65504, the largest half float, is scaled down to it, color kept.
     */
    output?: "display" | "scene";
    /**
     * Format of the target, which needs `STORAGE_BINDING` usage. Display output: "rgba8unorm", the default, a canvas
     * configured with it; "bgra8unorm" on a device with the "bgra8unorm-storage" feature; "rgba16float" for an HDR
     * canvas with a `headroom`. Scene output: "rgba16float", the default, or "rgba32float" for light a half float
     * cannot hold, cd/m² with the camera's exposure at 1, an `ev100` of -log2(1.2).
     */
    format?: DisplayFormat | "rgba32float";
    /**
     * How display output is shown, helldunkel's display options: the tone curve, "neutral" by default; the display's
     * `headroom`, 1, above it only into "rgba16float"; `dither` against banding, on by default for an 8-bit target;
     * the `whiteBalance`, which `update` may change per frame; and `nightVision`, the sky as the eye sees it at night
     * rather than a camera, off by default, `true` for helldunkel's default model. Scene output takes none.
     */
    display?: DisplayOptions;
    /** The blue noise to dither by, helldunkel's `blueNoiseTexture(device)` by default: one for a frame's passes. */
    blueNoise?: GPUTexture;
    /**
     * The frame's camera on the GPU, 128 bytes of `HzCamera` with `UNIFORM` usage, shared by a frame's passes: the pass
     * reads rays and exposure from it and never writes it, so an exposure metered on the GPU reaches it without the
     * CPU. `update` still takes the same `Camera`, which keys the tables. Without one the pass keeps a buffer of its own.
     */
    camera?: GPUBuffer;
    /**
     * The quality level, the tables' own by default, "medium". Below orbit the four give nearly the same picture at
     * nearly the same cost: "low" leaves out the supersampling of the disc's and the horizon's pixels, on tables made
     * at "low", a seventh of an 8-bit step from "medium" on average and 5 to 12 % faster; "medium" and "high" are the
     * same; "ultra" is "high" on reference tables, no slower. They differ from 408 km, where the sky is marched per
     * pixel: 0.64, 0.92, 0.92 and 1.79 ms at 1080p on a desktop GPU. The tables' sizes are set where they are made,
     * `precomputeAtmosphere`.
     */
    quality?: QualityLevel;
    /**
     * Expose display output by the pass' own light meter instead of the camera's `ev100`: the geometric mean of the
     * whole sky, the lights' `meteredLuminance`, measured on the GPU whenever the sky-view table is rebuilt and read by
     * the pass without a round trip to the CPU, less `exposureCompensation`, held within `autoExposureRange`. It holds
     * still as the camera turns. A fallback for a sky drawn alone, to follow day into night; a frame of several
     * passes sets the camera's exposure instead, by helldunkel's exposure pass from the view's `meteredEV100`. Off by
     * default.
     */
    autoExposure?: boolean;
    /** Draw the sky grid: altitude lines every 10 degrees, the compass directions, finer lines of both as the view
     *  zooms in, and a sun symbol where the Sun truly is, unbent by the air. In `skyGridInk`. Off by default. */
    skyGrid?: boolean;
    /** Draw the sun disc. Default true. */
    sunDisc?: boolean;
    /**
     * The aureole, the white glow of a few degrees around the sun: a share of the aerosols' scattering in a narrow forward
     * lobe, which the sky-view table leaves out and the sky pass adds per pixel, the lobe exact over a table of the air
     * it lights, to the image as to a cube map. `DEFAULT_AUREOLE` by default, 5 % of it at g 0.98, which also gives what
     * an object leaves out; `false` for Bruneton's one lobe alone.
     */
    aureole?: Partial<Aureole> | false;
    /**
     * The veil around the sun, the glow an eye or a lens lays around anything that bright, by CIE's glare equation from
     * the sun's illuminance at the observer, which the light meter writes with every sky-view table, and with
     * `moonlight` around the Moon from its own. Its strength: 1 for the eye's own, which washes out some 10° around the
     * Sun by day; `LENS_VEIL`, a two-hundredth, for a camera's lens, the default in display output, without which the
     * disc stands as a bare white circle above the haze; 0 for none. Only of what is looked at: it fades as the sun
     * leaves the frame and is gone 40 % of the image's half extent beyond its edge. It knows nothing of what hides the
     * sun but the planet and the Moon. In scene output 0 by default: the veil belongs to the frame's finish, over
     * whatever stands before the Sun; given there, the pass adds it to the layer all the same.
     */
    veil?: number;
    /**
     * Whether the Moon has the veil too, with `moonlight`; true by default. It is exposed as the sky is: a renderer that
     * draws the Moon's disc darker than that, as an eye adapted to it sees it, turns it off, or it glows inside the disc.
     */
    moonVeil?: boolean;
    /**
     * The Sun's corona and chromosphere around its disc, with `sunDisc`: Baumbach's corona, five millionths of the
     * disc's luminance at the limb, and the thin pink shell under it, behind the air, the ground and the Moon as the
     * disc is. Lost in the sky by day and, above the air, in a lens's veil, some forty times brighter at the limb, as
     * in any camera: it shows from above the air without the veil, close in or at a long exposure. In the image only,
     * not in a cube map. On by default.
     */
    solarCorona?: boolean;
    /**
     * The disc darker and redder towards its limb, by Hestroffer and Magnan's power law, its light the same. Seen once
     * the exposure is short enough for the disc not to burn out, some EV100 32. On by default.
     */
    limbDarkening?: boolean;
    /**
     * Supersample the pixels the sun disc's edge or the horizon crosses, 16 rays each, every one bent by the air on its
     * own: the disc squeezed near the horizon and the planet's rim seen from space stay smooth. On from "medium" up,
     * at the cost of those few pixels; off, they are antialiased by the pixel's footprint alone.
     */
    supersample?: boolean;
    /**
     * Light the ground below the horizon by the sky as well as the sun, true by default at every quality level: the
     * sky's irradiance on it, integrated over the table texel by texel, exactly, and the lights' `skyIrradiance`. Off,
     * the ground is lit by the sun alone, black once it is down, and `skyIrradiance` is 0; a rebuild then takes 0.12 ms
     * instead of 0.16 on a desktop GPU.
     */
    groundLight?: boolean;
    /**
     * Build Hillaire's aerial perspective volume as well, for the air in front of the caller's geometry, terrain as
     * clouds: `true` for 32x32 froxels in 32 slices out to 32 km, or its shape. In linear sRGB, read by
     * `dkAerialPerspective` from `wgsl.aerial` or laid over a rendered scene by `createAerialPerspectivePass`. Off by
     * default.
     */
    aerialPerspective?: AerialPerspectiveVolumeOptions | boolean;
    /**
     * The Moon as a second light of the sky: a sky-view table of its own, built from `moonDirection` by the same march,
     * read beside the Sun's, and an aureole around it. The sky by moonlight, blue like the day at a few millionths of
     * its light, and the glow around the Moon in haze, and its light in the aerial perspective volume and in the view's
     * metered EV100. The whole sky's `meteredLuminance` and the ground's light from the sky stay the Sun's. Off by
     * default.
     */
    moonlight?: boolean;
    /**
     * How far an input may move before a table is rebuilt for it: `degrees` the Sun or the Moon across the sky, 0.01
     * by default, and `heightRatio` the observer's height, and the Moon's light, as a share of itself, 0.001. Below
     * them nothing shows; a clock that runs or a camera bobbing by a centimeter then rebuilds nothing. Judged as an
     * `encode` or `prepare` resolves the parameters; the sun disc and the camera follow every update exactly. 0 for
     * exact: a rebuild on any change.
     */
    rebuildTolerance?: { degrees?: number; heightRatio?: number };
}

/** Options no public entry takes: the site's figures that take the sky apart. */
export interface SkyPassInternals {
    /** Which orders of scattering the sky adds up, the light scattered once and more than once. */
    scattering?: { single?: boolean; multiple?: boolean };
    /** The aureole marched per pixel rather than read from its table: the reference the tests hold the table to. */
    aureoleMarch?: boolean;
}

/** Byte size of DkSkyParams in frame.wgsl. */
const SKY_PARAMS_SIZE = 208;
/** `x` as a half float holds it, to the nearest: the aerial perspective volume keeps its reach in one. */
const halfFloat = (x: number) => {
    const step = 2 ** (Math.floor(Math.log2(x)) - 10);
    return Math.round(x / step) * step;
};

/** The aureole's table, the sky-view layout at a quarter of its columns and twice its rows: the column it holds hardly
 *  changes with the azimuth and most near the horizon, and 256 rows show there in heavy haze. 128 KiB a light. */
const AUREOLE_TABLE = { width: 32, height: 512 };

/** The light meter's directions per cap, `DK_METER_SAMPLES` in frame.wgsl, one per invocation of 128 per workgroup. */
const METER_SAMPLES = 4096;
const METER_WORKGROUPS = METER_SAMPLES / 128;
/** Workgroups that gather the sky's light on the ground, `DK_GROUND_WORKGROUPS` in frame.wgsl. */
const GROUND_WORKGROUPS = 32;
/** Byte size of DkMetering before its bend per sky-view row: a scalar and two vec4s, each aligned to 16, the ground's
 *  partial sums, a vec4f each, then the meter's samples, a vec2f each. */
const METERING_SIZE = 48 + GROUND_WORKGROUPS * 16 + METER_SAMPLES * 8;

// A camera looking north with a 90° field of view at the target's own size, until the caller gives one.
const DEFAULT_CAMERA: Camera = {
    inverseViewProjection: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0],
    size: [0, 0],
};

/**
 * log2 of the sky-view table's brightest value by the sun's altitude above the observer's horizon, in degrees, for a
 * sun of 128,000 lux: measured from the ground to the top of the atmosphere, within 1.5 stops at any height and for
 * osgHimmel's air as well. From noon to the sun 30° down it falls by 37 stops, more than half floats hold.
 */
const BRIGHTEST: readonly (readonly [number, number])[] = [
    [-30, -22],
    [-24, -15.5],
    [-21, -12.5],
    [-18, -7.5],
    [-15, -3],
    [-12, 1],
    [-9, 4.5],
    [-6, 7.5],
    [-4, 9.3],
    [-2, 11],
    [0, 13.5],
    [3, 15.5],
    [10, 15.5],
    [30, 15],
];

/**
 * What the sky-view table stores luminance multiplied by: the power of two that puts its brightest value near 2^10,
 * 16 stops below what half floats hold and 24 above their smallest normal value. It follows the sun, as the table does.
 */
function skyViewScale(solarIlluminance: number, sunAltitude: number): number {
    // The segment the altitude lies in, the first or the last beyond them.
    const after = BRIGHTEST.findIndex(([a]) => a > sunAltitude);
    const i = Math.min(Math.max((after < 0 ? BRIGHTEST.length : after) - 1, 0), BRIGHTEST.length - 2);
    const [[a0, l0], [a1, l1]] = [BRIGHTEST[i], BRIGHTEST[i + 1]] as [
        readonly [number, number],
        readonly [number, number],
    ];
    const t = Math.min(Math.max((sunAltitude - a0) / (a1 - a0), 0), 1);
    const brightest = l0 + (l1 - l0) * t + Math.log2(solarIlluminance / 128_000);
    return 2 ** Math.round(10 - brightest);
}

const DEG = Math.PI / 180;
const altitudeOf = ([x, y, z]: Vec3) => Math.atan2(z, Math.hypot(x, y)) / DEG;
/** The angle between two unit vectors, in degrees. */
const apart = (a: Vec3, b: Vec3) =>
    (2 * Math.asin(Math.min(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2, 1))) / DEG;
/** `direction` turned up within its vertical plane by `lift` degrees. */
function lifted(direction: Vec3, lift: number): Vec3 {
    const horizontal = Math.hypot(direction[0], direction[1]);
    if (horizontal < 1e-9 || lift === 0) return direction;
    const altitude = (altitudeOf(direction) + lift) * DEG;
    const c = Math.cos(altitude) / horizontal;
    return [direction[0] * c, direction[1] * c, Math.sin(altitude)];
}
const same = (a: ArrayLike<number>, b: ArrayLike<number>) => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
};

/** A compute pass' descriptor with the timestamps a call was given: `first` and `last` say where in a call that
 *  records several passes this one stands, the beginning written on the first and the end on the last. */
function timed(label: string, writes: GPUComputePassTimestampWrites | undefined, first = true, last = true) {
    if (!writes || (!first && !last)) return { label };
    const { querySet, beginningOfPassWriteIndex: begin, endOfPassWriteIndex: end } = writes;
    return {
        label,
        timestampWrites: {
            querySet,
            ...(first && begin !== undefined && { beginningOfPassWriteIndex: begin }),
            ...(last && end !== undefined && { endOfPassWriteIndex: end }),
        },
    };
}

/**
 * A sky pass. Owns the per-frame sky-view table, the lights and the compute pipelines, and nothing else: no device, no
 * canvas, no context of its own. Resolves once its pipelines are compiled, which happens without blocking.
 *
 * `update()` stores; the next `encode()` or `prepare()` rebuilds the sky-view table only when the sun or the observer
 * moved, and a camera move just rewrites the uniforms. `encode()` then costs one texture fetch per pixel.
 */
export const createSkyPass = (device: GPUDevice, options: SkyPassOptions = {}): Promise<SkyPass> =>
    createSkyPassWith(device, options);

/** `createSkyPass` with the options the site's figures alone take. */
export async function createSkyPassWith(
    device: GPUDevice,
    options: SkyPassOptions = {},
    internals: SkyPassInternals = {},
): Promise<SkyPass> {
    const { luts, model, aerosols } = options;
    if (luts && (model !== undefined || aerosols !== undefined)) {
        const given = [model !== undefined && "`model`", aerosols !== undefined && "`aerosols`"].filter(Boolean);
        throw new Error(`dunstkreis: ${given.join(" and ")} with \`luts\`; the tables were made on their own model`);
    }
    if (luts) return buildSkyPass(device, luts, null, options, internals);
    const { quality } = options;
    const own = await precomputeAtmosphere(device, {
        ...(model && { model }),
        ...(aerosols !== undefined && { aerosols }),
        ...(quality && { quality }),
    });
    try {
        return await buildSkyPass(device, own, own, options, internals);
    } catch (error) {
        own.destroy();
        throw error;
    }
}

/** The sky pass on `luts`, which it frees with itself when they are its `own`. */
async function buildSkyPass(
    device: GPUDevice,
    luts: AtmosphereLUTs,
    own: AtmosphereLUTs | null,
    options: SkyPassOptions,
    internals: SkyPassInternals,
): Promise<SkyPass> {
    const { output = "display" } = options;
    if (output !== "display" && output !== "scene")
        throw new Error(`dunstkreis: output "${output}"; "display" or "scene"`);
    const scene = output === "scene";
    const { config, model } = luts;
    const quality = options.quality ?? luts.quality ?? "medium";
    if (!(quality in SKY_QUALITY))
        throw new Error(`dunstkreis: quality "${quality}"; "low", "medium", "high" or "ultra"`);
    const format = options.format ?? (scene ? "rgba16float" : "rgba8unorm");
    const formats = scene ? ["rgba16float", "rgba32float"] : ["rgba8unorm", "bgra8unorm", "rgba16float"];
    if (!formats.includes(format)) {
        const allowed = formats.map((f) => `"${f}"`).join(", ");
        throw new Error(`dunstkreis: format "${format}" for ${output} output; ${allowed}`);
    }
    if (format === "bgra8unorm" && !device.features.has("bgra8unorm-storage"))
        throw new Error(`dunstkreis: format "bgra8unorm" on a device without "bgra8unorm-storage"; "rgba8unorm"`);
    if (scene && options.display)
        throw new Error("dunstkreis: a `display` group in scene output; the finish is helldunkel's");
    if (scene && options.autoExposure)
        throw new Error("dunstkreis: `autoExposure` in scene output; the frame's exposure is the camera's");
    const {
        toneMap = "neutral",
        headroom = 1,
        dither = format !== "rgba16float",
        nightVision = false,
        whiteBalance = NO_WHITE_BALANCE,
    } = options.display ?? {};
    if (!(toneMap in TONE_CURVE_IDS)) throw new Error(`dunstkreis: tone curve "${toneMap}"; a ToneCurve`);
    if (headroom !== 1 && (!(headroom > 1) || format !== "rgba16float"))
        throw new Error(`dunstkreis: a headroom of ${headroom}; 1, or more into an "rgba16float" target`);
    const {
        autoExposure = false,
        skyGrid = false,
        sunDisc = true,
        veil = scene ? 0 : LENS_VEIL,
        moonVeil = true,
        solarCorona = true,
        limbDarkening = true,
        supersample = SKY_QUALITY[quality].supersample,
        groundLight = SKY_QUALITY[quality].groundLight,
        moonlight = false,
    } = options;
    const aureole = options.aureole && { ...DEFAULT_AUREOLE, ...options.aureole };
    if (!(veil >= 0)) throw new Error(`dunstkreis: a veil of ${veil}; its strength is 0 or more`);
    if (options.moonVeil !== undefined && !moonlight)
        throw new Error("dunstkreis: `moonVeil` without `moonlight`; the Moon has a veil only as a light of the sky");
    if (options.solarCorona && !sunDisc)
        throw new Error("dunstkreis: `solarCorona` with `sunDisc: false`; the corona is drawn around the disc");
    if (aureole && !(aureole.share >= 0 && aureole.share <= 1 && aureole.g > 0 && aureole.g < 1)) {
        throw new Error(
            `dunstkreis: an aureole of share ${aureole.share} and g ${aureole.g}; a share from 0 to 1 and a g within (0, 1)`,
        );
    }
    const tolerance = { degrees: 0.01, heightRatio: 0.001, ...options.rebuildTolerance };
    if (!(tolerance.degrees >= 0 && tolerance.heightRatio >= 0))
        throw new Error("dunstkreis: a negative rebuildTolerance; 0 for exact, or more");
    const sharedCamera = options.camera ?? null;
    if (sharedCamera && (sharedCamera.size < CAMERA_SIZE || !(sharedCamera.usage & GPUBufferUsage.UNIFORM)))
        throw new Error(`dunstkreis: a camera buffer of ${sharedCamera.size} bytes; ${CAMERA_SIZE} with UNIFORM usage`);
    // Bound whatever `dither` says: the binding stays in the layout.
    const blueNoise = options.blueNoise ?? blueNoiseTexture(device);
    const constants = (features: Partial<Features>, samples: { cube?: number } = {}) => ({
        ...pipelineConstants(config, samples),
        ...featureConstants({ moonlight, autoExposure, aureoleMarch: internals.aureoleMarch ?? false, ...features }),
        ...refractionConstants(model),
        ...scatteringConstants(internals.scattering),
        ...aureoleConstants(aureole),
    });
    const prelude = [
        wgsl.hz,
        wgsl.quality,
        wgsl.features,
        wgsl.atmosphere,
        wgsl.common,
        wgsl.lut,
        wgsl.sampling,
        wgsl.raymarch,
        wgsl.frame,
    ];
    // Everything but the output, which differs between an image and a cube map.
    const skySource = (target: string) =>
        [
            ...prelude,
            wgsl.cube,
            wgsl.sun,
            wgsl.glare,
            wgsl.whitebalance,
            wgsl.tonemap,
            wgsl.vision,
            wgsl.skygrid,
            target,
            wgsl.sky,
        ].join("\n");

    const skyView = createLut(device, "dunstkreis:skyView", config.skyView.width, config.skyView.height);
    const moonView = moonlight
        ? createLut(device, "dunstkreis:moonView", config.skyView.width, config.skyView.height)
        : null;
    // The aureole's tables, the Sun's in layer 0 and the Moon's in layer 1; a texel in their place without an aureole.
    const withAureole = aureoleConstants(aureole).DK_AUREOLE_SHARE > 0;
    const aureoleTable = device.createTexture({
        label: "dunstkreis:aureole",
        size: withAureole ? [AUREOLE_TABLE.width, AUREOLE_TABLE.height, moonlight ? 2 : 1] : [1, 1, 1],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const aureoleLayer = (layer: number) =>
        aureoleTable.createView({ dimension: "2d", baseArrayLayer: layer, arrayLayerCount: 1 });
    const aerial = options.aerialPerspective && {
        width: 32,
        height: 32,
        depth: 32,
        maxDistanceKm: 32,
        ...(options.aerialPerspective === true ? {} : options.aerialPerspective),
    };
    if (
        aerial &&
        !(
            [aerial.width, aerial.height, aerial.depth].every((n) => Number.isInteger(n) && n > 0) &&
            aerial.maxDistanceKm >= 2 ** -14 &&
            aerial.maxDistanceKm <= 65504
        )
    ) {
        throw new Error(
            `dunstkreis: an aerial perspective volume of ${aerial.width}x${aerial.height}x${aerial.depth} out to ` +
                `${aerial.maxDistanceKm} km; whole froxels and a distance up to 65504 km`,
        );
    }
    // The volume holds its reach in a half float, so the pass that fills it marches to that very number.
    const aerialReach = aerial ? halfFloat(aerial.maxDistanceKm) : 0;
    // Luminance and transmittance in linear sRGB, in two textures: turned from the four wavelengths once, where the
    // volume is filled, so whoever reads it needs nothing of the model. See aerial.wgsl for what the alphas hold.
    const froxels = (label: string) =>
        aerial &&
        device.createTexture({
            label,
            dimension: "3d",
            size: [aerial.width, aerial.height, aerial.depth],
            format: "rgba16float",
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
        });
    const aerialVolume: AerialPerspectiveVolume | null = aerial
        ? {
              luminance: froxels("dunstkreis:aerialLuminance") as GPUTexture,
              transmittance: froxels("dunstkreis:aerialTransmittance") as GPUTexture,
              maxDistanceKm: aerialReach,
          }
        : null;
    // Everything that changes per frame but the camera, read by every pass here.
    const skyParams = device.createBuffer({
        label: "dunstkreis:skyParams",
        size: SKY_PARAMS_SIZE,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const ownCamera = sharedCamera
        ? null
        : device.createBuffer({
              label: "dunstkreis:camera",
              size: CAMERA_SIZE,
              usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
          });
    const cameraBuffer = (sharedCamera ?? ownCamera) as GPUBuffer;
    // The light meter's samples, the observer's horizon and the sky's light on the ground, written on the GPU and read
    // there, and the lights, `HzLights`, which the meter writes for the passes here and for whoever else reads them.
    const metering = device.createBuffer({
        label: "dunstkreis:metering",
        size: METERING_SIZE + 4 * config.skyView.height,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    const lights = device.createBuffer({
        label: "dunstkreis:lights",
        size: LIGHTS_SIZE,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_SRC,
    });
    const lightsStaging = device.createBuffer({
        label: "dunstkreis:lightsReadback",
        size: LIGHTS_SIZE,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });

    // The sky-view table in one step, or with the ground lit by the sky in three: the sky, the sky's light on the
    // ground gathered from it, the ground. See skyview.comp.wgsl.
    const skyViewModule = device.createShaderModule({
        code: [wgsl.workgroupSum(64, device.features.has("subgroups")), ...prelude, wgsl.skyview].join("\n"),
    });
    const skyViewStep = (entryPoint: string, skyViewRows: 0 | 1 | 2, moon = false) =>
        device.createComputePipelineAsync({
            label: `dunstkreis:${moon ? "moonView" : entryPoint}`,
            layout: "auto",
            compute: { module: skyViewModule, entryPoint, constants: constants({ skyViewRows, moonView: moon }) },
        });
    const meterModule = device.createShaderModule({
        code: [
            wgsl.workgroupSum(128, device.features.has("subgroups")),
            wgsl.hz,
            wgsl.features,
            wgsl.atmosphere,
            wgsl.common,
            wgsl.lut,
            wgsl.sampling,
            wgsl.raymarch,
            wgsl.spiral,
            wgsl.frame,
            wgsl.meter,
        ].join("\n"),
    });
    const meterConstants = {
        ...featureConstants({ moonlight, autoExposure }),
        ...refractionConstants(model),
        ...aureoleConstants(aureole),
    };
    const meterStep = (entryPoint: string) =>
        device.createComputePipelineAsync({
            label: `dunstkreis:${entryPoint}`,
            layout: "auto",
            compute: { module: meterModule, entryPoint, constants: meterConstants },
        });
    const [
        skyViewPipeline,
        groundIrradiancePipeline,
        groundSumPipeline,
        groundPipeline,
        samplePipeline,
        meterPipeline,
        skyPipeline,
        aerialPipeline,
        moonViewPipeline,
        aureolePipeline,
        moonAureolePipeline,
    ] = await Promise.all([
        skyViewStep("dkPrecomputeSkyView", groundLight ? 1 : 0),
        groundLight ? skyViewStep("dkGroundIrradiance", 0) : null,
        groundLight ? skyViewStep("dkGroundIrradianceSum", 0) : null,
        groundLight ? skyViewStep("dkPrecomputeSkyView", 2) : null,
        meterStep("dkMeterSample"),
        meterStep("dkMeterSky"),
        device.createComputePipelineAsync({
            label: "dunstkreis:sky",
            layout: "auto",
            compute: {
                module: device.createShaderModule({ code: skySource(wgsl.skyOutput(format)) }),
                entryPoint: "dkSky",
                constants: constants({
                    scene,
                    sceneHalf: scene && format === "rgba16float",
                    toneMap,
                    headroom,
                    dither: !scene && dither,
                    skyGrid,
                    sunDisc,
                    veil,
                    solarCorona,
                    limbDarkening,
                    supersample,
                    nightVision,
                }),
            },
        }),
        aerial &&
            device.createComputePipelineAsync({
                label: "dunstkreis:aerialPerspective",
                layout: "auto",
                compute: {
                    module: device.createShaderModule({
                        code: [
                            wgsl.hz,
                            wgsl.atmosphere,
                            wgsl.common,
                            wgsl.lut,
                            wgsl.sampling,
                            wgsl.raymarch,
                            wgsl.frame,
                            wgsl.aerial,
                            wgsl.aerialvolume,
                        ].join("\n"),
                    }),
                    entryPoint: "dkPrecomputeAerialPerspective",
                    constants: {
                        ...refractionConstants(model),
                        ...scatteringConstants(internals.scattering),
                        ...aureoleConstants(aureole),
                        DK_AERIAL_PERSPECTIVE_DISTANCE: aerialReach,
                        DK_AERIAL_MOONLIGHT: Number(moonlight),
                    },
                },
            }),
        // The Moon's table in one dispatch: the ground below lit by the Moon alone, not by the moonlit sky.
        moonView ? skyViewStep("dkPrecomputeSkyView", 0, true) : null,
        skyViewStep("dkPrecomputeAureole", 0),
        moonView && withAureole ? skyViewStep("dkPrecomputeAureole", 0, true) : null,
    ]);

    const skyViewEntries: GPUBindGroupEntry[] = [
        { binding: 0, resource: { buffer: luts.atmosphereBuffer } },
        { binding: 1, resource: { buffer: skyParams } },
        { binding: 2, resource: luts.transmittance.createView() },
        { binding: 3, resource: luts.multiScattering.createView() },
        { binding: 4, resource: luts.sampler },
        { binding: 5, resource: skyView.createView() },
        { binding: 6, resource: { buffer: metering } },
    ];
    const bindGroup = (pipeline: GPUComputePipeline, entries: GPUBindGroupEntry[]) =>
        device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries });
    const skyViewBindGroup = bindGroup(skyViewPipeline, skyViewEntries);
    const moonViewBindGroup =
        moonViewPipeline &&
        moonView &&
        bindGroup(
            moonViewPipeline,
            skyViewEntries.map((entry) =>
                entry.binding === 5 ? { binding: 5, resource: moonView.createView() } : entry,
            ),
        );
    const groundBindGroup = groundPipeline && bindGroup(groundPipeline, skyViewEntries);
    const aureoleEntries = (layer: number) => [
        ...skyViewEntries.filter(({ binding }) => [0, 1, 2, 4].includes(binding)),
        { binding: 5, resource: aureoleLayer(layer) },
    ];
    const aureoleBindGroup = bindGroup(aureolePipeline, aureoleEntries(0));
    const moonAureoleBindGroup = moonAureolePipeline && bindGroup(moonAureolePipeline, aureoleEntries(1));
    const groundIrradianceBindGroup =
        groundIrradiancePipeline &&
        bindGroup(groundIrradiancePipeline, [
            { binding: 0, resource: { buffer: luts.atmosphereBuffer } },
            { binding: 1, resource: { buffer: skyParams } },
            { binding: 6, resource: { buffer: metering } },
            { binding: 7, resource: skyView.createView() },
        ]);
    const groundSumBindGroup =
        groundSumPipeline &&
        bindGroup(groundSumPipeline, [
            { binding: 1, resource: { buffer: skyParams } },
            { binding: 6, resource: { buffer: metering } },
        ]);
    // The meter's sampling reads the tables, its summing the samples; "auto" layouts hold what each one reads.
    const meterEntries: GPUBindGroupEntry[] = [
        { binding: 0, resource: { buffer: luts.atmosphereBuffer } },
        { binding: 1, resource: { buffer: skyParams } },
        { binding: 3, resource: luts.sampler },
        { binding: 4, resource: { buffer: metering } },
        { binding: 5, resource: luts.transmittance.createView() },
        { binding: 6, resource: luts.multiScattering.createView() },
    ];
    const sampleBindGroup = bindGroup(samplePipeline, [
        ...meterEntries,
        { binding: 2, resource: skyView.createView() },
    ]);
    const meterBindGroup = bindGroup(meterPipeline, [
        ...meterEntries,
        { binding: 7, resource: (moonView ?? skyView).createView() },
        { binding: 8, resource: { buffer: lights } },
        { binding: 9, resource: { buffer: cameraBuffer } },
    ]);
    // One bind group per pipeline: layouts derived by "auto" never match another pipeline's.
    const skyBindGroupFor = (pipeline: GPUComputePipeline) =>
        bindGroup(pipeline, [
            { binding: 0, resource: { buffer: luts.atmosphereBuffer } },
            { binding: 1, resource: { buffer: skyParams } },
            { binding: 2, resource: luts.transmittance.createView() },
            { binding: 3, resource: skyView.createView() },
            { binding: 4, resource: luts.sampler },
            { binding: 5, resource: luts.multiScattering.createView() },
            { binding: 6, resource: { buffer: metering } },
            { binding: 7, resource: (moonView ?? skyView).createView() },
            { binding: 8, resource: blueNoise.createView() },
            { binding: 9, resource: { buffer: cameraBuffer } },
            { binding: 10, resource: { buffer: lights } },
            { binding: 11, resource: aureoleTable.createView({ dimension: "2d-array" }) },
        ]);
    const skyBindGroup = skyBindGroupFor(skyPipeline);
    const aerialBindGroup =
        aerialPipeline &&
        aerialVolume &&
        bindGroup(aerialPipeline, [
            { binding: 0, resource: { buffer: luts.atmosphereBuffer } },
            { binding: 1, resource: { buffer: skyParams } },
            { binding: 2, resource: luts.transmittance.createView() },
            { binding: 3, resource: luts.multiScattering.createView() },
            { binding: 4, resource: luts.sampler },
            { binding: 5, resource: aerialVolume.luminance.createView() },
            { binding: 6, resource: aerialVolume.transmittance.createView() },
            { binding: 7, resource: { buffer: cameraBuffer } },
        ]);

    const sweep = (
        pass: GPUComputePassEncoder,
        pipeline: GPUComputePipeline,
        group: GPUBindGroup,
        rows: number,
        columns = config.skyView.width,
    ) => {
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(dispatch(columns), dispatch(rows));
    };

    let params: SkyParams = {
        camera: DEFAULT_CAMERA,
        sunDirection: [0, 0, 1],
        sunAngularDiameter: 0.533,
        moonDirection: [0, 0, -1],
        moonIlluminance: 0,
        moonAngularDiameter: 0,
        exposureCompensation: 0,
        autoExposureRange: [4, 20],
        sunDiscCeiling: scene && format === "rgba16float" ? 2 : 0,
        whiteBalance,
        skyGridInk: 1,
        pixelRatio: 1,
    };
    let destroyed = false;
    // An `AbortError`: a caller whose pass was destroyed under a pending call tells it from a failure by its name.
    const aborted = (what: string) => new DOMException(`dunstkreis: the ${what} was destroyed`, "AbortError");
    const alive = () => {
        if (destroyed) throw aborted("sky pass");
    };
    const derived = new Set<{ destroy(): void }>();
    const outputs = new WeakMap<GPUTexture, GPUBindGroup>();
    // What each table was last built for, and the scales and the lifts that go with it.
    type Shown = { from: Vec3; shown: Vec3; lift: number };
    type SkyFor = { sun: Vec3; heightM: number; eclipse: number[]; scale: number } & Shown;
    type MoonFor = { moon: Vec3; heightM: number; share: number; scale: number } & Shown;
    let skyFor: SkyFor | null = null;
    let moonFor: MoonFor | null = null;
    // Where a body shows: as traced while it stands where it was traced for, else by the lift it had there.
    const shownAt = (body: Vec3, traced: Shown) => (same(body, traced.from) ? traced.shown : lifted(body, traced.lift));
    let aerialFor: Float32Array | null = null;
    let meteredFor: Float32Array | null = null;
    let reading: Promise<unknown> = Promise.resolve();

    // What the parameters as they stand need, judged against what the tables were last built for when it is resolved:
    // the uniforms, and which tables, lights and volume to rebuild.
    type Plan = {
        data: Float32Array;
        camera: Float32Array;
        sky: SkyFor;
        moon: MoonFor | null;
        rebuildSkyView: boolean;
        rebuildMoon: boolean;
        rebuildAerial: boolean;
        resample: boolean;
        remeter: boolean;
        inSpace: boolean;
        meterKey: Float32Array;
    };
    // Whether `update` took parameters not yet resolved, and the plan for them, made once.
    let stale = true;
    let plan: Plan | null = null;
    function planned(): Plan {
        if (plan) return plan;
        const { camera } = params;
        const sun = params.sunDirection;
        const moon = params.moonDirection;
        // The camera as the GPU takes it; its own size where it has one, else the target's.
        const sized = camera.size[0] > 0 && camera.size[1] > 0;
        const whole: Camera = sized ? camera : { ...camera, size: [1, 1] };
        const floats = cameraData(whole, new Float32Array(CAMERA_SIZE / 4));
        if (!sized) floats.fill(0, CAMERA_OFFSETS.size / 4, CAMERA_OFFSETS.size / 4 + 2);
        // The eye's height as `cameraData` holds it, in double precision: the tables' key and the traces' start.
        const eyeKm =
            (camera.originKm?.[2] ?? 0.001) + ((camera.position?.[2] ?? 0) * (camera.metersPerUnit ?? 1)) / 1000;
        const height = clampObserverHeight(eyeKm * 1000);
        const matrix = floats.subarray(0, 16);
        const bend = floats[CAMERA_OFFSETS.projectionDistance / 4] as number;

        const { groundRadiusKm, thicknessKm } = model.planet;
        const dip = Math.acos(groundRadiusKm / (groundRadiusKm + height / 1000)) / DEG;
        const inSpace = height / 1000 > thicknessKm;
        const eclipse = solarEclipse(sun, moon, params.moonAngularDiameter, params.sunAngularDiameter);
        const eclipsed = (eclipse[4] ?? 0) > 0;
        const heightMoved = (from: number) => Math.abs(height - from) > tolerance.heightRatio * from;
        const crossed = (from: number) => from / 1000 > thicknessKm !== inSpace;

        // Rebuilding the sky-view table is the expensive part, and it is why the sky pass itself is one fetch per pixel
        // rather than a raymarch. It depends on nothing but the Sun and the observer, and on the Moon while it stands
        // before the Sun for some of the air. Above the atmosphere nothing reads the table: the sky pass raymarches per
        // pixel, and so does the meter.
        const rebuildSkyView =
            !skyFor ||
            apart(sun, skyFor.sun) > tolerance.degrees ||
            heightMoved(skyFor.heightM) ||
            crossed(skyFor.heightM) ||
            ((eclipsed || (skyFor.eclipse[4] ?? 0) > 0) && !same(eclipse, skyFor.eclipse));
        // Traced by bisection on the CPU, so once per rebuild: between them the Sun keeps its lift.
        const shownSun = rebuildSkyView ? apparentDirection(model, height, sun) : null;
        const sky: SkyFor =
            skyFor && !shownSun
                ? skyFor
                : {
                      sun,
                      heightM: height,
                      eclipse,
                      // Of the sun and the observer alone, like the table, whose values it scales.
                      scale: skyViewScale(model.solarIlluminance, altitudeOf(sun) + dip),
                      from: sun,
                      shown: shownSun as Vec3,
                      lift: altitudeOf(shownSun as Vec3) - altitudeOf(sun),
                  };
        // The Moon's light as a share of the Sun's, and its table's scale, from its altitude as the Sun's is.
        const moonShare = moonView ? Math.max(params.moonIlluminance, 0) / model.solarIlluminance : 0;
        const rebuildMoonLight =
            moonShare > 0 &&
            (!moonFor ||
                Math.abs(moonShare - moonFor.share) > tolerance.heightRatio * moonFor.share ||
                apart(moon, moonFor.moon) > tolerance.degrees ||
                heightMoved(moonFor.heightM) ||
                crossed(moonFor.heightM));
        let moonNext = moonFor;
        if (rebuildMoonLight) {
            const shown = apparentDirection(model, height, moon);
            moonNext = {
                moon,
                heightM: height,
                share: moonShare,
                scale: skyViewScale(model.solarIlluminance * moonShare, altitudeOf(moon) + dip),
                from: moon,
                shown,
                lift: altitudeOf(shown) - altitudeOf(moon),
            };
        }
        const moonGone = moonShare === 0 && moonFor !== null;
        if (moonGone) moonNext = null;
        const apparentSun = shownAt(sun, sky);
        const apparentMoon = moonNext ? shownAt(moon, moonNext) : moon;
        const weight = meterWeight(whole);

        const data = new Float32Array(SKY_PARAMS_SIZE / 4);
        data.set([...sun, height / 1000, ...apparentSun, (params.sunAngularDiameter / 2) * DEG], 0);
        data.set([...moon, moonShare, ...apparentMoon, moonNext?.scale ?? 1], 8);
        data.set([...weight.forward, weight.skyKappa, ...params.autoExposureRange], 16);
        data.set([params.exposureCompensation, sky.scale, params.skyGridInk, params.pixelRatio], 22);
        data[26] = Math.max(params.sunDiscCeiling, 0);
        data[27] = params.moonAngularDiameter > 0 ? Math.cos((params.moonAngularDiameter * Math.PI) / 360) : 2;
        // The veil by how far the Sun is out of the frame, and by the Moon likewise.
        data[28] = inFrame(matrix, bend, apparentSun);
        data[29] = moonShare > 0 && veil > 0 && moonVeil ? inFrame(matrix, bend, apparentMoon) : 0;
        data[30] = veilUnder(weight, apparentSun, params.sunAngularDiameter);
        data[31] = moonShare > 0 ? veilUnder(weight, apparentMoon, params.moonAngularDiameter || 0.518) : 0;
        const [m0, m1, m2, m3, m4, m5, m6, m7, m8] = params.whiteBalance;
        data.set([m0, m1, m2, 0, m3, m4, m5, 0, m6, m7, m8], 32);
        data.set(eclipse, 44);

        // The air in front of geometry follows the camera too, and the Moon where it lights the air.
        const rebuildAerial =
            Boolean(aerialPipeline) &&
            (rebuildSkyView || rebuildMoonLight || moonGone || !aerialFor || !same(matrix, aerialFor));
        // The lights follow the tables, and the view's reading the camera: what the meter sums from.
        const exposure = floats[CAMERA_OFFSETS.exposure / 4] as number;
        const meterKey = new Float32Array([...data.subarray(16, 23), data[30] ?? 0, data[31] ?? 0, exposure]);
        const resample = rebuildSkyView || rebuildMoonLight || moonGone;
        const made: Plan = {
            data,
            camera: floats,
            sky,
            moon: moonNext,
            rebuildSkyView,
            rebuildMoon: rebuildMoonLight && !inSpace,
            rebuildAerial,
            resample,
            remeter: resample || !meteredFor || !same(meterKey, meteredFor),
            inSpace,
            meterKey,
        };
        plan = made;
        return made;
    }

    /** Whether resolving now records a compute pass. */
    const records = () => stale && (planned().remeter || planned().rebuildAerial);
    /** Writes the uniforms of the parameters as they stand and records the rebuilds they need into `frameEncoder`, or
     *  submits them itself without one. True when it rebuilt what another output reads: a table or the volume. */
    function resolve(frameEncoder: GPUCommandEncoder | null, timestampWrites?: GPUComputePassTimestampWrites): boolean {
        if (!stale) return false;
        const p = planned();
        stale = false;
        plan = null;
        skyFor = p.sky;
        moonFor = p.moon;
        if (ownCamera) device.queue.writeBuffer(ownCamera, 0, p.camera);
        device.queue.writeBuffer(skyParams, 0, p.data);
        const { rebuildSkyView, rebuildMoon, rebuildAerial, resample, remeter, inSpace } = p;
        if (!remeter && !rebuildAerial) return false;
        if (rebuildAerial) aerialFor = p.camera.slice(0, 16);
        meteredFor = p.meterKey;
        const encoder = frameEncoder ?? device.createCommandEncoder({ label: "dunstkreis:skyView" });
        const compute = encoder.beginComputePass(timed("dunstkreis:skyView", timestampWrites, true, false));
        const { height: rows } = config.skyView;
        if (rebuildMoon && moonViewPipeline && moonViewBindGroup) {
            sweep(compute, moonViewPipeline, moonViewBindGroup, rows);
            if (moonAureolePipeline && moonAureoleBindGroup) {
                sweep(compute, moonAureolePipeline, moonAureoleBindGroup, AUREOLE_TABLE.height, AUREOLE_TABLE.width);
            }
        }
        if (!rebuildSkyView) {
            // The camera alone moved: the table stands.
        } else if (inSpace) {
            // In space: the meter alone.
        } else if (
            groundPipeline &&
            groundBindGroup &&
            groundIrradiancePipeline &&
            groundIrradianceBindGroup &&
            groundSumPipeline &&
            groundSumBindGroup
        ) {
            sweep(compute, skyViewPipeline, skyViewBindGroup, Math.floor(rows / 2));
            compute.setPipeline(groundIrradiancePipeline);
            compute.setBindGroup(0, groundIrradianceBindGroup);
            compute.dispatchWorkgroups(GROUND_WORKGROUPS);
            compute.setPipeline(groundSumPipeline);
            compute.setBindGroup(0, groundSumBindGroup);
            compute.dispatchWorkgroups(1);
            sweep(compute, groundPipeline, groundBindGroup, rows - Math.floor(rows / 2));
        } else {
            sweep(compute, skyViewPipeline, skyViewBindGroup, rows);
        }
        if (rebuildSkyView && !inSpace && withAureole) {
            sweep(compute, aureolePipeline, aureoleBindGroup, AUREOLE_TABLE.height, AUREOLE_TABLE.width);
        }
        if (resample) {
            // The light meter reads the tables just built, so its reading always matches the sky.
            compute.setPipeline(samplePipeline);
            compute.setBindGroup(0, sampleBindGroup);
            compute.dispatchWorkgroups(METER_WORKGROUPS);
        }
        if (remeter) {
            // One workgroup sums the samples, under the view's weight too, and writes the lights and the observer's
            // horizon for the sky pass.
            compute.setPipeline(meterPipeline);
            compute.setBindGroup(0, meterBindGroup);
            compute.dispatchWorkgroups(1);
        }
        // One invocation per column of froxels, which marches through all of its slices.
        if (rebuildAerial && aerial && aerialPipeline && aerialBindGroup) {
            compute.setPipeline(aerialPipeline);
            compute.setBindGroup(0, aerialBindGroup);
            compute.dispatchWorkgroups(dispatch(aerial.width), dispatch(aerial.height));
        }
        compute.end();
        if (!frameEncoder) device.queue.submit([encoder.finish()]);
        return rebuildSkyView || rebuildMoon || rebuildAerial;
    }

    const pass: SkyPass = {
        luts,
        lights,

        get memoryBytes() {
            if (destroyed) return 0;
            const textures = [skyView, moonView, aureoleTable, aerialVolume?.luminance, aerialVolume?.transmittance];
            const buffers = [skyParams, ownCamera, metering, lights, lightsStaging];
            return bytesOf(...textures, ...buffers) + (own?.memoryBytes ?? 0);
        },

        get environmentScale() {
            return skyFor?.scale ?? 1;
        },

        aerialPerspective: aerialVolume,

        debug: { skyView },

        update(next = {}) {
            alive();
            const merged = { ...params, ...next };
            if (!(merged.camera.inverseViewProjection.length >= 16))
                throw new Error("dunstkreis: a camera without the 16 numbers of `inverseViewProjection`");
            if (scene && !same(merged.whiteBalance, NO_WHITE_BALANCE))
                throw new Error("dunstkreis: a `whiteBalance` in scene output; the finish is helldunkel's");
            params = merged;
            stale = true;
            plan = null;
        },

        get dirty() {
            if (destroyed || !stale) return false;
            const p = planned();
            return p.remeter || p.rebuildAerial;
        },

        async prepare() {
            alive();
            return resolve(null);
        },

        readLights() {
            alive();
            // One after the other over the one staging buffer, each as the lights stand when its turn comes.
            const read = reading.then(async (): Promise<Lights> => {
                alive();
                resolve(null);
                const encoder = device.createCommandEncoder({ label: "dunstkreis:lightsReadback" });
                encoder.copyBufferToBuffer(lights, 0, lightsStaging, 0, LIGHTS_SIZE);
                device.queue.submit([encoder.finish()]);
                try {
                    await lightsStaging.mapAsync(GPUMapMode.READ);
                } catch (error) {
                    throw destroyed ? aborted("sky pass") : error;
                }
                const values = lightsFromData(new Float32Array(lightsStaging.getMappedRange()));
                lightsStaging.unmap();
                return values;
            });
            reading = read.catch(() => {});
            return read;
        },

        async createCubePass(cubeOptions: SkyCubePassOptions = {}) {
            alive();
            const {
                format: cubeFormat = "rgba16float",
                samples = 1,
                cubify = false,
                sunDisc: disc = false,
                scaled = false,
            } = cubeOptions;
            if (cubeFormat !== "rgba16float" && cubeFormat !== "rgba32float")
                throw new Error(`dunstkreis: a cube map of format "${cubeFormat}"; "rgba16float" or "rgba32float"`);
            if (disc && cubeFormat !== "rgba32float")
                throw new Error(`dunstkreis: the sun disc in an "rgba16float" cube map; "rgba32float", far brighter`);
            if (!Number.isInteger(samples) || samples < 1)
                throw new Error(`dunstkreis: ${samples} samples per texel; a whole number from 1 up`);
            const [pipeline, mips] = await Promise.all([
                device.createComputePipelineAsync({
                    label: "dunstkreis:skyCube",
                    layout: "auto",
                    compute: {
                        module: device.createShaderModule({ code: skySource(wgsl.skyCubeOutput(cubeFormat)) }),
                        entryPoint: "dkSky",
                        constants: constants(
                            { cube: true, cubeScaled: scaled, cubify, sunDisc: disc, veil: 0, limbDarkening },
                            { cube: samples },
                        ),
                    },
                }),
                createCubeMipPass(device, { format: cubeFormat }),
            ]);
            const cubeBindGroup = skyBindGroupFor(pipeline);
            let gone = false;
            const cubePass: SkyCubePass = {
                get memoryBytes() {
                    return gone || destroyed ? 0 : mips.memoryBytes;
                },
                encode(encoder, target, { timestampWrites } = {}) {
                    if (gone || destroyed) throw aborted("cube pass");
                    const { width, height, depthOrArrayLayers: layers, mipLevelCount, usage } = target;
                    if (target.dimension !== "2d" || layers !== 6 || width !== height) {
                        throw new Error(
                            `dunstkreis: a cube map of ${width}x${height}x${layers}; a square 2D texture with six layers`,
                        );
                    }
                    if (target.format !== cubeFormat) {
                        throw new Error(
                            `dunstkreis: a cube map of format "${target.format}"; this pass writes "${cubeFormat}"`,
                        );
                    }
                    if (!(usage & GPUTextureUsage.STORAGE_BINDING)) {
                        throw new Error(
                            "dunstkreis: a cube map without STORAGE_BINDING usage; the pass stores into it",
                        );
                    }
                    const mipped = mipLevelCount > 1;
                    if (mipped && !(usage & GPUTextureUsage.TEXTURE_BINDING)) {
                        throw new Error(
                            "dunstkreis: a cube map with mip levels and no TEXTURE_BINDING usage; each reads the level above",
                        );
                    }
                    const first = !records();
                    resolve(encoder, timestampWrites);
                    const compute = encoder.beginComputePass(
                        timed("dunstkreis:skyCube", timestampWrites, first, !mipped),
                    );
                    compute.setPipeline(pipeline);
                    compute.setBindGroup(0, cubeBindGroup);
                    const face = target.createView({ dimension: "2d-array", baseMipLevel: 0, mipLevelCount: 1 });
                    compute.setBindGroup(
                        1,
                        device.createBindGroup({
                            layout: pipeline.getBindGroupLayout(1),
                            entries: [{ binding: 0, resource: face }],
                        }),
                    );
                    compute.dispatchWorkgroups(dispatch(width), dispatch(width), 6);
                    compute.end();
                    const end = mipped ? timed("", timestampWrites, false, true).timestampWrites : undefined;
                    mips.encode(encoder, target, end ? { timestampWrites: end } : {});
                },
                destroy() {
                    gone = true;
                    mips.destroy();
                    derived.delete(cubePass);
                },
            };
            derived.add(cubePass);
            return cubePass;
        },

        async createAerialPerspectivePass({ format: targetFormat = "rgba16float" } = {}) {
            alive();
            if (!aerialVolume)
                throw new Error(
                    "dunstkreis: an aerial perspective pass of a sky pass without one; make it with `aerialPerspective`",
                );
            if (targetFormat !== "rgba16float" && targetFormat !== "rgba32float") {
                throw new Error(
                    `dunstkreis: an aerial perspective pass of format "${targetFormat}"; "rgba16float" or "rgba32float"`,
                );
            }
            const code = [wgsl.hz, wgsl.features, wgsl.aerial, wgsl.skyOutput(targetFormat), wgsl.aerialapply];
            const pipeline = await device.createComputePipelineAsync({
                label: "dunstkreis:aerialPerspectivePass",
                layout: "auto",
                compute: {
                    module: device.createShaderModule({ code: code.join("\n") }),
                    entryPoint: "dkApplyAerialPerspective",
                    constants: featureConstants({ autoExposure }),
                },
            });
            const [luminance, transmittance] = [
                aerialVolume.luminance.createView(),
                aerialVolume.transmittance.createView(),
            ];
            // The group that takes the scene, remade only when its textures change.
            let held: { color: GPUTexture; depth: GPUTexture; group: GPUBindGroup } | null = null;
            const targets = new WeakMap<GPUTexture, GPUBindGroup>();
            let gone = false;
            const aerialPass: AerialPerspectivePass = {
                memoryBytes: 0,
                encode(encoder, target, { color, depth, timestampWrites }) {
                    if (gone || destroyed) throw aborted("aerial perspective pass");
                    if ([color, depth].some((t) => t.width !== target.width || t.height !== target.height)) {
                        throw new Error(
                            `dunstkreis: a scene of ${color.width}x${color.height} with a depth of ` +
                                `${depth.width}x${depth.height}; the target's ${target.width}x${target.height}`,
                        );
                    }
                    if (target.format !== targetFormat) {
                        throw new Error(
                            `dunstkreis: a target of format "${target.format}"; this pass writes "${targetFormat}"`,
                        );
                    }
                    if (held?.color !== color || held.depth !== depth) {
                        const group = bindGroup(pipeline, [
                            { binding: 0, resource: { buffer: cameraBuffer } },
                            { binding: 1, resource: { buffer: lights } },
                            { binding: 2, resource: luminance },
                            { binding: 3, resource: transmittance },
                            { binding: 4, resource: luts.sampler },
                            { binding: 5, resource: color.createView() },
                            { binding: 6, resource: depth.createView({ aspect: "depth-only" }) },
                        ]);
                        held = { color, depth, group };
                    }
                    let into = targets.get(target);
                    if (!into) {
                        into = device.createBindGroup({
                            layout: pipeline.getBindGroupLayout(1),
                            entries: [{ binding: 0, resource: target.createView() }],
                        });
                        targets.set(target, into);
                    }
                    const first = !records();
                    resolve(encoder, timestampWrites);
                    const compute = encoder.beginComputePass(
                        timed("dunstkreis:aerialPerspectivePass", timestampWrites, first),
                    );
                    compute.setPipeline(pipeline);
                    compute.setBindGroup(0, held.group);
                    compute.setBindGroup(1, into);
                    compute.dispatchWorkgroups(dispatch(target.width), dispatch(target.height));
                    compute.end();
                },
                destroy() {
                    gone = true;
                    held = null;
                    derived.delete(aerialPass);
                },
            };
            derived.add(aerialPass);
            return aerialPass;
        },

        encode(encoder, target, { timestampWrites }: SkyEncodeOptions = {}) {
            alive();
            if (target.format !== format)
                throw new Error(`dunstkreis: a target of format "${target.format}"; this pass writes "${format}"`);
            const [width, height] = params.camera.size;
            if (width > 0 && (width !== target.width || height !== target.height)) {
                throw new Error(
                    `dunstkreis: a target of ${target.width}x${target.height}; the camera's size, ${width}x${height}`,
                );
            }
            // One bind group per target, kept as long as the target lives: a canvas hands out a new texture every
            // frame, an offscreen target is the same one each time.
            let into = outputs.get(target);
            if (!into) {
                into = device.createBindGroup({
                    layout: skyPipeline.getBindGroupLayout(1),
                    entries: [{ binding: 0, resource: target.createView() }],
                });
                outputs.set(target, into);
            }
            const first = !records();
            resolve(encoder, timestampWrites);
            const compute = encoder.beginComputePass(timed("dunstkreis:sky", timestampWrites, first));
            compute.setPipeline(skyPipeline);
            compute.setBindGroup(0, skyBindGroup);
            compute.setBindGroup(1, into);
            compute.dispatchWorkgroups(dispatch(target.width), dispatch(target.height));
            compute.end();
        },

        destroy() {
            if (destroyed) return;
            for (const made of [...derived]) made.destroy();
            destroyed = true;
            skyView.destroy();
            moonView?.destroy();
            aureoleTable.destroy();
            skyParams.destroy();
            ownCamera?.destroy();
            aerialVolume?.luminance.destroy();
            aerialVolume?.transmittance.destroy();
            metering.destroy();
            lights.destroy();
            lightsStaging.destroy();
            own?.destroy();
        },
    };
    return pass;
}
