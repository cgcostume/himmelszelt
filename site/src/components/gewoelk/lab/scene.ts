import type { CloudParams, CloudPass } from "@himmelszelt/gewoelk";
import { CLOUD_TYPES, DEFAULT_CLOUD_PARAMS, DEFAULT_DEEP_LAYER, DEFAULT_HIGH_SHEET } from "@himmelszelt/gewoelk";
import { coveredAt, TOWERS_COVERED, VOXEL_COVERED } from "../../../../../packages/gewoelk/src/coverage.js";
import { DEFAULT_CLOUDSCAPE, PARAMS_SIZE, paramsData } from "../../../../../packages/gewoelk/src/params.js";
import * as gw from "../../../../../packages/gewoelk/src/wgsl/internal.js";
import debug from "./scene.comp.wgsl";

/**
 * A test scene for where the cloudscape meets the deep layer: one puff of the cloudscape and one tower of the deep layer,
 * each the only cloud on its map's tile, placed for each case by the cloudscape's drift and the deep layer's observer,
 * around the Sun's azimuth, so the shadows fall where the case wants them at the moment it is chosen. They stay put in
 * flight. A clearing around them takes the tiles' copies away; the deep layer's is around the observer, so its tower
 * fades some 20 km away. Its debug views show what each march wrote and what the cloudscape receives of the Sun.
 */

const DEG = Math.PI / 180;
type Vec2 = [number, number];

// The one puff on the cloud map's tile of 32 km and the one tower on the deep layer's of 64 km, by their seeds: where
// each stands on its tile, km east and north, and how wide it is.
const PUFF = { at: [22.1, 29.1], radiusKm: 1.9 } as const;
const TOWER = { at: [30.4, 16.6], radiusKm: 2.4 } as const;
// The clouds were found by their maps' thresholds, by reading the maps back under Dawn: a coverage, the share of the
// ground under cloud, is what such a threshold leaves.
const puffs = (threshold: number) => coveredAt(VOXEL_COVERED, threshold);
// The field: seven puffs of 1.2 to 2.3 km around a gap the tower fills, by the map's seed 10 at a threshold of 0.25.
// Where the gap's middle is on the tile, and the clearing that keeps the ring.
const FIELD = { at: [27, 13], seed: 10, coverage: puffs(0.25), clearingFromKm: 15, clearingKm: 18.5 } as const;
// The puff's middle and the tower's top over the ground, for the shadows' layout, km.
const PUFF_KM = 1.8;
const TOWER_TOP_KM = 7.6;

const CLOUDSCAPE = {
    ...DEFAULT_CLOUDSCAPE,
    ...{
        coverage: puffs(0.15),
        sharpness: 0.5,
        heightKm: 3,
        seed: 13,
        cellKm: 8,
        towers: 0,
        wind: [0, 0] as const,
        evolution: 0,
    },
    ...{ clearingFromKm: 20, clearingKm: 26 },
};
const DEEP = {
    ...DEFAULT_DEEP_LAYER,
    ...CLOUD_TYPES.deep.congestus,
    coverage: coveredAt(TOWERS_COVERED, 0.03),
    depthKm: 8,
    sizeKm: 6,
    tileKm: 64,
};
const DEEP_SEED = 12;
// The afterglow: a layer of altocumulus 5 km up under a mackerel sky, the horizon towards the Sun clear, seen from
// under it towards the Sun. As high as that, its bases stay in the Sun's light until the Sun is some 2.5° down.
const AFTERGLOW = {
    cloudscape: {
        ...DEFAULT_CLOUDSCAPE,
        ...{ coverage: puffs(0.7), softness: 0.3, sharpness: 0.2, towers: 0, towerScale: 1, billows: 0.3, offset: 0.3 },
        ...{ baseKm: 5, heightKm: 0.9, cellKm: 2.5, wind: [0, 0] as const, evolution: 0 },
        ...{ clearingFromKm: 30, clearingKm: 70 },
    },
    deep: null,
    high: { ...DEFAULT_HIGH_SHEET, ...CLOUD_TYPES.high.mackerel },
};
// How far from the observer, away from the Sun, the afterglow's clearing is centered, in km: its edge towards the Sun
// is as much nearer, and the horizon there clear.
const AFTERGLOW_CLEAR_KM = 25;

export const SCENE_CASES = [
    "apart",
    "beside",
    "shadow",
    "merging",
    "front",
    "behind",
    "field",
    "shadows",
    "afterglow",
] as const;
export type SceneCase = (typeof SCENE_CASES)[number];
/** The debug views in the order of `SceneView.mode` in scene.comp.wgsl, the picture first. */
export const SCENE_VIEWS = ["picture", "cloudscape", "deep", "opacity", "distance", "order", "sun"] as const;

/** Where the puff and the tower stand for `name`, km east and north of the observer, and the camera that frames them. */
export function sceneLayout(name: SceneCase, sun: readonly number[]) {
    const azimuth = Math.atan2(sun[0] ?? 0, sun[1] ?? 1);
    const lift = 1 / Math.tan(Math.max(Math.asin((sun[2] ?? 0) / Math.hypot(...sun)), 5 * DEG));
    // Along the Sun's azimuth and across it, to its right.
    const at = (along: number, across: number): Vec2 => [
        along * Math.sin(azimuth) + across * Math.cos(azimuth),
        along * Math.cos(azimuth) - across * Math.sin(azimuth),
    ];
    const look = (target: Vec2, km: number, heightM = 300) => ({
        yaw: Math.atan2(target[0], target[1]),
        pitch: Math.atan2(km - heightM / 1000, Math.hypot(...target)),
        heightM,
    });
    const apart = TOWER.radiusKm + PUFF.radiusKm + 1;
    const shade = Math.min(Math.max(3 * lift, apart), 10);
    // The shadows from above: the puff's shadow on the middle of the tower's, half of it beside.
    const middle = ((TOWER_TOP_KM + 1.2) / 2) * lift;
    const across = Math.max(Math.sqrt(Math.max(apart ** 2 - (middle - PUFF_KM * lift) ** 2, 0)), 1.8);
    const cases: Record<SceneCase, { puff: Vec2; tower: Vec2; camera: ReturnType<typeof look> }> = {
        apart: { puff: at(-10, 4.5), tower: at(-10, -4.5), camera: look(at(-10, 0), 3) },
        beside: { puff: at(-10, apart / 2), tower: at(-10, -apart / 2), camera: look(at(-10, 0), 3) },
        shadow: { puff: at(-shade / 2, 9), tower: at(shade / 2, 9), camera: look(at(0, 9), 3) },
        merging: { puff: at(-10, TOWER.radiusKm + 0.3), tower: at(-10, 0), camera: look(at(-10, 1), 3) },
        front: { puff: at(1.5, 11 - apart), tower: at(0, 11), camera: look(at(0, 9), 3) },
        behind: { puff: at(1.5, 5.5 + apart), tower: at(0, 5.5), camera: look(at(0, 7), 2.5) },
        // The field's gap, where its map's `FIELD.at` lies, on the tower.
        field: { puff: at(-10, 0), tower: at(-10, 0), camera: look(at(-10, 0), 2.5) },
        shadows: {
            puff: at(-6 + PUFF_KM * lift, across),
            tower: at(-6 + middle, 0),
            camera: look(at(-6, 0), 0, 14_000),
        },
        afterglow: {
            puff: at(-AFTERGLOW_CLEAR_KM, 0),
            tower: [0, 0],
            camera: { yaw: azimuth, pitch: 22 * DEG, heightM: 20 },
        },
    };
    return { ...cases[name], field: name === "field", afterglow: name === "afterglow" };
}

export type SceneLayout = ReturnType<typeof sceneLayout>;

/** What the scene sets of the cloud pass' parameters for `layout`, seen `flownKm` east and north of where it was laid out. */
export function sceneParams(
    { puff, tower, field, afterglow }: SceneLayout,
    [east, north]: readonly [number, number],
): Partial<CloudParams> {
    if (afterglow) {
        const clearingCenterKm: Vec2 = [puff[0] - east, puff[1] - north];
        const cloudscape = { ...AFTERGLOW.cloudscape, driftOffsetKm: [-east, -north] as const, clearingCenterKm };
        return { timeS: 0, ...AFTERGLOW, cloudscape, observerKm: [east, north] };
    }
    const [mapEast, mapNorth] = field ? FIELD.at : PUFF.at;
    return {
        timeS: 0,
        cloudscape: {
            ...CLOUDSCAPE,
            ...(field && { seed: FIELD.seed, coverage: FIELD.coverage }),
            ...(field && { clearingFromKm: FIELD.clearingFromKm, clearingKm: FIELD.clearingKm }),
            driftOffsetKm: [puff[0] - mapEast - east, puff[1] - mapNorth - north],
            clearingCenterKm: [(puff[0] + tower[0]) / 2 - east, (puff[1] + tower[1]) / 2 - north],
        },
        deep: DEEP,
        deepSeed: DEEP_SEED,
        deepSinceS: 0,
        observerKm: [TOWER.at[0] - tower[0] + east, TOWER.at[1] - tower[1] + north],
        high: null,
    };
}

/** The debug views of a cloud pass made with `deep`, drawn into a texture of their own, exposed. */
export function sceneDebug(device: GPUDevice) {
    const module = device.createShaderModule({ code: [gw.hz, gw.params, gw.layerread, debug].join("\n") });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const uniform = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST;
    const params = device.createBuffer({ size: PARAMS_SIZE, usage: uniform });
    const view = device.createBuffer({ size: 16, usage: uniform });
    const filtered = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    const repeat = { addressModeU: "repeat", addressModeV: "repeat" } as const;
    const tiled = device.createSampler({ magFilter: "linear", minFilter: "linear", ...repeat });
    let out: GPUTexture | null = null;
    return {
        /** The view `mode` of `pass` as last encoded with `cloud` over `background` in cd/m², exposed by `exposure`. */
        encode(
            encoder: GPUCommandEncoder,
            pass: CloudPass,
            cloud: Partial<CloudParams>,
            background: GPUTexture,
            mode: number,
            exposure: number,
        ): GPUTexture | null {
            const { deep, cloudsTexture, cloudsDepth } = pass;
            if (!deep || !cloudsTexture || !cloudsDepth) return null;
            const { width, height } = background;
            if (out?.width !== width || out.height !== height) {
                out?.destroy();
                const usage =
                    GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
                out = device.createTexture({
                    label: "sternwarte:sceneDebug",
                    size: [width, height],
                    format: "rgba16float",
                    usage,
                });
            }
            device.queue.writeBuffer(params, 0, paramsData({ ...DEFAULT_CLOUD_PARAMS, ...cloud } as CloudParams, 0));
            const modes = new ArrayBuffer(16);
            new Uint32Array(modes)[0] = mode;
            new Float32Array(modes)[1] = exposure;
            device.queue.writeBuffer(view, 0, modes);
            const resources = [
                { buffer: params },
                { buffer: view },
                background.createView(),
                cloudsTexture.createView(),
                cloudsDepth.createView(),
                deep.texture.createView(),
                deep.depth.createView(),
                filtered,
                { buffer: deep.uniforms },
                deep.maps.createView({ dimension: "2d-array" }),
                tiled,
                out.createView(),
            ];
            const entries = resources.map((resource, binding) => ({ binding, resource }));
            const compute = encoder.beginComputePass({ label: "sternwarte:sceneDebug" });
            compute.setPipeline(pipeline);
            compute.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }));
            compute.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
            compute.end();
            return out;
        },
    };
}
