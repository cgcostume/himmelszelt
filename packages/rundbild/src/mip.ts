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

/** A pass that fills a cube map's mip levels below the first, each texel the mean of the four it covers above. */
export interface CubeMipPass {
    /**
     * Records levels 1 and down of `cube`, a square 2D texture of six layers in the pass' format with `STORAGE_BINDING`
     * and `TEXTURE_BINDING` usage, from its level 0, the one before each next. Nothing for a single level.
     */
    encode(encoder: GPUCommandEncoder, cube: GPUTexture, options?: CubeMipEncodeOptions): void;
    /** Bytes the pass holds on the GPU, 0: it owns no buffer or texture. */
    readonly memoryBytes: number;
    /** Frees what the pass holds on the GPU: nothing, there for the lifecycle every pass shares. */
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

/** Creates the pass, its pipeline compiled without blocking. */
export async function createCubeMipPass(device: GPUDevice, options: CubeMipPassOptions = {}): Promise<CubeMipPass> {
    const { format = "rgba16float" } = options;
    if (format !== "rgba16float" && format !== "rgba32float") {
        throw new Error(`rundbild: the mip pass writes rgba16float or rgba32float, not ${format}`);
    }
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
    const nearest = device.createSampler({ label: "rundbild:cubeMip" });
    const level = (cube: GPUTexture, mip: number, dimension: GPUTextureViewDimension) =>
        cube.createView({ dimension, baseMipLevel: mip, mipLevelCount: 1 });

    return {
        encode(encoder, cube, { timestampWrites } = {}) {
            checkMipTarget(cube, format, "the mip pass");
            if (cube.mipLevelCount < 2) return;
            const pass = encoder.beginComputePass({
                label: "rundbild:cubeMip",
                ...(timestampWrites && { timestampWrites }),
            });
            pass.setPipeline(pipeline);
            for (let mip = 1; mip < cube.mipLevelCount; ++mip) {
                const above = [
                    { binding: 0, resource: level(cube, mip - 1, "cube") },
                    { binding: 1, resource: nearest },
                ];
                pass.setBindGroup(0, device.createBindGroup({ layout: source, entries: above }));
                const next = [{ binding: 0, resource: level(cube, mip, "2d-array") }];
                pass.setBindGroup(1, device.createBindGroup({ layout: output, entries: next }));
                const size = Math.max(1, cube.width >> mip);
                pass.dispatchWorkgroups(dispatch(size), dispatch(size), 6);
            }
            pass.end();
        },
        memoryBytes: 0,
        destroy() {},
    };
}
