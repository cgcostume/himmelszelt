import * as wgsl from "./wgsl/internal.js";

/** A mip pass' settings, fixed when it is made. */
export interface CubeMipPassOptions {
    /** The cube maps' format, rgba16float by default, or rgba32float. */
    format?: "rgba16float" | "rgba32float";
}

/** How one encode of the mip pass is timed. */
export interface CubeMipEncodeOptions {
    /** Timestamps at the beginning and the end of the pass' one compute pass. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/**
 * A pass that fills a cube map's mip levels below the first, each texel the mean of what it covers in the level above:
 * four texels of an even one, and of an odd one, 2n + 1 across for n, three by three by the shares it covers.
 */
export interface CubeMipPass {
    /**
     * Records levels 1 and down of `cube`, a square 2D texture of six layers in the pass' format with `STORAGE_BINDING`
     * and `TEXTURE_BINDING` usage, from its level 0, the one before each next. Nothing for a single level.
     */
    encode(encoder: GPUCommandEncoder, cube: GPUTexture, options?: CubeMipEncodeOptions): void;
    /** Bytes the pass holds on the GPU, 0: it owns no buffer or texture. */
    readonly memoryBytes: number;
    /** Frees what the pass holds on the GPU, nothing today; idempotent, and every later call but this throws. */
    destroy(): void;
}

const dispatch = (n: number) => Math.ceil(n / 8);

/** Throws unless `cube` is a cube map of `format` the mip pass can read and write. */
export function checkMipTarget(cube: GPUTexture, format: GPUTextureFormat, pass: string) {
    if (cube.format !== format) throw new Error(`rundbild: ${pass} writes ${format}, not ${cube.format}`);
    if (cube.dimension !== "2d" || cube.depthOrArrayLayers !== 6 || cube.width !== cube.height) {
        throw new Error(`rundbild: ${pass} writes a cube map, a square 2D texture of six layers`);
    }
    if (!(cube.usage & GPUTextureUsage.STORAGE_BINDING)) {
        throw new Error(`rundbild: ${pass} needs STORAGE_BINDING usage on its target`);
    }
    if (cube.mipLevelCount > 1 && !(cube.usage & GPUTextureUsage.TEXTURE_BINDING)) {
        throw new Error(`rundbild: ${pass} reads each mip level for the next: TEXTURE_BINDING usage on its target too`);
    }
}

/** The mip pipeline for cube maps of `format`, its two bind group layouts spelled out. */
export async function mipPipeline(device: GPUDevice, format: GPUTextureFormat) {
    // Spelled out, since "auto" would take the source as filterable, which rgba32float is not without a feature.
    const source = device.createBindGroupLayout({
        entries: [
            {
                binding: 0,
                visibility: GPUShaderStage.COMPUTE,
                texture: { sampleType: "unfilterable-float", viewDimension: "cube" },
            },
            { binding: 1, visibility: GPUShaderStage.COMPUTE, sampler: { type: "non-filtering" } },
        ],
    });
    const output = device.createBindGroupLayout({
        entries: [
            { binding: 0, visibility: GPUShaderStage.COMPUTE, storageTexture: { format, viewDimension: "2d-array" } },
        ],
    });
    const pipeline = await device.createComputePipelineAsync({
        label: "rundbild:cubeMip",
        layout: device.createPipelineLayout({ bindGroupLayouts: [source, output] }),
        compute: {
            module: device.createShaderModule({ code: [wgsl.cube, wgsl.mipOutput(format), wgsl.mip].join("\n") }),
            entryPoint: "rbCubeMip",
        },
    });
    return { pipeline, source, output, nearest: device.createSampler({ label: "rundbild:cubeMip" }) };
}

type MipPipeline = Awaited<ReturnType<typeof mipPipeline>>;

/** Per level from 1 on, the bind groups that read the level above `cube` and write it. */
export function mipBindGroups(device: GPUDevice, mips: MipPipeline, cube: GPUTexture): [GPUBindGroup, GPUBindGroup][] {
    const level = (mip: number, dimension: GPUTextureViewDimension) =>
        cube.createView({ dimension, baseMipLevel: mip, mipLevelCount: 1 });
    return Array.from({ length: cube.mipLevelCount - 1 }, (_, i) => [
        device.createBindGroup({
            layout: mips.source,
            entries: [
                { binding: 0, resource: level(i, "cube") },
                { binding: 1, resource: mips.nearest },
            ],
        }),
        device.createBindGroup({ layout: mips.output, entries: [{ binding: 0, resource: level(i + 1, "2d-array") }] }),
    ]);
}

/** Records levels 1 and down of a cube map of `size` into `pass` from the groups `mipBindGroups` made. */
export function encodeMips(
    pass: GPUComputePassEncoder,
    mips: MipPipeline,
    groups: [GPUBindGroup, GPUBindGroup][],
    size: number,
) {
    pass.setPipeline(mips.pipeline);
    groups.forEach(([above, next], i) => {
        pass.setBindGroup(0, above);
        pass.setBindGroup(1, next);
        const texels = Math.max(1, size >> (i + 1));
        pass.dispatchWorkgroups(dispatch(texels), dispatch(texels), 6);
    });
}

/** Creates the pass, its pipeline compiled without blocking. */
export async function createCubeMipPass(device: GPUDevice, options: CubeMipPassOptions = {}): Promise<CubeMipPass> {
    const { format = "rgba16float" } = options;
    if (format !== "rgba16float" && format !== "rgba32float") {
        throw new Error(`rundbild: the mip pass writes rgba16float or rgba32float, not ${format}`);
    }
    const mips = await mipPipeline(device, format);

    let destroyed = false;
    return {
        encode(encoder, cube, { timestampWrites } = {}) {
            if (destroyed) throw new Error("rundbild: the mip pass was destroyed");
            checkMipTarget(cube, format, "the mip pass");
            if (cube.mipLevelCount < 2) return;
            const pass = encoder.beginComputePass({
                label: "rundbild:cubeMip",
                ...(timestampWrites && { timestampWrites }),
            });
            encodeMips(pass, mips, mipBindGroups(device, mips, cube), cube.width);
            pass.end();
        },
        memoryBytes: 0,
        destroy() {
            destroyed = true;
        },
    };
}
