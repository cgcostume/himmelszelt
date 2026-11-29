// The benchmark behind the chapter's "What it costs", for `scripts/bench.mjs helldunkel`: the display pass, the tone
// curve with its dither, and the light meter, each timed on the GPU's own clock, the cases in turn round after round, and
// the GPU memory each holds, counted from the buffers and textures it makes.
import { createDisplayPass, createMeterPass } from "@himmelszelt/helldunkel";
import {
    type BenchOptions,
    type CostRow,
    type CostsResult,
    codeBytes,
    counting,
    interleaved,
    timeFrames,
} from "../bench";
import { gpu, gpuDevice } from "../dunstkreis/atmosphere";
import { COST_ROWS, type CostKey } from "./cost-rows";

const CODE = import.meta.glob("../../../../packages/helldunkel/dist/*.js", { query: "?raw", import: "default" });

export async function bench(options: BenchOptions): Promise<CostsResult & { code: number }> {
    const device = gpuDevice();
    const textures: GPUTexture[] = [];
    const texture = (
        width: number,
        height: number,
        format: GPUTextureFormat,
        usage: number,
        layers = 1,
    ): GPUTexture => {
        const made = device.createTexture({
            label: "sternwarte:costs",
            size: { width, height, depthOrArrayLayers: layers },
            format,
            usage,
        });
        textures.push(made);
        return made;
    };
    const SOURCE = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
    // A light that varies over the image as a photograph's might: ten stops from corner to corner, and a grain of some
    // tenths of a stop per channel, so the curve and the meter see a scene and not one value.
    const halves = new Uint16Array(1 << 12);
    for (let i = 0; i < halves.length; i++) {
        const bits = new Uint32Array(new Float32Array([2 ** ((10 * i) / halves.length - 7)]).buffer)[0] ?? 0;
        halves[i] = ((bits >> 16) & 0x8000) | ((((bits >> 23) & 0xff) - 112) << 10) | ((bits >> 13) & 0x3ff);
    }
    const sources = new Map<string, GPUTexture>();
    const sourceOf = (width: number, height: number, layers = 1) => {
        const key = `${width} ${height} ${layers}`;
        let made = sources.get(key);
        if (!made) {
            made = texture(width, height, "rgba16float", SOURCE, layers);
            const plane = new Uint16Array(width * height * 4);
            let seed = 1;
            const grain = () => {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                return (seed >>> 24) - 128;
            };
            for (let y = 0; y < height; y++)
                for (let x = 0; x < width; x++) {
                    const at = Math.floor(((x + y) / (width + height)) * (halves.length - 129)) + 64;
                    const i = (y * width + x) * 4;
                    plane[i] = halves[at + (grain() >> 1)] ?? 0;
                    plane[i + 1] = halves[at + (grain() >> 1)] ?? 0;
                    plane[i + 2] = halves[at + (grain() >> 1)] ?? 0;
                    plane[i + 3] = 0x3c00;
                }
            for (let layer = 0; layer < layers; layer++)
                device.queue.writeTexture(
                    { texture: made, origin: { x: 0, y: 0, z: layer } },
                    plane,
                    { bytesPerRow: width * 8, rowsPerImage: height },
                    { width, height },
                );
            sources.set(key, made);
        }
        return made;
    };

    const memory: Partial<Record<CostKey, number>> = {};
    // The display pass, Neutral and blue noise dither into 8 bits: what it holds is its parameters and the blue noise.
    const toneCount = counting(device);
    const display = await createDisplayPass(toneCount.device);
    const toneFrame = (width: number, height: number) => {
        const source = sourceOf(width, height);
        const target = texture(width, height, "rgba8unorm", GPUTextureUsage.STORAGE_BINDING);
        return () => {
            const encoder = device.createCommandEncoder();
            display.encode(encoder, source, target);
            device.queue.submit([encoder.finish()]);
        };
    };
    memory.tone1080 = memory.tone2160 = toneCount.total();

    // The meter, every texel counted: over a cube map as the sky lights a scene with, 512 a face, and over an HDRI of 4K.
    const meterFrame = async (key: CostKey, kind: "cube" | "equirectangular", source: GPUTexture) => {
        const count = counting(device);
        const meter = await createMeterPass(count.device, { source: kind });
        memory[key] = count.total();
        const frame = () => {
            const encoder = device.createCommandEncoder();
            meter.encode(encoder, source);
            device.queue.submit([encoder.finish()]);
        };
        return { frame, destroy: () => meter.destroy() };
    };
    const meters = [
        await meterFrame("meterCube", "cube", sourceOf(512, 512, 6)),
        await meterFrame("meterHdri", "equirectangular", sourceOf(4096, 2048)),
    ];

    const frames: Record<CostKey, () => void> = {
        tone1080: toneFrame(1920, 1080),
        tone2160: toneFrame(3840, 2160),
        meterCube: meters[0]?.frame ?? (() => {}),
        meterHdri: meters[1]?.frame ?? (() => {}),
    };
    const cases = (options.cases as CostKey[] | undefined) ?? [...COST_ROWS];
    const measured = await interleaved(
        cases,
        options.rounds,
        async (key) => {
            const ms = await timeFrames(device, frames[key], options);
            if (ms !== null) options.progress?.(`${key} ${ms.toFixed(4)} ms`);
            return ms === null ? null : { ms };
        },
        options.progress,
    );
    for (const pass of meters) pass.destroy();
    display.destroy();
    for (const made of textures) made.destroy();

    const rows: Record<string, CostRow> = {};
    for (const key of cases) rows[key] = { ms: measured.get(key)?.ms, memory: memory[key] };
    return {
        gpu: gpu.adapterName ?? "unknown",
        rounds: options.rounds,
        frames: options.frames,
        warmup: options.warmup,
        rows,
        code: await codeBytes(CODE),
    };
}
