import { encodeMips, mipBindGroups, mipPipeline } from "./mip.js";
import { textureBytes } from "./textures.js";
import * as wgsl from "./wgsl/internal.js";

const dispatch = (n: number) => Math.ceil(n / 8);

/** An irradiance pass' settings, fixed when it is made. */
export interface IrradiancePassOptions {
    /** Edge of each face of the irradiance cube map, in texels, 32 by default: irradiance is smooth. */
    size?: number;
    /**
     * Whether the irradiance cube map is convolved from the source itself, rather than computed from the nine
     * coefficients: the source summed into 32 by 32 cells a face, each weighted by its cosine to the normal from where
     * its light comes on average. For an environment with a small strong light, the Sun in an HDRI, where order 2
     * rings: within a percent of brute force on average there, where the coefficients are off by a quarter. False by
     * default, the coefficients' cube map, cheaper and as good for a sky.
     */
    convolve?: boolean;
    /** Whether the source cube maps are cubified, see `wgsl.cube`. */
    cubified?: boolean;
    /**
     * The source cube maps' format, rgba16float by default. rgba32float is read through a nearest sampler unless the
     * device has the "float32-filterable" feature.
     */
    sourceFormat?: "rgba16float" | "rgba32float";
}

/**
 * Diffuse image-based lighting from a cube map in cd/m², the sky's or any other: its nine spherical harmonics
 * coefficients and an irradiance cube map, computed from them or convolved from the source, the diffuse half of what
 * `createSpecularPass` completes. Not tied to the atmosphere, so an HDR environment map works as well.
 */
export interface IrradiancePass {
    /**
     * Nine coefficients of the radiance in real spherical harmonics up to order 2, rgb each, padded to four floats:
     * (l, m) = (0, 0), (1, -1), (1, 0), (1, 1), (2, -2), (2, -1), (2, 0), (2, 1), (2, 2), over ENU directions. Bind it
     * as `array<vec4f, 9>`, a uniform or a read-only storage buffer, to shade with `rbSHIrradiance` or `rbDiffuseLight`
     * from `wgsl.lighting`.
     */
    readonly sh: GPUBuffer;
    /**
     * The irradiance in lux for every normal, a cube map, rgba16float, with every mip level down to 1 texel: each
     * computed from the coefficients, so it holds what `rbSHIrradiance` gives, or with `convolve` the first convolved
     * from the source and the others the means of the level above. Read it with `rbCubeIrradiance` or
     * `rbCubeDiffuseLight`; a white Lambertian surface shows it over pi.
     */
    readonly irradiance: GPUTexture;
    /**
     * Records the projection of `source`, a cube map of the pass' source format with `TEXTURE_BINDING` usage, and the
     * irradiance from it. With mip levels, the projection reads the one about as fine as its 4096 samples, rather than
     * skipping texels in between, and the convolution the one with 4 by 4 texels a cell; without, the convolution
     * reads every texel of the first. The irradiance cube map is a plain one, whether the source is cubified or not.
     */
    encode(encoder: GPUCommandEncoder, source: GPUTexture, options?: IrradianceEncodeOptions): void;
    /** The nine coefficients, read back from the GPU: 27 floats, rgb after rgb, as `shIrradiance` takes them. */
    readSH(): Promise<Float32Array>;
    /** Bytes the pass holds on the GPU: `sh`, `irradiance` and with `convolve` the cells, 192 KiB. */
    readonly memoryBytes: number;
    /**
     * Frees what the pass holds on the GPU, `sh` and `irradiance` with it; idempotent, and every later call but this
     * throws.
     */
    destroy(): void;
}

/** How one encode of the irradiance pass is timed. */
export interface IrradianceEncodeOptions {
    /** Timestamps at the beginning and the end of the pass' one compute pass. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/** Cells a face of the grid the convolution sums the source into, at most: as many as the cosine lobe needs. */
const CELLS = 32;
/** Texels a side of the block of the irradiance cube map one workgroup of the convolution writes. */
const BLOCK = 2;

const BAND = [Math.PI, (2 * Math.PI) / 3, Math.PI / 4];

/**
 * The irradiance in lux from cd/m² on a surface facing the unit `normal`, ENU, from the nine coefficients `readSH`
 * gives, rgb after rgb: the twin of `rbSHIrradiance` in `wgsl.lighting` (Ramamoorthi & Hanrahan 2001), never below 0.
 */
export function shIrradiance(
    sh: ArrayLike<number>,
    normal: readonly [number, number, number],
): [number, number, number] {
    const [x, y, z] = normal;
    const basis = [
        0.282095,
        0.488603 * y,
        0.488603 * z,
        0.488603 * x,
        1.092548 * x * y,
        1.092548 * y * z,
        0.315392 * (3 * z * z - 1),
        1.092548 * x * z,
        0.546274 * (x * x - y * y),
    ];
    const channel = (c: number) =>
        basis.reduce(
            (sum, b, k) => sum + (BAND[k === 0 ? 0 : k < 4 ? 1 : 2] as number) * b * (sh[k * 3 + c] as number),
            0,
        );
    return [Math.max(channel(0), 0), Math.max(channel(1), 0), Math.max(channel(2), 0)];
}

/**
 * Creates the pass and its outputs, its pipelines compiled without blocking. Source cube maps are sampled linearly,
 * so any size works.
 */
export async function createIrradiancePass(
    device: GPUDevice,
    options: IrradiancePassOptions = {},
): Promise<IrradiancePass> {
    const { size = 32, convolve = false, cubified = false, sourceFormat = "rgba16float" } = options;
    if (!Number.isInteger(size) || size < 1) throw new Error(`rundbild: an irradiance cube face of ${size} texels`);
    if (sourceFormat !== "rgba16float" && sourceFormat !== "rgba32float") {
        throw new Error(`rundbild: the irradiance pass reads rgba16float or rgba32float, not ${sourceFormat}`);
    }
    const filterable = sourceFormat !== "rgba32float" || device.features.has("float32-filterable");
    const reduce = wgsl.workgroupSum(64, device.features.has("subgroups"));
    const module = device.createShaderModule({
        code: [reduce, wgsl.cube, wgsl.spiral, wgsl.lighting, wgsl.finite, wgsl.irradiance].join("\n"),
    });
    // The source's layout spelled out, since "auto" would take any float texture as filterable.
    const sourceEntries: GPUBindGroupLayoutEntry[] = [
        {
            binding: 0,
            visibility: GPUShaderStage.COMPUTE,
            texture: { sampleType: filterable ? "float" : "unfilterable-float", viewDimension: "cube" },
        },
        {
            binding: 1,
            visibility: GPUShaderStage.COMPUTE,
            sampler: { type: filterable ? "filtering" : "non-filtering" },
        },
    ];
    const sourceLayout = device.createBindGroupLayout({
        entries: [...sourceEntries, { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } }],
    });
    const output = { format: "rgba16float", viewDimension: "2d-array" } as const;
    const convolveLayout = device.createBindGroupLayout({
        entries: [
            ...sourceEntries,
            { binding: 3, visibility: GPUShaderStage.COMPUTE, storageTexture: output },
            { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
        ],
    });
    const constants = { RB_SOURCE_CUBIFIED: cubified ? 1 : 0, RB_CONVOLVE_TEXELS: CELLS };
    const convolved = (entryPoint: string) =>
        device.createComputePipelineAsync({
            label: `rundbild:${entryPoint}`,
            layout: device.createPipelineLayout({ bindGroupLayouts: [convolveLayout] }),
            compute: { module, entryPoint, constants },
        });
    const [project, fill, gather, mips] = await Promise.all([
        device.createComputePipelineAsync({
            label: "rundbild:projectSH",
            layout: device.createPipelineLayout({ bindGroupLayouts: [sourceLayout] }),
            compute: {
                module,
                entryPoint: "rbProjectSH",
                constants: { RB_SOURCE_CUBIFIED: constants.RB_SOURCE_CUBIFIED },
            },
        }),
        convolve
            ? convolved("rbIrradianceConvolve")
            : device.createComputePipelineAsync({
                  label: "rundbild:irradianceCube",
                  layout: "auto",
                  compute: { module, entryPoint: "rbIrradianceCube" },
              }),
        convolve ? convolved("rbIrradianceGather") : undefined,
        convolve ? mipPipeline(device, "rgba16float") : undefined,
    ]);

    const sh = device.createBuffer({
        label: "rundbild:sh",
        size: 9 * 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_SRC,
    });
    const cells = convolve
        ? device.createBuffer({
              label: "rundbild:irradianceCells",
              size: 6 * CELLS * CELLS * 32,
              usage: GPUBufferUsage.STORAGE,
          })
        : undefined;
    const irradiance = device.createTexture({
        label: "rundbild:irradiance",
        size: { width: size, height: size, depthOrArrayLayers: 6 },
        mipLevelCount: Math.floor(Math.log2(size)) + 1,
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
        textureBindingViewDimension: "cube",
    });
    const linear = filterable ? "linear" : "nearest";
    const sampler = device.createSampler({ magFilter: linear, minFilter: linear, mipmapFilter: linear });
    const levelViews = Array.from({ length: irradiance.mipLevelCount }, (_, level) =>
        irradiance.createView({ dimension: "2d-array", baseMipLevel: level, mipLevelCount: 1 }),
    );
    const fromCoefficients = convolve
        ? []
        : levelViews.map((view) =>
              device.createBindGroup({
                  layout: fill.getBindGroupLayout(0),
                  entries: [
                      { binding: 2, resource: { buffer: sh } },
                      { binding: 3, resource: view },
                  ],
              }),
          );
    // With the convolution, levels 1 and down are the means of the level above: irradiance is smooth.
    const mipGroups = mips ? mipBindGroups(device, mips, irradiance) : [];
    let lastSource: GPUTexture | undefined;
    let projectGroup: GPUBindGroup | undefined;
    let fillGroups = fromCoefficients;
    let destroyed = false;
    const memoryBytes = sh.size + (cells?.size ?? 0) + textureBytes(irradiance, 8);

    return {
        sh,
        irradiance,

        get memoryBytes() {
            return destroyed ? 0 : memoryBytes;
        },

        encode(encoder, source, { timestampWrites } = {}) {
            if (destroyed) throw new Error("rundbild: the irradiance pass was destroyed");
            if (source.format !== sourceFormat) {
                throw new Error(`rundbild: this irradiance pass reads ${sourceFormat}, not ${source.format}`);
            }
            if (source.dimension !== "2d" || source.depthOrArrayLayers !== 6 || source.width !== source.height) {
                throw new Error("rundbild: the irradiance pass reads a cube map, a square 2D texture of six layers");
            }
            if (!(source.usage & GPUTextureUsage.TEXTURE_BINDING)) {
                throw new Error("rundbild: the irradiance pass needs TEXTURE_BINDING usage on what it reads");
            }
            if (source !== lastSource || !projectGroup) {
                lastSource = source;
                const read = [
                    { binding: 0, resource: source.createView({ dimension: "cube" }) },
                    { binding: 1, resource: sampler },
                ];
                projectGroup = device.createBindGroup({
                    layout: sourceLayout,
                    entries: [...read, { binding: 2, resource: { buffer: sh } }],
                });
                if (cells) {
                    const entries = [...read, { binding: 3, resource: levelViews[0] as GPUTextureView }];
                    fillGroups = [
                        device.createBindGroup({
                            layout: convolveLayout,
                            entries: [...entries, { binding: 4, resource: { buffer: cells } }],
                        }),
                    ];
                }
            }
            const pass = encoder.beginComputePass({
                label: "rundbild:irradiance",
                ...(timestampWrites && { timestampWrites }),
            });
            pass.setPipeline(project);
            pass.setBindGroup(0, projectGroup);
            pass.dispatchWorkgroups(1);
            if (gather) {
                const grid = Math.min(CELLS, source.width);
                pass.setPipeline(gather);
                pass.setBindGroup(0, fillGroups[0] as GPUBindGroup);
                pass.dispatchWorkgroups(dispatch(grid), dispatch(grid), 6);
            }
            pass.setPipeline(fill);
            fillGroups.forEach((group, level) => {
                const texels = Math.max(1, size >> level);
                pass.setBindGroup(0, group);
                if (gather) pass.dispatchWorkgroups(Math.ceil(texels / BLOCK), Math.ceil(texels / BLOCK), 6);
                else pass.dispatchWorkgroups(dispatch(texels), dispatch(texels), 6);
            });
            if (mips) encodeMips(pass, mips, mipGroups, size);
            pass.end();
        },

        async readSH() {
            if (destroyed) throw new Error("rundbild: the irradiance pass was destroyed");
            const staging = device.createBuffer({
                size: 9 * 16,
                usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
            });
            const encoder = device.createCommandEncoder({ label: "rundbild:shReadback" });
            encoder.copyBufferToBuffer(sh, 0, staging, 0, 9 * 16);
            device.queue.submit([encoder.finish()]);
            await staging.mapAsync(GPUMapMode.READ);
            const padded = new Float32Array(staging.getMappedRange().slice(0));
            staging.destroy();
            return Float32Array.from({ length: 27 }, (_, i) => padded[Math.floor(i / 3) * 4 + (i % 3)] as number);
        },

        destroy() {
            destroyed = true;
            sh.destroy();
            cells?.destroy();
            irradiance.destroy();
            lastSource = undefined;
            projectGroup = undefined;
        },
    };
}
