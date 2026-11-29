import { expect, test } from "@playwright/test";
// From the built package: the passes import their `.wgsl` files, which only the bundler inlines; `pnpm test` builds first.
import { type AtmosphereLUTs, createSkyPass, precomputeAtmosphere, readTexture } from "../dist/index.js";
import { apparentHorizon } from "../src/refraction.js";
import { cameraAt, gpuDevice, wgslSource } from "./gpu.js";

// The observer from the ground to the station's orbit (dk-058's part the freeze left): the cube map and the moonlight
// from 408 km, and the public snippets above the atmosphere's 100 km.

const DEG = Math.PI / 180;
const toward = (altitude: number, azimuth = 90): [number, number, number] => [
    Math.cos(altitude * DEG) * Math.sin(azimuth * DEG),
    Math.cos(altitude * DEG) * Math.cos(azimuth * DEG),
    Math.sin(altitude * DEG),
];
const luma = (c: ArrayLike<number>) => 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
/** Looking straight down, north up in the image. */
const DOWN = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0];
const UNIT_EV100 = -Math.log2(1.2);
const exact = { rebuildTolerance: { degrees: 0, heightRatio: 0 } };

/** `expression` per input with the tables bound: it sees `input`, `atmosphere`, `transmittanceLut`,
 *  `multiScatteringLut` and `lutSampler`, and gives a vec4f. */
async function withTables(device: GPUDevice, luts: AtmosphereLUTs, expression: string, inputs: number[][]) {
    const code = `${["atmosphere", "common", "lut", "sampling", "raymarch"].map(wgslSource).join("\n")}
@group(0) @binding(0) var<uniform> atmosphere: DkAtmosphere;
@group(0) @binding(1) var transmittanceLut: texture_2d<f32>;
@group(0) @binding(2) var multiScatteringLut: texture_2d<f32>;
@group(0) @binding(3) var lutSampler: sampler;
@group(0) @binding(4) var<storage, read> inputs: array<vec4f>;
@group(0) @binding(5) var<storage, read_write> outputs: array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= arrayLength(&inputs)) { return; }
    let input = inputs[id.x];
    outputs[id.x] = ${expression};
}`;
    const module = device.createShaderModule({ code });
    const errors = (await module.getCompilationInfo()).messages.filter((m) => m.type === "error");
    expect(errors.map((m) => `${m.lineNum}: ${m.message}`)).toEqual([]);
    const pipeline = await device.createComputePipelineAsync({
        layout: "auto",
        compute: { module, entryPoint: "main" },
    });
    const data = new Float32Array(inputs.flatMap((v) => [0, 1, 2, 3].map((i) => v[i] ?? 0)));
    const buffer = (usage: number) => device.createBuffer({ size: data.byteLength, usage });
    const input = buffer(GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const output = buffer(GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
    const read = buffer(GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
    device.queue.writeBuffer(input, 0, data);
    const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: luts.atmosphereBuffer } },
            { binding: 1, resource: luts.transmittance.createView() },
            { binding: 2, resource: luts.multiScattering.createView() },
            { binding: 3, resource: luts.sampler },
            { binding: 4, resource: { buffer: input } },
            { binding: 5, resource: { buffer: output } },
        ].filter(
            (entry) =>
                entry.binding > 3 ||
                expression.includes(
                    ["atmosphere", "transmittanceLut", "multiScatteringLut", "lutSampler"][entry.binding] as string,
                ),
        ),
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(Math.ceil(inputs.length / 64));
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, data.byteLength);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = new Float32Array(read.getMappedRange()).slice();
    read.unmap();
    for (const b of [input, output, read]) b.destroy();
    return inputs.map((_, i) => [...values.slice(i * 4, i * 4 + 4)]);
}

test("the public snippets hold above the atmosphere: horizon, ground, entry, and the aerial perspective's segment", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    const { model } = luts;
    // The horizon the air shows, and which rays end on the ground, at 150 km and at the station's 408.
    for (const heightKm of [150, 408]) {
        const [horizon] = await withTables(device, luts, "vec4f(dkHorizonMu(atmosphere, input.x), 0.0, 0.0, 0.0)", [
            [heightKm],
        ]);
        expect((Math.asin(horizon?.[0] as number) / DEG) as number).toBeCloseTo(
            apparentHorizon(model, heightKm * 1000),
            2,
        );
        const mu = horizon?.[0] as number;
        const ground = await withTables(device, luts, "vec4f(f32(dkIntersectsGround(atmosphere, input.x, input.y)))", [
            [heightKm, mu - 1e-3],
            [heightKm, mu + 1e-3],
            [heightKm, -1],
            [heightKm, 0.5],
        ]);
        expect(ground.map((g) => g[0])).toEqual([1, 0, 1, 0]);
    }
    // From 408 km the segment of the aerial perspective: nothing in the way short of the air's top, the whole of the
    // sky's march beyond it, and across the top the same air from just below as from just above it.
    const sun = "normalize(vec3f(0.6, 0.0, 0.8))";
    const segment = (altitude: string) =>
        `dkRaymarchAerialPerspective(atmosphere, transmittanceLut, multiScatteringLut, lutSampler, ${altitude}, normalize(vec3f(0.0, input.y, input.z)), ${sun}, input.w, 32u)`;
    const [short, whole] = await withTables(device, luts, `${segment("input.x")}.luminance`, [
        [408, 0.3, -1, 100],
        [408, 0.3, -1, 1e9],
    ]);
    const [through] = await withTables(device, luts, `${segment("input.x")}.transmittance`, [[408, 0.3, -1, 100]]);
    expect(short).toEqual([0, 0, 0, 0]);
    expect(through).toEqual([1, 1, 1, 1]);
    const fromSpace = await withTables(
        device,
        luts,
        `dkRaymarchFromSpace(atmosphere, transmittanceLut, multiScatteringLut, lutSampler, input.x, normalize(vec3f(0.0, input.y, input.z)), ${sun}, 32u).luminance`,
        [[408, 0.3, -1, 0]],
    );
    // The sky's march adds the lit ground; the segment holds the air alone, so it is the lesser, and well above zero.
    for (let k = 0; k < 4; k++) {
        expect(whole?.[k] as number).toBeGreaterThan(0);
        expect(whole?.[k] as number).toBeLessThan(fromSpace[0]?.[k] as number);
    }
    const across = await withTables(device, luts, `${segment("input.x")}.luminance`, [
        [99.99, 0.2, -1, 50],
        [100.01, 0.2, -1, 50],
        [99.99, 1, -0.05, 400],
        [100.01, 1, -0.05, 400],
    ]);
    for (const [below, above] of [
        [across[0], across[1]],
        [across[2], across[3]],
    ])
        for (let k = 0; k < 4; k++)
            expect(Math.abs((above?.[k] as number) / (below?.[k] as number) - 1)).toBeLessThan(0.01);
    luts.destroy();
});

test("from the station's orbit the cube map holds the lit planet below as the sky pass draws it, and black above", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    const sky = await createSkyPass(device, { luts, output: "scene", format: "rgba32float", ...exact });
    const size = 33;
    // From the ground first: the lights then hold the sky's light on the ground, which from space is gone.
    sky.update({ sunDirection: toward(40), camera: cameraAt(1) });
    expect(luma((await sky.readLights()).skyIrradiance)).toBeGreaterThan(1000);
    sky.update({
        sunDirection: toward(40),
        camera: cameraAt(408_000, { inverseViewProjection: DOWN, size: [size, size], ev100: UNIT_EV100 }),
    });
    const target = device.createTexture({
        size: [size, size],
        format: "rgba32float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const cubePass = await sky.createCubePass({ format: "rgba32float" });
    const cube = device.createTexture({
        size: [size, size, 6],
        format: "rgba32float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const encoder = device.createCommandEncoder();
    sky.encode(encoder, target);
    cubePass.encode(encoder, cube);
    device.queue.submit([encoder.finish()]);
    const image = await readTexture(device, target);
    const center = (data: Float32Array) =>
        data.slice(((size >> 1) * size + (size >> 1)) * 4, ((size >> 1) * size + (size >> 1)) * 4 + 3);
    const nadir = center((await readTexture(device, cube, 5)).data);
    // The planet straight below, lit by the Sun 40° up: as the image's center pixel, the same ray.
    expect(luma(nadir)).toBeGreaterThan(100);
    for (let c = 0; c < 3; c++)
        expect(Math.abs((nadir[c] as number) / (center(image.data)[c] as number) - 1)).toBeLessThan(1e-3);
    // Every texel finite, and straight up nothing but black space.
    for (let face = 0; face < 6; face++) {
        const { data } = await readTexture(device, cube, face);
        expect(
            data.every((v) => Number.isFinite(v) && v >= 0),
            `face ${face}`,
        ).toBe(true);
    }
    expect(luma(center((await readTexture(device, cube, 4)).data))).toBe(0);
    expect((await sky.readLights()).skyIrradiance).toEqual([0, 0, 0]);
    for (const t of [target, cube]) t.destroy();
    sky.destroy();
    luts.destroy();
});

test("from the station's orbit the Moon lights the night side below at its share of the Sun's light, unhidden", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    const size = 9;
    const camera = cameraAt(408_000, { inverseViewProjection: DOWN, size: [size, size], ev100: UNIT_EV100 });
    const moonAt = toward(40);
    const lux = 0.3;
    const nadir = async (moonlight: boolean, params: object) => {
        const sky = await createSkyPass(device, { luts, output: "scene", format: "rgba32float", moonlight, ...exact });
        sky.update({ camera, ...params });
        const target = device.createTexture({
            size: [size, size],
            format: "rgba32float",
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
        });
        const encoder = device.createCommandEncoder();
        sky.encode(encoder, target);
        device.queue.submit([encoder.finish()]);
        const { data } = await readTexture(device, target);
        const lights = await sky.readLights();
        target.destroy();
        sky.destroy();
        const i = ((size >> 1) * size + (size >> 1)) * 4;
        return { pixel: data.slice(i, i + 3), lights };
    };
    // The Sun far below the planet's rim, 20° down from 408 km: the night side under the Moon, and the day the Sun
    // would give in the Moon's place.
    const night = await nadir(true, { sunDirection: toward(-60, 270), moonDirection: moonAt, moonIlluminance: lux });
    const day = await nadir(false, { sunDirection: moonAt });
    const share = lux / luts.model.solarIlluminance;
    for (let c = 0; c < 3; c++)
        expect(
            Math.abs((night.pixel[c] as number) / ((day.pixel[c] as number) * share) - 1),
            `channel ${c}`,
        ).toBeLessThan(0.01);
    // Above the air the Moon's light arrives whole, in sunlight's color, and the Sun's not at all.
    expect(luma(night.lights.moonIlluminance)).toBeCloseTo(lux, 3);
    expect(luma(night.lights.sunIlluminance)).toBe(0);
    expect(night.lights.skyIrradiance).toEqual([0, 0, 0]);
    expect(Number.isFinite(night.lights.meteredEV100)).toBe(true);
    luts.destroy();
});
