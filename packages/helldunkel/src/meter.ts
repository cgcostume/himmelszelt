import { ev100FromLuminance, lowLightCompensation } from "./exposure.js";
import * as wgsl from "./wgsl/internal.js";

/** The bins of each of a meter's histograms, `HD_METER_BINS` in meter.comp.wgsl. */
export const METER_BINS = 2048;
/** How finely they tell values apart. */
export const METER_BINS_PER_STOP = 32;
/** The stop bin 0 is centered on: log2 of the value. It also holds all that is darker, and zero. */
export const METER_LOWEST_STOP = -32;
/** Readings that may be pending before a submit, each with its own slot of the parameters. */
const SLOTS = 64;

/** What share of the source lies in each bin, each histogram summing to 1. Bin i is centered on stop `lowest + i / perStop`. */
export interface MeterHistogram {
    red: Float64Array;
    green: Float64Array;
    blue: Float64Array;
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
    toBrighter: number;
    toDarker: number;
}

/** An EV100 `seconds` further towards its target, exponentially, so a large change starts fast and a small one stays calm. */
export function adaptEV100(current: number, target: number, seconds: number, adaptation: MeterAdaptation): number {
    const constant = target > current ? adaptation.toBrighter : adaptation.toDarker;
    return target + (current - target) * Math.exp(-seconds / Math.max(constant, 1e-3));
}

export interface MeterPassOptions<H extends MeterHistograms = "luminance"> {
    /**
     * What is metered: "cube" or "equirectangular", the whole sphere of such a map, each texel by its solid angle, or
     * "2d", an image evenly over its area. An equirectangular read as "2d" would count the zenith and the nadir far too much.
     */
    source: "cube" | "2d" | "equirectangular";
    /** Which histograms it counts, compiled in: "luminance" by default, half the time of "all" or less. */
    histograms?: H;
}

/**
 * Where a meter looks on a sphere, for what a camera calls center-weighted and spot metering: all of it within
 * `innerAngle` of `direction`, nothing past `outerAngle`, smoothly between, in radians.
 */
export interface MeterFocus {
    direction: readonly [number, number, number];
    innerAngle: number;
    outerAngle: number;
}

/** What one reading weighs and how it averages and adapts. */
export interface MeterReading extends MeterAverage {
    /** Where it looks on a sphere: not for "2d". */
    focus?: MeterFocus;
    /** What counts how much, in the red channel of any float or unorm 2D texture stretched over the source: not for "cube". */
    mask?: GPUTexture;
    /**
     * Counts at most about this many texels across, the rest skipped, each kept one anywhere in its cell, so a small bright
     * place still counts by the area it covers, on average. Every texel by default.
     */
    maxSize?: number;
    /** Lowers a dim scene's EV100 by `lowLightCompensation`, in `result` and `readEV100`, so night stays dark. Off by default. */
    lowLight?: boolean;
    /** Follows the last reading over this many seconds, in `result`'s `adapted`. Without it, `adapted` takes this reading. */
    adapt?: MeterAdaptation & { seconds: number };
}

/**
 * A light meter for what never changes or changes rarely, a loaded HDRI or a frame now and then. It counts every texel on
 * the GPU, so a Sun of a few texels counts as much as it covers. A renderer binds `result` in its own shader, with no round
 * trip; the histograms take one to the CPU.
 */
export interface MeterPass<H extends MeterHistograms = "luminance"> {
    /**
     * Records a reading of `source`, of the pass' kind with `TEXTURE_BINDING` usage, in cd/m² or any scale of it. Several
     * readings in one encoder or before one submit each keep their own options, up to 64: the sixty-fifth overwrites the
     * first one's. Each writes `result` and `counts` in turn: copy them in the encoder between two readings to keep the first.
     */
    encode(encoder: GPUCommandEncoder, source: GPUTexture, reading?: MeterReading): void;
    /** The reading on the GPU, for a storage binding: three f32, its luminance, its EV100 and the EV100 adapted towards it. */
    readonly result: GPUBuffer;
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
    /** Their average luminance, by `meteredLuminance` with `average`, a floor of 10 stops by default, whatever the reading asked. */
    readLuminance(average?: MeterAverage): Promise<number>;
    /**
     * The same as an EV100, lowered at low light if `lowLight` asks, off by default, whatever the reading asked. Only for
     * light in cd/m²: an image of relative values reads an EV100 as relative as they are.
     */
    readEV100(average?: MeterAverage & Pick<MeterReading, "lowLight">): Promise<number>;
    destroy(): void;
}

/** Creates the meter, its pipeline compiled without blocking. Reads any float format through `textureLoad`. */
export async function createMeterPass<H extends MeterHistograms = "luminance">(
    device: GPUDevice,
    options: MeterPassOptions<H>,
): Promise<MeterPass<H>> {
    const { source: kind, histograms = "luminance" } = options;
    const channels = histograms === "all" ? 5 : 1;
    const bytes = METER_BINS * channels * 4;
    // Laid out by hand, so the parameters bind by a dynamic offset: one bind group serves every slot of the ring.
    const COMPUTE = GPUShaderStage.COMPUTE;
    const slotEntry: GPUBindGroupLayoutEntry = {
        binding: 1,
        visibility: COMPUTE,
        buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 64 },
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
        code: [wgsl.exposure, wgsl.meter, wgsl.meterSource(kind)].join("\n"),
    });
    const constants = { HD_METER_CHANNELS: channels };
    const [pipeline, resolve] = await Promise.all([
        device.createComputePipelineAsync({
            label: "helldunkel:meter",
            layout: device.createPipelineLayout({ bindGroupLayouts: [countingLayout] }),
            compute: { module, entryPoint: "hdMeter", constants },
        }),
        device.createComputePipelineAsync({
            label: "helldunkel:meterResolve",
            layout: device.createPipelineLayout({ bindGroupLayouts: [resolveLayout] }),
            compute: { module, entryPoint: "hdMeterResolve", constants },
        }),
    ]);
    const result = device.createBuffer({
        label: "helldunkel:meterResult",
        size: 12,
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
    const slotStride = Math.max(64, device.limits.minUniformBufferOffsetAlignment);
    const params = device.createBuffer({
        label: "helldunkel:meterParams",
        size: SLOTS * slotStride,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const values = new Float32Array(16);
    let slot = 0;
    const slotted = { buffer: params, size: 64 };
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
    const readLuminance = async (average: MeterAverage = {}) => meteredLuminance(await readHistogram(), average);

    return {
        counts,
        result,
        encode(encoder, source, reading = {}) {
            const { focus, mask, adapt, maxSize, rangeStops = 10, percentiles } = reading;
            const stride = maxSize ? Math.max(Math.ceil(source.width / maxSize), 1) : 1;
            const texels = (source.width * source.height * (kind === "cube" ? 6 : 1)) / stride ** 2;
            const [x = 0, y = 0, z = 1] = focus?.direction ?? [];
            const length = Math.hypot(x, y, z) || 1;
            values.set([
                x / length,
                y / length,
                z / length,
                focus ? Math.cos(focus.innerAngle) : 2,
                focus ? Math.cos(focus.outerAngle) : 2,
                Math.floor(2 ** 31 / texels),
                percentiles ? percentiles[0] : -1,
                percentiles ? percentiles[1] : 1,
                rangeStops,
                adapt?.seconds ?? 0,
                adapt?.toBrighter ?? 0,
                adapt?.toDarker ?? 0,
                stride,
                reading.lowLight ? 1 : 0,
            ]);
            const offset = slot * slotStride;
            slot = (slot + 1) % SLOTS;
            device.queue.writeBuffer(params, offset, values);
            encoder.clearBuffer(counts);
            const pass = encoder.beginComputePass({ label: "helldunkel:meter" });
            pass.setPipeline(pipeline);
            pass.setBindGroup(0, countingFor(source, kind === "cube" ? allCount : (mask ?? allCount)), [offset]);
            pass.dispatchWorkgroups(
                Math.ceil(source.width / stride / 16),
                Math.ceil(source.height / stride / 16),
                kind === "cube" ? 6 : 1,
            );
            pass.setPipeline(resolve);
            pass.setBindGroup(0, resolving, [offset]);
            pass.dispatchWorkgroups(1);
            pass.end();
        },
        readHistogram,
        readLuminance,
        readEV100: async ({ lowLight, ...average } = {}) => {
            const luminance = await readLuminance(average);
            return ev100FromLuminance(luminance) - (lowLight ? lowLightCompensation(luminance) : 0);
        },
        destroy() {
            counts.destroy();
            result.destroy();
            allCount.destroy();
            params.destroy();
            for (const staging of stagings) staging.destroy();
        },
    };
}
