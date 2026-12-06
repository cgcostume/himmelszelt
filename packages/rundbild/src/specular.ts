import { textureBytes } from "./textures.js";
import * as wgsl from "./wgsl/internal.js";

/** A specular pass' settings, fixed when it is made. */
export interface SpecularPassOptions {
    /** Edge of each face of the prefiltered cube map's first level, the mirror's, in texels, 128 by default. */
    size?: number;
    /**
     * Mip levels of the prefiltered cube map, each a roughness, the mirror's at the first and 1 at the last: by default
     * as many as halve the size down to 8 texels, 5 for 128. At least 2, at most down to 1 texel.
     */
    levels?: number;
    /** The family's quality level, "medium" by default: `SPECULAR_SAMPLES` of it are `samples`, unless given. */
    quality?: QualityLevel;
    /**
     * GGX samples per texel for a lobe whose alpha, roughness squared, spans one texel of its level's faces, 1 over
     * their edge in texels, the quality level's by default, 32: each level takes as many times that as the square of how many texels its
     * lobe spans, at least as many and at most 1024. The second level of a 128 cube map spans one, the next ones 2, 4
     * and 8, so 32, 128, 512 and 1024; a larger one spends no more on lobes narrower than its texels. Each sample reads
     * the source's mips, so few do for a sky; an HDRI with the Sun in it takes more on its sharp levels before its
     * glints stop showing the samples' pattern.
     */
    samples?: number;
    /** Whether the source cube maps are cubified, see `wgsl.cube`. The prefiltered cube map is a plain one either way. */
    cubified?: boolean;
    /**
     * The source cube maps' format, rgba16float by default. rgba32float is read through a nearest sampler unless the
     * device has the "float32-filterable" feature.
     */
    sourceFormat?: "rgba16float" | "rgba32float";
    /** Edge of the split-sum table in texels, 32 by default: cosines to the eye across, roughnesses down. */
    splitSumSize?: number;
}

/** What one encode of the specular pass refreshes, all of it by default, and how it is timed. */
export interface SpecularEncodeOptions {
    /** Only this mip level, from 0, the mirror, to `levels - 1`, roughness 1: a refresh spread over frames. */
    level?: number;
    /** Only this face, 0 to 5 in WebGPU's order +x, -x, +y, -y, +z, -z. */
    face?: number;
    /** Timestamps at the beginning and the end of the pass' one compute pass. */
    timestampWrites?: GPUComputePassTimestampWrites;
}

/**
 * Specular image-based lighting from a cube map in cd/m², the sky's or any other, after Karis 2013's split sum: a cube
 * map prefiltered by the GGX lobe of one roughness per mip level, and a table of GGX's reflectance for every cosine to
 * the eye and roughness. Shade with `rbSpecularLight` from `wgsl.lighting`, and diffuse with `IrradiancePass.sh`.
 */
export interface SpecularPass {
    /**
     * The prefiltered light, a cube map, rgba16float, in the source's units: level 0 holds the mirror, the last
     * roughness 1. Sample it with a sampler filtering linearly between levels, at the level `rbSpecularLevel` gives,
     * or through `rbPrefilteredLight`. Which roughness each level holds in between is an implementation detail that may
     * improve in a minor release; today each holds half the next one's, 0.125, 0.25, 0.5 and 1 for 5 levels.
     */
    readonly prefiltered: GPUTexture;
    /**
     * The split-sum table, rgba16float, the scale and the bias to F0 for every cosine to the eye and roughness. Made
     * when the pass is, the same for every environment. Read it only with `rbSplitSum`: how its texels lay out cosine
     * and roughness is an implementation detail that may improve in a minor release.
     */
    readonly splitSum: GPUTexture;
    /**
     * Records `source`, a cube map of the pass' source format with `TEXTURE_BINDING` usage and best with all its mip
     * levels, into `prefiltered`: every level and face, or the one level or face the options name. The levels read
     * the source alone, never each other, so a refresh can be spread over frames in any order. Throws on any other
     * source, level or face.
     */
    encode(encoder: GPUCommandEncoder, source: GPUTexture, options?: SpecularEncodeOptions): void;
    /** Bytes the pass holds on the GPU: the prefiltered cube map, the table, the samples and their uniforms. */
    readonly memoryBytes: number;
    /**
     * Frees what the pass holds on the GPU, `prefiltered` and `splitSum` with it; idempotent, and every later call but
     * this throws.
     */
    destroy(): void;
}

/**
 * Mip levels added to each sample's footprint, a little blur over the pattern of a few samples: Colbert and Krivanek
 * add 1, which blurs a sky's glints measurably more than half a level does.
 */
const LOD_BIAS = 0.5;
/** The most samples a texel takes; from how many, for up to how many texels, a workgroup shares one texel's, as measured. */
const MOST_SAMPLES = 1024;
const SPREAD = 64;
const SPREAD_TEXELS = 6 * 32 * 32;

/** The radical inverse of i in base 2, the second coordinate of Hammersley's point set (Hammersley 1960). */
const radicalInverse = (i: number) => {
    let bits = i >>> 0;
    bits = ((bits << 16) | (bits >>> 16)) >>> 0;
    bits = (((bits & 0x55555555) << 1) | ((bits & 0xaaaaaaaa) >>> 1)) >>> 0;
    bits = (((bits & 0x33333333) << 2) | ((bits & 0xcccccccc) >>> 2)) >>> 0;
    bits = (((bits & 0x0f0f0f0f) << 4) | ((bits & 0xf0f0f0f0) >>> 4)) >>> 0;
    bits = (((bits & 0x00ff00ff) << 8) | ((bits & 0xff00ff00) >>> 8)) >>> 0;
    return bits / 4294967296;
};

/**
 * `samples` GGX directions for `roughness` about the normal z, normal and eye one, those above the horizon, each with
 * its log2 mip level offset: half the log2 of its share of the sphere over 4, the solid angle of a source texel at a
 * face's middle times its size squared, plus the bias. Karis 2013's `ImportanceSampleGGX` over the Hammersley set.
 */
export function specularSamples(roughness: number, samples: number): number[][] {
    const alpha = roughness * roughness;
    const a2 = alpha * alpha;
    const out: number[][] = [];
    for (let i = 0; i < samples; ++i) {
        const u = (i + 0.5) / samples;
        const phi = 2 * Math.PI * radicalInverse(i);
        const q = 1 + (a2 - 1) * u;
        const cosH = Math.sqrt((1 - u) / q);
        const sinH = Math.sqrt((a2 * u) / q);
        const l = [2 * cosH * sinH * Math.cos(phi), 2 * cosH * sinH * Math.sin(phi), 2 * cosH * cosH - 1];
        if ((l[2] as number) <= 0) continue;
        const d = a2 / (Math.PI * (cosH * cosH * (a2 - 1) + 1) ** 2);
        // The density over directions l with the eye along the normal: D cosH / (4 vDotH), vDotH being cosH.
        const share = 1 / (samples * (d / 4));
        out.push([...l, 0.5 * Math.log2(share / 4) + LOD_BIAS]);
    }
    return out;
}

const dispatch = (n: number) => Math.ceil(n / 8);
const SLOT = 16;

/** The family's quality levels. */
export type QualityLevel = "low" | "medium" | "high" | "ultra";

/** The specular pass' `samples` by quality level. */
export const SPECULAR_SAMPLES: Readonly<Record<QualityLevel, number>> = { low: 16, medium: 32, high: 64, ultra: 128 };

/** Creates the pass, its prefiltered cube map and its split-sum table, which it fills at once on the device's queue. */
export async function createSpecularPass(device: GPUDevice, options: SpecularPassOptions = {}): Promise<SpecularPass> {
    const {
        size = 128,
        quality = "medium",
        cubified = false,
        sourceFormat = "rgba16float",
        splitSumSize = 32,
    } = options;
    if (!Object.hasOwn(SPECULAR_SAMPLES, quality)) throw new Error(`rundbild: no quality level ${quality}`);
    const { samples = SPECULAR_SAMPLES[quality] } = options;
    if (!Number.isInteger(size) || size < 1) throw new Error(`rundbild: a cube face of ${size} texels`);
    const finest = Math.floor(Math.log2(size)) + 1;
    const { levels = Math.max(2, finest - 3) } = options;
    if (!Number.isInteger(levels) || levels < 2 || levels > finest) {
        throw new Error(`rundbild: a ${size} cube map holds 2 to ${finest} roughness levels, not ${levels}`);
    }
    if (!Number.isInteger(samples) || samples < 1) throw new Error("rundbild: at least 1 sample per texel");
    if (sourceFormat !== "rgba16float" && sourceFormat !== "rgba32float") {
        throw new Error(`rundbild: the specular pass reads rgba16float or rgba32float, not ${sourceFormat}`);
    }
    if (!Number.isInteger(splitSumSize) || splitSumSize < 2)
        throw new Error("rundbild: a split-sum table of 2 or more");
    const filterable = sourceFormat !== "rgba32float" || device.features.has("float32-filterable");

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
        ],
    });
    const levelLayout = device.createBindGroupLayout({
        entries: [
            {
                binding: 0,
                visibility: GPUShaderStage.COMPUTE,
                storageTexture: { format: "rgba16float", viewDimension: "2d-array" },
            },
            { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
            { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform" } },
        ],
    });
    const reduce = wgsl.workgroupSum(SPREAD, device.features.has("subgroups"));
    const module = device.createShaderModule({ code: [reduce, wgsl.cube, wgsl.finite, wgsl.specular].join("\n") });
    const layout = device.createPipelineLayout({ bindGroupLayouts: [sourceLayout, levelLayout] });
    const constants = { RB_SOURCE_CUBIFIED: cubified ? 1 : 0 };
    const [prefilter, spread, table] = await Promise.all([
        device.createComputePipelineAsync({
            label: "rundbild:prefilter",
            layout,
            compute: { module, entryPoint: "rbPrefilter", constants },
        }),
        device.createComputePipelineAsync({
            label: "rundbild:prefilterSpread",
            layout,
            compute: { module, entryPoint: "rbPrefilterSpread", constants },
        }),
        device.createComputePipelineAsync({
            label: "rundbild:splitSum",
            layout: "auto",
            compute: { module: device.createShaderModule({ code: wgsl.splitSum }), entryPoint: "rbSplitSumTable" },
        }),
    ]);

    const prefiltered = device.createTexture({
        label: "rundbild:prefiltered",
        size: { width: size, height: size, depthOrArrayLayers: 6 },
        mipLevelCount: levels,
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
        textureBindingViewDimension: "cube",
    });
    const splitSum = device.createTexture({
        label: "rundbild:splitSum",
        size: { width: splitSumSize, height: splitSumSize },
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
    });

    // Every level's samples one after the other, and per level a uniform slot for all faces and one for each face.
    const sets = Array.from({ length: levels }, (_, level) => {
        if (level === 0) return [];
        const roughness = 2 ** (level - levels + 1);
        const spans = roughness * roughness * Math.max(1, size >> level);
        const count = Math.round(samples * spans * spans);
        return specularSamples(roughness, Math.min(MOST_SAMPLES, Math.max(samples, count)));
    });
    const sampleData = new Float32Array(Math.max(1, sets.flat().length) * 4);
    sets.flat().forEach((sample, i) => {
        sampleData.set(sample, i * 4);
    });
    const sampleBuffer = device.createBuffer({
        label: "rundbild:specularSamples",
        size: sampleData.byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(sampleBuffer, 0, sampleData);
    const stride = Math.max(SLOT, device.limits.minUniformBufferOffsetAlignment);
    const uniform = device.createBuffer({
        label: "rundbild:specularLevels",
        size: levels * 7 * stride,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const levelGroups: GPUBindGroup[][] = [];
    let first = 0;
    sets.forEach((set, level) => {
        const weight = set.length ? 1 / set.reduce((sum, s) => sum + (s[2] as number), 0) : 0;
        const groups: GPUBindGroup[] = [];
        for (let choice = 0; choice < 7; ++choice) {
            const slot = (level * 7 + choice) * stride;
            const data = new ArrayBuffer(SLOT);
            new Uint32Array(data, 0, 3).set([first, set.length, Math.max(0, choice - 1)]);
            new Float32Array(data, 12, 1)[0] = weight;
            device.queue.writeBuffer(uniform, slot, data);
            const view = prefiltered.createView({
                dimension: "2d-array",
                baseMipLevel: level,
                mipLevelCount: 1,
                baseArrayLayer: Math.max(0, choice - 1),
                arrayLayerCount: choice === 0 ? 6 : 1,
            });
            groups.push(
                device.createBindGroup({
                    layout: levelLayout,
                    entries: [
                        { binding: 0, resource: view },
                        { binding: 1, resource: { buffer: sampleBuffer } },
                        { binding: 2, resource: { buffer: uniform, offset: slot, size: SLOT } },
                    ],
                }),
            );
        }
        levelGroups.push(groups);
        first += set.length;
    });

    {
        const encoder = device.createCommandEncoder({ label: "rundbild:splitSum" });
        const pass = encoder.beginComputePass({ label: "rundbild:splitSum" });
        pass.setPipeline(table);
        pass.setBindGroup(
            0,
            device.createBindGroup({
                layout: table.getBindGroupLayout(0),
                entries: [{ binding: 0, resource: splitSum.createView() }],
            }),
        );
        pass.dispatchWorkgroups(dispatch(splitSumSize), dispatch(splitSumSize));
        pass.end();
        device.queue.submit([encoder.finish()]);
    }

    const linear = filterable ? "linear" : "nearest";
    const sampler = device.createSampler({ magFilter: linear, minFilter: linear, mipmapFilter: linear });
    let lastSource: GPUTexture | undefined;
    let sourceGroup: GPUBindGroup | undefined;
    const memoryBytes = textureBytes(prefiltered, 8) + textureBytes(splitSum, 8) + sampleBuffer.size + uniform.size;

    let destroyed = false;
    return {
        prefiltered,
        splitSum,
        get memoryBytes() {
            return destroyed ? 0 : memoryBytes;
        },

        encode(encoder, source, { level, face, timestampWrites } = {}) {
            if (destroyed) throw new Error("rundbild: the specular pass was destroyed");
            if (source.format !== sourceFormat) {
                throw new Error(`rundbild: this specular pass reads ${sourceFormat}, not ${source.format}`);
            }
            if (source.dimension !== "2d" || source.depthOrArrayLayers !== 6 || source.width !== source.height) {
                throw new Error("rundbild: the specular pass reads a cube map, a square 2D texture of six layers");
            }
            if (!(source.usage & GPUTextureUsage.TEXTURE_BINDING)) {
                throw new Error("rundbild: the specular pass needs TEXTURE_BINDING usage on what it reads");
            }
            if (level !== undefined && !(Number.isInteger(level) && level >= 0 && level < levels)) {
                throw new Error(`rundbild: the prefiltered cube map's levels are 0 to ${levels - 1}, not ${level}`);
            }
            if (face !== undefined && !(Number.isInteger(face) && face >= 0 && face < 6)) {
                throw new Error(`rundbild: a cube map's faces are 0 to 5, not ${face}`);
            }
            if (source !== lastSource || !sourceGroup) {
                lastSource = source;
                sourceGroup = device.createBindGroup({
                    layout: sourceLayout,
                    entries: [
                        { binding: 0, resource: source.createView({ dimension: "cube" }) },
                        { binding: 1, resource: sampler },
                    ],
                });
            }
            const pass = encoder.beginComputePass({
                label: "rundbild:prefilter",
                ...(timestampWrites && { timestampWrites }),
            });

            const from = level ?? 0;
            const to = level === undefined ? levels : level + 1;
            for (let mip = from; mip < to; ++mip) {
                const texels = Math.max(1, size >> mip);
                const faces = face === undefined ? 6 : 1;
                const wide = (sets[mip]?.length ?? 0) >= SPREAD && texels * texels * faces <= SPREAD_TEXELS;
                pass.setPipeline(wide ? spread : prefilter);
                pass.setBindGroup(0, sourceGroup);
                pass.setBindGroup(1, levelGroups[mip]?.[face === undefined ? 0 : face + 1] as GPUBindGroup);
                const groups = wide ? texels : dispatch(texels);
                pass.dispatchWorkgroups(groups, groups, faces);
            }
            pass.end();
        },

        destroy() {
            destroyed = true;
            prefiltered.destroy();
            splitSum.destroy();
            sampleBuffer.destroy();
            uniform.destroy();
            lastSource = undefined;
            sourceGroup = undefined;
        },
    };
}
