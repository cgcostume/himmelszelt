import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { ANGLES, discLight, reflectance, table } from "../scripts/phase.mjs";
import { DISC_LAW_ANGLES, DISC_LAW_STOPS } from "../src/disclaw.js";
import { discLaw, MOON_GEOMETRIC_ALBEDO, moonIlluminance, phaseLaw, SUN_ILLUMINANCE } from "../src/orientation.js";
import { gpuDevice } from "./gpu.js";

const DEG = Math.PI / 180;
const stops = (ratio: number) => Math.log2(ratio);

// Kieffer and Stone's 2005 fit of the Moon's disc-equivalent reflectance at 553.8 nm, in absolute terms, the terms of
// libration and of the Sun's selenographic longitude left out: fitted from 1.55° to 97° of phase.
function rolo(deg: number) {
    const g = deg * DEG;
    const polynomial = -2.12504 + g * (-1.6597 + g * (0.38409 + g * -0.20655));
    const surge = 0.37206 * Math.exp(-deg / 4.06054) - 0.10745 * Math.exp(-deg / 12.8802);
    return Math.exp(polynomial + surge + 0.00347 * Math.cos((deg - 30.5858) / 16.7498));
}

test("the disc's table is what the script makes of the law, and the meter reads it within 0.02 stops", () => {
    expect(DISC_LAW_ANGLES).toEqual(ANGLES);
    expect(DISC_LAW_STOPS).toEqual(table());
    for (let a = 0; a <= 177; a += a < 12 ? 0.25 : 1.3)
        expect(Math.abs(stops(discLaw(a) / discLight(a, 200))), `at ${a}°`).toBeLessThan(0.02);
    expect(discLaw(-30)).toBe(discLaw(30));
    expect(discLaw(179.5)).toBeLessThan(discLaw(179));
    expect(discLaw(180)).toBe(0);
});

test("the disc's light at five phases, golden, and a full Moon's 0.26 lux", () => {
    const golden = [
        [0, 0.993003],
        [7, 0.638588],
        [30, 0.351758],
        [90, 0.0732287],
        [150, 0.00329146],
    ] as const;
    for (const [angle, light] of golden) expect(discLight(angle) / light, `at ${angle}°`).toBeCloseTo(1, 4);
    expect(moonIlluminance(7)).toBeCloseTo(0.264, 3);
    const solidAngle = Math.PI * (1737.4 / 384_400) ** 2;
    const lux = (MOON_GEOMETRIC_ALBEDO * SUN_ILLUMINANCE * discLaw(90) * solidAngle) / Math.PI;
    expect(moonIlluminance(90) / lux).toBeCloseTo(1, 4);
});

test("the disc follows the measured Moon: ROLO within a quarter of a stop, Allen's law within a fifth to 160°", () => {
    const disc = (a: number) => MOON_GEOMETRIC_ALBEDO * discLaw(a);
    for (const a of [1.55, 3, 5, 7, 10, 20, 30, 45, 60, 75, 90, 97]) {
        expect(stops(disc(a) / rolo(a)), `ROLO at ${a}°`).toBeGreaterThan(0);
        expect(stops(disc(a) / rolo(a)), `ROLO at ${a}°`).toBeLessThan(0.23);
    }
    // ROLO carried on to 0° is the geometric albedo.
    expect(rolo(0)).toBeCloseTo(0.1555, 3);
    // Allen's law is linear in magnitudes from an albedo of 0.12 without the surge, which lifts the disc inside 5°.
    for (const a of [5, 7, 10, 20, 30, 45, 60, 75, 90, 105, 120, 135, 150, 160])
        expect(Math.abs(stops(disc(a) / (0.12 * phaseLaw(a)))), `Allen at ${a}°`).toBeLessThan(0.15);
    expect(stops(disc(0) / 0.12)).toBeGreaterThan(0.35);
    // Past 160° nothing is measured: the disc falls under Allen's polynomial, by a third of a stop at 165°.
    expect(stops(disc(165) / (0.12 * phaseLaw(165)))).toBeGreaterThan(-0.4);
});

test("the shader's law is the script's, at fixed angles", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Incidence, emission and phase in degrees: straight on, the surge, the quarters, grazing, and the thin crescent.
    const cases = [
        [0, 0, 0],
        [1, 0, 1],
        [3, 4, 5],
        [30, 0, 30],
        [20, 50, 30],
        [60, 30, 90],
        [45, 45, 90],
        [85, 10, 80],
        [10, 85, 90],
        [80, 80, 120],
        [70, 62, 132],
        [80, 75, 150],
        [85, 80, 165],
        [88, 84, 172],
    ] as const;
    const read = (name: string) => readFileSync(new URL(`../src/wgsl/${name}.wgsl`, import.meta.url), "utf8");
    const inputs = cases.map(([i, e, g]) => `vec3f(${Math.cos(i * DEG)}, ${Math.cos(e * DEG)}, ${Math.cos(g * DEG)})`);
    const code = `${read("surface")}\n${read("reflectance")}
        @group(0) @binding(0) var<storage, read_write> values: array<f32, ${cases.length}>;
        @compute @workgroup_size(1) fn main() {
            let inputs = array<vec3f, ${cases.length}>(${inputs.join(", ")});
            for (var k = 0u; k < ${cases.length}u; k++) { values[k] = ngReflectance(inputs[k].x, inputs[k].y, inputs[k].z); }
        }`;
    const pipeline = device.createComputePipeline({
        layout: "auto",
        compute: { module: device.createShaderModule({ code }), entryPoint: "main" },
    });
    const size = cases.length * 4;
    const values = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const staging = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [{ binding: 0, resource: { buffer: values } }],
        }),
    );
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(values, 0, staging, 0, size);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const drawn = new Float32Array(staging.getMappedRange()).slice();
    staging.unmap();
    for (const [k, [i, e, g]] of cases.entries()) {
        const expected = reflectance(Math.cos(i * DEG), Math.cos(e * DEG), Math.cos(g * DEG));
        expect((drawn[k] as number) / expected, `i ${i}°, e ${e}°, g ${g}°: ${expected}`).toBeCloseTo(1, 2);
    }
    // Straight on at opposition a Lambert surface of albedo 1, and the gain's 1.6 at 150°.
    expect(drawn[0]).toBeCloseTo(1 / Math.PI, 5);
    for (const buffer of [values, staging]) buffer.destroy();
});
