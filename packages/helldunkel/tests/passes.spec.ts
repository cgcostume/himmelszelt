import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import type { MeterFocus, MeterReading } from "../dist/index.js";
import {
    adaptEV100,
    createMeterPass,
    lowLightCompensation,
    METER_BINS,
    METER_BINS_PER_STOP,
    METER_LOWEST_STOP,
    meteredLuminance,
    meterFocusFromFov,
} from "../dist/index.js";
import { eachOnGpu, gpuDevice } from "./gpu.js";

const SIZE = 64;

/** A histogram with these shares of the sphere at these luminances, all of it in luminance. */
function histogramOf(places: [number, number][]) {
    const luminance = new Float64Array(METER_BINS);
    for (const [value, share] of places) {
        const bin = value > 0 ? Math.round((Math.log2(value) - METER_LOWEST_STOP) * METER_BINS_PER_STOP) : 0;
        luminance[bin] = (luminance[bin] ?? 0) + share;
    }
    return { red: luminance, green: luminance, blue: luminance, luminance, peak: luminance };
}

test("the mean is geometric, and a place counts at most so many stops below the brightest percent", () => {
    const mean = (places: [number, number][], rangeStops?: number) =>
        meteredLuminance(histogramOf(places), rangeStops === undefined ? {} : { rangeStops });
    expect(
        mean([
            [1, 0.5],
            [4, 0.5],
        ]),
    ).toBeCloseTo(2, 10);
    expect(
        mean(
            [
                [1024, 0.5],
                [0, 0.5],
            ],
            10,
        ),
    ).toBeCloseTo(32, 10);
    // Half a percent of a lamp lifts neither the floor nor, much, the mean.
    expect(
        mean(
            [
                [1, 0.995],
                [2 ** 20, 0.005],
            ],
            10,
        ),
    ).toBeCloseTo(2 ** (0.005 * 20), 6);
    expect(mean([[0, 1]])).toBe(0);
});

/** An rgba32float image of `pixel(x, y)`, readable and bindable. */
function image(device: GPUDevice, pixel: (x: number, y: number) => number) {
    const texture = device.createTexture({
        size: [SIZE, SIZE],
        format: "rgba32float",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
    });
    const data = new Float32Array(SIZE * SIZE * 4);
    for (let y = 0; y < SIZE; ++y)
        for (let x = 0; x < SIZE; ++x) data.fill(pixel(x, y), (y * SIZE + x) * 4, (y * SIZE + x) * 4 + 3);
    device.queue.writeTexture({ texture }, data, { bytesPerRow: SIZE * 16 }, [SIZE, SIZE]);
    return texture;
}

test("the meter reads an even image and an even cube map as they are", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const flat = image(device, () => 4);
    const meter = await createMeterPass(device, { source: "2d" });
    const encoder = device.createCommandEncoder();
    meter.encode(encoder, flat);
    device.queue.submit([encoder.finish()]);
    expect(await meter.readLuminance()).toBeCloseTo(4, 3);
    expect(await meter.readEV100()).toBeCloseTo(Math.log2((4 * 100) / 12.5), 3);
    flat.destroy();
    meter.destroy();

    const cube = device.createTexture({
        size: [4, 4, 6],
        format: "rgba32float",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
        textureBindingViewDimension: "cube",
    });
    device.queue.writeTexture(
        { texture: cube },
        new Float32Array(4 * 4 * 6 * 4).fill(0.5),
        { bytesPerRow: 64, rowsPerImage: 4 },
        [4, 4, 6],
    );
    const sphere = await createMeterPass(device, { source: "cube" });
    const next = device.createCommandEncoder();
    sphere.encode(next, cube);
    device.queue.submit([next.finish()]);
    expect(await sphere.readLuminance()).toBeCloseTo(0.5, 3);
    cube.destroy();
    sphere.destroy();
});

test("the meter counts every texel, by the solid angle it covers", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // The upper half 8, the lower 2, the same share of the sphere.
    const sky = image(device, (_, y) => (y < SIZE / 2 ? 8 : 2));
    const meter = await createMeterPass(device, { source: "equirectangular", histograms: "all" });
    const read = async (focus?: MeterFocus) => {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, sky, focus ? { focus } : {});
        device.queue.submit([encoder.finish()]);
        return meter.readLuminance();
    };
    expect(await read()).toBeCloseTo(4, 3);
    const histogram = await meter.readHistogram();
    const bin = (value: number) => (Math.log2(value) - METER_LOWEST_STOP) * METER_BINS_PER_STOP;
    expect(histogram.luminance[bin(8)]).toBeCloseTo(0.5, 2);
    expect(histogram.red[bin(2)]).toBeCloseTo(0.5, 2);
    expect(histogram.peak[bin(8)]).toBeCloseTo(0.5, 2);
    // A spot on the zenith sees the upper half alone, on the nadir the lower.
    expect(await read({ direction: [0, 0, 1], innerRadius: 28.648, outerRadius: 34.377 })).toBeCloseTo(8, 3);
    expect(await read({ direction: [0, 0, -1], innerRadius: 28.648, outerRadius: 34.377 })).toBeCloseTo(2, 3);
    sky.destroy();

    // The columns at the panorama's seam lit, azimuth from north: a spot to the north sees them alone.
    const north = image(device, (x) => (x === 0 || x === SIZE - 1 ? 8 : 2));
    const onNorth = device.createCommandEncoder();
    meter.encode(onNorth, north, { focus: { direction: [0, 1, 0], innerRadius: 4.584, outerRadius: 6.875 } });
    device.queue.submit([onNorth.finish()]);
    expect(await meter.readLuminance()).toBeCloseTo(8, 2);
    north.destroy();
    meter.destroy();

    // An infinite place is left out.
    const lamp = image(device, (x, y) => (x === 3 && y === 3 ? Number.POSITIVE_INFINITY : 4));
    const flat = await createMeterPass(device, { source: "2d" });
    const encoder = device.createCommandEncoder();
    flat.encode(encoder, lamp);
    device.queue.submit([encoder.finish()]);
    expect(await flat.readLuminance()).toBeCloseTo(4, 3);
    lamp.destroy();
    flat.destroy();
});

test("percentiles keep the middle, and an exposure adapts faster or slower by the direction", () => {
    const places: [number, number][] = [
        [1, 0.1],
        [4, 0.8],
        [2 ** 20, 0.1],
    ];
    expect(meteredLuminance(histogramOf(places), { percentiles: [0.1, 0.9] })).toBeCloseTo(4, 6);
    expect(adaptEV100(0, 4, 1, { toBrighter: 1, toDarker: 4 })).toBeCloseTo(4 * (1 - Math.exp(-1)), 10);
    expect(adaptEV100(4, 0, 4, { toBrighter: 1, toDarker: 4 })).toBeCloseTo(4 * Math.exp(-1), 10);
});

test("the reading on the GPU matches the CPU's, follows a mask and adapts without a round trip", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const sky = image(device, (_, y) => (y < SIZE / 2 ? 8 : 2));
    const meter = await createMeterPass(device, { source: "equirectangular" });
    const staging = device.createBuffer({ size: 12, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const read = async (reading: Parameters<typeof meter.encode>[2]) => {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, sky, reading);
        encoder.copyBufferToBuffer(meter.result, 0, staging, 0, 12);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const [luminance = 0, ev100 = 0, adapted = 0] = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        return { luminance, ev100, adapted, cpu: await meter.readLuminance(reading) };
    };
    const whole = await read({});
    expect(whole.luminance).toBeCloseTo(whole.cpu, 3);
    expect(whole.ev100).toBeCloseTo(Math.log2((whole.cpu * 100) / 12.5), 3);
    const filtered = await read({ percentiles: [0.6, 0.9] });
    expect(filtered.luminance).toBeCloseTo(8, 3);
    expect(filtered.cpu).toBeCloseTo(8, 3);

    const lower = device.createTexture({
        size: [1, 2],
        format: "r8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture({ texture: lower }, new Uint8Array([0, 255]), { bytesPerRow: 1 }, [1, 2]);
    expect((await read({ mask: lower })).luminance).toBeCloseTo(2, 3);

    // From EV 4 of the lower half towards EV 6 of the upper: one time constant goes 63% of the way.
    const upper = { toBrighter: 1, toDarker: 1, seconds: 1 };
    const next = await read({
        focus: { direction: [0, 0, 1], innerRadius: 28.648, outerRadius: 34.377 },
        adapt: upper,
    });
    expect(next.ev100).toBeCloseTo(6, 3);
    expect(next.adapted).toBeCloseTo(6 - 2 * Math.exp(-1), 3);
    for (const made of [sky, lower, staging]) made.destroy();
    meter.destroy();
});

test("a thinned reading stays close to counting everything", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const gradient = image(device, (x, y) => 2 ** ((x / SIZE) * 6 + (y / SIZE) * 2));
    const meter = await createMeterPass(device, { source: "2d" });
    const read = async (maxSize?: number) => {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, gradient, maxSize ? { maxSize } : {});
        device.queue.submit([encoder.finish()]);
        return Math.log2(await meter.readLuminance());
    };
    const full = await read();
    expect(Math.abs((await read(32)) - full)).toBeLessThan(0.1);
    gradient.destroy();
    meter.destroy();
});

test("a panorama counts by solid angle, also thinned, and a thinned spot still looks where it should", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const meter = await createMeterPass(device, { source: "equirectangular" });
    const read = async (source: GPUTexture, reading: Parameters<typeof meter.encode>[2] = {}) => {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, source, reading);
        device.queue.submit([encoder.finish()]);
        return meter.readHistogram();
    };
    // The top quarter of the rows covers (1 - cos 45°) / 2 of the sphere, 14.6%, not a quarter.
    const cap = image(device, (_, y) => (y < SIZE / 4 ? 8 : 2));
    const eight = (Math.log2(8) - METER_LOWEST_STOP) * METER_BINS_PER_STOP;
    const share = (1 - Math.SQRT1_2) / 2;
    expect((await read(cap)).luminance[eight]).toBeCloseTo(share, 2);
    expect(Math.abs(((await read(cap, { maxSize: 32 })).luminance[eight] as number) - share)).toBeLessThan(0.02);
    // A thinned spot at the zenith sees the lit cap alone, at the nadir none of it.
    const spot = (z: number) =>
        ({ focus: { direction: [0, 0, z], innerRadius: 28.648, outerRadius: 34.377 } }) as const;
    expect((await read(cap, { ...spot(1), maxSize: 32 })).luminance[eight]).toBeCloseTo(1, 3);
    expect((await read(cap, { ...spot(-1), maxSize: 32 })).luminance[eight]).toBeCloseTo(0, 3);
    cap.destroy();
    meter.destroy();
});

test("at low light the meter's EV100 on the GPU and the CPU is lowered alike", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const night = image(device, () => 0.01);
    const meter = await createMeterPass(device, { source: "2d" });
    const staging = device.createBuffer({ size: 12, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    meter.encode(encoder, night, { lowLight: true });
    encoder.copyBufferToBuffer(meter.result, 0, staging, 0, 12);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const [, ev100 = 0] = new Float32Array(staging.getMappedRange().slice(0));
    staging.unmap();
    const expected = Math.log2((0.01 * 100) / 12.5) - lowLightCompensation(0.01);
    // Within the histogram's bins, a 32nd of a stop.
    expect(ev100).toBeCloseTo(expected, 1);
    expect(await meter.readEV100({ lowLight: true })).toBeCloseTo(ev100, 3);
    // On by default; a camera's meter turns it off.
    expect(await meter.readEV100()).toBeCloseTo(ev100, 3);
    expect(await meter.readEV100({ lowLight: false })).toBeCloseTo(Math.log2((0.01 * 100) / 12.5), 1);
    expect(expected).toBeGreaterThan(Math.log2((0.01 * 100) / 12.5) + 2);
    night.destroy();
    meter.destroy();
    staging.destroy();
});

test("two readings before one submit each keep their options, in one encoder or in two", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // The upper half 8, the lower 2: a spot on the zenith reads 8, one on the nadir 2.
    const sky = image(device, (_, y) => (y < SIZE / 2 ? 8 : 2));
    const meter = await createMeterPass(device, { source: "equirectangular" });
    const spot = (z: number) =>
        ({ focus: { direction: [0, 0, z], innerRadius: 28.648, outerRadius: 34.377 } }) as const;
    const usage = GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST;
    const kept = [0, 1, 2, 3].map(() => device.createBuffer({ size: 12, usage }));
    const [first, second, third, fourth] = kept as [GPUBuffer, GPUBuffer, GPUBuffer, GPUBuffer];
    const encoder = device.createCommandEncoder();
    meter.encode(encoder, sky, spot(1));
    encoder.copyBufferToBuffer(meter.result, 0, first, 0, 12);
    meter.encode(encoder, sky, { ...spot(-1), lowLight: true });
    encoder.copyBufferToBuffer(meter.result, 0, second, 0, 12);
    const other = device.createCommandEncoder();
    meter.encode(other, sky, { percentiles: [0.6, 0.9] });
    other.copyBufferToBuffer(meter.result, 0, third, 0, 12);
    meter.encode(other, sky);
    other.copyBufferToBuffer(meter.result, 0, fourth, 0, 12);
    device.queue.submit([encoder.finish(), other.finish()]);
    const read = async (buffer: GPUBuffer) => {
        await buffer.mapAsync(GPUMapMode.READ);
        const [luminance = 0, ev100 = 0] = new Float32Array(buffer.getMappedRange().slice(0));
        buffer.unmap();
        return { luminance, ev100 };
    };
    const results = await Promise.all(kept.map(read));
    expect(results[0]?.luminance).toBeCloseTo(8, 3);
    expect(results[0]?.ev100).toBeCloseTo(Math.log2(8 * 8), 3);
    expect(results[1]?.luminance).toBeCloseTo(2, 3);
    // At 2 cd/m² nothing is lowered: the flag reached the second reading and changed nothing there.
    expect(results[1]?.ev100).toBeCloseTo(Math.log2(2 * 8) - lowLightCompensation(2), 3);
    expect(results[2]?.luminance).toBeCloseTo(8, 3);
    expect(results[3]?.luminance).toBeCloseTo(4, 3);
    for (const made of [sky, ...kept]) made.destroy();
    meter.destroy();
});

test("overlapping histogram reads each read the counts submitted before them", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const [dim, bright] = [image(device, () => 2), image(device, () => 32)];
    const meter = await createMeterPass(device, { source: "2d" });
    const count = (source: GPUTexture) => {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, source);
        device.queue.submit([encoder.finish()]);
    };
    count(dim);
    const first = meter.readHistogram();
    const again = meter.readLuminance();
    count(bright);
    const second = meter.readLuminance({ percentiles: [0.1, 0.9] });
    const [histogram, luminance, later] = await Promise.all([first, again, second]);
    expect(meteredLuminance(histogram)).toBeCloseTo(2, 3);
    expect(luminance).toBeCloseTo(2, 3);
    expect(later).toBeCloseTo(32, 3);
    // And one after the other still, each on a buffer handed back.
    expect(await meter.readLuminance()).toBeCloseTo(32, 3);
    for (const made of [dim, bright]) made.destroy();
    meter.destroy();
});

test("the parameters' slots wrap across submits, each reading still its own", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const sky = image(device, (_, y) => (y < SIZE / 2 ? 8 : 2));
    const meter = await createMeterPass(device, { source: "equirectangular" });
    const staging = device.createBuffer({ size: 12, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    // Seventy readings, past the 64 slots, alternating a spot on the zenith and one on the nadir.
    for (let i = 0; i < 70; ++i) {
        const encoder = device.createCommandEncoder();
        const z = i % 2 === 0 ? 1 : -1;
        meter.encode(encoder, sky, { focus: { direction: [0, 0, z], innerRadius: 28.648, outerRadius: 34.377 } });
        encoder.copyBufferToBuffer(meter.result, 0, staging, 0, 12);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const [luminance = 0] = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        expect(luminance).toBeCloseTo(z > 0 ? 8 : 2, 3);
    }
    for (const made of [sky, staging]) made.destroy();
    meter.destroy();
});

const focus: MeterFocus = { direction: [0, 0.6, 0.8], innerRadius: 34.377, outerRadius: 51.566 };

test("a meter of luminance alone reads as one of all five, in smaller buffers, and has no other channels", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Colored, over many stops, with an infinite place left out by both.
    const flat = device.createTexture({
        size: [SIZE, SIZE, 6],
        format: "rgba32float",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
    });
    const data = new Float32Array(SIZE * SIZE * 6 * 4);
    for (let i = 0; i < SIZE * SIZE * 6; ++i) {
        const value = 2 ** (((i * 2654435761) % 4096) / 256 - 6);
        data.set([value, 0.5 * value, 2 * value, 1], i * 4);
    }
    data.fill(Number.POSITIVE_INFINITY, 40, 43);
    device.queue.writeTexture({ texture: flat }, data, { bytesPerRow: SIZE * 16, rowsPerImage: SIZE }, [SIZE, SIZE, 6]);
    const plane = device.createTexture({
        size: [SIZE, SIZE],
        format: "rgba32float",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
    });
    device.queue.writeTexture({ texture: plane }, data, { bytesPerRow: SIZE * 16 }, [SIZE, SIZE]);
    const staging = device.createBuffer({ size: 12, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const sources = { "2d": plane, equirectangular: plane, cube: flat } as const;
    for (const kind of ["2d", "equirectangular", "cube"] as const) {
        const luminance = await createMeterPass(device, { source: kind });
        const all = await createMeterPass(device, { source: kind, histograms: "all" });
        expect(luminance.counts.size).toBe(METER_BINS * 4);
        expect(all.counts.size).toBe(METER_BINS * 5 * 4);
        const read = async (meter: typeof luminance | typeof all) => {
            const encoder = device.createCommandEncoder();
            meter.encode(encoder, sources[kind], { ...(kind !== "2d" && { focus }), lowLight: true });
            encoder.copyBufferToBuffer(meter.result, 0, staging, 0, 12);
            device.queue.submit([encoder.finish()]);
            await staging.mapAsync(GPUMapMode.READ);
            const result = Array.from(new Float32Array(staging.getMappedRange().slice(0)));
            staging.unmap();
            const histogram = await meter.readHistogram();
            const readings = [await meter.readLuminance(), await meter.readEV100({ lowLight: true })];
            return { result, histogram, readings };
        };
        const [one, five] = [await read(luminance), await read(all)];
        expect(Array.from(one.histogram.luminance)).toEqual(Array.from(five.histogram.luminance));
        expect(one.result).toEqual(five.result);
        expect(one.readings).toEqual(five.readings);
        expect(one.result[0]).toBeGreaterThan(0);
        expect(Object.keys(one.histogram)).toEqual(["luminance"]);
        expect(Object.keys(five.histogram).sort()).toEqual(["blue", "green", "luminance", "peak", "red"]);
        // @ts-expect-error: a meter of luminance alone has no red to read.
        expect(one.histogram.red).toBeUndefined();
        luminance.destroy();
        all.destroy();
    }
    for (const made of [flat, plane, staging]) made.destroy();
});

/** The unit direction a point on the cube stands for in a cubified cube map: rundbild's `rbSphereFromCube`. */
function sphereFromCube([x = 0, y = 0, z = 0]: number[]) {
    const [qx, qy, qz] = [x * x, y * y, z * z];
    return [
        x * Math.sqrt(1 - 0.5 * (qy + qz) + (qy * qz) / 3),
        y * Math.sqrt(1 - 0.5 * (qz + qx) + (qz * qx) / 3),
        z * Math.sqrt(1 - 0.5 * (qx + qy) + (qx * qy) / 3),
    ];
}
const FACES = [
    (u: number, v: number) => [1, -v, -u],
    (u: number, v: number) => [-1, -v, u],
    (u: number, v: number) => [u, 1, v],
    (u: number, v: number) => [u, -1, -v],
    (u: number, v: number) => [u, -v, 1],
    (u: number, v: number) => [-u, -v, -1],
];

test("a cubified cube map counts by its own solid angles, laid out as rundbild's", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // The meter's mapping is rundbild's, to the character.
    const rundbild = readFileSync(new URL("../../rundbild/src/wgsl/cube.wgsl", import.meta.url), "utf8");
    const body = (code: string, name: string) =>
        code
            .slice(code.indexOf(`fn ${name}(p: vec3f)`))
            .split("}")[0]
            ?.split("{")[1];
    const internal = readFileSync(new URL("../src/wgsl/internal.ts", import.meta.url), "utf8");
    expect(body(internal, "hdMeterSphereFromCube")).toBe(body(rundbild, "rbSphereFromCube"));
    // 8 within 60° of the zenith, a quarter of the sphere, 2 beyond, in either layout.
    const share = async (texture: GPUTexture, cubified: boolean) => {
        const meter = await createMeterPass(device, { source: "cube", cubified });
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, texture);
        device.queue.submit([encoder.finish()]);
        const histogram = await meter.readHistogram();
        meter.destroy();
        return histogram.luminance[(3 - METER_LOWEST_STOP) * METER_BINS_PER_STOP] ?? 0;
    };
    const [plain, cubified] = [cap(device, false), cap(device, true)];
    expect(await share(plain, false)).toBeCloseTo(0.25, 2);
    expect(await share(cubified, true)).toBeCloseTo(0.25, 2);
    // Read as a plain one, a cubified map counts the cap as a plain cube's texels would cover it: wrong.
    expect(Math.abs((await share(cubified, false)) - 0.25)).toBeGreaterThan(0.01);
    await expect(createMeterPass(device, { source: "2d", cubified: true })).rejects.toThrow(/only for "cube"/);
    plain.destroy();
    cubified.destroy();
});

test("the meter lays out cube faces and equirectangular panoramas as rundbild's wgsl.cube and wgsl.panorama", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
    const internal = read("../src/wgsl/internal.ts");
    const fn = (name: string) => {
        const from = internal.indexOf(`fn ${name}(`);
        return internal.slice(from, internal.indexOf("\n}", from) + 2);
    };
    const code = `${read("../../rundbild/src/wgsl/cube.wgsl")}
${read("../../rundbild/src/wgsl/panorama.wgsl")}
${fn("hdMeterCubePoint")}
${fn("hdMeterPanoramaDirection")}
fn each(v: vec4f) -> vec4f {
    if (v.w == 0.0) {
        return vec4f(distance(hdMeterCubePoint(u32(v.x), v.yz * 2.0 - 1.0), rbCubePointAt(u32(v.x), v.yz, 1u)));
    }
    return vec4f(distance(hdMeterPanoramaDirection(v.yz), rbPanoramaDirection(RB_EQUIRECTANGULAR, v.yz, 0.0)));
}`;
    const inputs: number[][] = [];
    for (let face = 0; face < 6; ++face)
        for (const s of [0.1, 0.4, 0.75]) for (const t of [0.2, 0.55, 0.9]) inputs.push([face, s, t, 0]);
    for (const u of [0.05, 0.3, 0.6, 0.85]) for (const v of [0.1, 0.5, 0.8]) inputs.push([0, u, v, 1]);
    for (const [difference = 1] of await eachOnGpu(device, code, inputs)) expect(difference).toBeLessThan(1e-6);
});

test("pre-exposed light reads in cd/m² by its exposure, as a number or the camera's float on the GPU", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // 4 cd/m² stored at an exposure of 1 / 64.
    const exposure = 1 / 64;
    const stored = image(device, () => 4 * exposure);
    const camera = device.createBuffer({
        size: 128,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    device.queue.writeBuffer(camera, 96, new Float32Array([exposure]));
    const meter = await createMeterPass(device, { source: "2d" });
    const staging = device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    for (const reading of [{ exposure }, { exposure: { buffer: camera, offset: 96 } }]) {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, stored, { ...reading, lowLight: true });
        encoder.copyBufferToBuffer(meter.result, 0, staging, 0, 16);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const [luminance = 0, ev100 = 0] = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        expect(luminance).toBeCloseTo(4, 3);
        expect(ev100).toBeCloseTo(5, 3);
        expect(await meter.readLuminance(reading)).toBeCloseTo(4, 3);
    }
    expect(meter.ev100).toEqual({ buffer: meter.result, offset: 4 });
    expect(meter.result.size).toBe(16);
    for (const made of [stored, camera, staging]) made.destroy();
    meter.destroy();
    meter.destroy();
    expect(() => meter.encode(device.createCommandEncoder(), stored)).toThrow(/destroyed/);
});

test("a focus on a 2d source throws, and so does a mask on a cube", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const usage = GPUTextureUsage.TEXTURE_BINDING;
    const image = device.createTexture({ size: [8, 8], format: "rgba16float", usage });
    const cube = device.createTexture({ size: [8, 8, 6], format: "rgba16float", usage });
    const [flat, sphere] = await Promise.all([
        createMeterPass(device, { source: "2d" }),
        createMeterPass(device, { source: "cube" }),
    ]);
    const focus = { direction: [0, 0, 1] as const, innerRadius: 10, outerRadius: 20 };
    expect(() => flat.encode(device.createCommandEncoder(), image, { focus })).toThrow(/focus on a "2d" source/);
    expect(() => sphere.encode(device.createCommandEncoder(), cube, { mask: image })).toThrow(/mask on a "cube"/);
    for (const made of [image, cube, flat, sphere]) made.destroy();
});

test("a focus narrows what the meter reads", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const sky = image(device, (_, y) => 2 ** (y / 8));
    const meter = await createMeterPass(device, { source: "equirectangular" });
    const read = async (focus: MeterReading["focus"]) => {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, sky, focus ? { focus } : {});
        device.queue.submit([encoder.finish()]);
        return meter.readLuminance();
    };
    const degrees = await read({ direction: [0, 1, 0.3], innerRadius: 20, outerRadius: 30 });
    expect(Math.abs(degrees - (await read(undefined)))).toBeGreaterThan(0.01);
    sky.destroy();
    meter.destroy();
});

test("a reading thinned to 256 across, moved each frame, misses no small bright places and stays steady", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // A sky and a dark ground, with lamps of 3 by 3 texels, 14 stops over the sky, on 1.35 % of the frame.
    const [width, height] = [1280, 720];
    const texture = device.createTexture({
        size: [width, height],
        format: "rgba32float",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
    });
    const data = new Float32Array(width * height * 4);
    for (let y = 0; y < height; ++y)
        for (let x = 0; x < width; ++x) {
            const value = x % 23 < 3 && y % 29 < 3 ? 2000 : y < height / 2 ? 0.05 + (0.2 * y) / height : 0.002;
            data.fill(value, (y * width + x) * 4, (y * width + x) * 4 + 4);
        }
    device.queue.writeTexture({ texture }, data, { bytesPerRow: width * 16 }, [width, height]);
    const meter = await createMeterPass(device, { source: "2d" });
    const read = async (reading: MeterReading) => {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, texture, reading);
        device.queue.submit([encoder.finish()]);
        return Math.log2(await meter.readLuminance());
    };
    const full = await read({});
    const frames: number[] = [];
    for (let frame = 0; frame < 32; ++frame) frames.push(await read({ maxSize: 256, frame }));
    const mean = frames.reduce((a, b) => a + b) / frames.length;
    const spread = Math.sqrt(frames.reduce((a, b) => a + (b - mean) ** 2, 0) / frames.length);
    expect(Math.abs(mean - full)).toBeLessThan(0.01);
    expect(spread).toBeLessThan(0.03);
    expect(new Set(frames).size).toBeGreaterThan(16);
    texture.destroy();
    meter.destroy();
});

/** A cube map, plain or cubified, of 8 cd/m² within 60° of the zenith and 2 beyond, `size` a face. */
function cap(device: GPUDevice, cubified: boolean, size = 48) {
    const texture = device.createTexture({
        size: [size, size, 6],
        format: "rgba32float",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
    });
    const data = new Float32Array(size * size * 6 * 4);
    FACES.forEach((face, f) => {
        for (let y = 0; y < size; ++y)
            for (let x = 0; x < size; ++x) {
                const p = face(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1);
                const d = cubified ? sphereFromCube(p) : p;
                const at = ((f * size + y) * size + x) * 4;
                data.fill((d[2] ?? 0) / Math.hypot(...d) > 0.5 ? 8 : 2, at, at + 4);
            }
    });
    device.queue.writeTexture({ texture }, data, { bytesPerRow: size * 16, rowsPerImage: size }, [size, size, 6]);
    return texture;
}

test("a focus on a cube map looks where it is pointed, in either layout, and weighs smoothly between its radii", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    for (const cubified of [false, true]) {
        const texture = cap(device, cubified);
        const meter = await createMeterPass(device, { source: "cube", cubified });
        const read = async (focus: MeterFocus) => {
            const encoder = device.createCommandEncoder();
            meter.encode(encoder, texture, { focus });
            device.queue.submit([encoder.finish()]);
            return meter.readLuminance();
        };
        const spot = (direction: readonly [number, number, number]) => ({
            direction,
            innerRadius: 20,
            outerRadius: 25,
        });
        // Within the cap at the zenith and 30° from it, outside at the nadir and on the horizon to the north and east.
        expect(await read(spot([0, 0, 1]))).toBeCloseTo(8, 3);
        expect(await read(spot([0, 0, 7]))).toBeCloseTo(8, 3);
        expect(await read(spot([0, Math.sin(Math.PI / 6), Math.cos(Math.PI / 6)]))).toBeCloseTo(8, 3);
        expect(await read(spot([0, 0, -1]))).toBeCloseTo(2, 3);
        expect(await read(spot([0, 1, 0]))).toBeCloseTo(2, 3);
        expect(await read(spot([1, 0, 0]))).toBeCloseTo(2, 3);
        // Center-weighted over the upper hemisphere, smoothstep(0, 1, cos θ), integrated over u = cos θ by hand: the
        // cap holds (1 - 0.5) - (0.5³ - 0.5⁴ / 2) = 0.40625 of the weight 0.5, so the mean is 2^(3 · 0.8125 + 0.1875).
        const weighted = await read({ direction: [0, 0, 1], innerRadius: 0, outerRadius: 90 });
        expect(Math.log2(weighted)).toBeCloseTo(3 * 0.8125 + 0.1875, 1);
        expect(Math.abs(Math.log2(weighted) - 2.625)).toBeLessThan(0.03);
        texture.destroy();
        meter.destroy();
    }
});

test("a 2d reading averages its percentiles on the GPU as the CPU does", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // An image of half 8 and half 2 cd/m², by area: the darker half, the brighter half, and the middle of both.
    const halves = image(device, (_, y) => (y < SIZE / 2 ? 8 : 2));
    const meter = await createMeterPass(device, { source: "2d" });
    const staging = device.createBuffer({ size: 12, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    for (const [percentiles, expected] of [
        [[0.6, 0.9], 8],
        [[0.1, 0.4], 2],
        [[0.25, 0.75], 4],
        [[0, 1], 4],
    ] as const) {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, halves, { percentiles });
        encoder.copyBufferToBuffer(meter.result, 0, staging, 0, 12);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const [luminance = 0, ev100 = 0] = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        expect(luminance).toBeCloseTo(expected, 3);
        expect(ev100).toBeCloseTo(Math.log2((expected * 100) / 12.5), 3);
        expect(await meter.readLuminance({ percentiles })).toBeCloseTo(expected, 3);
    }
    for (const made of [halves, staging]) made.destroy();
    meter.destroy();
});

test("a reading adapts on the GPU by DEFAULT_ADAPTATION when only the seconds are given", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const [dim, bright] = [image(device, () => 2), image(device, () => 32)];
    const meter = await createMeterPass(device, { source: "2d" });
    const staging = device.createBuffer({ size: 12, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const read = async (source: GPUTexture, reading: MeterReading) => {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, source, reading);
        encoder.copyBufferToBuffer(meter.result, 0, staging, 0, 12);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const [, ev100 = 0, adapted = 0] = new Float32Array(staging.getMappedRange().slice(0));
        staging.unmap();
        return { ev100, adapted };
    };
    // EV100 4, taken at once; then towards 8 for 0.4 s, one time constant towards brighter, 63 % of the way.
    expect((await read(dim, {})).adapted).toBeCloseTo(4, 3);
    const brighter = await read(bright, { adapt: { seconds: 0.4 } });
    expect(brighter.ev100).toBeCloseTo(8, 3);
    expect(brighter.adapted).toBeCloseTo(8 - 4 * Math.exp(-1), 3);
    // Back towards 4 for 1.5 s, one time constant towards darker; a constant given overrides its default alone.
    const darker = await read(dim, { adapt: { seconds: 1.5 } });
    expect(darker.adapted).toBeCloseTo(4 + (brighter.adapted - 4) * Math.exp(-1), 3);
    const quick = await read(bright, { adapt: { seconds: 0.4, toBrighter: 0.2 } });
    expect(quick.adapted).toBeCloseTo(8 + (darker.adapted - 8) * Math.exp(-2), 3);
    expect(adaptEV100(4, 8, 0.4)).toBeCloseTo(8 - 4 * Math.exp(-1), 10);
    for (const made of [dim, bright, staging]) made.destroy();
    meter.destroy();
});

test("wgsl.meterResult declares the 16 bytes of MeterPass.result, for a shader that binds it", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { meterResult } = await import("../dist/wgsl.js");
    const sky = image(device, () => 4);
    const meter = await createMeterPass(device, { source: "2d" });
    const module = device.createShaderModule({
        code: `${meterResult}
@group(0) @binding(0) var<storage, read> reading: HdMeterResult;
@group(0) @binding(1) var<storage, read_write> copied: vec4f;
@compute @workgroup_size(1) fn main() {
    copied = vec4f(reading.luminance, reading.ev100, reading.adapted, reading.reserved);
}`,
    });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const copied = device.createBuffer({ size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const staging = device.createBuffer({ size: 32, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    meter.encode(encoder, sky, { adapt: { seconds: 0 } });
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: { buffer: meter.result } },
                { binding: 1, resource: { buffer: copied } },
            ],
        }),
    );
    pass.dispatchWorkgroups(1);
    pass.end();
    encoder.copyBufferToBuffer(copied, 0, staging, 0, 16);
    encoder.copyBufferToBuffer(meter.result, 0, staging, 16, 16);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const out = Array.from(new Float32Array(staging.getMappedRange().slice(0)));
    staging.unmap();
    expect(out.slice(0, 4)).toEqual(out.slice(4, 8));
    expect(out[0]).toBeCloseTo(4, 3);
    expect(out[1]).toBeCloseTo(5, 3);
    expect(out[2]).toBeCloseTo(5, 3);
    for (const made of [sky, copied, staging]) made.destroy();
    meter.destroy();
});

test("meterFocusFromFov meters as a camera frames: radii by the view's projection, in degrees", () => {
    // A point at a share s of the half height lies atan(s · tan(fov / 2)) from the view's axis.
    const angle = (share: number, fov: number) => (Math.atan(share * Math.tan((fov * Math.PI) / 360)) * 180) / Math.PI;
    const center = meterFocusFromFov([0, 1, 0], 90, "center");
    expect(center.direction).toEqual([0, 1, 0]);
    expect(center.innerRadius).toBeCloseTo(26.56505, 4);
    expect(center.outerRadius).toBeCloseTo(63.43495, 4);
    const spot = meterFocusFromFov([0, 1, 0], 90, "spot");
    expect(spot.innerRadius).toBeCloseTo(angle(0.26, 90), 10);
    expect(spot.outerRadius).toBeCloseTo(1.1 * angle(0.26, 90), 10);
    // A long lens: the radii shrink with the view, nearly in proportion.
    const tele = meterFocusFromFov([0, 0, 1], 10, "center");
    expect(tele.innerRadius).toBeCloseTo(angle(0.5, 10), 10);
    expect(tele.innerRadius / 2.5).toBeCloseTo(1, 2);
    expect(tele.outerRadius).toBeCloseTo(angle(2, 10), 10);
});
