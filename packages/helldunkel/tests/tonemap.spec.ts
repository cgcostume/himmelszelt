import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { MIDDLE_GRAY_GAIN, TONE_CURVE_IDS } from "../src/tonemap.js";
import * as curves from "./curves.js";
import { eachOnGpu, gpuDevice } from "./gpu.js";

type Rgb = [number, number, number];

const wgsl = (name: string) => readFileSync(new URL(`../src/wgsl/${name}.wgsl`, import.meta.url), "utf8");

/** Each input through `hdToneMapNeutral`, still sRGB-encoded. */
async function neutral(device: GPUDevice, inputs: number[][]) {
    const code = `${wgsl("tonemap")}
@group(0) @binding(0) var<storage, read_write> data: array<vec4f>;
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3u) {
    data[id.x] = vec4f(hdToneMapNeutral(data[id.x].rgb), 0.0);
}`;
    const module = device.createShaderModule({ code });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const size = inputs.length * 16;
    const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
    const buffer = device.createBuffer({ size, usage });
    device.queue.writeBuffer(buffer, 0, new Float32Array(inputs.flatMap((v) => [...v, 0])));
    const staging = device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer } }],
        }),
    );
    pass.dispatchWorkgroups(inputs.length);
    pass.end();
    encoder.copyBufferToBuffer(buffer, 0, staging, 0, size);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(staging.getMappedRange().slice(0));
    staging.unmap();
    buffer.destroy();
    staging.destroy();
    return inputs.map((_, i) => [out[i * 4] ?? 0, out[i * 4 + 1] ?? 0, out[i * 4 + 2] ?? 0]);
}

test("Neutral never darkens a channel where light is added, and keeps grays as Khronos' curve has them", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // A dim blue night sky, then a star's red halo over it: the sky's blue must not drop.
    const [r, g, b] = [0.003, 0.008, 0.02];
    const [under, over] = await neutral(device, [
        [r, g, b],
        [r + 0.02, g + 0.008, b],
    ]);
    for (let c = 0; c < 3; c++) expect(over?.[c] ?? 0).toBeGreaterThanOrEqual((under?.[c] ?? 0) - 1e-6);
    // Grays: Khronos' x - 6.25 x² offset below 0.08 and 0.04 above, after the middle gray gain, then sRGB.
    const srgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
    const grays = [0.01, 0.03, 0.2];
    const out = await neutral(
        device,
        grays.map((g) => [g, g, g]),
    );
    grays.forEach((g, i) => {
        const x = g * 1.728;
        const expected = x < 0.08 ? 6.25 * x * x : x - 0.04;
        for (let c = 0; c < 3; c++) expect(out[i]?.[c] ?? 0).toBeCloseTo(srgb(expected), 4);
    });
    // Hue kept in the blacks: a dark orange keeps its ratio of red to green.
    const [orange] = await neutral(device, [[0.03, 0.015, 0]]);
    const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    expect(linear(orange?.[0] ?? 0) / linear(orange?.[1] ?? 1)).toBeCloseTo(2, 2);
});

test("hdToneMap takes each curve by its id in TONE_CURVE_IDS, the headroom only where a curve has an HDR variant", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const ids = Object.entries(TONE_CURVE_IDS);
    const code = `${wgsl("tonemap")}
fn each(v: vec4f) -> vec4f {
    let constant = array<u32, 4>(HD_TONE_NEUTRAL, HD_TONE_AGX, HD_TONE_FILMIC, HD_TONE_CLIP)[u32(v.w) - 1u];
    let headroom = 4.0;
    let by = hdToneMap(v.rgb, u32(v.w), headroom);
    var direct: vec3f;
    switch u32(v.w) {
        case 2u: { direct = hdToneMapAgx(v.rgb); }
        case 3u: { direct = hdToneMapFilmic(v.rgb); }
        case 4u: { direct = hdToneMapClipHdr(v.rgb, headroom); }
        default: { direct = hdToneMapNeutralHdr(v.rgb, headroom); }
    }
    return vec4f(distance(by, direct), f32(constant), max(by.r, max(by.g, by.b)), 0.0);
}`;
    const colors = [
        [0.02, 0.05, 0.1],
        [0.3, 0.2, 0.1],
        [3, 2.5, 2],
        [40, 30, 20],
    ];
    const inputs = ids.flatMap(([, id]) => colors.map((c) => [...c, id]));
    const out = await eachOnGpu(device, code, inputs);
    out.forEach(([difference = 1, constant = 0], i) => {
        expect(difference).toBeLessThan(1e-6);
        expect(constant).toBe(inputs[i]?.[3]);
    });
    // Bright light: neutral and clip reach past SDR white towards the headroom, AgX and Filmic stay within 1.
    const peak = (name: string) => out[ids.findIndex(([n]) => n === name) * colors.length + 3]?.[2] ?? 0;
    expect(peak("neutral")).toBeGreaterThan(1.5);
    expect(peak("clip")).toBeGreaterThan(1.5);
    expect(peak("agx")).toBeLessThanOrEqual(1);
    expect(peak("filmic")).toBeLessThanOrEqual(1);
});

test("every curve agrees with its reference on the CPU, and takes one middle gray, the gain in WGSL as in TypeScript", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const source = wgsl("tonemap");
    expect(source).toContain(`const HD_MIDDLE_GRAY_GAIN: f32 = ${MIDDLE_GRAY_GAIN};`);
    const code = `${source}
fn each(v: vec4f) -> vec4f {
    switch u32(v.w) {
        case 1u: { return vec4f(hdToneMapNeutral(v.rgb), 0.0); }
        case 2u: { return vec4f(hdToneMapAgx(v.rgb), 0.0); }
        case 3u: { return vec4f(hdToneMapFilmic(v.rgb), 0.0); }
        case 4u: { return vec4f(hdToneMapClip(v.rgb), 0.0); }
        case 5u: { return vec4f(hdToneMapNeutralHdr(v.rgb, 4.0), 0.0); }
        default: { return vec4f(hdToneMapClipHdr(v.rgb, 4.0), 0.0); }
    }
}`;
    const reference = [
        (c: Rgb) => curves.neutral(c),
        curves.agx,
        curves.filmic,
        (c: Rgb) => curves.clip(c),
        (c: Rgb) => curves.neutral(c, 4),
        (c: Rgb) => curves.clip(c, 4),
    ];
    const gray = 1 / 9.6;
    const colors: Rgb[] = [
        [gray, gray, gray],
        [0.001, 0.002, 0.004],
        [0.05, 0.1, 0.02],
        [0.3, 0.2, 0.1],
        [3, 2, 1],
        [40, 30, 20],
    ];
    const inputs = reference.flatMap((_, id) => colors.map((c) => [...c, id + 1]));
    const out = await eachOnGpu(device, code, inputs);
    out.forEach((v, i) => {
        const input = inputs[i] as number[];
        const expected = reference[(input[3] ?? 1) - 1]?.(input.slice(0, 3) as Rgb) ?? [0, 0, 0];
        for (let c = 0; c < 3; c++) expect(Math.abs((v[c] ?? 0) - (expected[c] ?? 0))).toBeLessThan(2e-5);
    });
    // A metered average, exposed by its own EV100, through each curve: 105, 127, 105 and 118 of 255, all within 0.6
    // stops of 18 % in linear light, clip exactly at ISO 12232's standard output sensitivity.
    const shown = [0, 1, 2, 3].map((id) => Math.round((out[id * colors.length]?.[0] ?? 0) * 255));
    expect(shown).toEqual([105, 127, 105, 118]);
    for (const value of shown) expect(Math.abs(Math.log2(curves.decode(value / 255) / 0.18))).toBeLessThan(0.6);
});

test("the sRGB encodings meet IEC 61966-2-1 at its published points, and continue beyond 1 into a headroom", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const code = `${wgsl("tonemap")}
fn each(v: vec4f) -> vec4f {
    return vec4f(hdEncodeSrgb(v.xyz), hdEncodeSrgbExtended(vec3f(v.w), 4.0).x);
}`;
    // The knee at 0.0031308 to 0.04045 by its two segments, 0.5 to 0.7353570, 0.18 to 0.4613561; held within [0, 1].
    const out = await eachOnGpu(device, code, [
        [0.0031308, 0.5, 0.18, 2],
        [-1, 0.001, 2, 4],
        [1, 0, 0, 8],
    ]);
    const [a, b, c] = out as [number[], number[], number[]];
    expect(a[0]).toBeCloseTo(0.04045, 5);
    expect(a[1]).toBeCloseTo(0.735357, 5);
    expect(a[2]).toBeCloseTo(0.4613561, 5);
    expect([b[0], b[1], b[2]]).toEqual([0, expect.closeTo(0.01292, 6), expect.closeTo(1, 6)]);
    expect(c[0]).toBeCloseTo(1, 6);
    // Extended: the same curve past 1, 1.055 · 2^(1 / 2.4) - 0.055 at 2, and cut at the headroom of 4.
    expect(a[3]).toBeCloseTo(1.055 * 2 ** (1 / 2.4) - 0.055, 5);
    expect(b[3]).toBeCloseTo(1.055 * 4 ** (1 / 2.4) - 0.055, 5);
    expect(c[3]).toBeCloseTo(b[3] ?? 0, 6);
});

test("Neutral shows every gray as Khronos' reference code does, through the compression", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const code = `${wgsl("tonemap")}
fn each(v: vec4f) -> vec4f {
    return vec4f(hdToneMapNeutral(v.rgb), 0.0);
}`;
    // For a gray the darkest and the brightest channel are one, so the scale by the brightest is Khronos' subtraction.
    const grays = [0.0005, 0.01, 0.04, 0.1, 0.3, 0.44, 0.6, 1, 3, 10, 100];
    const out = await eachOnGpu(
        device,
        code,
        grays.map((g) => [g, g, g]),
    );
    grays.forEach((g, i) => {
        const x = g * MIDDLE_GRAY_GAIN;
        const expected = curves.encode(Math.min(curves.khronosNeutral([x, x, x])[0], 1));
        for (let c = 0; c < 3; c++) expect(out[i]?.[c] ?? 0).toBeCloseTo(expected, 4);
    });
    // Towards 1, never past it.
    expect(out[out.length - 1]?.[0] ?? 2).toBeLessThanOrEqual(1);
});

test("AgX spans Sobotka's 16.5 stops, black 10 below middle gray and white 6.5 above, rising in between", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const code = `${wgsl("tonemap")}
fn each(v: vec4f) -> vec4f {
    return vec4f(hdToneMapAgx(v.rgb), 0.0);
}`;
    // Middle gray, 0.18 after the gain, at 1 / 9.6 exposed; the fit's window is log2(0.18) - 10 to log2(0.18) + 6.5.
    expect(Math.log2(0.18) - 10).toBeCloseTo(-12.47393, 5);
    expect(Math.log2(0.18) + 6.5).toBeCloseTo(4.026069, 5);
    const stops = Array.from({ length: 37 }, (_, i) => -11 + i * 0.5);
    const out = await eachOnGpu(
        device,
        code,
        stops.map((s) => [(1 / 9.6) * 2 ** s, (1 / 9.6) * 2 ** s, (1 / 9.6) * 2 ** s]),
    );
    const at = (s: number) => out[stops.indexOf(s)]?.[1] ?? Number.NaN;
    expect(at(-11)).toBe(0);
    expect(at(-10.5)).toBe(0);
    // White as the fit has it: Wrensch's polynomial ends at 0.99858, short of 1; his outset keeps a gray nearly gray.
    const top = 15.5 - 40.14 + 31.96 - 6.868 + 0.4298 + 0.1191 - 0.00232;
    expect(at(6.5)).toBeCloseTo(top, 2);
    expect(at(7)).toBeCloseTo(top, 3);
    for (let i = stops.indexOf(-9); i < stops.indexOf(6); ++i)
        expect(out[i + 1]?.[1] ?? 0).toBeGreaterThan(out[i]?.[1] ?? 1);
    // A gray stays a gray, to the fit's matrices.
    for (const v of out) expect(Math.abs((v[0] ?? 0) - (v[2] ?? 0))).toBeLessThan(2e-3);
});

test("Filmic reaches white where Narkowicz' fit crosses 1, and never shows more", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // His fit x (2.51 x + 0.03) / (x (2.43 x + 0.59) + 0.14) equals 1 at the root of 0.08 x² - 0.56 x - 0.14.
    const white = (0.56 + Math.sqrt(0.56 ** 2 + 4 * 0.08 * 0.14)) / (2 * 0.08) / (MIDDLE_GRAY_GAIN * 0.6);
    const code = `${wgsl("tonemap")}
fn each(v: vec4f) -> vec4f {
    return vec4f(hdToneMapFilmic(v.xyz), 0.0);
}`;
    const out = await eachOnGpu(device, code, [
        [0, white * 0.97, white * 1.01],
        [1e6, 1e6, 1e6],
    ]);
    expect(out[0]?.[0]).toBe(0);
    expect(out[0]?.[1] ?? 1).toBeLessThan(1);
    expect(out[0]?.[1] ?? 0).toBeGreaterThan(0.999);
    // At white the encoding's own rounding in floats, a part in 2^24 below 1.
    expect(out[0]?.[2]).toBeCloseTo(1, 6);
    for (const c of out[1]?.slice(0, 3) ?? []) expect(c).toBeCloseTo(1, 6);
    for (const v of out) for (const c of v) expect(c).toBeLessThanOrEqual(1);
});
