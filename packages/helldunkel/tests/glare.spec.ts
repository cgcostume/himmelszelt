import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { meanVeilingGlare, veilingGlare } from "../src/glare.js";
import { eachOnGpu, gpuDevice } from "./gpu.js";

const wgsl = (name: string) => readFileSync(new URL(`../src/wgsl/${name}.wgsl`, import.meta.url), "utf8");

test("the veil follows CIE's equation, within its angles, and grows with age", () => {
    // At 1° a young eye: the three terms and the constant, 15.1025 cd/m² per lux.
    expect(veilingGlare(1, 0, 1)).toBeCloseTo(15.1025, 10);
    // Rounded off inside 0.1°, as high and as steep there as the equation, to some 2.5 times it in the middle; held
    // at 100° outside, where the constant is nearly all that is left.
    expect(veilingGlare(0.0999999) / veilingGlare(0.1)).toBeCloseTo(1, 4);
    const steep = (from: number, to: number) => (veilingGlare(to) - veilingGlare(from)) / (to - from);
    expect(steep(0.0995, 0.1) / steep(0.1, 0.1005)).toBeCloseTo(1, 1);
    expect(veilingGlare(0) / veilingGlare(0.1)).toBeGreaterThan(2.4);
    expect(veilingGlare(0) / veilingGlare(0.1)).toBeLessThan(2.6);
    expect(veilingGlare(0.05)).toBeLessThan(veilingGlare(0));
    expect(veilingGlare(180)).toBe(veilingGlare(100));
    expect(veilingGlare(100, 0, 1)).toBeCloseTo(0.00401, 6);
    // An eye of 62.5 years veils twice as much in the terms that age, and the cubic one not at all.
    const aging = (age: number) => veilingGlare(10, age, 1) - 10 / 1000 - 0.0025;
    expect(aging(62.5)).toBeCloseTo(2 * aging(0), 10);
    // Pigment adds a little, dark eyes least.
    expect(veilingGlare(10, 30, 0)).toBeLessThan(veilingGlare(10, 30, 1.2));
});

test("the veil over a field is the equation's mean, finite with the source in the middle", () => {
    // Over 1° around a disc of 0.26°, the equation integrated flat by hand: 20 (1/a - 1/R) + aging (10 ln(R/a) + 0.2 (R - a)) + 0.0025.
    const a = 0.26;
    const aging = 1 + (30 / 62.5) ** 4;
    const flat = 20 * (1 / a - 1) + aging * (10 * Math.log(1 / a) + 0.2 * (1 - a)) + 0.0025 * (1 - a * a);
    expect(meanVeilingGlare(1, a)).toBeCloseTo(flat, 1);
    // A wide frame around the full Moon, a quarter lux at the eye, veils by a hundredth of a cd/m², no more than its sky.
    expect(0.25 * meanVeilingGlare(70, a)).toBeGreaterThan(0.005);
    expect(0.25 * meanVeilingGlare(70, a)).toBeLessThan(0.02);
    // The Sun in the same frame veils as a day sky does, some thousands of cd/m².
    expect(128_000 * meanVeilingGlare(70, a)).toBeGreaterThan(2000);
    expect(128_000 * meanVeilingGlare(70, a)).toBeLessThan(10_000);
    // Less on average the wider the field, nothing within the source.
    expect(meanVeilingGlare(10, a)).toBeLessThan(meanVeilingGlare(5, a));
    expect(meanVeilingGlare(0.2, a)).toBe(0);
});

test("glare.wgsl compiles on its own and with the tone curves", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    for (const code of [wgsl("glare"), [wgsl("tonemap"), wgsl("glare")].join("\n")]) {
        const info = await device.createShaderModule({ code }).getCompilationInfo();
        expect(info.messages.filter((m) => m.type === "error")).toEqual([]);
    }
});

test("hdVeil of a source by its direction is veilingGlare at the angle between them, and hdVeilingGlare its twin", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const code = `${wgsl("glare")}
fn each(v: vec4f) -> vec4f {
    let source = normalize(vec3f(0.3, 0.8, 0.52));
    // A pixel \`v.x\` degrees from the source, turned about an axis normal to it.
    let normal = normalize(cross(source, vec3f(0.0, 0.0, 1.0)));
    let angle = radians(v.x);
    let direction = source * cos(angle) + normal * sin(angle);
    let veil = hdVeil(direction, source, vec3f(1.0, 2.0, 0.5), v.y, v.z);
    return vec4f(veil.r, veil.g / 2.0, veil.b / 0.5, hdVeilingGlare(v.x, v.y, v.z));
}`;
    const cases = [0, 0.03, 0.08, 0.1, 0.25, 0.5, 1, 3, 10, 30, 60, 100, 150].flatMap((angle) => [
        [angle, 30, 1],
        [angle, 70, 0],
        [angle, 0, 1.2],
    ]);
    const out = await eachOnGpu(device, code, cases);
    cases.forEach(([angle = 0, age = 0, pigment = 0], i) => {
        const expected = veilingGlare(angle, age, pigment);
        const [r = 0, g = 0, b = 0, direct = 0] = out[i] ?? [];
        expect(direct / expected).toBeCloseTo(1, 4);
        // Through the directions, to float rounding of the angle: some 1e-3 near the source, where the veil is steep.
        for (const v of [r, g, b]) expect(Math.abs(v / expected - 1)).toBeLessThan(angle < 1 ? 2e-3 : 2e-4);
    });
});
