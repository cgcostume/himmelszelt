import { CONTRAILS_SIZE, contrailsData } from "./contrails.js";
import { HIGH_COVERED, thresholdOf } from "./coverage.js";
import type { HighSheet, LayeredParams } from "./layers.js";
import { DRIFT_PERIOD_KM, drift, evolutionAt, steppedS } from "./params.js";
import highmap from "./wgsl/highmap.comp.wgsl";
import highsheet from "./wgsl/highsheet.comp.wgsl";
import { airshade, cloudOutput, hz, noise, params as paramsWgsl } from "./wgsl/internal.js";

/** What a high sheet's pass is made with. */
export interface HighSheetOptions {
    /** Texels across the map, a power of two, 1024 by default: its levels halve down to one. Softened puffs look the
     *  same at any size, as their blur is in km; sharp ones and the veil's lines get finer with it. */
    mapSize?: number;
    /** How fast the billows creep, in m/s, 0.5 by default: free, as the map is not baked again for it. */
    billowSpeed?: number;
    /** The row of the sunlight table with the sun's light at the sheet's altitude, 2 by default: the high sheet's. */
    sunlightRow?: number;
}

/** What an update of the high sheet may take besides its parameters. */
export interface HighSheetUpdateOptions {
    /** Where the observer stands over the ground, in km east and north of where they started, there by default. */
    observerKm?: readonly [number, number];
    /** Timestamps around the bake, where the map is baked. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/** What the high sheet is read with: the frame's `GwParams` and `GwSunlight` as the voxel passes take them, a size. */
export interface HighSheetEncodeOptions {
    params: GPUBuffer;
    sunlight: GPUBuffer;
    width: number;
    height: number;
    timestampWrites?: GPUComputePassTimestampWrites;
}

/** The sheet of high cloud as a pass of its own: a map baked when its shape changes, read once per pixel. */
export interface HighSheetPass {
    /** The sheet as last read, rgba16float: its light in cd/m² as it reaches the eye, and in alpha what it lets through
     *  of what lies behind. Another texture after a change of size. */
    readonly texture: GPUTexture;
    /** Beside `texture`, r32float: what the sheet lets through of the sun's light to the ground where a pixel's ray
     *  ends there, 1 elsewhere, for the composition to dim the sun's share of the ground's light by, once for all. */
    readonly shadow: GPUTexture;
    /** The baked map with its levels, rgba8unorm, in the wind's frame: puffs, veil, broad field and billows' noise. */
    readonly map: GPUTexture;
    /** `GwHighSheet` as the sheet is read by, `wgsl.highsheet`'s: for a pass that reads the map itself. */
    readonly uniforms: GPUBuffer;
    /** The sheet's optical depth straight through over the ground around the observer, in red, rgba16float, as
     *  `encodeShade` last wrote it: for a pass that shades the air under it, laid out as `wgsl.airshade` lays out its maps. */
    readonly shade: GPUTexture;
    /** Bytes of the textures the pass holds: the map with its levels, the one it is combed through once a sheet is
     *  combed, and the output with its shadow. */
    readonly memoryBytes: number;
    /** Writes the uniforms and records the map's bake into `encoder` where its shape changed; returns whether so. */
    update(params: LayeredParams, encoder: GPUCommandEncoder, options?: HighSheetUpdateOptions): boolean;
    /** Records the sheet's read into `encoder`, into `texture` at the given size. */
    encode(encoder: GPUCommandEncoder, options: HighSheetEncodeOptions): void;
    /** Records the sheet's shade into `encoder`, into `shade`, `reachKm` each way from the observer. */
    encodeShade(encoder: GPUCommandEncoder, reachKm: number): void;
    destroy(): void;
}

/** Byte sizes of `GwHighModel` in highmap.comp.wgsl and `GwHighSheet` in highsheet.comp.wgsl. */
const MODEL_SIZE = 68;
const SHEET_SIZE = 120;
const MAP_TEXEL_BYTES = 4;
const OUTPUT_TEXEL_BYTES = 8 + 4;
const dispatch = (n: number) => Math.ceil(n / 8);
// Texels across the sheet's shade: a blur over the air beneath it, never finer than its puffs at a few km.
const SHADE_SIZE = 256;

/** `GwHighModel` packed: all the map is baked from. */
function modelData(s: HighSheet, p: LayeredParams, combStep: number): ArrayBuffer {
    const buffer = new ArrayBuffer(MODEL_SIZE);
    const f = new Float32Array(buffer);
    f.set([s.tileKm, evolutionAt(p.evolution, steppedS(p.timeS, p.evolutionEveryS), p.evolutionOffset)], 0);
    new Uint32Array(buffer)[2] = p.seed >>> 0;
    f.set([combStep, s.puffKm, s.elongation, s.rows, s.grain, s.ripples, s.rippleKm, s.curve], 3);
    f.set([s.ribs, s.ribKm, s.striation, s.stretch, s.trails, s.trailBend], 11);
    return buffer;
}

/** `GwHighSheet` packed: all the sheet is read by, pixel by pixel. */
function highSheetData(s: HighSheet, p: LayeredParams, observerKm: readonly [number, number], billowSpeed: number) {
    const f = new Float32Array(SHEET_SIZE / 4);
    const [east, north] = p.highWind;
    const speed = Math.hypot(east, north);
    const drifted = drift(p.highWind, p.timeS);
    f.set([s.altitudeKm, s.opticalDepth, s.tileKm, thresholdOf(HIGH_COVERED, s.coverage)], 0);
    f.set([speed > 0 ? east / speed : 1, speed > 0 ? north / speed : 0], 4);
    f.set([observerKm[0] - drifted[0], observerKm[1] - drifted[1]], 6);
    f.set([s.patchKm, s.bandStretch, (s.bandAngle * Math.PI) / 180, s.edge, s.softness, s.billows, s.billowKm], 8);
    const crept = ((billowSpeed * p.timeS) / 1000) % DRIFT_PERIOD_KM;
    f.set(
        [crept, s.relief, s.forwardG, p.clearingKm, p.clearingFromKm, s.flakes, s.flakeKm, s.striation, s.stretch],
        15,
    );
    f.set([s.reachKm, s.puffs], 24);
    f.set(p.clearingCenterKm ?? [0, 0], 26);
    f[28] = s.veil;
    return f;
}

/** The pass of the high sheet of a layered sky on `device`: `update` it with the sky, then `encode` it for a frame. */
export async function createHighSheet(device: GPUDevice, options: HighSheetOptions = {}): Promise<HighSheetPass> {
    const { mapSize = 1024, billowSpeed = 0.5, sunlightRow = 2 } = options;
    if (!Number.isInteger(Math.log2(mapSize))) throw new Error("gewoelk: the high sheet's map is a power of two");

    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    const levels = Math.log2(mapSize) + 1;
    const map = device.createTexture({
        label: "gewoelk:highMap",
        size: [mapSize, mapSize],
        format: "rgba8unorm",
        usage,
        mipLevelCount: levels,
    });
    const sampler = device.createSampler({
        addressModeU: "repeat",
        addressModeV: "repeat",
        magFilter: "linear",
        minFilter: "linear",
        mipmapFilter: "linear",
    });
    const uniform = (label: string, size: number) =>
        device.createBuffer({ label, size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const model = uniform("gewoelk:highModel", MODEL_SIZE);
    const sheet = uniform("gewoelk:highSheet", SHEET_SIZE);
    const streaks = uniform("gewoelk:contrails", CONTRAILS_SIZE);

    const mapModule = device.createShaderModule({ label: "gewoelk:highMap", code: [noise, highmap].join("\n") });
    const sheetModule = device.createShaderModule({
        label: "gewoelk:highSheet",
        code: [paramsWgsl, hz, airshade, cloudOutput("rgba16float"), highsheet].join("\n"),
    });
    const pipeline = (module: GPUShaderModule, entryPoint: string, constants?: Record<string, number>) =>
        device.createComputePipelineAsync({
            label: `gewoelk:${entryPoint}`,
            layout: "auto",
            compute: { module, entryPoint, ...(constants ? { constants } : {}) },
        });
    const [bakePipeline, combPipeline, mipPipeline, sheetPipeline, shadePipeline] = await Promise.all([
        pipeline(mapModule, "gwHighMapBake"),
        pipeline(mapModule, "gwHighMapComb"),
        pipeline(mapModule, "gwHighMapMip"),
        pipeline(sheetModule, "gwHighSheet", { GW_HIGH_SUNLIGHT_ROW: sunlightRow }),
        pipeline(sheetModule, "gwHighShadeBake"),
    ]);

    const bindGroup = (pipeline: GPUComputePipeline, entries: GPUBindGroupEntry[], group = 0) =>
        device.createBindGroup({ layout: pipeline.getBindGroupLayout(group), entries });
    const level = (i: number) => map.createView({ baseMipLevel: i, mipLevelCount: 1 });
    const modelEntry = { binding: 0, resource: { buffer: model } };
    const bakeGroup = bindGroup(bakePipeline, [modelEntry, { binding: 1, resource: level(0) }]);
    // What the map is combed into and back from, made once a sheet is combed: an even number of steps ends in the map.
    let combed: { texture: GPUTexture; groups: GPUBindGroup[] } | null = null;
    const combing = () => {
        const texture = device.createTexture({
            label: "gewoelk:highMapCombed",
            size: [mapSize, mapSize],
            format: "rgba8unorm",
            usage,
        });
        const groups = [
            [level(0), texture.createView()],
            [texture.createView(), level(0)],
        ].map(([read, written]) =>
            bindGroup(combPipeline, [
                modelEntry,
                { binding: 1, resource: written as GPUTextureView },
                { binding: 2, resource: read as GPUTextureView },
                { binding: 3, resource: sampler },
            ]),
        );
        return { texture, groups };
    };
    const mipGroups = Array.from({ length: levels - 1 }, (_, i) =>
        bindGroup(mipPipeline, [
            { binding: 1, resource: level(i + 1) },
            { binding: 2, resource: level(i) },
        ]),
    );
    const mapView = map.createView();

    const createOutput = (
        width: number,
        height: number,
        label = "highSheet",
        format: GPUTextureFormat = "rgba16float",
    ) => device.createTexture({ label: `gewoelk:${label}`, size: [width, height], format, usage });
    let output = createOutput(1, 1);
    let shadow = createOutput(1, 1, "highShadow", "r32float");
    let outputGroup: GPUBindGroup | null = null;
    // The group that takes the frame's uniforms, remade only when the caller hands in other buffers.
    let frameBuffers: readonly [GPUBuffer, GPUBuffer] | null = null;
    let frameGroup: GPUBindGroup | null = null;
    let baked = "";
    // The sheet's shade, made with its first `encodeShade`.
    let shade = createOutput(1, 1, "highShade");
    const shadeReach = uniform("gewoelk:highShadeReach", 16);
    let shadeGroups: [GPUBindGroup, GPUBindGroup] | null = null;

    return {
        get texture() {
            return output;
        },
        get shadow() {
            return shadow;
        },
        map,
        uniforms: sheet,
        get shade() {
            return shade;
        },
        get memoryBytes() {
            let texels = combed ? mapSize * mapSize : 0;
            for (let i = 0; i < levels; i++) texels += (mapSize >> i) ** 2;
            const shaded = shade.width * shade.height * 8;
            return texels * MAP_TEXEL_BYTES + output.width * output.height * OUTPUT_TEXEL_BYTES + shaded;
        },

        update(p, encoder, updateOptions = {}) {
            const { observerKm = [0, 0], timestampWrites } = updateOptions;
            const s = p.sky.high;
            device.queue.writeBuffer(sheet, 0, highSheetData(s, p, observerKm, billowSpeed));
            device.queue.writeBuffer(streaks, 0, contrailsData(p.contrails ?? [], observerKm));
            // No sheet, no map: it is baked once there is one to read it.
            if (!(s.coverage > 0)) return false;
            const data = modelData(s, p, (3 * mapSize) / 2048);
            const combs = 2 * Math.max(0, Math.round(s.combing / 2));
            const key = `${new Uint32Array(data).join()},${combs}`;
            if (key === baked) return false;
            baked = key;
            device.queue.writeBuffer(model, 0, data);
            const pass = encoder.beginComputePass({
                label: "gewoelk:highMap",
                ...(timestampWrites ? { timestampWrites } : {}),
            });
            pass.setPipeline(bakePipeline);
            pass.setBindGroup(0, bakeGroup);
            pass.dispatchWorkgroups(dispatch(mapSize), dispatch(mapSize));
            if (combs > 0) combed ??= combing();
            pass.setPipeline(combPipeline);
            for (let i = 0; i < combs; i++) {
                pass.setBindGroup(0, combed?.groups[i % 2] as GPUBindGroup);
                pass.dispatchWorkgroups(dispatch(mapSize), dispatch(mapSize));
            }
            pass.setPipeline(mipPipeline);
            mipGroups.forEach((group, i) => {
                pass.setBindGroup(0, group);
                pass.dispatchWorkgroups(dispatch(mapSize >> (i + 1)), dispatch(mapSize >> (i + 1)));
            });
            pass.end();
            return true;
        },

        encode(encoder, { params, sunlight, width, height, timestampWrites }) {
            const [across, down] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
            if (output.width !== across || output.height !== down) {
                output.destroy();
                shadow.destroy();
                output = createOutput(across, down);
                shadow = createOutput(across, down, "highShadow", "r32float");
                outputGroup = null;
            }
            outputGroup ??= bindGroup(
                sheetPipeline,
                [
                    { binding: 0, resource: output.createView() },
                    { binding: 1, resource: shadow.createView() },
                ],
                1,
            );
            if (!frameGroup || frameBuffers?.[0] !== params || frameBuffers[1] !== sunlight) {
                frameBuffers = [params, sunlight];
                frameGroup = bindGroup(sheetPipeline, [
                    { binding: 0, resource: { buffer: params } },
                    { binding: 1, resource: { buffer: sunlight } },
                    { binding: 2, resource: { buffer: sheet } },
                    { binding: 3, resource: mapView },
                    { binding: 4, resource: sampler },
                    { binding: 5, resource: { buffer: streaks } },
                ]);
            }
            const pass = encoder.beginComputePass({
                label: "gewoelk:highSheet",
                ...(timestampWrites ? { timestampWrites } : {}),
            });
            pass.setPipeline(sheetPipeline);
            pass.setBindGroup(0, frameGroup);
            pass.setBindGroup(1, outputGroup);
            pass.dispatchWorkgroups(dispatch(across), dispatch(down));
            pass.end();
        },

        encodeShade(encoder, reachKm) {
            if (shade.width !== SHADE_SIZE) {
                shade.destroy();
                shade = createOutput(SHADE_SIZE, SHADE_SIZE, "highShade");
                shadeGroups = [
                    bindGroup(shadePipeline, [
                        { binding: 2, resource: { buffer: sheet } },
                        { binding: 3, resource: mapView },
                        { binding: 4, resource: sampler },
                        { binding: 5, resource: { buffer: streaks } },
                        { binding: 6, resource: { buffer: shadeReach } },
                    ]),
                    bindGroup(shadePipeline, [{ binding: 2, resource: shade.createView() }], 1),
                ];
            }
            device.queue.writeBuffer(shadeReach, 0, new Float32Array([reachKm, 0, 0, 0]));
            const pass = encoder.beginComputePass({ label: "gewoelk:highShade" });
            pass.setPipeline(shadePipeline);
            pass.setBindGroup(0, shadeGroups?.[0] as GPUBindGroup);
            pass.setBindGroup(1, shadeGroups?.[1] as GPUBindGroup);
            pass.dispatchWorkgroups(dispatch(SHADE_SIZE), dispatch(SHADE_SIZE));
            pass.end();
        },

        destroy() {
            for (const texture of [map, combed?.texture, output, shadow, shade]) texture?.destroy();
            for (const buffer of [model, sheet, streaks, shadeReach]) buffer.destroy();
        },
    };
}
