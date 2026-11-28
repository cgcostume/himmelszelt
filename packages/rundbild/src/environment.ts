import type { PanoramaProjection } from "./panorama.js";
import * as wgsl from "./wgsl/internal.js";

const PROJECTIONS = { equirectangular: 1, octahedral: 2, fisheye: 3, sphere: 4 } as const;
const FORMAT = "rgba16float";
const dispatch = (n: number) => Math.ceil(n / 8);

/** Throws unless `target` is a cube map the environment passes can write, with its mip levels. */
function checkTarget(target: GPUTexture, pass: string) {
    if (target.format !== FORMAT) throw new Error(`rundbild: ${pass} writes ${FORMAT}, not ${target.format}`);
    if (target.dimension !== "2d" || target.depthOrArrayLayers !== 6 || target.width !== target.height) {
        throw new Error(`rundbild: ${pass} writes a cube map, a square 2D texture of six layers`);
    }
    if (!(target.usage & GPUTextureUsage.STORAGE_BINDING)) {
        throw new Error(`rundbild: ${pass} needs STORAGE_BINDING usage on its target`);
    }
    if (target.mipLevelCount > 1 && !(target.usage & GPUTextureUsage.TEXTURE_BINDING)) {
        throw new Error(`rundbild: ${pass} reads each mip level for the next: TEXTURE_BINDING usage on its target too`);
    }
}

/** Throws unless `source` is an rgba16float texture with `layers` layers, square for a cube map, to sample. */
function checkSource(source: GPUTexture, layers: 1 | 6, pass: string) {
    if (source.format !== FORMAT) throw new Error(`rundbild: ${pass} reads ${FORMAT}, not ${source.format}`);
    if (source.dimension !== "2d" || source.depthOrArrayLayers !== layers) {
        const what = layers === 6 ? "a cube map, a 2D texture of six layers" : "a 2D texture of one layer";
        throw new Error(`rundbild: ${pass} reads ${what}`);
    }
    if (layers === 6 && source.width !== source.height) throw new Error(`rundbild: ${pass} reads square cube maps`);
    if (!(source.usage & GPUTextureUsage.TEXTURE_BINDING)) {
        throw new Error(`rundbild: ${pass} needs TEXTURE_BINDING usage on what it reads`);
    }
}

const face = (texture: GPUTexture, mip: number) =>
    texture.createView({ dimension: "2d-array", baseMipLevel: mip, mipLevelCount: 1 });

/** The pipeline for one entry point: only what it reads is bound, so "auto" fits each. */
function pipelineFor(device: GPUDevice, entryPoint: string, constants: Record<string, number>) {
    return device.createComputePipelineAsync({
        label: `rundbild:${entryPoint}`,
        layout: "auto",
        compute: {
            module: device.createShaderModule({
                code: [wgsl.cube, wgsl.panorama, wgsl.cubeOutput(FORMAT), wgsl.environment].join("\n"),
            }),
            entryPoint,
            constants,
        },
    });
}

/** Records the levels below the first of a cube map with more than one, each texel the mean of four in the level above. */
function encodeMips(
    device: GPUDevice,
    pass: GPUComputePassEncoder,
    pipeline: GPUComputePipeline,
    sampler: GPUSampler,
    target: GPUTexture,
) {
    pass.setPipeline(pipeline);
    for (let mip = 1; mip < target.mipLevelCount; ++mip) {
        pass.setBindGroup(
            0,
            device.createBindGroup({
                layout: pipeline.getBindGroupLayout(0),
                entries: [
                    {
                        binding: 2,
                        resource: target.createView({ dimension: "cube", baseMipLevel: mip - 1, mipLevelCount: 1 }),
                    },
                    { binding: 1, resource: sampler },
                    { binding: 4, resource: face(target, mip) },
                ],
            }),
        );
        const size = Math.max(1, target.width >> mip);
        pass.dispatchWorkgroups(dispatch(size), dispatch(size), 6);
    }
}

/** A cube-from-panorama pass' settings, fixed when it is made. */
export interface CubeFromPanoramaOptions {
    /** How the panorama lays out the sphere, equirectangular by default, as HDRIs are shared. */
    projection?: PanoramaProjection;
    /** Turns it about the zenith, in degrees: the azimuth at the equirectangular's left edge, 0 by default, north. */
    azimuthOffset?: number;
    /** Lookups per texel of the cube map, 1 by default: more when the panorama is the finer of the two. */
    samples?: number;
    /** Spread the cube map's texels evenly over the sphere, see `wgsl.cube`. */
    cubify?: boolean;
}

/** A pass that writes a panorama, rgba16float, into a cube map, as `createPanoramaPass` does the other way. */
export interface CubeFromPanoramaPass {
    /**
     * Records `source`, a 2D texture with `TEXTURE_BINDING` usage, into `target`, rgba16float, a square 2D texture with
     * six layers and `STORAGE_BINDING` usage. One with more than one mip level gets them all, which reads the level
     * above: `TEXTURE_BINDING` too. Throws on any other.
     */
    encode(encoder: GPUCommandEncoder, source: GPUTexture, target: GPUTexture): void;
    /** Frees what the pass holds on the GPU: nothing today, there for the lifecycle every pass shares. */
    destroy(): void;
}

/** Creates the pass, its pipelines compiled without blocking. */
export async function createCubeFromPanoramaPass(
    device: GPUDevice,
    options: CubeFromPanoramaOptions = {},
): Promise<CubeFromPanoramaPass> {
    const { projection = "equirectangular", azimuthOffset = 0, samples = 1, cubify = false } = options;
    const [pipeline, mips] = await Promise.all([
        pipelineFor(device, "rbCubeFromPanorama", {
            RB_PROJECTION: PROJECTIONS[projection],
            RB_AZIMUTH_OFFSET: (azimuthOffset * Math.PI) / 180,
            RB_SAMPLES: samples,
            RB_CUBIFY: cubify ? 1 : 0,
        }),
        pipelineFor(device, "rbCubeMip", {}),
    ]);
    // Around the panorama's seam, and at its top and bottom held.
    const sampler = device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        addressModeU: "repeat",
        addressModeV: "clamp-to-edge",
    });
    return {
        encode(encoder, source, target) {
            checkSource(source, 1, "the cube-from-panorama pass");
            checkTarget(target, "the cube-from-panorama pass");
            const pass = encoder.beginComputePass({ label: "rundbild:cubeFromPanorama" });
            pass.setPipeline(pipeline);
            pass.setBindGroup(
                0,
                device.createBindGroup({
                    layout: pipeline.getBindGroupLayout(0),
                    entries: [
                        { binding: 0, resource: source.createView() },
                        { binding: 1, resource: sampler },
                        { binding: 4, resource: face(target, 0) },
                    ],
                }),
            );
            pass.dispatchWorkgroups(dispatch(target.width), dispatch(target.width), 6);
            encodeMips(device, pass, mips, sampler, target);
            pass.end();
        },
        destroy() {},
    };
}

/** A blend pass' settings, fixed when it is made. */
export interface EnvironmentBlendOptions {
    /** Whether the first and the second cube map read are cubified, and the one written. */
    aCubified?: boolean;
    bCubified?: boolean;
    cubify?: boolean;
}

/**
 * Fades one environment into another, by their light: for a sky in cd/m² and an HDRI of relative values, scale them to a
 * common unit first. The nine coefficients of the result are those of the two mixed by the same t: see `mixCoefficients`.
 */
export interface EnvironmentBlendPass {
    /**
     * Records `a` and `b`, rgba16float cube maps of any size with `TEXTURE_BINDING` usage, into `target`, as
     * `CubeFromPanoramaPass` takes it, at `t` from 0, all a, to 1, all b. `scaleA` and `scaleB`, 1 by default, multiply
     * their light first. Throws on any other textures. Each call keeps its own settings, up to 64 calls per submit.
     */
    encode(
        encoder: GPUCommandEncoder,
        a: GPUTexture,
        b: GPUTexture,
        target: GPUTexture,
        options: EnvironmentBlendEncodeOptions,
    ): void;
    /** Frees the pass' uniform buffer. */
    destroy(): void;
}

/** How far one blend fades from `a` to `b`, and what scales each first. */
export interface EnvironmentBlendEncodeOptions {
    /** From 0, all a, to 1, all b. */
    t: number;
    scaleA?: number;
    scaleB?: number;
}

/** Fades within one submit, each with its own slot of the pass' uniform buffer. */
const FADES = 64;

/** Creates the pass, its pipelines compiled without blocking. */
export async function createEnvironmentBlendPass(
    device: GPUDevice,
    options: EnvironmentBlendOptions = {},
): Promise<EnvironmentBlendPass> {
    const [pipeline, mips] = await Promise.all([
        pipelineFor(device, "rbBlend", {
            RB_CUBIFY: options.cubify ? 1 : 0,
            RB_A_CUBIFIED: options.aCubified ? 1 : 0,
            RB_B_CUBIFIED: options.bCubified ? 1 : 0,
        }),
        pipelineFor(device, "rbCubeMip", {}),
    ]);
    const sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    // A ring of slots, so that a second blend before the submit does not overwrite the first one's fade.
    const stride = Math.max(16, device.limits.minUniformBufferOffsetAlignment);
    const uniform = device.createBuffer({
        label: "rundbild:fades",
        size: FADES * stride,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    let next = 0;
    const cube = (texture: GPUTexture) => texture.createView({ dimension: "cube" });
    return {
        encode(encoder, a, b, target, { t, scaleA = 1, scaleB = 1 }) {
            checkSource(a, 6, "the blend");
            checkSource(b, 6, "the blend");
            checkTarget(target, "the blend");
            if (target === a || target === b) throw new Error("rundbild: the blend cannot write a cube map it reads");
            if (![t, scaleA, scaleB].every(Number.isFinite)) throw new Error("rundbild: t and the scales are finite");
            const offset = next * stride;
            next = (next + 1) % FADES;
            device.queue.writeBuffer(uniform, offset, new Float32Array([t, scaleA, scaleB, 0]));
            const pass = encoder.beginComputePass({ label: "rundbild:blend" });
            pass.setPipeline(pipeline);
            pass.setBindGroup(
                0,
                device.createBindGroup({
                    layout: pipeline.getBindGroupLayout(0),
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
            encodeMips(device, pass, mips, sampler, target);
            pass.end();
        },
        destroy() {
            uniform.destroy();
        },
    };
}

/** Spherical harmonics coefficients of two environments mixed: light adds, so the coefficients do as well. */
export function mixCoefficients(a: ArrayLike<number>, b: ArrayLike<number>, t: number): Float32Array {
    return Float32Array.from({ length: a.length }, (_, i) => (a[i] as number) * (1 - t) + (b[i] as number) * t);
}
