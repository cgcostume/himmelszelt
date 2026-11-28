import { expect, test } from "@playwright/test";
import type { MeterFocus } from "../dist/index.js";
import {
    adaptEV100,
    createMeterPass,
    lowLightCompensation,
    METER_BINS,
    METER_BINS_PER_STOP,
    METER_LOWEST_STOP,
    meteredLuminance,
} from "../dist/index.js";
import { gpuDevice } from "./gpu.js";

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
    expect(await read({ direction: [0, 0, 1], innerAngle: 0.5, outerAngle: 0.6 })).toBeCloseTo(8, 3);
    expect(await read({ direction: [0, 0, -1], innerAngle: 0.5, outerAngle: 0.6 })).toBeCloseTo(2, 3);
    sky.destroy();

    // The columns at the panorama's seam lit, azimuth from north: a spot to the north sees them alone.
    const north = image(device, (x) => (x === 0 || x === SIZE - 1 ? 8 : 2));
    const onNorth = device.createCommandEncoder();
    meter.encode(onNorth, north, { focus: { direction: [0, 1, 0], innerAngle: 0.08, outerAngle: 0.12 } });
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
    const next = await read({ focus: { direction: [0, 0, 1], innerAngle: 0.5, outerAngle: 0.6 }, adapt: upper });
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
    const spot = (z: number) => ({ focus: { direction: [0, 0, z], innerAngle: 0.5, outerAngle: 0.6 } }) as const;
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
    // How a read averages is its own: the reading's `lowLight` does not carry over.
    expect(await meter.readEV100()).toBeCloseTo(Math.log2((0.01 * 100) / 12.5), 1);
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
    const spot = (z: number) => ({ focus: { direction: [0, 0, z], innerAngle: 0.5, outerAngle: 0.6 } }) as const;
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
        meter.encode(encoder, sky, { focus: { direction: [0, 0, z], innerAngle: 0.5, outerAngle: 0.6 } });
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

const focus: MeterFocus = { direction: [0, 0.6, 0.8], innerAngle: 0.6, outerAngle: 0.9 };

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
