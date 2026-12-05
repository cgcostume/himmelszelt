import { ev100FromLuminance, lowLightCompensation } from "./exposure.js";
import { checkGpuFloat, type GpuFloat } from "./gpufloat.js";
import * as wgsl from "./wgsl/internal.js";

/** The bins of each of a meter's histograms, `HD_METER_BINS` in meter.comp.wgsl. */
export const METER_BINS = 2048;
/** How finely they tell values apart. */
export const METER_BINS_PER_STOP = 32;
/** The stop bin 0 is centered on: log2 of the value. It also holds all that is darker, and zero. */
export const METER_LOWEST_STOP = -32;
/** Readings that may be pending before a submit, each with its own slot of the parameters. */
const SLOTS = 64;
/** The bytes of one slot of the parameters, `HdMeterParams`. */
const PARAMS_BYTES = 80;
const DEGREES = Math.PI / 180;

/** What share of the source lies in each bin, each histogram summing to 1. Bin i is centered on stop `lowest + i / perStop`. */
export interface MeterHistogram {
    /** By each place's red channel. */
    red: Float64Array;
    /** By its green channel. */
    green: Float64Array;
    /** By its blue channel. */
    blue: Float64Array;
    /** By its luminance, Rec. 709's 0.2126 r + 0.7152 g + 0.0722 b: what a reading averages. */
    luminance: Float64Array;
    /** By each place's brightest channel: the first to clip to white, and the last to clip to black. */
    peak: Float64Array;
}

/**
 * Which histograms a meter counts: "luminance" alone, all a reading needs, or "all" five, for a figure that draws them.
 * Measured under Dawn on an RX 7900 XT, "all" takes 0.860 against 0.435 ms at 1920x1080, 2.605 against 0.889 ms on a
 * 4096x2048 panorama and 0.472 against 0.336 ms on a cube of 6 x 512, and its `counts` and each readback take 40 KB
 * instead of 8.
 */
export type MeterHistograms = "luminance" | "all";

/** The histograms of a meter counting `H`: luminance alone unless it counts "all", the others then absent, not zero. */
export type MeterHistogramOf<H extends MeterHistograms> = H extends "all"
    ? MeterHistogram
    : Pick<MeterHistogram, "luminance">;

/** How a histogram is averaged: a floor as a camera's range has one, or a filter as game engines take it. */
export interface MeterAverage {
    /** How far below the brightest percent of the places a place counts at most, in stops, 10 by default. */
    rangeStops?: number;
    /** Instead of that floor, the shares of the darkest and of the brightest to leave out, as `[0.1, 0.9]` keeps the middle. */
    percentiles?: readonly [number, number];
}

/**
 * The geometric mean of a histogram's luminance, one value for a scene of a few bright and many dark places. By default as
 * a camera's averaging meter takes it, each place at most `rangeStops` below the brightest percent of them: a black place
 * would otherwise pull the mean as far as it likes, and a single lamp or Sun would lift that floor over all the rest. With
 * `percentiles`, the mean of what lies between them. Zero when nothing is lit.
 */
export function meteredLuminance(
    { luminance }: Pick<MeterHistogram, "luminance">,
    { rangeStops = 10, percentiles }: MeterAverage = {},
): number {
    const stop = (bin: number) => METER_LOWEST_STOP + bin / METER_BINS_PER_STOP;
    const total = luminance.reduce((sum, share) => sum + share, 0);
    let [sum, mean, weight] = [0, 0, 0];
    if (percentiles) {
        const [from, to] = [percentiles[0] * total, percentiles[1] * total];
        for (let bin = 0; bin < METER_BINS; ++bin) {
            const share = luminance[bin] as number;
            const kept = Math.max(Math.min(sum + share, to) - Math.max(sum, from), 0);
            if (bin > 0) {
                mean += kept * stop(bin);
                weight += kept;
            }
            sum += share;
        }
    } else {
        let bright = 0;
        for (let bin = 0; bin < METER_BINS && sum < 0.99 * total; ++bin) {
            sum += luminance[bin] as number;
            bright = bin;
        }
        if (bright === 0) return 0;
        const floor = stop(bright) - rangeStops;
        for (let bin = 0; bin < METER_BINS; ++bin) {
            mean += (luminance[bin] as number) * Math.max(stop(bin), floor);
            weight += luminance[bin] as number;
        }
    }
    return weight > 0 ? 2 ** (mean / weight) : 0;
}

/** How fast an exposure follows its reading: time constants in seconds, towards a brighter and towards a darker scene. */
export interface MeterAdaptation {
    /** Towards a brighter scene, 0.4 s by default, the rods' time constant of Krawczyk et al. 2005. */
    toBrighter: number;
    /** Towards a darker scene, 1.5 s by default: the eye, too, adapts to the dark more slowly, if over minutes. */
    toDarker: number;
}

/** The time constants an exposure follows by when none are given. */
export const DEFAULT_ADAPTATION: Readonly<MeterAdaptation> = Object.freeze({ toBrighter: 0.4, toDarker: 1.5 });

/** An EV100 `seconds` further towards its target, exponentially, so a large change starts fast and a small one stays calm. */
export function adaptEV100(
    current: number,
    target: number,
    seconds: number,
    adaptation: Partial<MeterAdaptation> = {},
): number {
    const { toBrighter, toDarker } = { ...DEFAULT_ADAPTATION, ...adaptation };
    const constant = target > current ? toBrighter : toDarker;
    return target + (current - target) * Math.exp(-seconds / Math.max(constant, 1e-3));
}

/** What a meter is made for. */
export interface MeterPassOptions<H extends MeterHistograms = "luminance"> {
    /**
     * What is metered: "cube" or "equirectangular", the whole sphere of such a map, each texel by its solid angle, or
     * "2d", an image evenly over its area. An equirectangular read as "2d" would count the zenith and the nadir far too much.
     */
    source: "cube" | "2d" | "equirectangular";
    /** Which histograms it counts, compiled in: "luminance" by default, half the time of "all" or less. */
    histograms?: H;
    /**
     * For "cube": the cube map is cubified, laid out by rundbild's `rbSphereFromCube` as dunstkreis' and rundbild's
     * `cubify` write it, and each texel counts by that mapping's solid angle. False by default, a plain cube map.
     */
    cubified?: boolean;
}

/**
 * Where a meter looks on a sphere, for what a camera calls center-weighted and spot metering: all of it within
 * `innerRadius` degrees of `direction`, nothing past `outerRadius`, smoothly between. The radians under the old names,
 * `MeterFocusRadians`, are deprecated: kept until the site uses degrees, then gone from the union.
 */
export type MeterFocus =
    | {
          /** Where it looks: ENU, any length. */
          direction: readonly [number, number, number];
          /** The angular radius in degrees within which everything counts fully. */
          innerRadius: number;
          /** The angular radius in degrees past which nothing counts. */
          outerRadius: number;
      }
    | MeterFocusRadians;

/** @deprecated `MeterFocus` in radians, under the names it had: `innerRadius` and `outerRadius` take degrees. */
export interface MeterFocusRadians {
    direction: readonly [number, number, number];
    innerAngle: number;
    outerAngle: number;
}

/**
 * A camera's metering for a view along `direction`, ENU, of a vertical field of view of `fov` degrees: "center", fully
 * within half of the frame's half height and fading out by its corner, twice the half height away, or "spot", the
 * middle 26 % of the half height and a tenth beyond. Radii by the view's projection, so they hold at any `fov`.
 */
export function meterFocusFromFov(
    direction: readonly [number, number, number],
    fov: number,
    metering: "center" | "spot",
): Extract<MeterFocus, { innerRadius: number }> {
    const reach = (share: number) => Math.atan(share * Math.tan((fov / 2) * DEGREES)) / DEGREES;
    const innerRadius = reach(metering === "spot" ? 0.26 : 0.5);
    return { direction, innerRadius, outerRadius: metering === "spot" ? innerRadius * 1.1 : reach(2) };
}

/** What one reading weighs and how it averages and adapts. */
export interface MeterReading extends MeterAverage {
    /** Where it looks on a sphere, the whole source by default; throws on "2d". */
    focus?: MeterFocus;
    /** What counts how much, the red channel of a float or unorm 2D texture stretched over the source; throws on "cube". */
    mask?: GPUTexture;
    /**
     * Counts at most about this many texels across, one in each cell of the rest, anywhere in the cell, so a small
     * bright place still counts by the area it covers, on average. Every texel by default. 256 for auto exposure each
     * frame: a frame of any size then costs some 0.01 ms, and its reading moves by a few hundredths of a stop with `frame`.
     * The counts are integers, a share of 1 worth 2^31 over the texels counted: above some 16K by 8K texels, a `focus`
     * or `mask` weight under 1/32 rounds to nothing, above 8K by 4K one under 1/128. Thin such a source.
     */
    maxSize?: number;
    /** Moves the texel each cell of a thinned reading counts: the frame's number, so no place is missed for long. 0. */
    frame?: number;
    /**
     * What the source holds cd/m² multiplied by, 1 by default: for pre-exposed light the exposure it was drawn with, as a
     * number or as the camera's float on the GPU (`FRAME.md` R3.2). `result` then holds cd/m² and an absolute EV100.
     */
    exposure?: number | GpuFloat;
    /** Lowers a dim scene's EV100 by `lowLightCompensation`, in `result` and `readEV100`, so night stays dark. Off by default. */
    lowLight?: boolean;
    /**
     * Follows the last reading over `seconds`, in `result`'s `adapted`, by `toBrighter` and `toDarker`, each
     * `DEFAULT_ADAPTATION`'s by default. Without it, `adapted` takes this reading.
     */
    adapt?: Partial<MeterAdaptation> & { seconds: number };
    /** Timestamps of the reading's compute pass, which counts and resolves. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/**
 * How a read on the CPU averages, and what the source holds cd/m² multiplied by, as `MeterReading.exposure`, 1 by
 * default: a float on the GPU is read back with the counts.
 */
export interface MeterReadOptions extends MeterAverage {
    exposure?: number | GpuFloat;
}

/**
 * A light meter, for a loaded HDRI, a frame now and then, or thinned to `maxSize` 256 a frame for auto exposure. It
 * counts on the GPU, so a Sun of a few texels counts as much as it covers. A renderer binds `result` in its own shader,
 * or hands `ev100` to `createExposurePass`, with no round trip; the histograms take one to the CPU.
 */
export interface MeterPass<H extends MeterHistograms = "luminance"> {
    /**
     * Records a reading of `source`, of the pass' kind with `TEXTURE_BINDING` usage, in cd/m² or an `exposure` of it, any
     * float format, read by `textureLoad`. A "cube" is bound as a `2d-array` view, which compatibility mode does not
     * allow. Several readings in one encoder or before one submit each keep their own options, up to 64: the
     * sixty-fifth overwrites the first one's. Each writes `result` and `counts` in turn: copy them in the encoder
     * between two readings to keep the first. A very large source is best thinned, see `maxSize`.
     */
    encode(encoder: GPUCommandEncoder, source: GPUTexture, reading?: MeterReading): void;
    /** The reading on the GPU, for a storage binding: 16 bytes, `HdMeterResult` of `wgsl.meterResult`. */
    readonly result: GPUBuffer;
    /** The reading's EV100 in `result`, byte 4, for `createExposurePass` to follow. */
    readonly ev100: GpuFloat;
    /**
     * The counts of the reading recorded last, for a shader that draws them without a round trip, in a fixed-point weight:
     * `METER_BINS` u32 of luminance, or with "all" each of red, green, blue, luminance and the brightest channel, in that order.
     */
    readonly counts: GPUBuffer;
    /**
     * The histograms of the reading submitted last before the call: its counts are copied then, so later readings leave
     * them alone. Calls may overlap, each reads its own copy.
     */
    readHistogram(): Promise<MeterHistogramOf<H>>;
    /** Their average luminance in cd/m², by `meteredLuminance` with `options`, whatever the reading asked. */
    readLuminance(options?: MeterReadOptions): Promise<number>;
    /** The same as an EV100, lowered at low light if `lowLight` asks, off by default, whatever the reading asked. */
    readEV100(options?: MeterReadOptions & Pick<MeterReading, "lowLight">): Promise<number>;
    /** Frees the meter's buffers; idempotent, and any later call throws. */
    destroy(): void;
}

/** Creates the meter, its pipelines compiled without blocking. */
export async function createMeterPass<H extends MeterHistograms = "luminance">(
    device: GPUDevice,
    options: MeterPassOptions<H>,
): Promise<MeterPass<H>> {
    const { source: kind, histograms = "luminance", cubified = false } = options;
    if (cubified && kind !== "cube") throw new Error(`helldunkel: cubified for a "${kind}" source; only for "cube"`);
    const channels = histograms === "all" ? 5 : 1;
    const bytes = METER_BINS * channels * 4;
    // Laid out by hand, so the parameters bind by a dynamic offset: one bind group serves every slot of the ring.
    const COMPUTE = GPUShaderStage.COMPUTE;
    const slotEntry: GPUBindGroupLayoutEntry = {
        binding: 1,
        visibility: COMPUTE,
        buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: PARAMS_BYTES },
    };
    const countsEntry: GPUBindGroupLayoutEntry = { binding: 2, visibility: COMPUTE, buffer: { type: "storage" } };
    const texture = (binding: number, viewDimension: GPUTextureViewDimension): GPUBindGroupLayoutEntry => ({
        binding,
        visibility: COMPUTE,
        texture: { sampleType: "unfilterable-float", viewDimension },
    });
    const countingLayout = device.createBindGroupLayout({
        label: "helldunkel:meter",
        entries:
            kind === "cube"
                ? [texture(0, "2d-array"), slotEntry, countsEntry]
                : [texture(0, "2d"), slotEntry, countsEntry, texture(3, "2d")],
    });
    const resolveLayout = device.createBindGroupLayout({
        label: "helldunkel:meterResolve",
        entries: [slotEntry, countsEntry, { binding: 4, visibility: COMPUTE, buffer: { type: "storage" } }],
    });
    const module = device.createShaderModule({
        label: "helldunkel:meter",
        code: [wgsl.exposure, wgsl.meterResult, wgsl.meter, wgsl.meterSource(kind)].join("\n"),
    });
    const constants = { HD_METER_CHANNELS: channels };
    const [pipeline, resolve] = await Promise.all([
        device.createComputePipelineAsync({
            label: "helldunkel:meter",
            layout: device.createPipelineLayout({ bindGroupLayouts: [countingLayout] }),
            compute: {
                module,
                entryPoint: "hdMeter",
                constants: kind === "cube" ? { ...constants, HD_METER_CUBIFIED: cubified ? 1 : 0 } : constants,
            },
        }),
        device.createComputePipelineAsync({
            label: "helldunkel:meterResolve",
            layout: device.createPipelineLayout({ bindGroupLayouts: [resolveLayout] }),
            compute: { module, entryPoint: "hdMeterResolve", constants },
        }),
    ]);
    const result = device.createBuffer({
        label: "helldunkel:meterResult",
        size: 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    const allCount = device.createTexture({
        size: [1, 1],
        format: "r8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture({ texture: allCount }, new Uint8Array([255]), { bytesPerRow: 1 }, [1, 1]);
    const counts = device.createBuffer({
        label: "helldunkel:meter",
        size: bytes,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    // A ring of slots, never restarted, so that a second reading before the submit does not overwrite the first one's.
    const slotStride = Math.max(PARAMS_BYTES, device.limits.minUniformBufferOffsetAlignment);
    const params = device.createBuffer({
        label: "helldunkel:meterParams",
        size: SLOTS * slotStride,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const values = new ArrayBuffer(PARAMS_BYTES);
    const floats = new Float32Array(values);
    const words = new Uint32Array(values);
    let slot = 0;
    let destroyed = false;
    const alive = () => {
        if (destroyed) throw new Error("helldunkel: the meter was destroyed");
    };
    const slotted = { buffer: params, size: PARAMS_BYTES };
    const resolving = device.createBindGroup({
        layout: resolveLayout,
        entries: [
            { binding: 1, resource: slotted },
            { binding: 2, resource: { buffer: counts } },
            { binding: 4, resource: { buffer: result } },
        ],
    });
    // A source seen before, under the same mask, reuses its bind group: a reading each frame creates no objects.
    const counting = new WeakMap<GPUTexture, WeakMap<GPUTexture, GPUBindGroup>>();
    const countingFor = (source: GPUTexture, mask: GPUTexture) => {
        let byMask = counting.get(source);
        if (!byMask) {
            byMask = new WeakMap();
            counting.set(source, byMask);
        }
        let group = byMask.get(mask);
        if (!group) {
            group = device.createBindGroup({
                layout: countingLayout,
                entries: [
                    { binding: 0, resource: source.createView({ dimension: kind === "cube" ? "2d-array" : "2d" }) },
                    { binding: 1, resource: slotted },
                    { binding: 2, resource: { buffer: counts } },
                    ...(kind === "cube" ? [] : [{ binding: 3, resource: mask.createView() }]),
                ],
            });
            byMask.set(mask, group);
        }
        return group;
    };
    // A buffer maps for one read at a time: an overlapping read takes another, and each goes back for the next.
    const stagings: GPUBuffer[] = [];
    const idle: GPUBuffer[] = [];

    const readHistogram = async (): Promise<MeterHistogramOf<H>> => {
        alive();
        let staging = idle.pop();
        if (!staging) {
            staging = device.createBuffer({
                label: "helldunkel:meterReadback",
                size: bytes,
                usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
            });
            stagings.push(staging);
        }
        const encoder = device.createCommandEncoder({ label: "helldunkel:meterReadback" });
        encoder.copyBufferToBuffer(counts, 0, staging, 0, bytes);
        device.queue.submit([encoder.finish()]);
        try {
            await staging.mapAsync(GPUMapMode.READ);
        } catch (error) {
            idle.push(staging);
            throw error;
        }
        const raw = new Uint32Array(staging.getMappedRange());
        const channel = (c: number) => {
            const bins = Float64Array.from(raw.subarray(c * METER_BINS, (c + 1) * METER_BINS));
            const total = bins.reduce((sum, count) => sum + count, 0) || 1;
            return bins.map((count) => count / total);
        };
        const histogram = (
            channels === 1
                ? { luminance: channel(0) }
                : { red: channel(0), green: channel(1), blue: channel(2), luminance: channel(3), peak: channel(4) }
        ) as MeterHistogramOf<H>;
        staging.unmap();
        idle.push(staging);
        return histogram;
    };
    const readFloat = async (exposure: GpuFloat) => {
        checkGpuFloat(exposure, "the meter's exposure", GPUBufferUsage.COPY_SRC);
        const { buffer, offset = 0 } = exposure;
        const staging = device.createBuffer({
            label: "helldunkel:meterExposureReadback",
            size: 4,
            usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
        });
        try {
            const encoder = device.createCommandEncoder({ label: "helldunkel:meterReadback" });
            encoder.copyBufferToBuffer(buffer, offset, staging, 0, 4);
            device.queue.submit([encoder.finish()]);
            await staging.mapAsync(GPUMapMode.READ);
            const [value = 1] = new Float32Array(staging.getMappedRange().slice(0));
            return value;
        } finally {
            staging.destroy();
        }
    };
    const readLuminance = async ({ exposure = 1, ...average }: MeterReadOptions = {}) => {
        const [histogram, scale] = await Promise.all([
            readHistogram(),
            typeof exposure === "number" ? exposure : readFloat(exposure),
        ]);
        return meteredLuminance(histogram, average) / scale;
    };

    return {
        counts,
        result,
        ev100: { buffer: result, offset: 4 },
        encode(encoder, source, reading = {}) {
            alive();
            const { focus, mask, adapt, maxSize, rangeStops = 10, percentiles, exposure = 1, frame = 0 } = reading;
            if (focus && kind === "2d") throw new Error(`helldunkel: a focus on a "2d" source; only on a sphere`);
            if (mask && kind === "cube") throw new Error(`helldunkel: a mask on a "cube" source; not for a cube`);
            const stride = maxSize ? Math.max(Math.ceil(source.width / maxSize), 1) : 1;
            const layers = kind === "cube" ? 6 : 1;
            const cells = [Math.ceil(source.width / stride), Math.ceil(source.height / stride)] as const;
            const texels = cells[0] * cells[1] * layers;
            // About 64 cells an invocation for a large source, one for a small one: few histograms to merge, yet
            // enough workgroups to fill the GPU.
            const reach = Math.min(Math.max(Math.round(Math.sqrt(texels / (256 * 64))), 1), 8);
            const [x = 0, y = 0, z = 1] = focus?.direction ?? [];
            const length = Math.hypot(x, y, z) || 1;
            const [inner, outer] = !focus
                ? [undefined, undefined]
                : "innerRadius" in focus
                  ? [focus.innerRadius * DEGREES, focus.outerRadius * DEGREES]
                  : [focus.innerAngle, focus.outerAngle];
            const { toBrighter, toDarker } = { ...DEFAULT_ADAPTATION, ...adapt };
            if (typeof exposure !== "number") checkGpuFloat(exposure, "the meter's exposure", GPUBufferUsage.COPY_SRC);
            floats.set([
                x / length,
                y / length,
                z / length,
                inner === undefined ? 2 : Math.cos(inner),
                outer === undefined ? 2 : Math.cos(outer),
                Math.floor(2 ** 31 / texels),
                percentiles ? percentiles[0] : -1,
                percentiles ? percentiles[1] : 1,
                rangeStops,
                adapt?.seconds ?? 0,
                toBrighter,
                toDarker,
                typeof exposure === "number" ? exposure : 1,
                stride,
                reading.lowLight ? 1 : 0,
            ]);
            words[15] = frame >>> 0;
            words[16] = reach;
            const offset = slot * slotStride;
            slot = (slot + 1) % SLOTS;
            device.queue.writeBuffer(params, offset, values);
            if (typeof exposure !== "number")
                encoder.copyBufferToBuffer(exposure.buffer, exposure.offset ?? 0, params, offset + 48, 4);
            encoder.clearBuffer(counts);
            const pass = encoder.beginComputePass({
                label: "helldunkel:meter",
                ...(reading.timestampWrites && { timestampWrites: reading.timestampWrites }),
            });
            pass.setPipeline(pipeline);
            pass.setBindGroup(0, countingFor(source, kind === "cube" ? allCount : (mask ?? allCount)), [offset]);
            pass.dispatchWorkgroups(Math.ceil(cells[0] / (16 * reach)), Math.ceil(cells[1] / (16 * reach)), layers);
            pass.setPipeline(resolve);
            pass.setBindGroup(0, resolving, [offset]);
            pass.dispatchWorkgroups(1);
            pass.end();
        },
        readHistogram,
        readLuminance,
        readEV100: async ({ lowLight, ...options } = {}) => {
            const luminance = await readLuminance(options);
            return ev100FromLuminance(luminance) - (lowLight ? lowLightCompensation(luminance) : 0);
        },
        destroy() {
            if (destroyed) return;
            destroyed = true;
            counts.destroy();
            result.destroy();
            allCount.destroy();
            params.destroy();
            for (const staging of stagings) staging.destroy();
        },
    };
}
