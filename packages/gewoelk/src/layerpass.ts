import { blueNoiseTexture } from "@himmelszelt/helldunkel";
import { LAYER_COVERED, TOWERS_COVERED, thresholdOf } from "./coverage.js";
import type { CloudLayer, LayeredParams } from "./layers.js";
import { drift, evolutionAt, steppedS } from "./params.js";
import { rainbowTable, rainExtinction } from "./rainbow.js";
import { checkSoftness, edgeScale } from "./softness.js";
import * as wgsl from "./wgsl/internal.js";
import layermap from "./wgsl/layermap.comp.wgsl";
import layers from "./wgsl/layers.comp.wgsl";
import sunmapPass from "./wgsl/sunmap.comp.wgsl";

/**
 * The layered model's march: three layers of cloud, each read from a map of its own, marched together per pixel with
 * no volume built first. It writes the layers alone, as the voxel march writes its cloudscape, from the same frame
 * uniform and sunlight table, for a compose pass that takes either.
 */

/** How the layers are marched and lit. Lengths in km. */
export interface LayerMarchSettings {
    /** The first step's length, and how steps grow with the distance, per km. */
    stepKm: number;
    stepGrowth: number;
    /** How far the march goes through the layers. */
    reachKm: number;
    /** The distance at which a cloud has faded to 1/e into the horizon's light: the air in between. */
    fadeKm: number;
    /** One tile of the detail noise. */
    noiseKm: number;
    /** Each further order of scattering's share of the one before, 0 for single scattering alone. */
    multiScatter: number;
    /** What the sky's and the ground's light on the clouds is multiplied by. */
    ambient: number;
    /**
     * Whether a ray's jitter is helldunkel's blue noise, the same every frame, not interleaved gradient noise: grain
     * without a lattice at the clouds' edges, where a few steps decide what a ray sees. True by default.
     */
    blueNoise: boolean;
}

/** The march's settings as the research figure's sliders had them. */
export const DEFAULT_LAYER_MARCH: LayerMarchSettings = {
    stepKm: 0.06,
    stepGrowth: 0.03,
    reachKm: 200,
    fadeKm: 90,
    noiseKm: 1.6,
    multiScatter: 0.6,
    ambient: 1,
    blueNoise: true,
};

/** What a layer march is created with: its settings, and what cannot change afterwards. */
export interface LayerMarchOptions extends Partial<LayerMarchSettings> {
    /** Texels across a layer's map, 512 by default. */
    mapSize?: number;
    /** A detail noise to share, as a cloud pass' `detailTexture`; without, the march makes its own, 128 texels a side. */
    detail?: GPUTexture;
    /** Steps a ray takes at most, 128 by default. */
    maxSteps?: number;
    /** The blue noise the rays are jittered by where `blueNoise` is set, helldunkel's `blueNoiseTexture(device)` by default. */
    blueNoiseTexture?: GPUTexture;
    /** The deep layer's sun map: the sun's rays across it, 256 by default, and the slices along each, a multiple of 4, 8 by default. */
    sunMap?: { size?: number; slices?: number };
}

/** What an update may change besides the sky. */
export interface LayerUpdateOptions {
    /** Settings of the march to change, kept from then on. */
    settings?: Partial<LayerMarchSettings>;
    /** Where the observer stands over the ground the layers were laid out on, km east and north; kept, [0, 0] at first. */
    observerKm?: readonly [number, number];
    /** Timestamps around the maps' bake, where one runs. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/** A frame's inputs to the march: the voxel march's uniform and sunlight table, and the size to march at. */
export interface LayerEncodeOptions {
    /** `GwParams`, as `paramsData` packs it, and `GwSunlight`, as `sunlightData` does: uniform buffers. */
    params: GPUBuffer;
    sunlight: GPUBuffer;
    width: number;
    height: number;
    /** The caller's scene, as the passes' `EncodeOptions.scene`: the march ends at its surfaces. */
    scene?: GPUTexture;
    /** Timestamps around the pass, for timing it. */
    timestampWrites?: GPUComputePassTimestampWrites;
    /** The air in the clouds' shade along each ray, as a cloud pass' air shade pass wrote it, rgba16float: the march
     *  shades the haze in front of its clouds by it and leaves the air in front of what lies behind to the composition.
     *  Without, it shades the air by its own layers. */
    airShade?: GPUTexture;
}

/** What the deep layer's sun map is made for: the frame's uniform, and what of it the map depends on. */
export interface SunMapOptions {
    /** `GwParams`, as `paramsData` packs it: a uniform buffer, written before the encoder is submitted. */
    params: GPUBuffer;
    /** The way to the sun as `params` holds it, and the planet's radius in km. */
    sunDirection: readonly [number, number, number];
    planetRadiusKm: number;
    /** Timestamps around the map's three passes, where they run: the find's start and the slices' end. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/** A layer march: its maps baked when their shape changes, and the layers marched into a texture of its own. */
export interface LayerMarch {
    /** The layers as last marched, premultiplied luminance in cd/m² and what they let through, rgba16float. */
    readonly texture: GPUTexture;
    /**
     * x the distances in km of what each pixel of `texture` shows, summed by their shares of the pixel, y those shares:
     * their quotient is the mean distance; rgba16float.
     */
    readonly depth: GPUTexture;
    /** `GwLayered` as the march reads it, `wgsl.layerread`'s: for a pass that reads the layers' maps itself. */
    readonly uniforms: GPUBuffer;
    /** The layers' maps, an array of the low, the deep and the middle layer's: for inspection. */
    readonly maps: GPUTexture;
    /** The detail noise the layers' surfaces are heaped by, rgba8unorm, a volume that tiles: its own or the shared one. */
    readonly detail: GPUTexture;
    /**
     * The deep layer's sun map, which `wgsl.sunmap` reads: where each of the sun's rays meets its first and leaves its
     * last cloud, rgba16float, and the optical depth from the sun down to the slices between, four to a layer of an
     * rgba16float array.
     */
    readonly sunBounds: GPUTexture;
    readonly sunSlices: GPUTexture;
    /** Bytes of the textures the march holds: the maps, the sun map, its output and depth, and the detail noise where it is its own. */
    readonly memoryBytes: number;
    /** Writes the uniforms for `params` and bakes the maps whose shape changed; returns whether any was baked. */
    update(params: LayeredParams, encoder: GPUCommandEncoder, options?: LayerUpdateOptions): boolean;
    /**
     * Records the deep layer's sun map where the sun or the layers changed since it was last made; returns whether it
     * was. Before `encode` and before whoever else reads the map, after `update`.
     */
    encodeSunMap(encoder: GPUCommandEncoder, options: SunMapOptions): boolean;
    /** Records the march into `texture`, sized `width` by `height`. */
    encode(encoder: GPUCommandEncoder, options: LayerEncodeOptions): void;
    destroy(): void;
}

const LAYERS = 3;
const DETAIL_SIZE = 128;
// Texels a side of the tile a workgroup bakes of a layer's map, `GW_LAYER_MAP_TILE` in layermap.comp.wgsl.
const LAYER_MAP_TILE = 15;
// Byte sizes of `GwLayerModel` in layermap.comp.wgsl, and of `GwLayered` and a `GwCloudLayer` in layers.comp.wgsl.
const MODEL_SIZE = 56;
export const LAYERED_SIZE = 272;

/** Bound for a composition's `sceneLight` where the caller gave none: a coverage of -1 says so. */
export function noCoverage(device: GPUDevice) {
    const texture = device.createTexture({
        label: "gewoelk:noSceneLight",
        size: [1, 1],
        format: "rgba32float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture({ texture }, new Float32Array([0, 0, 0, -1]), {}, [1, 1]);
    return texture;
}

const LAYER_OFFSET = 80;
const LAYER_SIZE = 64;
// How fast each layer drifts, as a share of the wind: the deep clouds slower, the middle ones faster.
const WIND_SHARE = [1, 0.6, 1.8] as const;
const PLACES = ["low", "deep", "middle"] as const;
// How far rain lags behind its cloud per km it falls, in km for each m/s of wind: the air below is slower by some 0.3
// of the wind, and a drop of half a millimeter falls at 6.5 m/s.
const RAIN_LAG = 0.3 / 6.5;
// The map's columns from a front's leading edge to its back, of which its towers stand in one.
const FRONT_COLUMNS = 12;
const DEG = Math.PI / 180;
const dispatch = (n: number, group: number) => Math.ceil(n / group);

/** `values` as half floats, to the nearest, for a texture of 16 bit floats. */
function halfFloats(values: Float32Array): Uint16Array<ArrayBuffer> {
    const bits = new Uint32Array(values.buffer, values.byteOffset, values.length);
    return Uint16Array.from(bits, (x) => {
        const sign = (x >>> 16) & 0x8000;
        const exponent = ((x >>> 23) & 0xff) - 112;
        const mantissa = x & 0x7fffff;
        if (exponent <= 0)
            return exponent < -10 ? sign : sign | ((((mantissa | 0x800000) >>> (1 - exponent)) + 0x1000) >>> 13);
        if (exponent >= 31) return sign | 0x7bff;
        return (sign | (exponent << 10) | (mantissa >>> 13)) + ((mantissa >>> 12) & 1);
    });
}

/** Creates the layered model's march on `device`; it owns its maps and its output, not the frame's uniforms. */
export async function createLayerMarch(device: GPUDevice, options: LayerMarchOptions = {}): Promise<LayerMarch> {
    const { mapSize = 512, maxSteps = 128, sunMap = {}, ...rest } = options;
    const { size: sunSize = 256, slices: sunSliceCount = 8 } = sunMap;
    if (sunSliceCount < 4 || sunSliceCount % 4 !== 0)
        throw new Error("gewoelk: the sun map's slices are a multiple of 4");
    const { detail: sharedDetail, blueNoiseTexture: blueNoise = blueNoiseTexture(device), ...given } = rest;
    let settings: LayerMarchSettings = { ...DEFAULT_LAYER_MARCH, ...given };
    let observer: readonly [number, number] = [0, 0];

    // Copyable too, so the maps and the march can be read back for inspection.
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    const maps = device.createTexture({
        label: "gewoelk:layerMaps",
        size: [mapSize, mapSize, LAYERS],
        format: "rgba16float",
        usage,
    });
    // The sun map: the bounds as found and as widened, and the slices.
    const [sunFound, sunBounds] = ["Found", "Bounds"].map((name) =>
        device.createTexture({ label: `gewoelk:sun${name}`, size: [sunSize, sunSize], format: "rgba16float", usage }),
    ) as [GPUTexture, GPUTexture];
    const sunSlices = device.createTexture({
        label: "gewoelk:sunSlices",
        size: [sunSize, sunSize, sunSliceCount / 4],
        format: "rgba16float",
        usage,
    });
    const ownDetail = sharedDetail
        ? null
        : device.createTexture({
              label: "gewoelk:layerDetail",
              dimension: "3d",
              size: [DETAIL_SIZE, DETAIL_SIZE, DETAIL_SIZE],
              format: "rgba8unorm",
              usage,
          });
    const detailNoise = sharedDetail ?? (ownDetail as GPUTexture);
    const sampler = device.createSampler({
        addressModeU: "repeat",
        addressModeV: "repeat",
        addressModeW: "repeat",
        magFilter: "linear",
        minFilter: "linear",
    });
    const clampSampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    // Bound where no air shade is given.
    const noShade = device.createTexture({
        label: "gewoelk:noAirShade",
        size: [1, 1],
        format: "rgba16float",
        usage: GPUTextureUsage.TEXTURE_BINDING,
    });
    const uniform = (label: string, size: number) =>
        device.createBuffer({ label, size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const layered = uniform("gewoelk:layered", LAYERED_SIZE);
    const models = Array.from({ length: LAYERS }, (_, i) => uniform(`gewoelk:layerModel${i}`, MODEL_SIZE));

    const pipeline = (label: string, code: string[], entryPoint: string, constants?: Record<string, number>) =>
        device.createComputePipelineAsync({
            label: `gewoelk:${label}`,
            layout: "auto",
            compute: {
                module: device.createShaderModule({ label: `gewoelk:${label}`, code: code.join("\n") }),
                entryPoint,
                ...(constants ? { constants } : {}),
            },
        });
    const read = [wgsl.params, wgsl.hz, wgsl.rainbow, wgsl.airshade, wgsl.layerread, wgsl.sunmap];
    const sun = [wgsl.params, wgsl.layerread, sunmapPass];
    const march = [wgsl.noise, ...read, wgsl.cloudOutput("rgba16float"), layers];
    const [mapPipeline, marchPipeline, detailPipeline, ...sunPipelines] = await Promise.all([
        pipeline("layerMap", [wgsl.noise, layermap], "gwLayerMap"),
        pipeline("layers", march, "gwLayers", { GW_LAYER_MAX_STEPS: maxSteps }),
        ownDetail ? pipeline("layerDetail", [wgsl.noise, wgsl.detail], "gwDetail") : null,
        pipeline("sunMapFind", sun, "gwSunMapFind"),
        pipeline("sunMapWiden", sun, "gwSunMapWiden"),
        pipeline("sunMapSlices", sun, "gwSunMapSlices"),
    ]);
    const [sunFind, sunWiden, sunFill] = sunPipelines as [GPUComputePipeline, GPUComputePipeline, GPUComputePipeline];
    const bindGroup = (pipeline: GPUComputePipeline, entries: GPUBindGroupEntry[], group = 0) =>
        device.createBindGroup({ layout: pipeline.getBindGroupLayout(group), entries });
    const mapArray = maps.createView({ dimension: "2d-array" });
    const mapGroups = models.map((model) =>
        bindGroup(mapPipeline, [
            { binding: 0, resource: { buffer: model } },
            { binding: 1, resource: mapArray },
        ]),
    );

    // The detail noise, once.
    if (ownDetail && detailPipeline) {
        const encoder = device.createCommandEncoder({ label: "gewoelk:layerDetail" });
        const pass = encoder.beginComputePass({ label: "gewoelk:layerDetail" });
        pass.setPipeline(detailPipeline);
        pass.setBindGroup(0, bindGroup(detailPipeline, [{ binding: 0, resource: ownDetail.createView() }]));
        pass.dispatchWorkgroups(dispatch(DETAIL_SIZE, 4), dispatch(DETAIL_SIZE, 4), dispatch(DETAIL_SIZE, 4));
        pass.end();
        device.queue.submit([encoder.finish()]);
    }

    const output = (width: number, height: number) => {
        const texture = device.createTexture({
            label: "gewoelk:layers",
            size: [width, height],
            format: "rgba16float",
            usage,
        });
        const depth = device.createTexture({
            label: "gewoelk:layerDepth",
            size: [width, height],
            format: "rgba16float",
            usage,
        });
        const entries = [texture, depth].map((target, binding) => ({ binding, resource: target.createView() }));
        return { texture, depth, group: bindGroup(marchPipeline, entries, 1) };
    };
    let out = output(1, 1);
    // The rain's phase function, computed when it first rains: until then a texel of nothing.
    let rainbow = device.createTexture({
        label: "gewoelk:rainbow",
        size: [1, 1],
        format: "rgba16float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    let raining = false;
    const letItRain = () => {
        const table = rainbowTable();
        rainbow.destroy();
        rainbow = device.createTexture({
            label: "gewoelk:rainbow",
            size: [table.width, 1],
            format: "rgba16float",
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        });
        device.queue.writeTexture({ texture: rainbow }, halfFloats(table.data), {}, [table.width, 1]);
        raining = true;
        inputs = null;
    };
    // The groups that take the frame's uniforms, remade only when they are other buffers.
    let inputs: {
        params: GPUBuffer;
        sunlight: GPUBuffer;
        shade: GPUTexture;
        scene: GPUTexture;
        group: GPUBindGroup;
    } | null = null;
    // Bound where there is no scene: nothing anywhere.
    const noScene = device.createTexture({
        label: "gewoelk:noScene",
        size: [1, 1],
        format: "rg32float",
        usage: GPUTextureUsage.TEXTURE_BINDING,
    });
    const baked = Array.from({ length: LAYERS }, () => "");
    // The sun map's groups for the frame's uniform, and what the map was last made from.
    let sunGroups: { params: GPUBuffer; groups: [GPUBindGroup, GPUBindGroup][] } | null = null;
    let layeredKey = "";
    let sunKey = "";

    return {
        get texture() {
            return out.texture;
        },
        get depth() {
            return out.depth;
        },
        maps,
        sunBounds,
        sunSlices,
        uniforms: layered,
        detail: detailNoise,
        get memoryBytes() {
            const noise = ownDetail ? DETAIL_SIZE ** 3 * 4 : 0;
            const marched = out.texture.width * out.texture.height * (8 + 8);
            const sunMapped = sunSize * sunSize * (2 + sunSliceCount / 4) * 8;
            return mapSize * mapSize * LAYERS * 8 + sunMapped + marched + noise;
        },

        update(params, encoder, { settings: changed, observerKm, timestampWrites } = {}) {
            settings = { ...settings, ...changed };
            observer = observerKm ?? observer;
            const { sky, wind, timeS } = params;
            for (const place of PLACES) checkSoftness(sky[place].softness, `${place} layer`);
            const speed = Math.hypot(wind[0], wind[1]);
            // Where the wind blows to. Without one the clouds stand upright and the anvils spread evenly.
            const along = speed > 0 ? ([wind[0] / speed, wind[1] / speed] as const) : ([0, 0] as const);
            const evolution = evolutionAt(
                params.evolution,
                steppedS(timeS, params.evolutionEveryS),
                params.evolutionOffset,
            );
            const bearing = sky.deep.frontBearing * DEG;
            const heading = [Math.sin(bearing), Math.cos(bearing)] as const;

            const buffer = new ArrayBuffer(LAYERED_SIZE);
            const f = new Float32Array(buffer);
            const u = new Uint32Array(buffer);
            f.set([settings.noiseKm, settings.reachKm, settings.stepKm, settings.stepGrowth], 0);
            f.set([settings.multiScatter, settings.ambient, settings.fadeKm, params.clearingKm], 4);
            const rain = sky.deep.coverage > 0.005 ? rainExtinction(Math.max(sky.deep.rain, 0)) : 0;
            if (rain > 0 && !raining) letItRain();
            const lean = RAIN_LAG * speed;
            f.set([params.clearingFromKm, rain, along[0] * params.shear, along[1] * params.shear, ...observer], 8);
            f.set([along[0] * lean, along[1] * lean], 14);
            u[16] = settings.blueNoise ? 1 : 0;
            f.set(params.clearingCenterKm ?? [0, 0], 18);

            const changedMaps: number[] = [];
            const all: readonly CloudLayer[] = [sky.low, sky.deep, sky.middle];
            all.forEach((layer, i) => {
                const share = WIND_SHARE[i] as number;
                const front = i === 1 && sky.deep.kind === "front";
                const kind = i !== 1 ? 0 : front ? 3 : 2;
                const enabled = layer.coverage > 0.005;
                // A front comes on with the wind, its edge nearer by as much as its layer has drifted, whichever way
                // the wind blows; its billows come with it.
                const moved = (speed * share * timeS) / 1000;
                const drifted = front
                    ? drift([-heading[0] * speed * share, -heading[1] * speed * share], timeS)
                    : drift([wind[0] * share, wind[1] * share], timeS);
                const at = (LAYER_OFFSET + i * LAYER_SIZE) / 4;
                const { baseKm, depthKm, tileKm, sizeKm, extinction, detail, bulge } = layer;
                const { frontKm, frontDepthKm, anvil } = sky.deep;
                u.set([enabled ? 1 : 0, kind], at);
                f.set([baseKm, depthKm, tileKm, sizeKm, extinction, detail, bulge], at + 2);
                if (front) f.set([frontKm - moved, frontDepthKm], at + 9);
                f[at + 11] = edgeScale("layered", layer.softness);
                f.set([...drifted, ...heading], at + 12);
                if (!enabled) return;

                const cells = Math.max(1, Math.round(tileKm / Math.max(sizeKm, 1e-3)));
                // The wind in the map's cells: a front's map lies along its bearing, its columns from its edge to its
                // back. The anvils reach `anvil` cells along it.
                const [x, y] = front
                    ? [
                          ((along[0] * heading[0] + along[1] * heading[1]) * FRONT_COLUMNS) / frontDepthKm,
                          ((along[0] * heading[1] - along[1] * heading[0]) * cells) / tileKm,
                      ]
                    : along;
                const anvils = kind === 0 ? 0 : anvil;
                const reach = anvils / Math.max(Math.hypot(x, y), 1e-6);
                const model = new ArrayBuffer(MODEL_SIZE);
                new Uint32Array(model).set([kind, i, (params.seed + i * 17) >>> 0, cells], 0);
                const extent = [front ? frontDepthKm : tileKm, tileKm];
                // Coverage is the share of the ground under cloud, turned into the map's threshold by the layer's table;
                // a front's is its shield's density.
                const table = kind === 0 ? LAYER_COVERED : TOWERS_COVERED;
                const threshold = front ? layer.coverage : thresholdOf(table, layer.coverage);
                const shape = [threshold, layer.sharpness, layer.lumps, evolution];
                new Float32Array(model).set([...shape, x * reach, y * reach, ...extent, anvils], 4);
                // A map is its model: baked again when a bit of it differs from what the map was last baked from.
                const key = new Uint32Array(model).join();
                if (key === baked[i]) return;
                baked[i] = key;
                changedMaps.push(i);
                device.queue.writeBuffer(models[i] as GPUBuffer, 0, model);
            });
            device.queue.writeBuffer(layered, 0, buffer);
            // What the sun map is made from: the layers as placed, and their maps.
            layeredKey = `${u.join()};${baked.join(";")}`;
            if (changedMaps.length === 0) return false;

            const pass = encoder.beginComputePass({
                label: "gewoelk:layerMaps",
                ...(timestampWrites ? { timestampWrites } : {}),
            });
            pass.setPipeline(mapPipeline);
            for (const i of changedMaps) {
                pass.setBindGroup(0, mapGroups[i] as GPUBindGroup);
                pass.dispatchWorkgroups(dispatch(mapSize, LAYER_MAP_TILE), dispatch(mapSize, LAYER_MAP_TILE));
            }
            pass.end();
            return true;
        },

        encodeSunMap(encoder, { params, sunDirection, planetRadiusKm, timestampWrites }) {
            const key = `${sunDirection.join()};${planetRadiusKm};${layeredKey}`;
            if (key === sunKey) return false;
            sunKey = key;
            if (sunGroups?.params !== params) {
                const common: GPUBindGroupEntry[] = [
                    { binding: 0, resource: { buffer: params } },
                    { binding: 1, resource: { buffer: layered } },
                    { binding: 2, resource: mapArray },
                    { binding: 3, resource: sampler },
                ];
                const slices = sunSlices.createView({ dimension: "2d-array" });
                sunGroups = {
                    params,
                    groups: [
                        [
                            bindGroup(sunFind, common),
                            bindGroup(sunFind, [{ binding: 0, resource: sunFound.createView() }], 1),
                        ],
                        [
                            bindGroup(sunWiden, [{ binding: 4, resource: sunFound.createView() }]),
                            bindGroup(sunWiden, [{ binding: 0, resource: sunBounds.createView() }], 1),
                        ],
                        [
                            bindGroup(sunFill, [...common, { binding: 4, resource: sunBounds.createView() }]),
                            bindGroup(sunFill, [{ binding: 1, resource: slices }], 1),
                        ],
                    ],
                };
            }
            const { groups } = sunGroups;
            const { querySet, beginningOfPassWriteIndex: begin, endOfPassWriteIndex: end } = timestampWrites ?? {};
            [sunFind, sunWiden, sunFill].forEach((step, i) => {
                const stamps = querySet && {
                    querySet,
                    ...(i === 0 && begin !== undefined && { beginningOfPassWriteIndex: begin }),
                    ...(i === 2 && end !== undefined && { endOfPassWriteIndex: end }),
                };
                const pass = encoder.beginComputePass({
                    label: "gewoelk:sunMap",
                    ...(stamps && i !== 1 && { timestampWrites: stamps }),
                });
                const [inputs, output] = groups[i] as [GPUBindGroup, GPUBindGroup];
                pass.setPipeline(step);
                pass.setBindGroup(0, inputs);
                pass.setBindGroup(1, output);
                pass.dispatchWorkgroups(dispatch(sunSize, 8), dispatch(sunSize, 8));
                pass.end();
            });
            return true;
        },

        encode(encoder, { params, sunlight, width, height, scene = noScene, timestampWrites, airShade }) {
            const [w, h] = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height))];
            if (out.texture.width !== w || out.texture.height !== h) {
                out.texture.destroy();
                out.depth.destroy();
                out = output(w, h);
            }
            const shade = airShade ?? noShade;
            device.queue.writeBuffer(layered, 68, new Uint32Array([airShade ? 1 : 0]));
            if (
                inputs?.params !== params ||
                inputs.sunlight !== sunlight ||
                inputs.shade !== shade ||
                inputs.scene !== scene
            ) {
                const group = bindGroup(marchPipeline, [
                    { binding: 0, resource: { buffer: params } },
                    { binding: 1, resource: { buffer: sunlight } },
                    { binding: 2, resource: { buffer: layered } },
                    { binding: 3, resource: mapArray },
                    { binding: 4, resource: sampler },
                    { binding: 5, resource: detailNoise.createView() },
                    { binding: 6, resource: rainbow.createView() },
                    { binding: 8, resource: blueNoise.createView() },
                    { binding: 9, resource: shade.createView() },
                    { binding: 10, resource: clampSampler },
                    { binding: 11, resource: sunBounds.createView() },
                    { binding: 12, resource: sunSlices.createView({ dimension: "2d-array" }) },
                    { binding: 13, resource: clampSampler },
                    { binding: 14, resource: scene.createView() },
                ]);
                inputs = { params, sunlight, shade, scene, group };
            }
            const pass = encoder.beginComputePass({
                label: "gewoelk:layers",
                ...(timestampWrites ? { timestampWrites } : {}),
            });
            pass.setPipeline(marchPipeline);
            pass.setBindGroup(0, inputs.group);
            pass.setBindGroup(1, out.group);
            pass.dispatchWorkgroups(dispatch(w, 8), dispatch(h, 8));
            pass.end();
        },

        destroy() {
            const sunMaps = [sunFound, sunBounds, sunSlices];
            for (const texture of [maps, ...sunMaps, out.texture, out.depth, ownDetail, rainbow, noShade, noScene])
                texture?.destroy();
            for (const buffer of [layered, ...models]) buffer.destroy();
        },
    };
}
