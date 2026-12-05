import { checkMipTarget, createCubeMipPass } from "./mip.js";
import { PANORAMA_IDS, type PanoramaProjection } from "./panorama.js";
import * as wgsl from "./wgsl/internal.js";

const FORMAT = "rgba16float";
const dispatch = (n: number) => Math.ceil(n / 8);

/** Throws unless `source` is a texture of `format` with `layers` layers, square for a cube map, to sample. */
function checkSource(source: GPUTexture, format: GPUTextureFormat, layers: 1 | 6, pass: string) {
    if (source.format !== format) throw new Error(`rundbild: ${pass} reads ${format}, not ${source.format}`);
    if (source.dimension !== "2d" || source.depthOrArrayLayers !== layers) {
        const what = layers === 6 ? "a cube map, a 2D texture of six layers" : "a 2D texture of one layer";
        throw new Error(`rundbild: ${pass} reads ${what}`);
    }
    if (layers === 6 && source.width !== source.height) throw new Error(`rundbild: ${pass} reads square cube maps`);
    if (!(source.usage & GPUTextureUsage.TEXTURE_BINDING)) {
        throw new Error(`rundbild: ${pass} needs TEXTURE_BINDING usage on what it reads`);
    }
}

/** Throws unless `format` is one the passes read, and tells whether it can be filtered on `device`. */
function filterableSource(device: GPUDevice, format: GPUTextureFormat) {
    if (format !== "rgba16float" && format !== "rgba32float") {
        throw new Error(`rundbild: the environment passes read rgba16float or rgba32float, not ${format}`);
    }
    return format !== "rgba32float" || device.features.has("float32-filterable");
}

const face = (texture: GPUTexture, mip: number) =>
    texture.createView({ dimension: "2d-array", baseMipLevel: mip, mipLevelCount: 1 });

/** The layout of an entry point's bindings, spelled out, since "auto" would take any float texture as filterable. */
function layoutFor(
    device: GPUDevice,
    filterable: boolean,
    sources: { binding: number; cube: boolean }[],
    fade = false,
) {
    const entries: GPUBindGroupLayoutEntry[] = sources.map(({ binding, cube }) => ({
        binding,
        visibility: GPUShaderStage.COMPUTE,
        texture: { sampleType: filterable ? "float" : "unfilterable-float", viewDimension: cube ? "cube" : "2d" },
    }));
    entries.push(
        {
            binding: 1,
            visibility: GPUShaderStage.COMPUTE,
            sampler: { type: filterable ? "filtering" : "non-filtering" },
        },
        {
            binding: 4,
            visibility: GPUShaderStage.COMPUTE,
            storageTexture: { format: FORMAT, viewDimension: "2d-array" },
        },
    );
    if (fade) entries.push({ binding: 5, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } });
    return device.createBindGroupLayout({ entries });
}

/** The pipeline for one entry point. */
function pipelineFor(
    device: GPUDevice,
    layout: GPUBindGroupLayout,
    entryPoint: string,
    constants: Record<string, number>,
) {
    return device.createComputePipelineAsync({
        label: `rundbild:${entryPoint}`,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
        compute: {
            module: device.createShaderModule({
                code: [wgsl.cube, wgsl.panorama, wgsl.cubeOutput(FORMAT), wgsl.environment].join("\n"),
            }),
            entryPoint,
            constants,
        },
    });
}

/** How one encode of an environment pass is timed. */
export interface EnvironmentEncodeOptions {
    /** Timestamps at the beginning of the pass' first compute pass and the end of its last. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/** The first of two passes' timestamps, the beginning, and the second's, the end. */
function split(timestampWrites: GPUComputePassTimestampWrites | undefined, mips: boolean) {
    if (!timestampWrites) return [undefined, undefined] as const;
    if (!mips) return [timestampWrites, undefined] as const;
    const { querySet, beginningOfPassWriteIndex, endOfPassWriteIndex } = timestampWrites;
    return [
        beginningOfPassWriteIndex === undefined ? undefined : { querySet, beginningOfPassWriteIndex },
        endOfPassWriteIndex === undefined ? undefined : { querySet, endOfPassWriteIndex },
    ] as const;
}

/** A cube-from-panorama pass' settings, fixed when it is made. */
export interface CubeFromPanoramaPassOptions {
    /** How the panorama lays out the sphere, equirectangular by default, as HDRIs are shared. */
    projection?: PanoramaProjection;
    /** Turns it about the zenith, in degrees: the azimuth at the equirectangular's left edge, 0 by default, north. */
    azimuthOffset?: number;
    /** Lookups per texel of the cube map, 1 by default: more when the panorama is the finer of the two. */
    samples?: number;
    /** Spread the cube map's texels evenly over the sphere, see `wgsl.cube`. */
    cubify?: boolean;
    /**
     * The panoramas' format, rgba16float by default, or rgba32float, as `decodeRgbe` gives it, read through a nearest
     * sampler unless the device has the "float32-filterable" feature.
     */
    sourceFormat?: "rgba16float" | "rgba32float";
}

/** A pass that writes a panorama into a cube map, rgba16float, as `createPanoramaPass` does the other way. */
export interface CubeFromPanoramaPass {
    /**
     * Records `source`, a 2D texture of the pass' source format with `TEXTURE_BINDING` usage, into `target`,
     * rgba16float, a square 2D texture with six layers and `STORAGE_BINDING` usage, `createCubeTexture`'s. One with more
     * than one mip level gets them all, which reads the level above: `TEXTURE_BINDING` too. Throws on any other.
     */
    encode(
        encoder: GPUCommandEncoder,
        source: GPUTexture,
        target: GPUTexture,
        options?: EnvironmentEncodeOptions,
    ): void;
    /** Bytes the pass holds on the GPU, 0: it owns no buffer or texture. */
    readonly memoryBytes: number;
    /** Frees what the pass holds on the GPU, nothing today; idempotent, and every later call but this throws. */
    destroy(): void;
}

/** Creates the pass, its pipelines compiled without blocking. */
export async function createCubeFromPanoramaPass(
    device: GPUDevice,
    options: CubeFromPanoramaPassOptions = {},
): Promise<CubeFromPanoramaPass> {
    const { projection = "equirectangular", azimuthOffset = 0, samples = 1, cubify = false } = options;
    const { sourceFormat = "rgba16float" } = options;
    const id = PANORAMA_IDS[projection];
    if (!id) throw new Error(`rundbild: no panorama projection ${projection}`);
    if (!Number.isInteger(samples) || samples < 1) throw new Error("rundbild: at least 1 lookup per texel");
    if (!Number.isFinite(azimuthOffset)) throw new Error("rundbild: the azimuth offset is a finite number of degrees");
    const filterable = filterableSource(device, sourceFormat);
    const layout = layoutFor(device, filterable, [{ binding: 0, cube: false }]);
    const [pipeline, mips] = await Promise.all([
        pipelineFor(device, layout, "rbCubeFromPanorama", {
            RB_PROJECTION: id,
            RB_AZIMUTH_OFFSET: (azimuthOffset * Math.PI) / 180,
            RB_SAMPLES: samples,
            RB_CUBIFY: cubify ? 1 : 0,
        }),
        createCubeMipPass(device),
    ]);
    // Around the panorama's seam, and at its top and bottom held.
    const linear = filterable ? "linear" : "nearest";
    const sampler = device.createSampler({
        magFilter: linear,
        minFilter: linear,
        addressModeU: "repeat",
        addressModeV: "clamp-to-edge",
    });
    let destroyed = false;
    return {
        encode(encoder, source, target, { timestampWrites } = {}) {
            if (destroyed) throw new Error("rundbild: the cube-from-panorama pass was destroyed");
            checkSource(source, sourceFormat, 1, "the cube-from-panorama pass");
            checkMipTarget(target, FORMAT, "the cube-from-panorama pass");
            const [first, last] = split(timestampWrites, target.mipLevelCount > 1);
            const pass = encoder.beginComputePass({
                label: "rundbild:cubeFromPanorama",
                ...(first && { timestampWrites: first }),
            });
            pass.setPipeline(pipeline);
            pass.setBindGroup(
                0,
                device.createBindGroup({
                    layout,
                    entries: [
                        { binding: 0, resource: source.createView() },
                        { binding: 1, resource: sampler },
                        { binding: 4, resource: face(target, 0) },
                    ],
                }),
            );
            pass.dispatchWorkgroups(dispatch(target.width), dispatch(target.width), 6);
            pass.end();
            mips.encode(encoder, target, last && { timestampWrites: last });
        },
        memoryBytes: 0,
        destroy() {
            destroyed = true;
        },
    };
}

/** A blend pass' settings, fixed when it is made. */
export interface EnvironmentBlendPassOptions {
    /** Whether the first cube map read is cubified, see `wgsl.cube`. */
    aCubified?: boolean;
    /** Whether the second cube map read is cubified. */
    bCubified?: boolean;
    /** Whether the cube map written is cubified. */
    cubify?: boolean;
    /** The cube maps' format, rgba16float by default, or rgba32float as `sourceFormat` of the cube-from-panorama pass. */
    sourceFormat?: "rgba16float" | "rgba32float";
}

/**
 * Fades one environment into another, by their light: for a sky in cd/m² and an HDRI of relative values, scale them to a
 * common unit first. The nine coefficients of the result are those of the two mixed by the same t: see `mixCoefficients`.
 */
export interface EnvironmentBlendPass {
    /**
     * Records `a` and `b`, cube maps of any size in the pass' source format with `TEXTURE_BINDING` usage, into `target`,
     * as `CubeFromPanoramaPass` takes it, at `t` from 0, all a, to 1, all b. `scaleA` and `scaleB`, 1 by default,
     * multiply their light first. Throws on any other textures. Each call keeps its own settings, up to 64 calls per
     * submit.
     */
    encode(
        encoder: GPUCommandEncoder,
        a: GPUTexture,
        b: GPUTexture,
        target: GPUTexture,
        options: EnvironmentBlendEncodeOptions,
    ): void;
    /** Bytes the pass holds on the GPU: its ring of uniform slots. */
    readonly memoryBytes: number;
    /** Frees the pass' uniform buffer; idempotent, and every later call but this throws. */
    destroy(): void;
}

/** How far one blend fades from `a` to `b`, what scales each first, and how it is timed. */
export interface EnvironmentBlendEncodeOptions extends EnvironmentEncodeOptions {
    /** From 0, all a, to 1, all b. */
    t: number;
    /** What multiplies the light of `a`, 1 by default. */
    scaleA?: number;
    /** What multiplies the light of `b`, 1 by default. */
    scaleB?: number;
}

/** Fades within one submit, each with its own slot of the pass' uniform buffer. */
const FADES = 64;

/** Creates the pass, its pipelines compiled without blocking. */
export async function createEnvironmentBlendPass(
    device: GPUDevice,
    options: EnvironmentBlendPassOptions = {},
): Promise<EnvironmentBlendPass> {
    const { sourceFormat = "rgba16float" } = options;
    const filterable = filterableSource(device, sourceFormat);
    const cubes = [
        { binding: 2, cube: true },
        { binding: 3, cube: true },
    ];
    const layout = layoutFor(device, filterable, cubes, true);
    const [pipeline, mips] = await Promise.all([
        pipelineFor(device, layout, "rbBlend", {
            RB_CUBIFY: options.cubify ? 1 : 0,
            RB_A_CUBIFIED: options.aCubified ? 1 : 0,
            RB_B_CUBIFIED: options.bCubified ? 1 : 0,
        }),
        createCubeMipPass(device),
    ]);
    const linear = filterable ? "linear" : "nearest";
    const sampler = device.createSampler({ magFilter: linear, minFilter: linear, mipmapFilter: linear });
    // A ring of slots, so that a second blend before the submit does not overwrite the first one's fade.
    const stride = Math.max(16, device.limits.minUniformBufferOffsetAlignment);
    const uniform = device.createBuffer({
        label: "rundbild:fades",
        size: FADES * stride,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    let next = 0;
    let destroyed = false;
    const cube = (texture: GPUTexture) => texture.createView({ dimension: "cube" });
    return {
        encode(encoder, a, b, target, { t, scaleA = 1, scaleB = 1, timestampWrites }) {
            if (destroyed) throw new Error("rundbild: the blend pass was destroyed");
            checkSource(a, sourceFormat, 6, "the blend");
            checkSource(b, sourceFormat, 6, "the blend");
            checkMipTarget(target, FORMAT, "the blend");
            if (target === a || target === b) throw new Error("rundbild: the blend cannot write a cube map it reads");
            if (![t, scaleA, scaleB].every(Number.isFinite)) throw new Error("rundbild: t and the scales are finite");
            const offset = next * stride;
            next = (next + 1) % FADES;
            device.queue.writeBuffer(uniform, offset, new Float32Array([t, scaleA, scaleB, 0]));
            const [first, last] = split(timestampWrites, target.mipLevelCount > 1);
            const pass = encoder.beginComputePass({
                label: "rundbild:blend",
                ...(first && { timestampWrites: first }),
            });
            pass.setPipeline(pipeline);
            pass.setBindGroup(
                0,
                device.createBindGroup({
                    layout,
                    entries: [
                        { binding: 1, resource: sampler },
                        { binding: 2, resource: cube(a) },
                        { binding: 3, resource: cube(b) },
                        { binding: 4, resource: face(target, 0) },
                        { binding: 5, resource: { buffer: uniform, offset, size: 16 } },
                    ],
                }),
            );
            pass.dispatchWorkgroups(dispatch(target.width), dispatch(target.width), 6);
            pass.end();
            mips.encode(encoder, target, last && { timestampWrites: last });
        },
        get memoryBytes() {
            return destroyed ? 0 : FADES * stride;
        },
        destroy() {
            destroyed = true;
            uniform.destroy();
        },
    };
}

/**
 * Spherical harmonics coefficients of two environments mixed: light adds, so the coefficients do as well. Throws unless
 * both are as long and t is finite.
 */
export function mixCoefficients(a: ArrayLike<number>, b: ArrayLike<number>, t: number): Float32Array {
    if (a.length !== b.length) throw new Error(`rundbild: ${a.length} coefficients mixed with ${b.length}`);
    if (!Number.isFinite(t)) throw new Error(`rundbild: coefficients mixed at ${t}`);
    return Float32Array.from({ length: a.length }, (_, i) => (a[i] as number) * (1 - t) + (b[i] as number) * t);
}
