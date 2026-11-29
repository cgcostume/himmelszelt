import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ev100FromLuminance, exposureFromEV100, localAdaptation, lowLightCompensation } from "../src/exposure.js";
import { eachOnGpu, gpuDevice } from "./gpu.js";

test("EV100 follows the photographic convention", () => {
    // At EV 0, 1.2 cd/m² just saturates; each EV halves the exposure.
    expect(exposureFromEV100(0)).toBeCloseTo(1 / 1.2, 12);
    expect(exposureFromEV100(15) * 2).toBeCloseTo(exposureFromEV100(14), 12);
    // A light meter reads a sunny sky of some 4000 cd/m² as about EV 15, and exposed so the average lands at ~0.1.
    expect(ev100FromLuminance(4096)).toBeCloseTo(15, 12);
    expect(4096 * exposureFromEV100(ev100FromLuminance(4096))).toBeCloseTo(1 / 9.6, 12);
});

test("a dim scene is exposed darker than metered, a bright one as metered", () => {
    expect(lowLightCompensation(4096)).toBe(0);
    expect(lowLightCompensation(1.3)).toBe(0);
    // A moonlit sky some 2.6 stops under middle gray, a moonless one barely more: Krawczyk et al.'s key bottoms out at 0.03.
    expect(lowLightCompensation(0.01)).toBeCloseTo(-2.5, 1);
    expect(lowLightCompensation(0)).toBeCloseTo(Math.log2(0.03 / 0.18), 6);
    for (const l of [1e-4, 1e-2, 0.1, 0.5, 1])
        expect(lowLightCompensation(l)).toBeLessThanOrEqual(lowLightCompensation(l * 2));
});

test("local adaptation draws the Moon darker in a night sky, by the eye's share, and never anything brighter", () => {
    expect(localAdaptation(-6, 13.6)).toBeCloseTo(-19.6, 6);
    expect(localAdaptation(-6, 13.6, 0.5)).toBeCloseTo(-9.8, 6);
    expect(localAdaptation(-6, 13.6, 0)).toBeCloseTo(0, 6);
    expect(localAdaptation(15, 13.6)).toBeCloseTo(0, 6);
});

test("hdExposureFromEV100 and hdEV100FromLuminance agree with their TypeScript", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const code = `${readFileSync(new URL("../src/wgsl/exposure.wgsl", import.meta.url), "utf8")}
fn each(v: vec4f) -> vec4f {
    return vec4f(hdExposureFromEV100(v.x), hdEV100FromLuminance(v.y), 0.0, 0.0);
}`;
    const pairs = [
        [-6, 1e-4],
        [0, 0.01],
        [7.5, 1.25],
        [15, 4096],
        [20, 1.6e9],
    ];
    const out = await eachOnGpu(device, code, pairs);
    pairs.forEach(([ev100 = 0, luminance = 0], i) => {
        const [exposure = 0, metered = 0] = out[i] ?? [];
        expect(exposure / exposureFromEV100(ev100)).toBeCloseTo(1, 5);
        expect(metered).toBeCloseTo(ev100FromLuminance(luminance), 4);
    });
});

test("no light reads as the meter's darkest bin, on the CPU as on the GPU", async () => {
    expect(ev100FromLuminance(0)).toBe(-29);
    expect(ev100FromLuminance(-1)).toBe(-29);
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const code = `${readFileSync(new URL("../src/wgsl/exposure.wgsl", import.meta.url), "utf8")}
fn each(v: vec4f) -> vec4f {
    return vec4f(hdEV100FromLuminance(v.x), 0.0, 0.0, 0.0);
}`;
    const out = await eachOnGpu(device, code, [[0], [1e-20], [2 ** -32]]);
    for (const [value = 0] of out) expect(value).toBeCloseTo(-29, 5);
});

test("hdLowLightCompensation agrees with its TypeScript, which is Krawczyk et al.'s key over middle gray", async () => {
    // Their key, 1.03 - 2 / (2 + log10(L + 1)), in stops over 0.18, never above 0.
    for (const l of [0, 1e-3, 0.05, 0.5, 1.2, 10, 1e4])
        expect(lowLightCompensation(l)).toBeCloseTo(
            Math.min(Math.log2((1.03 - 2 / (2 + Math.log10(l + 1))) / 0.18), 0),
            12,
        );
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const code = `${readFileSync(new URL("../src/wgsl/exposure.wgsl", import.meta.url), "utf8")}
fn each(v: vec4f) -> vec4f {
    return vec4f(hdLowLightCompensation(v.x), 0.0, 0.0, 0.0);
}`;
    const levels = [0, 1e-4, 0.01, 0.1, 0.5, 1, 1.25, 4096];
    const out = await eachOnGpu(
        device,
        code,
        levels.map((l) => [l]),
    );
    for (const [i, l] of levels.entries()) expect(out[i]?.[0] ?? 1).toBeCloseTo(lowLightCompensation(l), 4);
});
