import { expect, test } from "@playwright/test";
import {
    createDisplayPass,
    createExposurePass,
    createMeterPass,
    displayCanvasConfiguration,
    exposureFromEV100,
    MOON_WHITE,
    nightVision,
    whiteBalance,
} from "../dist/index.js";
import * as curves from "./curves.js";
import { gpuDevice } from "./gpu.js";

type Rgb = [number, number, number];
const [WIDTH, HEIGHT] = [8, 4];

/** An rgba32float source of these colors, row by row, and the next pixels repeating them. */
function source(device: GPUDevice, colors: Rgb[]) {
    const texture = device.createTexture({
        size: [WIDTH, HEIGHT],
        format: "rgba32float",
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
    });
    const data = new Float32Array(WIDTH * HEIGHT * 4);
    for (let i = 0; i < WIDTH * HEIGHT; ++i) data.set([...(colors[i % colors.length] as Rgb), 1], i * 4);
    device.queue.writeTexture({ texture }, data, { bytesPerRow: WIDTH * 16 }, [WIDTH, HEIGHT]);
    return texture;
}

async function shown(device: GPUDevice, target: GPUTexture): Promise<number[][]> {
    const float = target.format === "rgba16float";
    const bytesPerRow = 256;
    const staging = device.createBuffer({
        size: bytesPerRow * HEIGHT,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture: target }, { buffer: staging, bytesPerRow }, [WIDTH, HEIGHT]);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const mapped = staging.getMappedRange();
    const pixels: number[][] = [];
    for (let y = 0; y < HEIGHT; ++y)
        for (let x = 0; x < WIDTH; ++x) {
            if (float) {
                const half = new Uint16Array(mapped, y * bytesPerRow + x * 8, 4);
                pixels.push(Array.from(half, fromHalf));
            } else pixels.push(Array.from(new Uint8Array(mapped, y * bytesPerRow + x * 4, 4), (v) => v / 255));
        }
    staging.unmap();
    staging.destroy();
    return pixels;
}

function fromHalf(bits: number) {
    const exponent = (bits >> 10) & 31;
    const mantissa = bits & 1023;
    return exponent === 0 ? mantissa * 2 ** -24 : (1 + mantissa / 1024) * 2 ** (exponent - 15);
}

function target(device: GPUDevice, format: GPUTextureFormat) {
    return device.createTexture({
        size: [WIDTH, HEIGHT],
        format,
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
}

const COLORS: Rgb[] = [
    [1 / 9.6, 1 / 9.6, 1 / 9.6],
    [0.01, 0.02, 0.04],
    [0.3, 0.2, 0.1],
    [2, 1.5, 1],
    [30, 20, 10],
];

test("the display pass shows each curve as its snippet does, opaque", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const light = source(device, COLORS);
    const pass = await createDisplayPass(device);
    const out = target(device, "rgba8unorm");
    for (const [toneMap, reference] of [
        ["neutral", (c: Rgb) => curves.neutral(c)],
        ["agx", curves.agx],
        ["filmic", curves.filmic],
        ["clip", (c: Rgb) => curves.clip(c)],
    ] as const) {
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, light, out, { toneMap, dither: false });
        device.queue.submit([encoder.finish()]);
        const pixels = await shown(device, out);
        pixels.forEach((pixel, i) => {
            const expected = reference(COLORS[i % COLORS.length] as Rgb);
            for (let c = 0; c < 3; c++)
                expect(Math.abs((pixel[c] ?? 0) - (expected[c] ?? 0))).toBeLessThanOrEqual(0.6 / 255);
            expect(pixel[3]).toBe(1);
        });
    }
    light.destroy();
    out.destroy();
    pass.destroy();
});

test("on rgba16float into a headroom, white balanced, and at night as the eye sees, its exposure read on the GPU", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Moonlight, pre-exposed at EV100 -2: some 0.01 to 3 cd/m², where the rods and the cones share.
    const exposure = exposureFromEV100(-2);
    const night: Rgb[] = [
        [0.003, 0.003, 0.002],
        [0.05, 0.04, 0.03],
        [0.4, 0.3, 0.2],
        [3, 2.4, 1.8],
    ];
    const light = source(
        device,
        night.map((c) => c.map((v) => v * exposure) as Rgb),
    );
    const camera = device.createBuffer({
        size: 128,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    device.queue.writeBuffer(camera, 96, new Float32Array([exposure]));
    const pass = await createDisplayPass(device, { format: "rgba16float" });
    const out = target(device, "rgba16float");
    const balance = whiteBalance(MOON_WHITE, 0.7);
    // Each model, and one with its dials off their defaults.
    const settings = [true, "kirk-obrien", "jensen", { model: "jensen", strength: 0.5, range: [0.001, 1] }] as const;
    for (const setting of settings) {
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, light, out, {
            headroom: 4,
            whiteBalance: balance,
            nightVision: setting,
            exposure: { buffer: camera, offset: 96 },
        });
        device.queue.submit([encoder.finish()]);
        const pixels = await shown(device, out);
        pixels.forEach((pixel, i) => {
            const color = night[i % night.length] as Rgb;
            const seen = nightVision(color, setting, { balance, exposure }).map((v) => v * exposure) as Rgb;
            const expected = curves.neutral(seen, 4);
            for (let c = 0; c < 3; c++) expect(Math.abs((pixel[c] ?? 0) - (expected[c] ?? 0))).toBeLessThan(2e-3);
        });
    }
    for (const made of [light, out, camera]) made.destroy();
    pass.destroy();
});

test("the dither averages out, and what cannot be shown throws", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const flat = source(device, [[0.05, 0.05, 0.05]]);
    const pass = await createDisplayPass(device);
    const out = target(device, "rgba8unorm");
    const expected = curves.neutral([0.05, 0.05, 0.05])[0];
    let sum = 0;
    for (let frame = 0; frame < 8; ++frame) {
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, flat, out, { frame });
        device.queue.submit([encoder.finish()]);
        for (const pixel of await shown(device, out)) sum += pixel[0] ?? 0;
    }
    expect(Math.abs(sum / (8 * WIDTH * HEIGHT) - expected)).toBeLessThan(0.3 / 255);
    const encoder = device.createCommandEncoder();
    expect(() => pass.encode(encoder, flat, out, { headroom: 2 })).toThrow(/headroom 2 on "rgba8unorm"/);
    // @ts-expect-error: no such model
    expect(() => pass.encode(encoder, flat, out, { nightVision: "purkinje" })).toThrow(/model "purkinje"/);
    expect(() => pass.encode(encoder, flat, out, { nightVision: { strength: 2 } })).toThrow(/strength 2/);
    const other = target(device, "rgba16float");
    expect(() => pass.encode(encoder, flat, other)).toThrow(/format "rgba16float"/);
    await expect(createDisplayPass(device, { format: "bgra8unorm" })).rejects.toThrow(/bgra8unorm-storage/);
    expect(displayCanvasConfiguration(device, { headroom: 4 })).toMatchObject({
        format: "rgba16float",
        toneMapping: { mode: "extended" },
    });
    expect(displayCanvasConfiguration(device).format).toBe("rgba8unorm");
    for (const made of [flat, out, other]) made.destroy();
    pass.destroy();
    pass.destroy();
    expect(() => pass.encode(device.createCommandEncoder(), flat, out)).toThrow(/destroyed/);
});

/** The exposure's state and what it wrote to the camera, read back. */
async function readCamera(device: GPUDevice, camera: GPUBuffer) {
    const staging = device.createBuffer({ size: 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(camera, 96, staging, 0, 4);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const [value = 0] = new Float32Array(staging.getMappedRange().slice(0));
    staging.destroy();
    return value;
}

test("auto exposure follows the meter on the GPU into the camera's float, compensated, limited and adapted", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const camera = device.createBuffer({
        size: 128,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    const pass = await createExposurePass(device);
    // Before any reading, EV100 14.
    let encoder = device.createCommandEncoder();
    pass.apply(encoder, { buffer: camera, offset: 96 });
    device.queue.submit([encoder.finish()]);
    expect((await readCamera(device, camera)) / exposureFromEV100(14)).toBeCloseTo(1, 5);
    // A scene of 64 cd/m², EV100 9, drawn pre-exposed at that first exposure, metered through the camera's float.
    const scene = source(device, [[64, 64, 64].map((v) => v * exposureFromEV100(14)) as Rgb]);
    const meter = await createMeterPass(device, { source: "2d" });
    const frame = (seconds: number, exposureCompensation = 0) => {
        const encoder = device.createCommandEncoder();
        meter.encode(encoder, scene, { exposure: exposureFromEV100(14), maxSize: 256 });
        pass.encode(encoder, meter.ev100, { seconds, exposureCompensation });
        pass.apply(encoder, { buffer: camera, offset: 96 });
        device.queue.submit([encoder.finish()]);
    };
    frame(0);
    // Within the histogram's bins, a 32nd of a stop.
    const first = await pass.readExposure();
    expect(Math.abs(first.target - 9)).toBeLessThan(1 / 64);
    expect(first.ev100).toBe(first.target);
    expect((await readCamera(device, camera)) / exposureFromEV100(first.ev100)).toBeCloseTo(1, 5);
    // One stop brighter asked for: one time constant towards darker scenes goes 63 % of the way.
    frame(1.5, 1);
    const state = await pass.readExposure();
    expect(state.target).toBeCloseTo(first.target - 1, 4);
    expect(state.ev100).toBeCloseTo(first.target - 1 + Math.exp(-1), 4);
    // Held within limits, and a number as the source; two steps before one submit each keep their own options.
    encoder = device.createCommandEncoder();
    pass.encode(encoder, 20, { maxEV100: 16 });
    pass.encode(encoder, 20, { exposureCompensation: 2, seconds: 0 });
    device.queue.submit([encoder.finish()]);
    expect((await pass.readExposure()).ev100).toBeCloseTo(18, 4);
    encoder = device.createCommandEncoder();
    pass.encode(encoder, 20, { maxEV100: 16 });
    device.queue.submit([encoder.finish()]);
    expect((await pass.readExposure()).ev100).toBeCloseTo(16, 4);
    expect(() => pass.encode(device.createCommandEncoder(), 0, { minEV100: 3, maxEV100: 2 })).toThrow(/above maxEV100/);
    for (const made of [scene, camera]) made.destroy();
    meter.destroy();
    pass.destroy();
    expect(() => pass.apply(device.createCommandEncoder(), { buffer: camera })).toThrow(/destroyed/);
});

test("two encodes in one encoder each keep their options, and an exposure as a number reads as the camera's float", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const exposure = exposureFromEV100(-2);
    const night: Rgb[] = [
        [0.003, 0.003, 0.002],
        [0.4, 0.3, 0.2],
        [3, 2.4, 1.8],
    ];
    const light = source(
        device,
        night.map((c) => c.map((v) => v * exposure) as Rgb),
    );
    const camera = device.createBuffer({ size: 128, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC });
    device.queue.writeBuffer(camera, 96, new Float32Array([exposure]));
    const pass = await createDisplayPass(device);
    const [first, second, third] = [0, 1, 2].map(() => target(device, "rgba8unorm")) as [
        GPUTexture,
        GPUTexture,
        GPUTexture,
    ];
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, light, first, { toneMap: "filmic", dither: false });
    pass.encode(encoder, light, second, { nightVision: "jensen", exposure, dither: false });
    pass.encode(encoder, light, third, {
        nightVision: "jensen",
        exposure: { buffer: camera, offset: 96 },
        dither: false,
    });
    device.queue.submit([encoder.finish()]);
    const [filmic, byNumber, byFloat] = [
        await shown(device, first),
        await shown(device, second),
        await shown(device, third),
    ];
    filmic.forEach((pixel, i) => {
        const expected = curves.filmic(night[i % night.length]?.map((v) => v * exposure) as Rgb);
        for (let c = 0; c < 3; c++)
            expect(Math.abs((pixel[c] ?? 0) - (expected[c] ?? 0))).toBeLessThanOrEqual(0.6 / 255);
    });
    byNumber.forEach((pixel, i) => {
        const seen = nightVision(night[i % night.length] as Rgb, "jensen").map((v) => v * exposure) as Rgb;
        const expected = curves.neutral(seen);
        for (let c = 0; c < 3; c++)
            expect(Math.abs((pixel[c] ?? 0) - (expected[c] ?? 0))).toBeLessThanOrEqual(0.6 / 255);
    });
    expect(byFloat).toEqual(byNumber);
    // The precise mode: the same light in cd/m² as it is, exposed by the pass.
    const raw = source(device, night);
    const fourth = target(device, "rgba8unorm");
    const precise = device.createCommandEncoder();
    pass.encode(precise, raw, fourth, { nightVision: "jensen", exposure, precise: true, dither: false });
    device.queue.submit([precise.finish()]);
    (await shown(device, fourth)).forEach((pixel, i) => {
        for (let c = 0; c < 3; c++)
            expect(Math.abs((pixel[c] ?? 0) - (byNumber[i]?.[c] ?? 0))).toBeLessThanOrEqual(1 / 255);
    });
    for (const made of [light, raw, camera, first, second, third, fourth]) made.destroy();
    pass.destroy();
});

test("auto exposure keeps its target for a reading that is no number, and takes time constants of its own", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createExposurePass(device, { ev100: 10 });
    const step = async (source: number, options: Parameters<typeof pass.encode>[2] = {}) => {
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, source, options);
        device.queue.submit([encoder.finish()]);
        return pass.readExposure();
    };
    expect(await step(Number.NaN)).toMatchObject({ ev100: 10, target: 10, pending: false });
    expect(await step(Number.POSITIVE_INFINITY)).toMatchObject({ ev100: 10, target: 10 });
    // Towards 12 for 1 s with 0.5 s towards brighter: 1 - e^-2 of the way; then a NaN holds 12 and keeps adapting.
    const towards = await step(12, { seconds: 1, adapt: { toBrighter: 0.5 } });
    expect(towards.ev100).toBeCloseTo(12 - 2 * Math.exp(-2), 4);
    expect(towards.exposure / exposureFromEV100(towards.ev100)).toBeCloseTo(1, 5);
    expect(towards.pending).toBe(true);
    const held = await step(Number.NaN, { seconds: 1, adapt: { toBrighter: 0.5 } });
    expect(held.target).toBe(12);
    expect(held.ev100).toBeCloseTo(12 - 2 * Math.exp(-4), 4);
    // Towards darker the default, 1.5 s.
    const darker = await step(0, { seconds: 1.5 });
    expect(darker.ev100).toBeCloseTo(held.ev100 * Math.exp(-1), 4);
    // Pending while more than 1/32 stop from the target, settled within.
    expect(held.pending).toBe(true);
    expect((await step(0, { seconds: 10 })).pending).toBe(false);
    pass.destroy();
});

test("a black frame stays black through the dither, frame after frame", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const black = source(device, [[0, 0, 0]]);
    const pass = await createDisplayPass(device);
    const out = target(device, "rgba8unorm");
    for (let frame = 0; frame < 16; ++frame) {
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, black, out, { frame, toneMap: "clip" });
        device.queue.submit([encoder.finish()]);
        for (const pixel of await shown(device, out)) expect(pixel.slice(0, 3)).toEqual([0, 0, 0]);
    }
    for (const made of [black, out]) made.destroy();
    pass.destroy();
});
