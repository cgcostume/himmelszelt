import { blueNoiseTexture } from "./bluenoise.js";
import { checkGpuFloat, type GpuFloat } from "./gpufloat.js";
import { TONE_CURVE_IDS, type ToneCurve } from "./tonemap.js";
import { type NightVisionOption, nightVisionParams } from "./vision.js";
import * as wgsl from "./wgsl/internal.js";
import { NO_WHITE_BALANCE, type WhiteBalance } from "./white.js";

/** Encodes that may be pending before a submit, each with its own slot of the parameters. */
const SLOTS = 64;
const PARAMS_BYTES = 96;

/** The formats a display pass writes, as a storage texture: "bgra8unorm" only on a device with "bgra8unorm-storage". */
export type DisplayFormat = "rgba8unorm" | "bgra8unorm" | "rgba16float";

/** What a display pass is made for. */
export interface DisplayPassOptions {
    /**
     * The target's format, "rgba8unorm" by default: a canvas configured so takes storage writes everywhere.
     * "rgba16float" for an HDR display, its canvas with extended tone mapping: see `displayCanvasConfiguration`.
     */
    format?: DisplayFormat;
}

/**
 * How a frame is shown on a display: the options a single pass' `display` group takes too, and which grow, by gamut
 * mapping and a wide gamut for one, without breaking a caller.
 */
export interface DisplayOptions {
    /** The tone curve, "neutral" by default, with its sRGB encoding: see `ToneCurve`. */
    toneMap?: ToneCurve;
    /** How many times SDR white the display shows at most, 1 by default; above 1 only on an "rgba16float" target. */
    headroom?: number;
    /** Blue noise dither before the store, against banding: on by default for an 8-bit target, off for a float one. */
    dither?: boolean;
    /** The white balance, from `whiteBalance`, before the curve: `NO_WHITE_BALANCE` by default. */
    whiteBalance?: WhiteBalance;
    /**
     * The eye at night, on cd/m², by `nightVision`'s models: off by default, as a camera sees; `true` for the default
     * model, Wanat and Mantiuk's; "kirk-obrien" or "jensen" by name; or a model with its `strength` and `range`.
     */
    nightVision?: NightVisionOption;
}

/** One encode's options: the display's, and what the source is. */
export interface DisplayEncodeOptions extends DisplayOptions {
    /**
     * What the source holds cd/m² multiplied by, the camera's exposure it was drawn with (`FRAME.md` R3.2), as a number
     * or the camera's float on the GPU: needed by `nightVision` alone, which works on cd/m². 1 by default.
     */
    exposure?: number | GpuFloat;
    /**
     * The source holds cd/m² as they are, `FRAME.md`'s precise mode (R12): the pass multiplies it by `exposure` itself,
     * the camera's exposure then. False by default, the source pre-exposed.
     */
    precise?: boolean;
    /** The frame's number, which moves the dither's grain along, so it averages out over frames. 0 by default. */
    frame?: number;
    /** Timestamps of the pass. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/**
 * The finish of a frame, run once: pre-exposed scene-linear light in, as `FRAME.md`'s layer holds it (any float format,
 * read by `textureLoad`, 1 where it saturates) or cd/m² with `precise`, the display's pixels out, opaque. In this order:
 *
 * 1. white balance, the eye's or the camera's adaptation to the light's color, and with `nightVision` the rods joining
 *    the cones at night, in one step: the cones' share balanced, the rods' not, which see the light as it is
 *    (`nightVision` with a balance). Night vision first and the balance after would balance the rods' share too, and
 *    a balance on the Moon's warm white would push its blue further;
 * 2. the tone curve with its sRGB encoding, into `headroom` times SDR white;
 * 3. blue noise dither, then the store.
 *
 * The values written are sRGB-encoded: a canvas of a `*-srgb` format, or a view of one, would encode them twice; the
 * formats this pass writes have none. The veil of the Sun and the Moon is not drawn yet.
 */
export interface DisplayPass {
    /** The target's format, fixed at creation. */
    readonly format: DisplayFormat;
    /**
     * Records the finish of `source` into `target`, both of one size: `source` with `TEXTURE_BINDING`, `target` of the
     * pass' format with `STORAGE_BINDING`, a canvas' current texture for one. Up to 64 encodes before a submit keep
     * their own options.
     */
    encode(encoder: GPUCommandEncoder, source: GPUTexture, target: GPUTexture, options?: DisplayEncodeOptions): void;
    /** Frees the pass' buffers; idempotent, and any later call throws. The blue noise is the device's, and stays. */
    destroy(): void;
}

/**
 * How to configure a canvas for a display pass: its format, "rgba16float" with extended tone mapping for a `headroom`
 * above 1, else "rgba8unorm", storage usage, opaque. Whether the display shows HDR at all, a page asks the browser.
 */
export function displayCanvasConfiguration(device: GPUDevice, { headroom = 1 }: { headroom?: number } = {}) {
    const hdr = headroom > 1;
    return {
        device,
        format: (hdr ? "rgba16float" : "rgba8unorm") as DisplayFormat,
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
        alphaMode: "opaque",
        toneMapping: { mode: hdr ? "extended" : "standard" },
    } satisfies GPUCanvasConfiguration;
}

/** Creates a display pass, its pipeline compiled without blocking. */
export async function createDisplayPass(device: GPUDevice, options: DisplayPassOptions = {}): Promise<DisplayPass> {
    const { format = "rgba8unorm" } = options;
    if (!["rgba8unorm", "bgra8unorm", "rgba16float"].includes(format))
        throw new Error(`helldunkel: display format "${format}"; "rgba8unorm", "bgra8unorm" or "rgba16float"`);
    if (format === "bgra8unorm" && !device.features.has("bgra8unorm-storage"))
        throw new Error(
            `helldunkel: display format "bgra8unorm" on a device without "bgra8unorm-storage"; "rgba8unorm"`,
        );
    const float = format === "rgba16float";
    const COMPUTE = GPUShaderStage.COMPUTE;
    const layout = device.createBindGroupLayout({
        label: "helldunkel:display",
        entries: [
            {
                binding: 0,
                visibility: COMPUTE,
                buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: PARAMS_BYTES },
            },
            { binding: 1, visibility: COMPUTE, texture: { sampleType: "unfilterable-float" } },
            { binding: 2, visibility: COMPUTE, texture: { sampleType: "float" } },
            { binding: 3, visibility: COMPUTE, storageTexture: { access: "write-only", format } },
        ],
    });
    const pipeline = await device.createComputePipelineAsync({
        label: "helldunkel:display",
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
        compute: {
            module: device.createShaderModule({
                label: "helldunkel:display",
                code: [
                    wgsl.whitebalance,
                    wgsl.vision,
                    wgsl.tonemap,
                    `@group(0) @binding(3) var hdDisplayTarget: texture_storage_2d<${format}, write>;`,
                    wgsl.display,
                ].join("\n"),
            }),
            entryPoint: "hdDisplay",
        },
    });
    const slotStride = Math.max(PARAMS_BYTES, device.limits.minUniformBufferOffsetAlignment);
    const params = device.createBuffer({
        label: "helldunkel:displayParams",
        size: SLOTS * slotStride,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const noise = blueNoiseTexture(device).createView();
    const values = new ArrayBuffer(PARAMS_BYTES);
    const floats = new Float32Array(values);
    const words = new Uint32Array(values);
    let slot = 0;
    let destroyed = false;
    // A canvas hands out a new texture each frame: bind groups are cached by source and target while both live.
    const groups = new WeakMap<GPUTexture, WeakMap<GPUTexture, GPUBindGroup>>();
    const groupFor = (source: GPUTexture, target: GPUTexture) => {
        let byTarget = groups.get(source);
        if (!byTarget) {
            byTarget = new WeakMap();
            groups.set(source, byTarget);
        }
        let group = byTarget.get(target);
        if (!group) {
            group = device.createBindGroup({
                layout,
                entries: [
                    { binding: 0, resource: { buffer: params, size: PARAMS_BYTES } },
                    { binding: 1, resource: source.createView() },
                    { binding: 2, resource: noise },
                    { binding: 3, resource: target.createView() },
                ],
            });
            byTarget.set(target, group);
        }
        return group;
    };

    return {
        format,
        encode(encoder, source, target, display = {}) {
            if (destroyed) throw new Error("helldunkel: the display pass was destroyed");
            const {
                toneMap = "neutral",
                headroom = 1,
                dither = !float,
                whiteBalance = NO_WHITE_BALANCE,
                nightVision = false,
                exposure = 1,
                precise = false,
                frame = 0,
            } = display;
            if (target.format !== format)
                throw new Error(`helldunkel: display target of format "${target.format}"; "${format}" as created`);
            if (source.width !== target.width || source.height !== target.height)
                throw new Error(
                    `helldunkel: display source ${source.width}x${source.height}, ` +
                        `target ${target.width}x${target.height}; one size`,
                );
            if (!(headroom >= 1) || (headroom > 1 && !float))
                throw new Error(`helldunkel: headroom ${headroom} on "${format}"; 1, or above on "rgba16float"`);
            const curve = TONE_CURVE_IDS[toneMap];
            if (curve === undefined)
                throw new Error(`helldunkel: tone curve "${toneMap}"; ${Object.keys(TONE_CURVE_IDS).join(", ")}`);
            if (typeof exposure !== "number")
                checkGpuFloat(exposure, "the display's exposure", GPUBufferUsage.COPY_SRC);
            for (let column = 0; column < 3; column++)
                floats.set(whiteBalance.slice(column * 3, column * 3 + 3), column * 4);
            floats[12] = typeof exposure === "number" ? exposure : 1;
            words[13] = curve;
            floats[14] = headroom;
            words[15] = dither ? 1 : 0;
            const vision = nightVisionParams(nightVision);
            words[16] = vision.model;
            floats[17] = vision.strength;
            floats[18] = vision.lowLog10;
            floats[19] = vision.decades;
            words[20] = frame >>> 0;
            words[21] = precise ? 1 : 0;
            const offset = slot * slotStride;
            slot = (slot + 1) % SLOTS;
            device.queue.writeBuffer(params, offset, values);
            if (typeof exposure !== "number")
                encoder.copyBufferToBuffer(exposure.buffer, exposure.offset ?? 0, params, offset + 48, 4);
            const pass = encoder.beginComputePass({
                label: "helldunkel:display",
                ...(display.timestampWrites && { timestampWrites: display.timestampWrites }),
            });
            pass.setPipeline(pipeline);
            pass.setBindGroup(0, groupFor(source, target), [offset]);
            pass.dispatchWorkgroups(Math.ceil(target.width / 8), Math.ceil(target.height / 8));
            pass.end();
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            params.destroy();
        },
    };
}
