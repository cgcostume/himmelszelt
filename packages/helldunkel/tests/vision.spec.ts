import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { coneShare, darkAdaptedEye } from "../src/vision.js";
import { applyWhiteBalance, MOON_WHITE, whiteBalance } from "../src/white.js";
import { eachOnGpu, gpuDevice } from "./gpu.js";

const wgsl = (name: string) => readFileSync(new URL(`../src/wgsl/${name}.wgsl`, import.meta.url), "utf8");
const luminance = ([r, g, b]: readonly number[]) => 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);

test("by day the eye sees colors as they are, under the Moon a bluish gray, and between it fades smoothly", () => {
    expect(coneShare(0.001)).toBe(0);
    expect(coneShare(10)).toBe(1);
    expect(coneShare(0.1)).toBeGreaterThan(0);
    expect(coneShare(0.1)).toBeLessThan(coneShare(1));
    // Photopic: unchanged, to the matrices' rounding.
    const day = darkAdaptedEye([100, 50, 20]);
    for (const [c, v] of [100, 50, 20].entries()) expect(day[c] ?? 0).toBeCloseTo(v, 0);
    // Scotopic: red and green alike turn blue, and red, which the rods barely see, goes darker than green.
    const red = darkAdaptedEye([0.001, 0, 0]);
    const green = darkAdaptedEye([0, 0.001, 0]);
    for (const c of [red, green]) expect(c[2] ?? 0).toBeGreaterThan(c[0] ?? 0);
    expect(luminance(red) / 0.0002126).toBeLessThan(luminance(green) / 0.0007152);
    // Hue lost: two colors of the same scotopic luminance look alike.
    expect((red[2] ?? 0) / (red[0] || 1)).toBeCloseTo((green[2] ?? 0) / (green[0] || 1), 3);
    // Continuous across the mesopic range.
    for (let l = 0.005; l < 8; l *= 1.1) {
        const a = luminance(darkAdaptedEye([l, l, l]));
        const b = luminance(darkAdaptedEye([l * 1.001, l * 1.001, l * 1.001]));
        expect(Math.abs(b / a - 1)).toBeLessThan(0.01);
    }
});

test("vision.wgsl compiles and agrees with its TypeScript twin", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const inputs = [
        [100, 50, 20],
        [0.3, 0.2, 0.1],
        [0.001, 0.002, 0.004],
        [0, 0, 0],
    ];
    const code = `${wgsl("vision")}
@group(0) @binding(0) var<storage, read_write> data: array<vec4f>;
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3u) {
    data[id.x] = vec4f(hdDarkAdaptedEye(data[id.x].rgb), 0.0);
}`;
    const module = device.createShaderModule({ code });
    const info = await module.getCompilationInfo();
    expect(info.messages.filter((m) => m.type === "error")).toEqual([]);
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const buffer = device.createBuffer({
        size: inputs.length * 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buffer, 0, new Float32Array(inputs.flatMap((v) => [...v, 0])));
    const staging = device.createBuffer({
        size: inputs.length * 16,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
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
    encoder.copyBufferToBuffer(buffer, 0, staging, 0, inputs.length * 16);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const out = new Float32Array(staging.getMappedRange().slice(0));
    inputs.forEach((v, i) => {
        const expected = darkAdaptedEye(v as [number, number, number]);
        for (let c = 0; c < 3; c++) {
            const e = expected[c] ?? 0;
            expect(Math.abs((out[i * 4 + c] ?? 0) - e)).toBeLessThanOrEqual(Math.abs(e) * 1e-4 + 1e-9);
        }
    });
    buffer.destroy();
    staging.destroy();
});

test("an eye adapted to the Moon's white balances its cones and leaves the rods' blue alone", () => {
    const balance = whiteBalance(MOON_WHITE);
    // Bright: the cones alone, so the balance as a camera's.
    const day = darkAdaptedEye([200, 150, 100], balance);
    const balanced = applyWhiteBalance([200, 150, 100], balance);
    for (let c = 0; c < 3; c++) expect(day[c] ?? 0).toBeCloseTo(balanced[c] ?? 0, 0);
    // Dark: the rods alone, and the balance changes nothing.
    const night = MOON_WHITE.map((c) => c * 0.001) as [number, number, number];
    const rods = darkAdaptedEye(night, balance);
    const plain = darkAdaptedEye(night);
    for (let c = 0; c < 3; c++) expect(rods[c] ?? 0).toBeCloseTo(plain[c] ?? 0, 9);
    // Balanced after the blue shift instead, the blue is pushed further: blue over red twice as high, 5.8 against 2.8.
    const after = applyWhiteBalance(plain, balance);
    const blue = (rgb: readonly number[]) => (rgb[2] ?? 0) / (rgb[0] || 1);
    expect(blue(after) / blue(rods)).toBeCloseTo(2.09, 1);
});

test("hdDarkAdaptedEyeBalanced agrees with its TypeScript twin, and is hdDarkAdaptedEye for the identity, to the bit", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const balance = whiteBalance(MOON_WHITE, 0.7);
    const code = `${wgsl("vision")}
const BALANCE = mat3x3f(${balance.join(", ")});
fn each(v: vec4f) -> vec4f {
    if (v.w > 0.5) {
        return vec4f(hdDarkAdaptedEyeBalanced(v.rgb, BALANCE), 0.0);
    }
    let identity = mat3x3f(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0));
    return vec4f(hdDarkAdaptedEyeBalanced(v.rgb, identity) - hdDarkAdaptedEye(v.rgb), 0.0);
}`;
    const colors = [
        [100, 50, 20],
        [0.3, 0.2, 0.1],
        [0.02, 0.015, 0.01],
        [0.001, 0.002, 0.004],
        [0, 0, 0],
    ];
    const out = await eachOnGpu(device, code, [...colors.map((c) => [...c, 1]), ...colors.map((c) => [...c, 0])]);
    colors.forEach((v, i) => {
        const expected = darkAdaptedEye(v as [number, number, number], balance);
        for (let c = 0; c < 3; c++) {
            const e = expected[c] ?? 0;
            expect(Math.abs((out[i]?.[c] ?? 0) - e)).toBeLessThanOrEqual(Math.abs(e) * 1e-4 + 1e-9);
            expect(out[colors.length + i]?.[c]).toBe(0);
        }
    });
});

test("hdConeShare is coneShare on the GPU, over the decades from the rods to the cones", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const levels = [0, 1e-4, 0.01, 0.02, 0.05, 0.1, 0.3, 1, 2, 3.98, 4, 100];
    const code = `${wgsl("vision")}
fn each(v: vec4f) -> vec4f {
    return vec4f(hdConeShare(v.x));
}`;
    const out = await eachOnGpu(
        device,
        code,
        levels.map((l) => [l]),
    );
    for (const [i, l] of levels.entries()) expect(out[i]?.[0] ?? -1).toBeCloseTo(coneShare(l), 5);
    // The ends as stated: rods alone below 0.01 cd/m², cones alone from 10^0.6, some 4 cd/m², smooth between.
    expect(coneShare(0.01)).toBe(0);
    expect(coneShare(10 ** 0.6)).toBe(1);
    expect(coneShare(10 ** -0.7)).toBeCloseTo(0.5, 10);
});
