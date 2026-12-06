import { CAMERA_OFFSETS, CAMERA_SIZE, type Camera, cameraData, type Vec3 } from "../../../reisszeug/hz.js";
import { AIR_CHANNEL_DISPERSION, AIR_DISPERSION, type Air } from "./air.js";
import { bytesOf, dispatch } from "./luts.js";
import { type Seeing, seeingUniformData, shimmerScales } from "./seeing.js";
import * as wgsl from "./wgsl/internal.js";

const DEG = Math.PI / 180;

/** The two parts of the shimmer's motion and its colors, each 1 as the air does, 0 for none. */
export interface ShimmerParts {
    /** The large waves, which move patches of the image as a whole. */
    motion?: number;
    /** The small waves, which make it boil. */
    boiling?: number;
    /** How far the air's dispersion spreads the colors apart, blue over red. */
    dispersion?: number;
}

/** Everything that can change per frame. */
export interface ShimmerParams extends Required<ShimmerParts> {
    /** The frame's camera, as the sky pass takes it. Looking north by default. */
    camera: Camera;
    /** Towards the body where it shows, lifted by the air (`liftedDirection`), ENU, unit length: the turbulence's
     *  scales are taken there, the same for the whole layer. Overhead by default. */
    direction: Vec3;
    /** How far from `direction` the layer holds anything, in degrees, `shimmerReach`: the pass leaves the rest as it
     *  is. 180 by default, the whole target. */
    reach: number;
    /** The air's steadiness and the lens looking through it; `Seeing`'s defaults by default. The exposure is not used:
     *  the shimmer is one short one. */
    seeing: Seeing;
    /** The turbulence's clock, in seconds; 0 by default. */
    timeS: number;
}

/**
 * How far the shimmer moves anything at most, in degrees, for the air at the body's lowest point, `airAt`: its waves
 * together at most ten times the tilt, and the colors' spread.
 */
export function shimmerExtent(seeing: Seeing, air: Air, parts: ShimmerParts = {}): number {
    const { motion = 1, boiling = 1, dispersion = 1 } = parts;
    return (
        (10 * shimmerScales(seeing, air.seeing).tilt * Math.max(motion, boiling)) / DEG +
        AIR_DISPERSION * air.bend * air.dilution * dispersion
    );
}

/**
 * How far around a body the shimmer pass has to work, for its `reach`, in degrees: the body's radius with room for the
 * air's squeeze, a few pixels, and what the shimmer moves.
 */
export function shimmerReach(
    seeing: Seeing,
    air: Air,
    radius: number,
    pixel: number,
    parts: ShimmerParts = {},
): number {
    return 1.3 * radius + 4 * pixel + shimmerExtent(seeing, air, parts);
}

/**
 * Whether the shimmer moves an image by a tenth of a pixel or more, its tilt thrice or its colors apart, for a pixel of
 * `pixel` degrees: less shows on no screen, and the pass can be left out.
 */
export function shimmerShows(seeing: Seeing, air: Air, pixel: number, parts: ShimmerParts = {}): boolean {
    const { motion = 1, boiling = 1, dispersion = 1 } = parts;
    const tilt = shimmerScales(seeing, air.seeing).tilt / DEG;
    return (
        Math.max(
            3 * tilt * Math.max(motion, boiling),
            (AIR_CHANNEL_DISPERSION[2] - 1) * air.bend * air.dilution * dispersion,
        ) >=
        0.1 * pixel
    );
}

/** The size of the pass' `DkShimmerParams` uniform block, in bytes: a `DkShimmer` and a `DkSeeing`. */
const PARAMS_SIZE = 64;

/** The pass' output binding, which has to spell out the target's format. */
const output = (format: GPUTextureFormat) =>
    `@group(1) @binding(0) var dkShimmerOutput: texture_storage_2d<${format}, write>;`;

/** What a shimmer pass is made for. */
export interface ShimmerPassOptions {
    /** The target's format: "rgba16float" by default, the frame's layer, or "rgba32float" for light brighter than half
     *  floats hold. */
    format?: "rgba16float" | "rgba32float";
    /** The frame's camera on the GPU, 128 bytes of `HzCamera` with `UNIFORM` usage, read and never written; without
     *  one the pass keeps a buffer of its own, which `update` writes. */
    camera?: GPUBuffer;
}

/** What one `encode` of the shimmer pass takes besides its textures. */
export interface ShimmerEncodeOptions {
    /** The air table's texture, `createAirTexture`, for the observer's height. */
    air: GPUTexture;
    /** Timestamps of the pass. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/**
 * The air's shimmer over a layer of the frame: a compute pass that reads an image drawn without it, the Moon, the
 * Sun's disc, a planet, a satellite, and writes it as a camera takes it through the air in one short exposure, moved
 * about by the turbulence and its colors spread by the dispersion. A layer in and a layer out: light linear and
 * premultiplied in rgb, and in alpha what the layer lets through of what lies behind it, 1 where it holds nothing.
 */
export interface ShimmerPass {
    /** The GPU bytes it owns now, textures and buffers as made; 0 once destroyed. */
    readonly memoryBytes: number;
    /** Takes the parameters over and writes the uniforms; holds for every `encode` until the next. */
    update(params?: Partial<ShimmerParams>): void;
    /**
     * Records the pass into `encoder`: `source`, the layer, as the air shows it into `target`. `source` is a filterable
     * float format such as rgba16float, with `TEXTURE_BINDING` usage, on the camera of `update` and of `target`'s
     * size; `target` needs `STORAGE_BINDING` usage and the pass' format, and must not be the source.
     */
    encode(encoder: GPUCommandEncoder, source: GPUTexture, target: GPUTexture, options: ShimmerEncodeOptions): void;
    /** Frees the pass' buffers; idempotent, and any later call throws. */
    destroy(): void;
}

/** Makes a shimmer pass, its pipeline compiled without blocking. */
export async function createShimmerPass(device: GPUDevice, options: ShimmerPassOptions = {}): Promise<ShimmerPass> {
    const format = options.format ?? "rgba16float";
    if (format !== "rgba16float" && format !== "rgba32float")
        throw new Error(`dunstkreis: a shimmer pass of format "${format}"; "rgba16float" or "rgba32float"`);
    const shared = options.camera ?? null;
    if (shared && (shared.size < CAMERA_SIZE || !(shared.usage & GPUBufferUsage.UNIFORM)))
        throw new Error(`dunstkreis: a camera buffer of ${shared.size} bytes; ${CAMERA_SIZE} with UNIFORM usage`);
    const code = [wgsl.hz, wgsl.air, wgsl.seeing, wgsl.shimmer, output(format), wgsl.shimmerlayer].join("\n");
    const pipeline = await device.createComputePipelineAsync({
        label: "dunstkreis:shimmer",
        layout: "auto",
        compute: {
            module: device.createShaderModule({ label: "dunstkreis:shimmer", code }),
            entryPoint: "dkShimmerLayerPass",
        },
    });
    const buffer = device.createBuffer({
        label: "dunstkreis:shimmerParams",
        size: PARAMS_SIZE,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const own = shared
        ? null
        : device.createBuffer({
              label: "dunstkreis:shimmerCamera",
              size: CAMERA_SIZE,
              usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
          });
    const sampler = device.createSampler({
        label: "dunstkreis:shimmerLayer",
        magFilter: "linear",
        minFilter: "linear",
        addressModeU: "clamp-to-edge",
        addressModeV: "clamp-to-edge",
    });
    let params: ShimmerParams = {
        // A camera looking north with a 90° field of view at the target's own size, until the caller gives one.
        camera: { inverseViewProjection: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0], size: [0, 0] },
        direction: [0, 0, 1],
        reach: 180,
        seeing: {},
        timeS: 0,
        motion: 1,
        boiling: 1,
        dispersion: 1,
    };
    const data = new Float32Array(PARAMS_SIZE / 4);
    const sources = new WeakMap<GPUTexture, WeakMap<GPUTexture, GPUBindGroup>>();
    const targets = new WeakMap<GPUTexture, GPUBindGroup>();
    let destroyed = false;
    const alive = () => {
        if (destroyed) throw new Error("dunstkreis: the shimmer pass was destroyed");
    };

    const pass: ShimmerPass = {
        get memoryBytes() {
            return destroyed ? 0 : bytesOf(buffer, own);
        },
        update(changed = {}) {
            alive();
            params = { ...params, ...changed };
            data.set(params.direction, 0);
            data[3] = params.reach >= 180 ? 3 : 2 * Math.sin((Math.max(params.reach, 0) * DEG) / 2);
            data.set([params.timeS, params.motion, params.boiling, params.dispersion], 4);
            seeingUniformData(params.seeing, data.subarray(8, 16));
            device.queue.writeBuffer(buffer, 0, data);
            if (own) {
                const { camera } = params;
                const sized = camera.size[0] > 0 && camera.size[1] > 0;
                const packed = cameraData(sized ? camera : { ...camera, size: [1, 1] });
                if (!sized) packed.fill(0, CAMERA_OFFSETS.size / 4, CAMERA_OFFSETS.size / 4 + 2);
                device.queue.writeBuffer(own, 0, packed);
            }
        },
        encode(encoder, source, target, { air, timestampWrites }) {
            alive();
            if (target.format !== format)
                throw new Error(`dunstkreis: a target of format "${target.format}"; this pass writes "${format}"`);
            if (source === target || source.width !== target.width || source.height !== target.height) {
                throw new Error(
                    `dunstkreis: a source of ${source.width}x${source.height} for a target of ` +
                        `${target.width}x${target.height}; two textures of one size`,
                );
            }
            const byAir = sources.get(source) ?? new WeakMap<GPUTexture, GPUBindGroup>();
            sources.set(source, byAir);
            let from = byAir.get(air);
            if (!from) {
                from = device.createBindGroup({
                    label: "dunstkreis:shimmerSource",
                    layout: pipeline.getBindGroupLayout(0),
                    entries: [
                        { binding: 0, resource: { buffer } },
                        { binding: 1, resource: source.createView() },
                        { binding: 2, resource: sampler },
                        { binding: 3, resource: air.createView() },
                        { binding: 4, resource: { buffer: (shared ?? own) as GPUBuffer } },
                    ],
                });
                byAir.set(air, from);
            }
            let into = targets.get(target);
            if (!into) {
                into = device.createBindGroup({
                    label: "dunstkreis:shimmerTarget",
                    layout: pipeline.getBindGroupLayout(1),
                    entries: [{ binding: 0, resource: target.createView() }],
                });
                targets.set(target, into);
            }
            const compute = encoder.beginComputePass({
                label: "dunstkreis:shimmer",
                ...(timestampWrites && { timestampWrites }),
            });
            compute.setPipeline(pipeline);
            compute.setBindGroup(0, from);
            compute.setBindGroup(1, into);
            compute.dispatchWorkgroups(dispatch(target.width), dispatch(target.height));
            compute.end();
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            buffer.destroy();
            own?.destroy();
        },
    };
    pass.update();
    return pass;
}
