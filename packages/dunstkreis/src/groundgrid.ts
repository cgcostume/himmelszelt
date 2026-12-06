import { CAMERA_OFFSETS, type Camera, cameraData } from "../../../reisszeug/hz.js";
import { bytesOf, dispatch } from "./luts.js";
import { DEFAULT_ATMOSPHERE_MODEL } from "./model.js";
import * as wgsl from "./wgsl/internal.js";

/** How much brighter a line of the ground's grid makes the ground, by default. */
export const GROUND_GRID_STRENGTH = 0.3;

/** How far the observer has moved over the ground from where the grid started, in km. */
export interface GroundGridFlown {
    eastKm: number;
    northKm: number;
}

/**
 * How far the observer has flown per level of the ground's grid as a share of the level's cell, from 10 km down to
 * 1 mm, as `dkGroundGrid` in `wgsl.groundgrid` takes them: worked out in doubles, since f32 could not tell a millimeter
 * 100 km out. Sixteen numbers, two levels to a `vec4f`.
 */
export function groundGridOffsets(flown: GroundGridFlown): number[] {
    const share = (km: number, cell: number) => (((km / cell) % 1) + 1) % 1;
    return Array.from({ length: 8 }, (_, k) => [
        share(flown.eastKm, 10 ** (1 - k)),
        share(flown.northKm, 10 ** (1 - k)),
    ]).flat();
}

/** What a ground grid pass is made for. */
export interface GroundGridPassOptions {
    /** The target's format, with `STORAGE_BINDING` usage: "rgba8unorm" by default, as a sky pass' display output. */
    format?: GPUTextureFormat;
}

/** Everything that can change per frame. */
export interface GroundGridParams {
    /** The frame's camera, as the sky pass takes it: its rays and the eye's height. Looking north by default. */
    camera: Camera;
    /** The planet's radius in km, `model.planet.groundRadiusKm`: Earth's 6360 by default. */
    planetRadiusKm: number;
    /** How far the observer has flown from where the grid started, in km; nowhere by default. */
    flown: GroundGridFlown;
    /** How much brighter a line makes the ground, `GROUND_GRID_STRENGTH` by default; 0 for none. */
    strength: number;
}

/** What one `encode` of the ground grid pass takes besides its textures. */
export interface GroundGridEncodeOptions {
    /** Timestamps of the pass. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/**
 * The ground's grid, for orientation, speed and height in a view one flies through: a compute pass that brightens the
 * ground a sky pass drew along thin lines every 10 km, 1 km, 100 m and on down to 1 mm. The sky grid's twin, on the
 * ground; a renderer with terrain of its own calls `dkGroundGrid` from `wgsl.groundgrid` in its shader instead.
 */
export interface GroundGridPass {
    /** The GPU bytes it owns now, textures and buffers as made; 0 once destroyed. */
    readonly memoryBytes: number;
    /** Takes the parameters over and writes the uniforms; holds for every `encode` until the next. */
    update(params?: Partial<GroundGridParams>): void;
    /** A texture like `texture` in size, of the pass' format and its own: for the sky to be drawn into before the grid
     *  goes from it onto a canvas, or for the grid to go into. Remade when the size changes. */
    textureLike(texture: GPUTexture): GPUTexture;
    /**
     * Records the pass into `encoder`: `source`, the sky, with the grid on its ground into `target`. `source` needs
     * `TEXTURE_BINDING` usage, `target` `STORAGE_BINDING`, the pass' format and the same size; they must differ.
     */
    encode(encoder: GPUCommandEncoder, source: GPUTexture, target: GPUTexture, options?: GroundGridEncodeOptions): void;
    /** Frees the pass' buffer and texture; idempotent, and any later call throws. */
    destroy(): void;
}

/** The pass' output binding, which has to spell out the target's format. */
const output = (format: GPUTextureFormat) =>
    `@group(1) @binding(0) var dkGroundGridOutput: texture_storage_2d<${format}, write>;`;

/** Makes a pass that draws the ground's grid over a sky, its pipeline compiled without blocking. */
export async function createGroundGridPass(
    device: GPUDevice,
    options: GroundGridPassOptions = {},
): Promise<GroundGridPass> {
    const { format = "rgba8unorm" } = options;
    const storable = ["rgba8unorm", "rgba16float", "rgba32float"].includes(format);
    if (!storable && !(format === "bgra8unorm" && device.features.has("bgra8unorm-storage")))
        throw new Error(
            `dunstkreis: a ground grid of format "${format}"; "rgba8unorm", "rgba16float", "rgba32float" or, with "bgra8unorm-storage", "bgra8unorm"`,
        );
    const code = [wgsl.hz, wgsl.groundgrid, output(format), wgsl.groundgridlayer].join("\n");
    const pipeline = await device.createComputePipelineAsync({
        label: "dunstkreis:groundGrid",
        layout: "auto",
        compute: {
            module: device.createShaderModule({ label: "dunstkreis:groundGrid", code }),
            entryPoint: "dkGroundGridPass",
        },
    });
    const buffer = device.createBuffer({
        label: "dunstkreis:groundGridView",
        size: 144,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const data = new Float32Array(36);
    let params: GroundGridParams = {
        camera: { inverseViewProjection: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0], size: [1, 1] },
        planetRadiusKm: DEFAULT_ATMOSPHERE_MODEL.planet.groundRadiusKm,
        flown: { eastKm: 0, northKm: 0 },
        strength: GROUND_GRID_STRENGTH,
    };
    let own: GPUTexture | null = null;
    let destroyed = false;
    const alive = () => {
        if (destroyed) throw new Error("dunstkreis: the ground grid pass was destroyed");
    };
    const sources = new WeakMap<GPUTexture, GPUBindGroup>();
    const targets = new WeakMap<GPUTexture, GPUBindGroup>();

    const pass: GroundGridPass = {
        get memoryBytes() {
            return destroyed ? 0 : bytesOf(buffer, own);
        },
        update(next = {}) {
            alive();
            params = { ...params, ...next };
            if (!(params.planetRadiusKm > 0))
                throw new Error(`dunstkreis: a planet of ${params.planetRadiusKm} km; a radius above 0`);
            const { camera } = params;
            const sized = camera.size[0] > 0 && camera.size[1] > 0;
            const packed = cameraData(sized ? camera : { ...camera, size: [1, 1] });
            data.set(packed.subarray(0, 16), 0);
            const bend = packed[CAMERA_OFFSETS.projectionDistance / 4] ?? 0;
            const heightKm = packed[CAMERA_OFFSETS.positionKm / 4 + 2] ?? 0.001;
            data.set([bend, heightKm, params.planetRadiusKm, params.strength, ...groundGridOffsets(params.flown)], 16);
            device.queue.writeBuffer(buffer, 0, data);
        },
        textureLike(target) {
            alive();
            if (own?.width !== target.width || own.height !== target.height) {
                own?.destroy();
                const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING;
                const size = [target.width, target.height];
                own = device.createTexture({ label: "dunstkreis:groundGrid", size, format, usage });
            }
            return own;
        },
        encode(encoder, source, target, { timestampWrites } = {}) {
            alive();
            if (target.format !== format)
                throw new Error(`dunstkreis: a target of format "${target.format}"; this pass writes "${format}"`);
            if (source === target || source.width !== target.width || source.height !== target.height) {
                throw new Error(
                    `dunstkreis: a source of ${source.width}x${source.height} for a target of ` +
                        `${target.width}x${target.height}; two textures of one size`,
                );
            }
            let from = sources.get(source);
            if (!from) {
                from = device.createBindGroup({
                    label: "dunstkreis:groundGridSky",
                    layout: pipeline.getBindGroupLayout(0),
                    entries: [
                        { binding: 0, resource: { buffer } },
                        { binding: 1, resource: source.createView() },
                    ],
                });
                sources.set(source, from);
            }
            let into = targets.get(target);
            if (!into) {
                into = device.createBindGroup({
                    label: "dunstkreis:groundGridTarget",
                    layout: pipeline.getBindGroupLayout(1),
                    entries: [{ binding: 0, resource: target.createView() }],
                });
                targets.set(target, into);
            }
            const compute = encoder.beginComputePass({
                label: "dunstkreis:groundGrid",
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
            own = null;
        },
    };
    pass.update();
    return pass;
}
