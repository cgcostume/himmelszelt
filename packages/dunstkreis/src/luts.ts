import { type Aerosols, type AerosolType, aerosolLayer, aerosolsOf } from "./aerosols.js";
import {
    type AtmosphereModel,
    DEFAULT_ATMOSPHERE_MODEL,
    type PrecomputedTextureConfig,
    type QualityLevel,
    TEXTURE_CONFIGS,
} from "./model.js";
import type { AtmosphereLUTs } from "./pass.js";
import { pipelineConstants, refractionConstants } from "./quality.js";
import { ATMOSPHERE_UNIFORM_SIZE, atmosphereUniformData } from "./uniforms.js";
import * as wgsl from "./wgsl/internal.js";

/** rgba16float everywhere: enough range for physical radiance, half the bandwidth of rgba32float. */
const LUT_FORMAT: GPUTextureFormat = "rgba16float";

/**
 * The multiple-scattering table holds log2 of its values plus this, see `dkMultiScatteringEncode` in lut.wgsl: a value
 * read back is `2 ** (stored - MULTI_SCATTERING_LOG2_OFFSET)`.
 */
export const MULTI_SCATTERING_LOG2_OFFSET = 12;

const WORKGROUP = 8;
export const dispatch = (n: number) => Math.ceil(n / WORKGROUP);

/** What `precomputeAtmosphere` makes its tables of: every field optional. */
export interface PrecomputeOptions {
    /** The air and the planet, `DEFAULT_ATMOSPHERE_MODEL` by default: Earth's, at four wavelengths. */
    model?: AtmosphereModel;
    /** The haze, in place of the model's: a name of `AEROSOL_TYPES` such as "urban", or its values, of which those left
     *  out are `AEROSOL_TYPES.clear`'s (`{ opticalDepth: 0.2 }`). Plain data, so a config file can hold it. */
    aerosols?: AerosolType | Partial<Aerosols>;
    /** The quality level, "medium" by default: the tables' sizes and sample counts, `TEXTURE_CONFIGS`, and what a sky
     *  pass made on the tables takes over. */
    quality?: QualityLevel;
    /** Sizes and sample counts of one's own, overriding the level's. */
    config?: PrecomputedTextureConfig;
}

const TEXEL_BYTES: Record<string, number> = {
    r8unorm: 1,
    rgba8unorm: 4,
    bgra8unorm: 4,
    rgba16float: 8,
    rgba32float: 16,
};

/** GPU bytes of textures and buffers as made, every mip level and layer counted; absent ones count nothing. */
export function bytesOf(...resources: (GPUTexture | GPUBuffer | null | undefined)[]): number {
    let bytes = 0;
    for (const r of resources) {
        if (!r) continue;
        if ("size" in r) {
            bytes += r.size;
            continue;
        }
        const texel = TEXEL_BYTES[r.format] ?? 4;
        for (let level = 0; level < r.mipLevelCount; level++) {
            const depth = r.dimension === "3d" ? Math.max(r.depthOrArrayLayers >> level, 1) : r.depthOrArrayLayers;
            bytes += Math.max(r.width >> level, 1) * Math.max(r.height >> level, 1) * depth * texel;
        }
    }
    return bytes;
}

export function createLut(device: GPUDevice, label: string, width: number, height: number): GPUTexture {
    // GPUTextureUsage and friends are read inside functions, never at module scope: importing this package
    // must not require the WebGPU globals to exist yet, so it stays safe to import in Node or during SSR.
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;

    return device.createTexture({ label, size: { width, height }, format: LUT_FORMAT, usage });
}

/**
 * Precomputes the transmittance and multiple-scattering tables, after Hillaire 2020. Cheap enough to re-run
 * whenever a model parameter changes; the sky pass and its cube pass hold the old tables and are specialized on the old
 * model's refraction, so make them anew from the new tables too.
 *
 * Neither table depends on the sun or the observer, so this runs once per model, not per frame. Resolves once the
 * pipelines are compiled, without blocking on them, and the work is submitted; whatever reads the tables after it is
 * queued behind it, so there is nothing to wait for. `device.queue.onSubmittedWorkDone()` tells when it ran.
 */
export async function precomputeAtmosphere(
    device: GPUDevice,
    options: PrecomputeOptions = {},
): Promise<AtmosphereLUTs> {
    const base = options.model ?? DEFAULT_ATMOSPHERE_MODEL;
    const haze = options.aerosols === undefined ? null : aerosolLayer(base.wavelengths, aerosolsOf(options.aerosols));
    const model = haze ? { ...base, mie: haze } : base;
    const quality = options.quality ?? "medium";
    if (!(quality in TEXTURE_CONFIGS))
        throw new Error(`dunstkreis: quality "${quality}"; "low", "medium", "high" or "ultra"`);
    const config = options.config ?? TEXTURE_CONFIGS[quality];
    const constants = { ...pipelineConstants(config), ...refractionConstants(model) };

    const transmittance = createLut(
        device,
        "dunstkreis:transmittance",
        config.transmittance.width,
        config.transmittance.height,
    );
    const multiScattering = createLut(
        device,
        "dunstkreis:multiScattering",
        config.multiScattering.width,
        config.multiScattering.height,
    );

    const sampler = device.createSampler({
        magFilter: "linear",
        minFilter: "linear",
        addressModeU: "clamp-to-edge",
        addressModeV: "clamp-to-edge",
    });

    const atmosphereBuffer = device.createBuffer({
        label: "dunstkreis:atmosphere",
        size: ATMOSPHERE_UNIFORM_SIZE,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(atmosphereBuffer, 0, atmosphereUniformData(model));

    const transmittancePipeline = device.createComputePipelineAsync({
        label: "dunstkreis:transmittance",
        layout: "auto",
        compute: {
            module: device.createShaderModule({
                code: [wgsl.quality, wgsl.atmosphere, wgsl.common, wgsl.lut, wgsl.transmittance].join("\n"),
            }),
            entryPoint: "dkPrecomputeTransmittance",
            constants,
        },
    });

    // One workgroup of 64 per texel, summing with subgroup operations where the device has them.
    const subgroups = device.features.has("subgroups");
    const multiScatteringPipeline = device.createComputePipelineAsync({
        label: "dunstkreis:multiScattering",
        layout: "auto",
        compute: {
            module: device.createShaderModule({
                code: [
                    wgsl.workgroupSum(64, subgroups),
                    wgsl.quality,
                    wgsl.atmosphere,
                    wgsl.common,
                    wgsl.lut,
                    wgsl.sampling,
                    wgsl.multiscattering,
                ].join("\n"),
            }),
            entryPoint: "dkPrecomputeMultiScattering",
            constants,
        },
    });

    const [transmittanceStep, multiScatteringStep] = await Promise.all([
        transmittancePipeline,
        multiScatteringPipeline,
    ]);
    const encoder = device.createCommandEncoder({ label: "dunstkreis:precompute" });

    // Transmittance first: the multiple-scattering pass reads it, and both run in one submission because
    // WebGPU orders passes within a queue, so no explicit barrier is needed between them.
    const transmittancePass = encoder.beginComputePass();
    transmittancePass.setPipeline(transmittanceStep);
    transmittancePass.setBindGroup(
        0,
        device.createBindGroup({
            layout: transmittanceStep.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: atmosphereBuffer } },
                { binding: 1, resource: transmittance.createView() },
            ],
        }),
    );
    transmittancePass.dispatchWorkgroups(dispatch(config.transmittance.width), dispatch(config.transmittance.height));
    transmittancePass.end();

    const multiScatteringPass = encoder.beginComputePass();
    multiScatteringPass.setPipeline(multiScatteringStep);
    multiScatteringPass.setBindGroup(
        0,
        device.createBindGroup({
            layout: multiScatteringStep.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: atmosphereBuffer } },
                { binding: 1, resource: transmittance.createView() },
                { binding: 2, resource: sampler },
                { binding: 3, resource: multiScattering.createView() },
            ],
        }),
    );
    multiScatteringPass.dispatchWorkgroups(config.multiScattering.width, config.multiScattering.height);
    multiScatteringPass.end();

    device.queue.submit([encoder.finish()]);

    let destroyed = false;
    return {
        model,
        config,
        quality: options.config ? null : quality,
        transmittance,
        multiScattering,
        sampler,
        atmosphereBuffer,
        get memoryBytes() {
            return destroyed ? 0 : bytesOf(transmittance, multiScattering, atmosphereBuffer);
        },
        destroy() {
            destroyed = true;
            transmittance.destroy();
            multiScattering.destroy();
            atmosphereBuffer.destroy();
        },
    };
}
