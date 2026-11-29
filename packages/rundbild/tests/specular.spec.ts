import { expect, test } from "@playwright/test";
import { createCubeMipPass, createSpecularPass } from "../dist/index.js";
import * as wgsl from "../dist/wgsl.js";
import { cubeDirection, filledCube, gpuDevice, readLevel } from "./gpu.js";

/** GGX's normal distribution at the cosine `cosH` between normal and half vector, alpha the roughness squared. */
const ggx = (cosH: number, roughness: number) => {
    const a2 = roughness ** 4;
    return a2 / (Math.PI * (cosH * cosH * (a2 - 1) + 1) ** 2);
};

/**
 * The split sum's scale and bias integrated numerically: a midpoint rule over GGX's cumulative distribution and the
 * azimuth, `steps` each way, with Smith's height-correlated visibility and Schlick's Fresnel.
 */
function splitSumReference(nDotV: number, roughness: number, steps = 256): [number, number] {
    const a2 = roughness ** 4;
    const v = [Math.sqrt(1 - nDotV * nDotV), 0, nDotV];
    let scale = 0;
    let bias = 0;
    for (let i = 0; i < steps; ++i) {
        const u = (i + 0.5) / steps;
        const cosH = Math.sqrt((1 - u) / (1 + (a2 - 1) * u));
        const sinH = Math.sqrt(1 - cosH * cosH);
        for (let j = 0; j < steps; ++j) {
            const phi = (2 * Math.PI * (j + 0.5)) / steps;
            const h = [sinH * Math.cos(phi), sinH * Math.sin(phi), cosH];
            const vDotH = (v[0] as number) * (h[0] as number) + nDotV * cosH;
            const nDotL = 2 * vDotH * cosH - nDotV;
            if (nDotL <= 0 || vDotH <= 0) continue;
            const lambdaV = nDotL * Math.sqrt(nDotV * nDotV * (1 - a2) + a2);
            const lambdaL = nDotV * Math.sqrt(nDotL * nDotL * (1 - a2) + a2);
            const weight = (4 * (0.5 / (lambdaV + lambdaL)) * nDotL * vDotH) / cosH;
            const fresnel = (1 - vDotH) ** 5;
            scale += weight * (1 - fresnel);
            bias += weight * fresnel;
        }
    }
    return [scale / steps ** 2, bias / steps ** 2];
}

/** `rbSplitSum` evaluated for each (cosine, roughness), the table bound and sampled linearly. */
async function splitSumLookups(device: GPUDevice, table: GPUTexture, points: [number, number][]) {
    const module = device.createShaderModule({
        code: `${wgsl.lighting}
@group(0) @binding(0) var table: texture_2d<f32>;
@group(0) @binding(1) var filtered: sampler;
@group(0) @binding(2) var<storage, read> inputs: array<vec2f>;
@group(0) @binding(3) var<storage, read_write> outputs: array<vec2f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= arrayLength(&inputs)) { return; }
    outputs[id.x] = rbSplitSum(table, filtered, inputs[id.x].x, inputs[id.x].y);
}`,
    });
    const bytes = points.length * 8;
    const input = device.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(input, 0, new Float32Array(points.flat()));
    const output = device.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const read = device.createBuffer({ size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const sampler = device.createSampler({ magFilter: "linear", minFilter: "linear" });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: table.createView() },
                { binding: 1, resource: sampler },
                { binding: 2, resource: { buffer: input } },
                { binding: 3, resource: { buffer: output } },
            ],
        }),
    );
    pass.dispatchWorkgroups(Math.ceil(points.length / 64));
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, bytes);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = new Float32Array(read.getMappedRange().slice(0));
    for (const buffer of [input, output, read]) buffer.destroy();
    return points.map((_, i) => [values[i * 2], values[i * 2 + 1]] as [number, number]);
}

/** A cube map of `size` with its mips, filled by `expression` of the direction d, levels below averaged by the mip pass. */
async function sourceCube(device: GPUDevice, size: number, expression: string) {
    const cube = filledCube(device, size, expression, 0, true);
    const mips = await createCubeMipPass(device);
    const encoder = device.createCommandEncoder();
    mips.encode(encoder, cube);
    device.queue.submit([encoder.finish()]);
    return cube;
}

test("a constant environment comes back the same at every roughness, from the mirror to 1", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const L = [0.5, 1, 2];
    const source = await sourceCube(device, 64, `vec4f(${L.join(", ")}, 1.0)`);
    for (const samples of [1, 32]) {
        const specular = await createSpecularPass(device, { size: 32, levels: 6, samples });
        const encoder = device.createCommandEncoder();
        specular.encode(encoder, source);
        device.queue.submit([encoder.finish()]);
        for (let level = 0; level < 6; ++level) {
            const texels = await readLevel(device, specular.prefiltered, level);
            let worst = 0;
            texels.forEach((v, i) => {
                if (i % 4 < 3) worst = Math.max(worst, Math.abs(v / (L[i % 4] as number) - 1));
            });
            expect(worst, `samples ${samples}, level ${level}`).toBeLessThan(1e-3);
        }
        specular.destroy();
    }
    source.destroy();
});

test("the split-sum table holds the mirror's closed form at roughness 0 and the integral everywhere", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const specular = await createSpecularPass(device, { size: 8, levels: 2 });
    const size = specular.splitSum.width;
    const table = await readLevel(device, specular.splitSum);
    const at = (x: number, y: number) => [table[(y * size + x) * 4], table[(y * size + x) * 4 + 1]] as [number, number];
    // A mirror reflects F0 + (1 - F0) (1 - cos)^5: scale 1 - (1 - cos)^5 and bias (1 - cos)^5.
    for (let x = 0; x < size; ++x) {
        const fresnel = (1 - Math.max(x / (size - 1), 1 / 4096)) ** 5;
        const [scale, bias] = at(x, 0);
        expect(Math.abs(scale - (1 - fresnel))).toBeLessThan(2e-3);
        expect(Math.abs(bias - fresnel)).toBeLessThan(2e-3);
    }
    expect(at(size - 1, 0)).toEqual([1, 0]);
    // From the second column on: at the horizon the integral is too thin for a midpoint rule of any reasonable size.
    let worst = 0;
    for (let y = 0; y < size; y += 3) {
        for (let x = 1; x < size; x += 3) {
            const reference = splitSumReference(x / (size - 1), y / (size - 1), 512);
            const [scale, bias] = at(x, y);
            worst = Math.max(worst, Math.abs(scale - reference[0]), Math.abs(bias - reference[1]));
        }
    }
    expect(worst).toBeLessThan(6e-3);
    specular.destroy();
});

test("at roughness 1 the table's scale and bias sum to the closed form 1 - cos ln(1 + 1 / cos), grazing column too", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // GGX at alpha 1 is D = 1 / pi, height-correlated Smith G2 = 2 cosV cosL / (cosV + cosL), so a white furnace sends
    // back E(cosV) = the integral of cosL / (cosV + cosL) over cosL from 0 to 1, independent of the sampling.
    const specular = await createSpecularPass(device, { size: 8, levels: 2 });
    const size = specular.splitSum.width;
    const table = await readLevel(device, specular.splitSum);
    const errors = Array.from({ length: size }, (_, x) => {
        const cos = Math.max(x / (size - 1), 1 / 4096);
        const at = ((size - 1) * size + x) * 4;
        return Math.abs((table[at] as number) + (table[at + 1] as number) - (1 - cos * Math.log(1 + 1 / cos)));
    });
    console.log(
        `roughness 1, scale + bias off the closed form: grazing ${errors[0]?.toExponential(2)}, others at most ${Math.max(...errors.slice(1)).toExponential(2)}`,
    );
    expect(Math.max(...errors.slice(1))).toBeLessThan(3e-3);
    expect(errors[0]).toBeLessThan(4e-3);
    specular.destroy();
});

test("rbSplitSum interpolates the table to within 0.01 of the integral between its texels", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const specular = await createSpecularPass(device, { size: 8, levels: 2 });
    const points: [number, number][] = [];
    for (let i = 0; i < 12; ++i) for (let j = 0; j < 12; ++j) points.push([(i + 0.37) / 12, (j + 0.61) / 12]);
    points.push([1, 0], [1, 1]);
    const lookups = await splitSumLookups(device, specular.splitSum, points);
    let worst = 0;
    points.forEach(([nDotV, roughness], i) => {
        const reference = splitSumReference(nDotV, roughness, 384);
        const [scale, bias] = lookups[i] as [number, number];
        worst = Math.max(worst, Math.abs(scale - reference[0]), Math.abs(bias - reference[1]));
    });
    expect(worst).toBeLessThan(0.01);
    specular.destroy();
});

// A spot 5° wide at 40° up, north-east, against black: wider than the samples' footprints, narrower than most lobes.
const TOWARD = [0.5417, 0.5417, 0.6428] as const;
const SPOT = `vec4f(vec3f(exp((dot(d, vec3f(${TOWARD.join(", ")})) - 1.0) / 0.00762)), 1.0)`;

/** The spot on the CPU at 48 texels a face, each texel's direction, solid angle and light. */
const spotTexels = (() => {
    const texels: [number, number, number, number, number][] = [];
    for (let face = 0; face < 6; ++face) {
        for (let y = 0; y < 48; ++y) {
            for (let x = 0; x < 48; ++x) {
                const l = cubeDirection(face, x, y, 48);
                const s = ((x + 0.5) / 48) * 2 - 1;
                const t = ((y + 0.5) / 48) * 2 - 1;
                const light = Math.exp((l[0] * TOWARD[0] + l[1] * TOWARD[1] + l[2] * TOWARD[2] - 1) / 0.00762);
                texels.push([...l, (1 + s * s + t * t) ** -1.5, light]);
            }
        }
    }
    return texels;
})();

/** The spot weighted by GGX's lobe about r, its normal and eye: D(h) (r . l) over every texel, h halfway to l. */
function spotThroughLobe(r: readonly [number, number, number], roughness: number) {
    let sum = 0;
    let weights = 0;
    for (const [lx, ly, lz, solidAngle, light] of spotTexels) {
        const cos = r[0] * lx + r[1] * ly + r[2] * lz;
        if (cos <= 0) continue;
        const w =
            (roughness === 0 ? (cos > 0.9998 ? 1 : 0) : ggx(Math.sqrt((1 + cos) / 2), roughness)) * cos * solidAngle;
        sum += w * light;
        weights += w;
    }
    return sum / weights;
}

/** `rbPrefilteredLight` along every direction for `roughness`, red only. */
async function prefilteredLookups(
    device: GPUDevice,
    prefiltered: GPUTexture,
    directions: number[][],
    roughness: number,
) {
    const module = device.createShaderModule({
        code: `${wgsl.lighting}
@group(0) @binding(0) var prefiltered: texture_cube<f32>;
@group(0) @binding(1) var filtered: sampler;
@group(0) @binding(2) var<storage, read> inputs: array<vec4f>;
@group(0) @binding(3) var<storage, read_write> outputs: array<f32>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= arrayLength(&inputs)) { return; }
    outputs[id.x] = rbPrefilteredLight(prefiltered, filtered, inputs[id.x].xyz, ${roughness.toFixed(6)}).r;
}`,
    });
    const input = device.createBuffer({
        size: directions.length * 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(input, 0, new Float32Array(directions.flatMap((d) => [...d, 0])));
    const bytes = directions.length * 4;
    const output = device.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const read = device.createBuffer({ size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const sampler = device.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: prefiltered.createView({ dimension: "cube" }) },
                { binding: 1, resource: sampler },
                { binding: 2, resource: { buffer: input } },
                { binding: 3, resource: { buffer: output } },
            ],
        }),
    );
    pass.dispatchWorkgroups(Math.ceil(directions.length / 64));
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, bytes);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = Array.from(new Float32Array(read.getMappedRange().slice(0)));
    for (const buffer of [input, output, read]) buffer.destroy();
    return values;
}

test("a bright spot spreads over GGX's lobe at each level's roughness, as the lobe integrated over it has it", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const source = await sourceCube(device, 128, SPOT);
    const specular = await createSpecularPass(device, { size: 64, levels: 5 });
    const encoder = device.createCommandEncoder();
    specular.encode(encoder, source);
    device.queue.submit([encoder.finish()]);
    for (const level of [1, 2, 3, 4]) {
        // Roughness halves from 1 at the last level up to the second, 0.125 for 5 levels.
        const roughness = 2 ** (level - 4);
        const size = 64 >> level;
        const prefiltered = await readLevel(device, specular.prefiltered, level);
        let worst = 0;
        let peak = 0;
        for (let face = 0; face < 6; ++face) {
            for (let y = 0; y < size; ++y) {
                for (let x = 0; x < size; ++x) {
                    const expected = spotThroughLobe(cubeDirection(face, x, y, size), roughness);
                    peak = Math.max(peak, expected);
                    const got = prefiltered[((face * size + y) * size + x) * 4] as number;
                    worst = Math.max(worst, Math.abs(got - expected));
                }
            }
        }
        // Within 5% of the peak, 8% on the two sharpest, whose lobes span a texel or less, and whose 32 samples the spot
        // still shows.
        expect(worst / peak, `roughness ${roughness}`).toBeLessThan(level <= 2 ? 0.08 : 0.05);
    }
    source.destroy();
    specular.destroy();
});

test("between levels, rbPrefilteredLight stays near the lobe of the roughness asked for, below the second level too", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const source = await sourceCube(device, 128, SPOT);
    const specular = await createSpecularPass(device, { size: 64, levels: 5 });
    const encoder = device.createCommandEncoder();
    specular.encode(encoder, source);
    device.queue.submit([encoder.finish()]);
    // Every direction within 30° of the spot, where its light is, 16 texels a face.
    const directions: [number, number, number][] = [];
    for (let face = 0; face < 6; ++face) {
        for (let y = 0; y < 16; ++y) {
            for (let x = 0; x < 16; ++x) {
                const d = cubeDirection(face, x, y, 16);
                if (d[0] * TOWARD[0] + d[1] * TOWARD[1] + d[2] * TOWARD[2] > Math.cos(Math.PI / 6)) directions.push(d);
            }
        }
    }
    // Measured: below the second level a third to a half less off than with levels spread evenly in roughness, above
    // 0.5 three times more, where the lobes are wide and the light smooth; mean and worst of the peak, at most.
    const bounds: [number, number, number][] = [
        [0.04, 0.01, 0.1],
        [0.08, 0.012, 0.14],
        [0.18, 0.02, 0.13],
        [0.35, 0.06, 0.3],
        [0.7, 0.17, 0.5],
    ];
    const worsts: string[] = [];
    for (const [roughness, meanBound, worstBound] of bounds) {
        const got = await prefilteredLookups(device, specular.prefiltered, directions, roughness);
        const expected = directions.map((d) => spotThroughLobe(d, roughness));
        const peak = Math.max(...expected);
        const off = expected.map((e, i) => Math.abs((got[i] as number) - e) / peak);
        const mean = off.reduce((a, b) => a + b, 0) / off.length;
        worsts.push(`${roughness}: ${(mean * 100).toFixed(1)}%/${(Math.max(...off) * 100).toFixed(1)}%`);
        expect(mean, `roughness ${roughness}`).toBeLessThan(meanBound);
        expect(Math.max(...off), `roughness ${roughness}`).toBeLessThan(worstBound);
    }
    console.log(`prefiltered light between levels, mean/worst off the lobe, of the peak: ${worsts.join(", ")}`);
    source.destroy();
    specular.destroy();
});

test("one level or one face writes what the whole refresh writes there", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const source = await sourceCube(
        device,
        64,
        "vec4f(1.0 + d * vec3f(0.5, 0.3, 0.8) + 20.0 * pow(max(d.z, 0.0), 40.0), 1.0)",
    );
    const whole = await createSpecularPass(device, { size: 32 });
    const sliced = await createSpecularPass(device, { size: 32 });
    const levels = whole.prefiltered.mipLevelCount;
    const encoder = device.createCommandEncoder();
    whole.encode(encoder, source);
    for (let level = 0; level < levels; ++level) {
        if (level % 2) for (let face = 0; face < 6; ++face) sliced.encode(encoder, source, { level, face });
        else sliced.encode(encoder, source, { level });
    }
    device.queue.submit([encoder.finish()]);
    for (let level = 0; level < levels; ++level) {
        const [a, b] = [
            await readLevel(device, whole.prefiltered, level),
            await readLevel(device, sliced.prefiltered, level),
        ];
        // Up to the order a workgroup's subgroups add up in.
        const worst = a.reduce(
            (w, v, i) => Math.max(w, Math.abs(v - (b[i] as number)) / Math.max(Math.abs(v), 1e-6)),
            0,
        );
        expect(worst, `level ${level}`).toBeLessThanOrEqual(1e-3);
    }
    expect(() => whole.encode(device.createCommandEncoder(), source, { level: levels })).toThrow(/levels are 0 to/);
    expect(() => whole.encode(device.createCommandEncoder(), source, { face: 6 })).toThrow(/faces are 0 to 5/);
    for (const pass of [whole, sliced]) pass.destroy();
    source.destroy();
});

test("the specular pass holds its cube map, its table, its samples and its uniforms, and says so", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const specular = await createSpecularPass(device, { size: 128 });
    expect(specular.prefiltered.mipLevelCount).toBe(5);
    expect(specular.prefiltered.width).toBe(128);
    const cube = 6 * 8 * (128 ** 2 + 64 ** 2 + 32 ** 2 + 16 ** 2 + 8 ** 2);
    const table = 32 * 32 * 8;
    expect(specular.memoryBytes).toBeGreaterThan(cube + table);
    expect(specular.memoryBytes).toBeLessThan(cube + table + 64 * 1024);
    specular.destroy();
    await expect(createSpecularPass(device, { size: 128, levels: 9 })).rejects.toThrow(/2 to 8 roughness levels/);
});

test("rbSpecularLight in a constant environment is the light times F0 A + B, and rbDiffuseLight albedo times it", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const specular = await createSpecularPass(device, { size: 16, levels: 3 });
    const source = await sourceCube(device, 16, "vec4f(2.0, 2.0, 2.0, 1.0)");
    let encoder = device.createCommandEncoder();
    specular.encode(encoder, source);
    device.queue.submit([encoder.finish()]);
    const module = device.createShaderModule({
        code: `${wgsl.lighting}
@group(0) @binding(0) var prefiltered: texture_cube<f32>;
@group(0) @binding(1) var table: texture_2d<f32>;
@group(0) @binding(2) var filtered: sampler;
@group(0) @binding(3) var<storage, read_write> outputs: array<vec4f, 3>;
@compute @workgroup_size(1)
fn main() {
    let n = vec3f(0.0, 0.0, 1.0);
    let v = normalize(vec3f(0.6, 0.0, 0.8));
    outputs[0] = vec4f(rbSpecularLight(prefiltered, table, filtered, n, v, 0.6, vec3f(0.04)), 0.0);
    outputs[1] = vec4f(rbSplitSum(table, filtered, 0.8, 0.6), 0.0, 0.0);
    // The coefficients of a constant 2: only the first, 2 sqrt(4 pi) times 1 / (2 sqrt(pi)) of it.
    var sh: array<vec4f, 9>;
    sh[0] = vec4f(vec3f(4.0 * sqrt(3.14159265)), 0.0);
    outputs[2] = vec4f(rbDiffuseLight(sh, n, vec3f(0.5)), 0.0);
}`,
    });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const output = device.createBuffer({ size: 48, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const read = device.createBuffer({ size: 48, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: specular.prefiltered.createView({ dimension: "cube" }) },
                { binding: 1, resource: specular.splitSum.createView() },
                {
                    binding: 2,
                    resource: device.createSampler({
                        magFilter: "linear",
                        minFilter: "linear",
                        mipmapFilter: "linear",
                    }),
                },
                { binding: 3, resource: { buffer: output } },
            ],
        }),
    );
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, 48);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const [r, , , , a, b, , , d] = new Float32Array(read.getMappedRange().slice(0));
    expect(r as number).toBeCloseTo(2 * (0.04 * (a as number) + (b as number)), 3);
    const [scale, bias] = splitSumReference(0.8, 0.6);
    expect(Math.abs((a as number) - scale)).toBeLessThan(0.01);
    expect(Math.abs((b as number) - bias)).toBeLessThan(0.01);
    // A white Lambertian surface under a constant 2 sends back 2, an albedo of 0.5 half of it.
    expect(d as number).toBeCloseTo(1, 4);
    for (const buffer of [output, read]) buffer.destroy();
    specular.destroy();
    source.destroy();
});

test("a white furnace comes back whole with rbSpecularLightMultiscattered, and short without", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const specular = await createSpecularPass(device, { size: 32 });
    const source = await sourceCube(device, 32, "vec4f(1.0, 1.0, 1.0, 1.0)");
    let encoder = device.createCommandEncoder();
    specular.encode(encoder, source);
    device.queue.submit([encoder.finish()]);
    const points: [number, number][] = [];
    for (let i = 0; i < 20; ++i) for (let j = 0; j <= 20; ++j) points.push([0.05 + (0.95 * i) / 19, j / 20]);
    const module = device.createShaderModule({
        code: `${wgsl.lighting}
@group(0) @binding(0) var prefiltered: texture_cube<f32>;
@group(0) @binding(1) var table: texture_2d<f32>;
@group(0) @binding(2) var filtered: sampler;
@group(0) @binding(3) var<storage, read> inputs: array<vec2f>;
@group(0) @binding(4) var<storage, read_write> outputs: array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= arrayLength(&inputs)) { return; }
    let c = inputs[id.x].x;
    let roughness = inputs[id.x].y;
    let n = vec3f(0.0, 0.0, 1.0);
    let v = vec3f(sqrt(1.0 - c * c), 0.0, c);
    // A white environment of 1 cd/m² gives pi lux; copper's F0 in green.
    let e = vec3f(3.14159265);
    let f0 = vec3f(1.0, 0.638, 1.0);
    let single = rbSpecularLight(prefiltered, table, filtered, n, v, roughness, f0);
    let multiple = rbSpecularLightMultiscattered(prefiltered, table, filtered, n, v, roughness, f0, e);
    outputs[id.x] = vec4f(single.r, multiple.r, single.g, multiple.g);
}`,
    });
    const bytes = points.length * 16;
    const input = device.createBuffer({
        size: points.length * 8,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(input, 0, new Float32Array(points.flat()));
    const output = device.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const read = device.createBuffer({ size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: specular.prefiltered.createView({ dimension: "cube" }) },
                { binding: 1, resource: specular.splitSum.createView() },
                {
                    binding: 2,
                    resource: device.createSampler({
                        magFilter: "linear",
                        minFilter: "linear",
                        mipmapFilter: "linear",
                    }),
                },
                { binding: 3, resource: { buffer: input } },
                { binding: 4, resource: { buffer: output } },
            ],
        }),
    );
    pass.dispatchWorkgroups(Math.ceil(points.length / 64));
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, bytes);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = new Float32Array(read.getMappedRange().slice(0));
    const column = (k: number) => Array.from({ length: points.length }, (_, i) => values[i * 4 + k] as number);
    const [single, multiple, copperSingle, copperMultiple] = [0, 1, 2, 3].map(column) as number[][];
    const range = (v: number[]) => [Math.min(...v), Math.max(...v)];
    const [singleLow] = range(single as number[]);
    const [low, high] = range(multiple as number[]);
    const atOne = points.findIndex(([c, r]) => c === 1 && r === 1);
    console.log(
        `white furnace over cosines 0.05 to 1 and roughness 0 to 1: single scattering ${singleLow?.toFixed(3)} to 1,`,
        `at roughness 1 head-on ${single?.[atOne]?.toFixed(3)}; multiple off 1 by at most`,
        Math.max(Math.abs((low as number) - 1), Math.abs((high as number) - 1)).toExponential(1),
    );
    expect(Math.abs((low as number) - 1)).toBeLessThan(2e-3);
    expect(Math.abs((high as number) - 1)).toBeLessThan(2e-3);
    expect(singleLow as number).toBeLessThan(0.7);
    // Copper gains light, never more than a white furnace's.
    (copperMultiple as number[]).forEach((m, i) => {
        expect(m).toBeGreaterThanOrEqual((copperSingle?.[i] as number) - 1e-4);
        expect(m).toBeLessThan(1.002);
    });
    for (const buffer of [input, output, read]) buffer.destroy();
    specular.destroy();
    source.destroy();
});
