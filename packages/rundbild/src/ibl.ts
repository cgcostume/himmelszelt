import { textureBytes } from "./textures.js";
import * as wgsl from "./wgsl/internal.js";

const dispatch = (n: number) => Math.ceil(n / 8);

/** An irradiance pass' settings, fixed when it is made. */
export interface IrradiancePassOptions {
    /** Edge of each face of the irradiance cube map, in texels, 32 by default: irradiance is smooth. */
    size?: number;
    /** Whether the source cube maps are cubified, see `wgsl.cube`. */
    cubified?: boolean;
    /**
     * The source cube maps' format, rgba16float by default. rgba32float is read through a nearest sampler unless the
     * device has the "float32-filterable" feature.
     */
    sourceFormat?: GPUTextureFormat;
}

/**
 * Diffuse image-based lighting from a cube map in cd/m², the sky's or any other: its nine spherical harmonics
 * coefficients and an irradiance cube map computed from them, the diffuse half of what `createSpecularPass` completes.
 * Not tied to the atmosphere, so an HDR environment map works as well.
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
     * The irradiance in lux for every normal, a cube map, rgba16float, with every mip level down to 1 texel, each computed
     * from the coefficients rather than averaged, so it holds what `rbSHIrradiance` gives, for a renderer that would
     * rather sample a texture. A white Lambertian surface shows it over pi.
     */
    readonly irradiance: GPUTexture;
    /**
     * Records the projection of `source`, a cube map of the pass' source format with `TEXTURE_BINDING` usage, and the
     * irradiance from it. With mip levels, the projection reads the one about as fine as its 4096 samples, rather than
     * skipping texels in between. The irradiance cube map is a plain one, whether the source is cubified or not.
     */
    encode(encoder: GPUCommandEncoder, source: GPUTexture, options?: IrradianceEncodeOptions): void;
    /** The nine coefficients, read back from the GPU: 27 floats, rgb after rgb, as `shIrradiance` takes them. */
    readSH(): Promise<Float32Array>;
    /** Bytes the pass holds on the GPU: `sh` and `irradiance`. */
    readonly memoryBytes: number;
    /** Frees what the pass holds on the GPU, `sh` and `irradiance` with it. */
    destroy(): void;
}

/** How one encode of the irradiance pass is timed. */
export interface IrradianceEncodeOptions {
    /** Timestamps at the beginning and the end of the pass' one compute pass. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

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
    const { size = 32, cubified = false, sourceFormat = "rgba16float" } = options;
    const filterable = sourceFormat !== "rgba32float" || device.features.has("float32-filterable");
    const reduce = wgsl.workgroupSum(64, device.features.has("subgroups"));
    const module = device.createShaderModule({
        code: [reduce, wgsl.cube, wgsl.spiral, wgsl.lighting, wgsl.irradiance].join("\n"),
    });
    // The source's layout spelled out, since "auto" would take any float texture as filterable.
    const sourceLayout = device.createBindGroupLayout({
        entries: [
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
            { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
        ],
    });
    const [project, convolve] = await Promise.all([
        device.createComputePipelineAsync({
            label: "rundbild:projectSH",
            layout: device.createPipelineLayout({ bindGroupLayouts: [sourceLayout] }),
            compute: { module, entryPoint: "rbProjectSH", constants: { RB_SOURCE_CUBIFIED: cubified ? 1 : 0 } },
        }),
        device.createComputePipelineAsync({
            label: "rundbild:irradianceCube",
            layout: "auto",
            compute: { module, entryPoint: "rbIrradianceCube" },
        }),
    ]);

    const sh = device.createBuffer({
        label: "rundbild:sh",
        size: 9 * 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_SRC,
    });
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
    const convolveBindGroups = Array.from({ length: irradiance.mipLevelCount }, (_, level) =>
        device.createBindGroup({
            layout: convolve.getBindGroupLayout(0),
            entries: [
                { binding: 2, resource: { buffer: sh } },
                {
                    binding: 3,
                    resource: irradiance.createView({ dimension: "2d-array", baseMipLevel: level, mipLevelCount: 1 }),
                },
            ],
        }),
    );

    return {
        sh,
        irradiance,

        memoryBytes: sh.size + textureBytes(irradiance, 8),

        encode(encoder, source, { timestampWrites } = {}) {
            if (source.format !== sourceFormat) {
                throw new Error(`rundbild: this irradiance pass reads ${sourceFormat}, not ${source.format}`);
            }
            const projectBindGroup = device.createBindGroup({
                layout: project.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: source.createView({ dimension: "cube" }) },
                    { binding: 1, resource: sampler },
                    { binding: 2, resource: { buffer: sh } },
                ],
            });
            const pass = encoder.beginComputePass({
                label: "rundbild:irradiance",
                ...(timestampWrites && { timestampWrites }),
            });
            pass.setPipeline(project);
            pass.setBindGroup(0, projectBindGroup);
            pass.dispatchWorkgroups(1);
            pass.setPipeline(convolve);
            convolveBindGroups.forEach((bindGroup, level) => {
                pass.setBindGroup(0, bindGroup);
                pass.dispatchWorkgroups(dispatch(size >> level), dispatch(size >> level), 6);
            });
            pass.end();
        },

        async readSH() {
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
            sh.destroy();
            irradiance.destroy();
        },
    };
}
