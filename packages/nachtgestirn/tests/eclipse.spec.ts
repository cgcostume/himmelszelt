// Earth's shadow on the Moon by value: the light the air bends into the umbra, `refractedSunlight` and the default
// table, and the direct sunlight the penumbra leaves, the Sun's limb darker and redder.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { umbraTable } from "../scripts/umbra.mjs";
import { refractedSunlight } from "../src/umbra.js";
import { DEFAULT_UMBRA } from "../src/umbratable.js";
import { gpuDevice } from "./gpu.js";

const DEG = Math.PI / 180;
const [DISTANCE, UMBRA, PENUMBRA, EARTH] = [384_400, 4600, 8200, 6371];
// Air without air: no bend, nothing let through, or everything.
const none = { deflection: () => 0, umbraKm: UMBRA, penumbraKm: PENUMBRA, distanceKm: DISTANCE } as const;
const at = (table: Float32Array, k: number) => [...table.subarray(k * 4, k * 4 + 3)];

test("air that lets nothing through adds nothing, and unbent rays never reach the umbra", () => {
    const dark = refractedSunlight({ ...none, transmittance: () => [0, 0, 0] });
    expect(dark.every((v) => v === 0)).toBe(true);
    // Unbent, a ray grazing Earth stays 6,371 km and more from the axis: no light inside, where the Sun's disc, 1,800
    // km across here, cannot reach from the limb.
    const straight = refractedSunlight({ ...none, transmittance: () => [1, 1, 1] });
    for (let k = 0; (k / 63) * PENUMBRA < EARTH - 1800 - 50; k++) expect(at(straight, k)).toEqual([0, 0, 0]);
    expect(straight[56 * 4] as number).toBeGreaterThan(0);
});

test("the table is the ring of air summed over its azimuths and the Sun's disc, as a brute force sum has it", () => {
    // A bend falling off with height as a scale height of 7.6 km, and air that dims with it, gray.
    const deflection = (h: number) => 1.16 * Math.exp(-h / 7.6);
    const transmittance = (h: number) => [Math.exp(-3 * Math.exp(-h / 7.6)), 0, 0] as [number, number, number];
    const table = refractedSunlight({ ...none, deflection, transmittance, cloudsKm: 0, topKm: 40, steps: 400 });
    // The same light, ring by ring and azimuth by azimuth: which landed rays a point sees within the Sun's disc.
    const sunRadius = Math.atan((PENUMBRA - UMBRA) / (2 * DISTANCE));
    const brute = (xKm: number) => {
        const [steps, azimuths, dh] = [800, 2880, 40 / 800];
        let sum = 0;
        for (let i = 0; i < steps; i++) {
            const h = (i + 0.5) * dh;
            const landed = EARTH + h - DISTANCE * deflection(h) * DEG;
            let seen = 0;
            for (let j = 0; j < azimuths; j++) {
                const phi = ((j + 0.5) / azimuths) * 2 * Math.PI;
                const [dx, dy] = [landed * Math.cos(phi) - xKm, landed * Math.sin(phi)];
                if (dx * dx + dy * dy <= (sunRadius * DISTANCE) ** 2) seen++;
            }
            // The ring's solid angle from the Moon, each azimuth's share, over the Sun's.
            const ring = (2 * Math.PI * (EARTH + h) * dh) / DISTANCE ** 2;
            sum += (transmittance(h)[0] * ring * seen) / azimuths / (Math.PI * sunRadius * sunRadius);
        }
        return sum;
    };
    for (const k of [0, 20, 32, 40, 48]) {
        const expected = brute((k / 63) * PENUMBRA);
        expect(Math.abs((table[k * 4] as number) - expected), `entry ${k}: ${expected}`).toBeLessThan(
            0.03 * expected + 1e-7,
        );
    }
    // The axis sees the light bent past it red: more than nothing, less than the umbra's edge.
    expect(table[0] as number).toBeGreaterThan(0);
    expect(table[0] as number).toBeLessThan(table[40 * 4] as number);
});

test("by default the rings end where the shadow's radii take Earth as opaque, and clouds start at 2 km", () => {
    const options = {
        ...none,
        deflection: (h: number) => 1.2 * Math.exp(-h / 7.6),
        transmittance: () => [1, 1, 1] as [number, number, number],
    };
    const sunRadius = Math.atan((PENUMBRA - UMBRA) / (2 * DISTANCE));
    const top = Math.cos(sunRadius) * ((UMBRA + PENUMBRA) / 2) - EARTH;
    expect(top).toBeGreaterThan(20);
    expect(refractedSunlight(options)).toEqual(refractedSunlight({ ...options, topKm: top, cloudsKm: 2 }));
});

test("the pass' default umbra is what `pnpm data:umbra` makes of dunstkreis' default air", () => {
    const made = umbraTable();
    expect(made.length).toBe(DEFAULT_UMBRA.length);
    for (const [i, value] of DEFAULT_UMBRA.entries()) expect(value).toBe(Number((made[i] as number).toPrecision(6)));
    // Red on the axis, a hundred thousandth of the sunlight; blue gone there, back at the umbra's edge.
    expect(DEFAULT_UMBRA[0]).toBeGreaterThan(5e-5);
    expect(DEFAULT_UMBRA[0]).toBeLessThan(5e-4);
    expect(DEFAULT_UMBRA[2]).toBe(0);
    expect(DEFAULT_UMBRA[36 * 4 + 2]).toBeGreaterThan(0);
});

// The Sun's limb darkening, Hestroffer and Magnan's power law, summed finely in doubles: the share of its light a disc
// of `earth` radians, its center `separation` from the Sun's, leaves.
const ALPHA = [0.4557, 0.5079, 0.605];
function uncovered(earth: number, sun: number, separation: number, channel: number, n = 4000) {
    let [open, whole] = [0, 0];
    for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n;
        const r = Math.sqrt(u) * sun;
        const c = (separation * separation + r * r - earth * earth) / (2 * separation * r);
        const bright = (1 - u) ** ((ALPHA[channel] as number) / 2);
        open += bright * (1 - Math.acos(Math.min(Math.max(c, -1), 1)) / Math.PI);
        whole += bright;
    }
    return open / whole;
}

test("the penumbra leaves the limb-darkened Sun: darker and redder at the umbra's edge, as bright outside", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Earth and the Sun as the pass takes them from the shadow's radii, and points from the umbra's edge out.
    const sun = Math.atan((PENUMBRA - UMBRA) / (2 * DISTANCE));
    const earthKm = Math.cos(sun) * ((UMBRA + PENUMBRA) / 2);
    const points = [4500, 4650, 4800, 5000, 5400, 6000, 7000, 8000, 8300].map((x) => ({
        x,
        earth: Math.asin(earthKm / Math.hypot(DISTANCE, x)),
        separation: Math.atan2(x, DISTANCE),
    }));
    const surface = readFileSync(new URL("../src/wgsl/surface.wgsl", import.meta.url), "utf8");
    const inputs = points.map((p) => `vec3f(${p.earth}, ${sun}, ${p.separation})`);
    const code = `${surface}
        @group(0) @binding(0) var<storage, read_write> values: array<vec4f, ${points.length}>;
        @compute @workgroup_size(1) fn main() {
            let inputs = array<vec3f, ${points.length}>(${inputs.join(", ")});
            for (var k = 0u; k < ${points.length}u; k++) {
                values[k] = vec4f(ngSunUncovered(inputs[k].x, inputs[k].y, inputs[k].z), 0.0);
            }
        }`;
    const pipeline = device.createComputePipeline({
        layout: "auto",
        compute: { module: device.createShaderModule({ code }), entryPoint: "main" },
    });
    const size = points.length * 16;
    const values = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const staging = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    const entries = [{ binding: 0, resource: { buffer: values } }];
    pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }));
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(values, 0, staging, 0, size);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const drawn = new Float32Array(staging.getMappedRange()).slice();
    staging.unmap();
    for (const buffer of [values, staging]) buffer.destroy();

    const luminance = (rgb: number[]) => 0.2126 * (rgb[0] ?? 0) + 0.7152 * (rgb[1] ?? 0) + 0.0722 * (rgb[2] ?? 0);
    for (const [k, p] of points.entries()) {
        const got = [0, 1, 2].map((c) => drawn[k * 4 + c] as number);
        const want = [0, 1, 2].map((c) => uncovered(p.earth, sun, p.separation, c));
        for (const c of [0, 1, 2])
            expect(Math.abs((got[c] as number) - (want[c] as number)), `${p.x} km`).toBeLessThan(2e-3);
        // Against an evenly bright Sun, the share of its area left.
        const even = 1 - ngLens(p.earth, sun, p.separation) / (Math.PI * sun * sun);
        if (p.x === 4800) {
            expect(Math.log2(luminance(got) / even)).toBeLessThan(-0.5);
            expect((got[0] as number) / (got[1] as number)).toBeGreaterThan(1.03);
        }
        if (p.x >= 6400) expect(Math.abs(Math.log2(luminance(got) / even))).toBeLessThan(0.05);
    }
    // Inside the umbra nothing, outside the penumbra all of it.
    expect([...drawn.subarray(0, 3)]).toEqual([0, 0, 0]);
    expect([...drawn.subarray(8 * 4, 8 * 4 + 3)]).toEqual([1, 1, 1]);
});

function ngLens(a: number, b: number, d: number) {
    if (d >= a + b) return 0;
    if (d <= Math.abs(a - b)) return Math.PI * Math.min(a, b) ** 2;
    const x = (d * d + a * a - b * b) / (2 * d);
    const y = Math.sqrt(Math.max(a * a - x * x, 0));
    return a * a * Math.acos(x / a) + b * b * Math.acos((d - x) / b) - d * y;
}
