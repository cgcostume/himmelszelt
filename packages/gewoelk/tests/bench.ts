// What a cloud pass costs under Dawn: the GPU time of its frame by timestamps around every compute pass it records,
// and the memory it holds, as it reports it and as counted at the device.
import { type AnyPass, type CloudInputs, FIXED, type Model, makePass, type Output, updateWith } from "./reference.js";

const TEXEL_BYTES: Record<string, number> = {
    r8unorm: 1,
    r16float: 2,
    rg8unorm: 2,
    r32float: 4,
    r32uint: 4,
    rg16float: 4,
    rgba8unorm: 4,
    rg32float: 8,
    rgba16float: 8,
    rgba32float: 16,
};

function textureBytes(d: GPUTextureDescriptor): number {
    const [w, h = 1, layers = 1] = Array.isArray(d.size)
        ? d.size
        : [
              (d.size as GPUExtent3DDict).width,
              (d.size as GPUExtent3DDict).height,
              (d.size as GPUExtent3DDict).depthOrArrayLayers,
          ];
    let texels = 0;
    for (let mip = 0; mip < (d.mipLevelCount ?? 1); mip++)
        texels +=
            Math.max(1, w >> mip) *
            Math.max(1, h >> mip) *
            (d.dimension === "3d" ? Math.max(1, layers >> mip) : layers);
    return texels * (TEXEL_BYTES[d.format] ?? 4);
}

/** `device` as a pass sees it, every texture and buffer it makes counted until destroyed, mapped buffers left out. */
export function tracked(device: GPUDevice): { device: GPUDevice; live: () => number } {
    let live = 0;
    const hold = <T extends { destroy(): void }>(object: T, bytes: number): T => {
        live += bytes;
        const destroy = object.destroy.bind(object);
        let gone = false;
        object.destroy = () => {
            if (!gone) live -= bytes;
            gone = true;
            destroy();
        };
        return object;
    };
    const proxy = new Proxy(device, {
        get(target, property) {
            if (property === "createTexture")
                return (d: GPUTextureDescriptor) => hold(target.createTexture(d), textureBytes(d));
            if (property === "createBuffer")
                return (d: GPUBufferDescriptor) =>
                    hold(target.createBuffer(d), d.usage & GPUBufferUsage.MAP_READ ? 0 : d.size);
            const value = Reflect.get(target, property, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
    return { device: proxy, live: () => live };
}

// Every compute pass begun while a frame is stamped gets a pair of timestamps of its own.
// Room for 32 passes a frame; a query set holds at most 4096 timestamps, so 64 frames.
const SLOTS = 64;
let stamp: { querySet: GPUQuerySet; base: number; count: number } | null = null;
let patched = false;
function patch() {
    if (patched) return;
    patched = true;
    const begin = GPUCommandEncoder.prototype.beginComputePass;
    GPUCommandEncoder.prototype.beginComputePass = function (this: GPUCommandEncoder, d?: GPUComputePassDescriptor) {
        if (!stamp || d?.timestampWrites) return begin.call(this, d);
        if (stamp.count + 2 > SLOTS) throw new Error(`more than ${SLOTS / 2} compute passes in a frame`);
        const at = stamp.base + stamp.count;
        stamp.count += 2;
        const timestampWrites = {
            querySet: stamp.querySet,
            beginningOfPassWriteIndex: at,
            endOfPassWriteIndex: at + 1,
        };
        return begin.call(this, { ...d, timestampWrites });
    };
}

/** Records `record` into frames of their own, each stamped, and returns each frame's GPU time from its first pass'
 *  start to its last pass' end, in ms, and the passes it had. */
export async function timeFrames(
    device: GPUDevice,
    frames: number,
    record: (encoder: GPUCommandEncoder, frame: number) => Promise<void> | void,
): Promise<{ ms: number[]; passes: number[] }> {
    patch();
    if (SLOTS * frames > 4096) throw new Error(`at most ${4096 / SLOTS} frames at a time`);
    const querySet = device.createQuerySet({ type: "timestamp", count: SLOTS * frames });
    const resolve = device.createBuffer({
        size: SLOTS * frames * 8,
        usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
    });
    const read = device.createBuffer({
        size: SLOTS * frames * 8,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const counts: number[] = [];
    for (let frame = 0; frame < frames; frame++) {
        const encoder = device.createCommandEncoder();
        stamp = { querySet, base: frame * SLOTS, count: 0 };
        await record(encoder, frame);
        const { count } = stamp;
        stamp = null;
        counts.push(count / 2);
        if (count > 0) encoder.resolveQuerySet(querySet, frame * SLOTS, count, resolve, frame * SLOTS * 8);
        device.queue.submit([encoder.finish()]);
    }
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(resolve, 0, read, 0, SLOTS * frames * 8);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const stamps = new BigUint64Array(read.getMappedRange().slice(0));
    read.unmap();
    for (const b of [resolve, read]) b.destroy();
    querySet.destroy();
    const ms = counts.map((passes, frame) => {
        if (passes === 0) return 0;
        const of = Array.from(stamps.subarray(frame * SLOTS, frame * SLOTS + passes * 2));
        const first = of.reduce((a, b) => (b < a ? b : a));
        const last = of.reduce((a, b) => (b > a ? b : a));
        return Number(last - first) / 1e6;
    });
    return { ms, passes: counts };
}

export const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted.length === 0 ? Number.NaN : (sorted[Math.floor((sorted.length - 1) / 2)] as number);
};

export interface Cost {
    /** The steady frame's GPU time, update and encode, median of the timed frames, and its tenth and ninetieth. */
    ms: number;
    p10: number;
    p90: number;
    /** The compute passes a steady frame records. */
    passes: number;
    /** The GPU time of the update that built the weather, in its own submission. */
    buildMs: number;
    /** What the pass reports it holds, and what the device counted it to hold after the first frame, in MiB. */
    reportedMiB: number;
    heldMiB: number;
}

const MIB = 1024 * 1024;
export const FRAMES = { warmup: 10, timed: 41 };

/** A pass' cost at the bench's size: made on a counting device, built, warmed up, then timed frame by frame. */
export async function measure(
    device: GPUDevice,
    model: Model,
    inputs: CloudInputs,
    options: {
        output?: Output;
        extras?: { high?: boolean; deep?: boolean };
        made?: { p: AnyPass; live: () => number };
    } = {},
): Promise<Cost> {
    const { width, height } = FIXED.bench;
    const counted = options.made ? null : tracked(device);
    const made = options.made ?? {
        p: await makePass(
            counted?.device ?? device,
            model,
            options.output ?? "display",
            inputs.quality,
            options.extras,
        ),
        live: counted?.live ?? (() => 0),
    };
    const { p } = made;
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING;
    const target = device.createTexture({ size: [width, height], format: "rgba16float", usage });
    const background = device.createTexture({ size: [width, height], format: "rgba16float", usage });
    const encode = (encoder: GPUCommandEncoder) => {
        const shownOver = (options.output ?? "display") === "display" ? { background } : {};
        if (p.model === "voxel") p.pass.encode(encoder, target, shownOver);
        else p.pass.encode(encoder, target, shownOver);
    };
    const built = await timeFrames(device, 1, (encoder) =>
        updateWith(device, p, inputs, width, height, encoder).then(() => {}),
    );
    const all = await timeFrames(device, FRAMES.warmup + FRAMES.timed, async (encoder) => {
        await updateWith(device, p, inputs, width, height, encoder);
        encode(encoder);
    });
    await device.queue.onSubmittedWorkDone();
    const timed = all.ms.slice(FRAMES.warmup).sort((a, b) => a - b);
    const cost: Cost = {
        ms: median(timed),
        p10: timed[Math.floor(timed.length * 0.1)] as number,
        p90: timed[Math.floor(timed.length * 0.9)] as number,
        passes: all.passes.at(-1) ?? 0,
        buildMs: built.ms[0] ?? 0,
        reportedMiB: p.pass.memoryBytes / MIB,
        heldMiB: made.live() / MIB,
    };
    target.destroy();
    background.destroy();
    if (!options.made) p.pass.destroy();
    return cost;
}
