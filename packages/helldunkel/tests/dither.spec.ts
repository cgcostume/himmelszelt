import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { BLUE_NOISE_SIZE, blueNoiseData, blueNoiseTexture } from "../src/bluenoise.js";
import { eachOnGpu, gpuDevice } from "./gpu.js";

const tonemap = readFileSync(new URL("../src/wgsl/tonemap.wgsl", import.meta.url), "utf8");

/** Bayer's index matrix by its recursion, M(2n) = [[4 M, 4 M + 2], [4 M + 3, 4 M + 1]], rows by y. */
function bayer(size: number): number[][] {
    if (size === 1) return [[0]];
    const half = size / 2;
    const m = bayer(half);
    const quadrant = [
        [0, 2],
        [3, 1],
    ];
    return Array.from({ length: size }, (_, y) =>
        Array.from(
            { length: size },
            (_, x) =>
                4 * (m[y % half]?.[x % half] ?? 0) + (quadrant[Math.floor(y / half)]?.[Math.floor(x / half)] ?? 0),
        ),
    );
}

/** The inverse of the triangular distribution's CDF on [-1, 1], at a uniform `u` in [0, 1). */
const triangular = (u: number) => (u < 0.5 ? -1 + Math.sqrt(2 * u) : 1 - Math.sqrt(2 * (1 - u)));

test("hdBayer is Bayer's 8x8 index matrix, tiled, each step centered", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const matrix = bayer(8);
    // The classic first row, as Bayer (1973) and every table since give it.
    expect(matrix[0]).toEqual([0, 32, 8, 40, 2, 34, 10, 42]);
    const pixels = Array.from({ length: 16 * 16 }, (_, i) => [i % 16, Math.floor(i / 16)]);
    const out = await eachOnGpu(
        device,
        `${tonemap}\nfn each(v: vec4f) -> vec4f { return vec4f(hdBayer(vec2u(v.xy))); }`,
        pixels,
    );
    for (const [i, [x = 0, y = 0]] of pixels.entries())
        expect(out[i]?.[0]).toBeCloseTo(((matrix[y % 8]?.[x % 8] ?? 0) + 0.5) / 64, 6);
});

test("hdDitherBy adds triangular noise a step wide, and hdDither does so by Jimenez' interleaved gradient noise", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const levels = 255;
    // By noise of one's own: a uniform u becomes the triangular quantile, scaled to a step.
    const us = Array.from({ length: 64 }, (_, i) => (i + 0.5) / 64);
    const by = await eachOnGpu(
        device,
        `${tonemap}\nfn each(v: vec4f) -> vec4f { return vec4f(hdDitherBy(vec3f(0.5), v.x, ${levels}.0), 0.0); }`,
        us.map((u) => [u]),
    );
    for (const [i, u] of us.entries()) expect(((by[i]?.[0] ?? 0) - 0.5) * levels).toBeCloseTo(triangular(u), 4);
    // By the pixel alone: Jimenez (2014), fract(52.9829189 · fract(0.06711056 x + 0.00583715 y)).
    const pixels = Array.from({ length: 64 * 8 }, (_, i) => [i % 64, Math.floor(i / 64) * 7]);
    const ign = ([x = 0, y = 0]: number[]) => {
        const fract = (v: number) => v - Math.floor(v);
        return fract(52.9829189 * fract(0.06711056 * x + 0.00583715 * y));
    };
    const out = await eachOnGpu(
        device,
        `${tonemap}\nfn each(v: vec4f) -> vec4f { return vec4f(hdDither(vec3f(0.5), vec2u(v.xy), ${levels}.0), 0.0); }`,
        pixels,
    );
    let mean = 0;
    pixels.forEach((pixel, i) => {
        const u = ign(pixel);
        const offset = ((out[i]?.[0] ?? 0) - 0.5) * levels;
        mean += offset / pixels.length;
        // Away from the ends, where the quantile is steep and a float's rounding of u shows.
        if (u > 0.01 && u < 0.99) expect(offset).toBeCloseTo(triangular(u), 2);
        expect(Math.abs(offset)).toBeLessThan(1);
    });
    expect(Math.abs(mean)).toBeLessThan(0.05);
});

test("hdBlueNoise reads each texel's rank, tiled by 64, moved along by the golden ratio each frame", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const data = blueNoiseData();
    const cases = [
        [0, 0, 0],
        [5, 9, 0],
        [69, 73, 0],
        [130, 200, 0],
        [5, 9, 1],
        [5, 9, 7],
        [5, 9, 4096],
        [63, 63, 4097],
    ];
    const code = `${tonemap}
@group(0) @binding(0) var noise: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> data: array<vec4f>;
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3u) {
    let v = data[id.x];
    data[id.x] = vec4f(hdBlueNoise(noise, vec2u(v.xy), u32(v.z)), 0.0, 0.0, 0.0);
}`;
    const module = device.createShaderModule({ code });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const size = cases.length * 16;
    const buffer = device.createBuffer({
        size,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buffer, 0, new Float32Array(cases.flatMap((c) => [...c, 0])));
    const staging = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: blueNoiseTexture(device).createView() },
                { binding: 1, resource: { buffer } },
            ],
        }),
    );
    pass.dispatchWorkgroups(cases.length);
    pass.end();
    encoder.copyBufferToBuffer(buffer, 0, staging, 0, size);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(staging.getMappedRange().slice(0));
    staging.unmap();
    cases.forEach(([x = 0, y = 0, frame = 0], i) => {
        const rank = data[(y % BLUE_NOISE_SIZE) * BLUE_NOISE_SIZE + (x % BLUE_NOISE_SIZE)] ?? 0;
        const golden = (Math.sqrt(5) - 1) / 2;
        const expected = ((rank + 0.5) / 256 + golden * (frame % 4096)) % 1;
        const value = out[i * 4] ?? -1;
        expect(Math.min(Math.abs(value - expected), 1 - Math.abs(value - expected))).toBeLessThan(2e-4);
        expect(value).toBeGreaterThan(0);
        expect(value).toBeLessThan(1);
    });
    buffer.destroy();
    staging.destroy();
});

test("black stays black and white white, and the dither's mean stays on the signal near both ends", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Each signal, a code value from 0 to 3 steps above black and below white, over 512 noise values, clamped and
    // rounded to 8 bits as a store does: the mean code against the signal.
    const signals = [0, 0.125, 0.25, 0.375, 0.5, 1, 1.5, 2, 3].flatMap((c) => [c, 255 - c]);
    const count = 512;
    const inputs = signals.flatMap((c) => Array.from({ length: count }, (_, i) => [c / 255, (i + 0.5) / count]));
    const code = `${tonemap}
fn each(v: vec4f) -> vec4f {
    return vec4f(round(clamp(hdDitherBy(vec3f(v.x), v.y, 255.0), vec3f(0.0), vec3f(1.0)) * 255.0), 0.0);
}`;
    const out = await eachOnGpu(device, code, inputs);
    signals.forEach((signal, s) => {
        const codes = out.slice(s * count, (s + 1) * count).map((v) => v[0] ?? -1);
        const mean = codes.reduce((a, b) => a + b, 0) / count;
        if (signal === 0) expect(codes.every((c) => c === 0)).toBe(true);
        if (signal === 255) expect(codes.every((c) => c === 255)).toBe(true);
        // Clamped triangular noise lifted black by 0.125 steps; faded to uniform at the ends, 0.026 at most.
        expect(Math.abs(mean - signal)).toBeLessThan(0.03);
        expect(codes.every((c) => Math.abs(c - signal) < 2)).toBe(true);
    });
});
