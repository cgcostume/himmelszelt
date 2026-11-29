import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { NIGHT_VISION_RANGES, type NightVisionModel, nightVision, nightVisionParams } from "../src/vision.js";
import { applyWhiteBalance, MOON_WHITE, whiteBalance } from "../src/white.js";
import { eachOnGpu, gpuDevice } from "./gpu.js";

type Rgb = [number, number, number];
const wgsl = (name: string) => readFileSync(new URL(`../src/wgsl/${name}.wgsl`, import.meta.url), "utf8");
const luminance = ([r, g, b]: readonly number[]) => 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
const chromaticity = ([r = 0, g = 0, b = 0]: readonly number[]) => {
    const x = 0.4124 * r + 0.3576 * g + 0.1805 * b;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const z = 0.0193 * r + 0.1192 * g + 0.9505 * b;
    return [x / (x + y + z), y / (x + y + z)] as const;
};
const MODELS: NightVisionModel[] = ["wanat-mantiuk", "kirk-obrien", "jensen"];
const at = (color: Rgb, y: number) => color.map((c) => (c * y) / luminance(color)) as Rgb;
const RED: Rgb = [0.6, 0.07, 0.05];
const GRAY: Rgb = [1, 1, 1];
// The exposure that shows a luminance at middle gray, as a meter sets it: Kirk and O'Brien's model follows it.
const metered = (y: number) => 1 / (9.6 * y);

test("above each model's photopic bound nothing changes: Wanat and Mantiuk's 100 cd/m², Kirk and O'Brien's 5, Jensen's 4", () => {
    for (const [model, bound, digits] of [
        ["wanat-mantiuk", 100, 12],
        ["kirk-obrien", 5, 12],
        ["jensen", 10 ** 0.6, 3],
    ] as const) {
        for (const y of [bound, bound * 3, 1e5]) {
            for (const color of [RED, GRAY, [0.1, 0.3, 0.9] as Rgb]) {
                const light = at(color, y);
                const seen = nightVision(light, model, { exposure: metered(y) });
                for (let c = 0; c < 3; c++) expect((seen[c] ?? 0) / y).toBeCloseTo((light[c] ?? 0) / y, digits);
            }
        }
    }
    // Wanat and Mantiuk between 10 and 100 cd/m²: no rods, and a loss of saturation under a percent.
    const seen = nightVision(at(RED, 20), "wanat-mantiuk");
    const e = 20 / 20.108 / (100 / 100.108);
    const light = at(RED, 20);
    for (let c = 0; c < 3; c++) expect((seen[c] ?? 0) / (20 * ((light[c] ?? 0) / 20) ** e)).toBeCloseTo(1, 4);
    // Off: the light as it is, balanced.
    const balance = whiteBalance(MOON_WHITE);
    expect(nightVision(at(RED, 0.01), false, { balance })).toEqual(applyWhiteBalance(at(RED, 0.01), balance));
});

test("Wanat and Mantiuk: the rods' gains of Cao et al. at 0.1, 0.62 and 10 cd/m², the saturation of eq. 26", () => {
    // Eq. 22, 24 and 25 with the paper's table, on Filament's receptor rows, independently of the library's code.
    const [l, m, s, r]: Rgb[] = [
        [7.696847, 18.424824, 2.068096],
        [2.431137, 18.697937, 3.012463],
        [0.289117, 1.401833, 13.792292],
        [0.466386, 15.564362, 10.059963],
    ] as const;
    const dot = (a: Rgb = [0, 0, 0], b: Rgb) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const cross = (a: Rgb, b: Rgb): Rgb => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
    // The cones' rows inverted by Cramer's rule: q = (l, m, s) . rgb solved for rgb.
    const solve = (q: Rgb, [a, b, c]: Rgb[] = [l, m, s] as Rgb[]): Rgb => {
        const [ab, bc, ca] = [cross(a ?? q, b ?? q), cross(b ?? q, c ?? q), cross(c ?? q, a ?? q)];
        const det = dot(a, bc);
        return [0, 1, 2].map((k) => (q[0] * (bc[k] ?? 0) + q[1] * (ca[k] ?? 0) + q[2] * (ab[k] ?? 0)) / det) as Rgb;
    };
    const expected = (light: Rgb, k1: number, k2: number) => {
        const y = luminance(light);
        const rods = dot(r, light);
        const shifted = solve([dot(l, light) + k1 * rods, dot(m, light) + k1 * rods, dot(s, light) + k2 * rods]);
        const ys = luminance(shifted);
        const e = y / (y + 0.108) / (100 / (100 + 0.108));
        return shifted.map((c) => ys * Math.max(c / ys, 1e-8) ** e);
    };
    for (const [y, k1, k2] of [
        [0.01, 0.173, 0.357],
        [0.1, 0.173, 0.357],
        [0.62, 0.0173, 0.0101],
        [10, 0, 0],
        // Linear in luminance between the measurements, as the paper interpolates.
        [0.36, (0.173 + 0.0173) / 2, (0.357 + 0.0101) / 2],
    ] as const) {
        for (const color of [RED, GRAY, [0.05, 0.2, 0.8] as Rgb]) {
            const light = at(color, y);
            const seen = nightVision(light, "wanat-mantiuk");
            const want = expected(light, k1, k2);
            for (let c = 0; c < 3; c++) expect((seen[c] ?? 0) / y).toBeCloseTo((want[c] ?? 0) / y, 4);
        }
    }
});

test("Kirk and O'Brien: Filament's response within CIE's mesopic range, gated by the luminance at its ends", () => {
    const [low, high] = NIGHT_VISION_RANGES["kirk-obrien"];
    expect([low, high]).toEqual([0.005, 5]);
    // At and below the low end the whole of Filament's response, as with a range far above the light.
    for (const y of [1e-4, low]) {
        const light = at(RED, y);
        const ungated = nightVision(light, { model: "kirk-obrien", range: [y, y * 100] }, { exposure: metered(y) });
        expect(nightVision(light, "kirk-obrien", { exposure: metered(y) })).toEqual(ungated);
    }
    // Halfway along the range in log10, half of it, as a smoothstep has it.
    const middle = Math.sqrt(low * high);
    const light = at(RED, middle);
    const options = { exposure: metered(middle) };
    const half = nightVision(light, { model: "kirk-obrien", strength: 0.5, range: [middle, middle * 100] }, options);
    const gated = nightVision(light, "kirk-obrien", options);
    for (let c = 0; c < 3; c++) expect((gated[c] ?? 0) / middle).toBeCloseTo((half[c] ?? 0) / middle, 9);
    // Filament's model follows the exposure: a gray turns blue at scotopic light exposed to middle gray, a red keeps its hue.
    const [gx, gy] = chromaticity(nightVision(at(GRAY, 1e-3), "kirk-obrien", { exposure: metered(1e-3) }));
    expect(gx).toBeCloseTo(0.262, 3);
    expect(gy).toBeCloseTo(0.258, 3);
    expect(chromaticity(nightVision(at(RED, 1e-3), "kirk-obrien", { exposure: metered(1e-3) }))[0]).toBeGreaterThan(
        0.4,
    );
});

test("Jensen: one pale blue below 0.01 cd/m², at 0.4468 of the scotopic luminance, the cones alone above 10^0.6", () => {
    for (const color of [RED, GRAY, [0.05, 0.2, 0.8] as Rgb]) {
        const [x, y] = chromaticity(nightVision(at(color, 0.001), "jensen"));
        expect(x).toBeCloseTo(0.25, 5);
        expect(y).toBeCloseTo(0.25, 5);
    }
    // Larson's scotopic luminance of D65's white is Y times 2.5; Jensen takes 0.4468 of it.
    const [X, Y, Z] = [0.9505, 1, 1.089];
    expect(luminance(nightVision(at(GRAY, 0.001), "jensen")) / 0.001).toBeCloseTo(
        0.4468 * (1.33 * (1 + (Y + Z) / X) - 1.68),
        2,
    );
    // Red, which the rods barely see, goes darker than green.
    const red = nightVision([0.001, 0, 0], "jensen");
    const green = nightVision([0, 0.001, 0], "jensen");
    expect(luminance(red) / 0.0002126).toBeLessThan(luminance(green) / 0.0007152);
    // The range and the strength: halfway along it in log10, half the cones; strength 0, the light as it is.
    const range = [0.001, 1] as const;
    const mid = nightVision(at(RED, Math.sqrt(0.001)), { model: "jensen", range });
    const [mx] = chromaticity(mid);
    expect(mx).toBeGreaterThan(0.25);
    expect(mx).toBeLessThan(chromaticity(RED)[0]);
    const none = nightVision(at(RED, 0.001), { model: "jensen", strength: 0 });
    for (let c = 0; c < 3; c++) expect((none[c] ?? 0) / 0.001).toBeCloseTo((at(RED, 0.001)[c] ?? 0) / 0.001, 3);
});

test("every model is monotone and smooth from starlight to daylight, and a neutral gray ends where the model says", () => {
    for (const model of MODELS) {
        for (const color of [RED, GRAY, [0.05, 0.2, 0.8] as Rgb]) {
            let last = 0;
            let lastShown = nightVision(at(color, 1e-5), model, { exposure: metered(1e-5) });
            for (let log = -5; log <= 3; log += 0.01) {
                const y = 10 ** log;
                const seen = nightVision(at(color, y), model, { exposure: metered(y) });
                const l = luminance(seen);
                expect(l).toBeGreaterThan(last);
                // A step of 2.3 % in light moves no channel's share of it by more than 2 %: no jumps.
                for (let c = 0; c < 3; c++) {
                    const share = (seen[c] ?? 0) / l - (lastShown[c] ?? 0) / luminance(lastShown);
                    expect(Math.abs(share)).toBeLessThan(0.02);
                }
                last = l;
                lastShown = seen;
            }
        }
    }
    // A neutral gray: Wanat and Mantiuk's stays gray at starlight, the saturation all but gone, and leans blue only
    // between; Kirk and O'Brien's and Jensen's turn blue.
    const gray = (model: NightVisionModel, y: number) =>
        chromaticity(nightVision(at(GRAY, y), model, { exposure: metered(y) }));
    const [d65x, d65y] = chromaticity(GRAY);
    const [sx, sy] = gray("wanat-mantiuk", 1e-4);
    expect(Math.hypot(sx - d65x, sy - d65y)).toBeLessThan(1e-3);
    const [mx, my] = gray("wanat-mantiuk", 0.3);
    expect(d65x - mx).toBeGreaterThan(0.01);
    expect(d65y - my).toBeGreaterThan(0.01);
    expect(gray("kirk-obrien", 1e-4)[0]).toBeLessThan(0.27);
    expect(gray("jensen", 1e-4)[0]).toBeCloseTo(0.25, 5);
});

test("an eye adapted to the Moon's white balances its cones and leaves the rods alone, in every model", () => {
    const balance = whiteBalance(MOON_WHITE);
    for (const model of MODELS) {
        // Bright: the cones alone, so the balance as a camera's.
        const day = nightVision([200, 150, 100], model, { balance });
        const balanced = applyWhiteBalance([200, 150, 100], balance);
        for (let c = 0; c < 3; c++) expect(day[c] ?? 0).toBeCloseTo(balanced[c] ?? 0, 0);
    }
    // Jensen, dark: the rods alone, and the balance changes nothing; balanced after the shift, its blue goes further.
    const night = MOON_WHITE.map((c) => c * 0.001) as Rgb;
    const rods = nightVision(night, "jensen", { balance });
    const plain = nightVision(night, "jensen");
    for (let c = 0; c < 3; c++) expect(rods[c] ?? 0).toBeCloseTo(plain[c] ?? 0, 9);
    const after = applyWhiteBalance(plain, balance);
    const blue = (rgb: readonly number[]) => (rgb[2] ?? 0) / (rgb[0] || 1);
    expect(blue(after) / blue(rods)).toBeCloseTo(2.09, 1);
});

test("an option names a model, `true` the default, and what cannot take effect throws", () => {
    expect(nightVisionParams(false).model).toBe(0);
    expect(nightVisionParams(true)).toEqual(nightVisionParams("wanat-mantiuk"));
    expect(nightVisionParams({})).toEqual(nightVisionParams("wanat-mantiuk"));
    expect(nightVisionParams("jensen")).toEqual({ model: 3, strength: 1, lowLog10: -2, decades: 2.6 });
    // @ts-expect-error: no such model
    expect(() => nightVisionParams("purkinje")).toThrow(/model "purkinje"/);
    expect(() => nightVisionParams({ strength: -0.1 })).toThrow(/strength/);
    expect(() => nightVisionParams({ range: [1, 0.1] })).toThrow(/range/);
    expect(() => nightVisionParams({ range: [0, 1] })).toThrow(/range/);
});

test("hdNightVisionBalanced agrees with its TypeScript twin in every model, and is hdNightVision for the identity, to the bit", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const balance = whiteBalance(MOON_WHITE, 0.7);
    const colors: Rgb[] = [
        [100, 50, 20],
        [3, 2, 1],
        [0.3, 0.2, 0.1],
        [0.02, 0.015, 0.01],
        [0.001, 0.002, 0.004],
        [1e-5, 1e-5, 2e-5],
        [0, 0, 0],
    ];
    const settings = [
        false,
        "wanat-mantiuk",
        "kirk-obrien",
        "jensen",
        { model: "wanat-mantiuk", strength: 0.6, range: [0.01, 3] },
        { model: "kirk-obrien", strength: 0.8, range: [0.001, 1] },
        { model: "jensen", strength: 0.5, range: [0.001, 1] },
    ] as const;
    for (const setting of settings) {
        const p = nightVisionParams(setting);
        const vision = `HdNightVision(${p.model}u, ${p.strength}, ${p.lowLog10}, ${p.decades})`;
        const code = `${wgsl("vision")}
const BALANCE = mat3x3f(${balance.join(", ")});
fn each(v: vec4f) -> vec4f {
    if (v.w > 0.5) {
        return vec4f(hdNightVisionBalanced(v.rgb, BALANCE, v.w, ${vision}), 0.0);
    }
    return vec4f(hdNightVisionBalanced(v.rgb, HD_NIGHT_IDENTITY, 1.0, ${vision}) - hdNightVision(v.rgb, 1.0, ${vision}), 0.0);
}`;
        // The exposure in w, metered for each light: Kirk and O'Brien follow it.
        const exposures = colors.map((c) => (luminance(c) > 0 ? Math.max(metered(luminance(c)), 0.6) : 1));
        const out = await eachOnGpu(device, code, [
            ...colors.map((c, i) => [...c, exposures[i] ?? 1]),
            ...colors.map((c) => [...c, 0]),
        ]);
        colors.forEach((v, i) => {
            const expected = nightVision(v, setting, { balance, exposure: exposures[i] ?? 1 });
            for (let c = 0; c < 3; c++) {
                const e = expected[c] ?? 0;
                expect(Math.abs((out[i]?.[c] ?? 0) - e), `${JSON.stringify(setting)} ${v} ${c}`).toBeLessThanOrEqual(
                    Math.abs(e) * 2e-4 + luminance(v) * 2e-5 + 1e-9,
                );
                expect(out[colors.length + i]?.[c]).toBe(0);
            }
        });
    }
});
