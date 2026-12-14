import { expect, test } from "@playwright/test";
import {
    createStarsPassWith,
    illuminanceFromMagnitude,
    type StarsParams,
    spreadLevelWidth,
    spreadWeights,
} from "../dist-internal/internal.js";
import { gpuDevice } from "./gpu.js";

const DEG = Math.PI / 180;
const Y = [0.2126, 0.7152, 0.0722] as const;
// An exposure of 1: the pass writes cd/m².
const UNIT_EV100 = -Math.log2(1.2);

/** A pinhole looking east at the equinox, `fov` radians high and wide. */
function eastward(fov: number): Float32Array {
    const t = Math.tan(fov / 2);
    return new Float32Array([0, -t, 0, 0, 0, 0, t, 0, 0, 0, 0, 1, 1, 0, 0, 0]);
}

/** One white star of `magnitude` at the view's center, drawn into a square float target of `size` pixels over `fov`
 *  and read back, with what the pass says of its light and what it left between its passes. */
async function drawOne(
    device: GPUDevice,
    size: number,
    fov: number,
    magnitude: number,
    params: Partial<StarsParams>,
    displayEV100 = -9,
) {
    const catalog = { count: 1, data: new Float32Array([magnitude, 0, 0, 0, 0, 1, 1, 1]), compact: false };
    const set = { catalog, faint: null, deep: null, depth: null };
    const pass = await createStarsPassWith(device, { output: "scene", format: "rgba32float" }, { debug: true, set });
    const camera = { inverseViewProjection: eastward(fov), size: [size, size] as const, ev100: UNIT_EV100 };
    pass.update({ camera, displayEV100, ...params });
    const target = device.createTexture({
        size: [size, size],
        format: "rgba32float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const read = device.createBuffer({
        size: size * size * 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, target);
    encoder.copyTextureToBuffer({ texture: target }, { buffer: read, bytesPerRow: size * 16 }, [size, size]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const pixels = new Float32Array(read.getMappedRange().slice(0));
    read.unmap();
    const [star] = await pass.readStars(0, 1);
    const inspection = await pass.inspect();
    read.destroy();
    target.destroy();
    pass.destroy();
    if (!star) throw new Error("no star");
    const w = (2 * Math.tan(fov / 2)) / size;
    // A pinhole's pixel spans w² cos³θ of sky.
    const solidAngle = (x: number, y: number) =>
        w * w * (1 + ((x + 0.5 - size / 2) * w) ** 2 + ((y + 0.5 - size / 2) * w) ** 2) ** -1.5;
    return { pixels, star, inspection, solidAngle, exposure: 1 / (1.2 * 2 ** displayEV100), pixelSolidAngle: w * w };
}

/** The spread's light per pixel as it was spread, in cd/m², `spreadKnee`'s curve undone where there is one: a pixel's
 *  light less the core's Gaussian, which the star's own numbers give. */
function spreadLight(
    drawn: Awaited<ReturnType<typeof drawOne>>,
    size: number,
    x: number,
    y: number,
    knee = Number.POSITIVE_INFINITY,
): number {
    const at = (y * size + x) * 4;
    const shown = Math.max(drawn.pixels[at] ?? 0, drawn.pixels[at + 1] ?? 0, drawn.pixels[at + 2] ?? 0);
    const luminance = Y.reduce((sum, c, i) => sum + c * (drawn.pixels[at + i] ?? 0), 0);
    const [cx, cy] = drawn.star.pixel;
    const sigma = 0.7;
    const core =
        (drawn.star.light *
            drawn.star.core *
            Math.exp(-((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) / (2 * sigma * sigma))) /
        (2 * Math.PI * sigma * sigma * drawn.pixelSolidAngle);
    const m = Math.max(shown - core, 0) * drawn.exposure;
    const undo = m > 1e-12 && Number.isFinite(knee) ? (knee * Math.expm1(Math.min(m / knee, 80))) / m : 1;
    return Math.max(luminance - core, 0) * undo;
}

test("the spread's shares add up to all of its light, and its width moves it to coarser levels", () => {
    for (const width of [0, 0.3, 1, 4, 30, 300]) {
        const weights = spreadWeights(width, 10);
        expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 12);
        expect(Math.min(...weights)).toBeGreaterThanOrEqual(0);
    }
    expect(spreadWeights(0, 8)[0]).toBe(1);
    // A level's width nearly doubles from one to the next.
    expect(spreadLevelWidth(5) / spreadLevelWidth(4)).toBeCloseTo(2, 2);
    const mean = (w: Float64Array) => w.reduce((sum, v, k) => sum + v * k, 0);
    expect(mean(spreadWeights(8, 10))).toBeGreaterThan(mean(spreadWeights(2, 10)) + 1.5);
});

test("the spread light shows the light the knee sends it, and its share", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Sirius-bright in a view a pixel of 5 arcminutes: its peak far past the knee.
    const [size, fov] = [512, 40 * DEG];
    for (const { spread, spreadKnee } of [
        { spread: 1, spreadKnee: Number.POSITIVE_INFINITY },
        { spread: 0.3, spreadKnee: Number.POSITIVE_INFINITY },
        { spread: 1, spreadKnee: 0.25 },
    ]) {
        const drawn = await drawOne(device, size, fov, -1.5, { spread, spreadKnee });
        const { star, inspection } = drawn;
        expect(star.drawn).toBe(true);
        expect(star.light).toBeCloseTo(illuminanceFromMagnitude(-1.5), 9);
        // The core keeps little, the spread light its share of the rest.
        expect(star.core).toBeLessThan(0.05);
        expect(star.spread).toBeCloseTo(spread * (1 - star.core), 2);
        // The grid as spread, before the curve: its finest level summed over its texels, two by two pixels each, all
        // but the finest level's own share, which the compose pass draws around the star.
        const levels = inspection.spread?.levels ?? [];
        const finest = levels[0];
        if (!finest) throw new Error("no spread light");
        let held = 0;
        for (let i = 0; i < finest.width * finest.height; i++)
            held += Y.reduce((sum, c, k) => sum + c * (finest.sum[i * 4 + k] ?? 0), 0) * 4;
        const coarser = 1 - (inspection.spread?.weights[0] ?? 1);
        expect(coarser).toBeGreaterThan(0.001);
        const sent = (star.light * star.spread * drawn.exposure) / drawn.pixelSolidAngle;
        expect(Math.abs(held / (sent * coarser) - 1)).toBeLessThan(0.01);
        // And on the target, a curve undone per pixel: all of it but what falls past the target's edges.
        let shown = 0;
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) shown += spreadLight(drawn, size, x, y, spreadKnee) * drawn.solidAngle(x, y);
        expect(Math.abs(shown / (star.light * star.spread) - 1)).toBeLessThan(0.02);
    }
});

test("a wider spread keeps all of the light and takes it out of the star's disc into a halo", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Sirius-bright in a view a pixel of 5 arcminutes, the camera's spread and an eye's glare of 8 arcminutes.
    const [size, fov] = [512, 40 * DEG];
    const near = (drawn: Awaited<ReturnType<typeof drawOne>>, from: number, to: number) => {
        const [cx, cy] = drawn.star.pixel;
        let sum = 0;
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) {
                const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
                if (r >= from && r < to) sum += spreadLight(drawn, size, x, y) * drawn.solidAngle(x, y);
            }
        return sum / (drawn.star.light * drawn.star.spread);
    };
    const narrow = await drawOne(device, size, fov, -1.5, { spreadWidth: 0.1 });
    const wide = await drawOne(device, size, fov, -1.5, { spreadWidth: 8 });
    for (const drawn of [narrow, wide]) expect(Math.abs(near(drawn, 0, size) - 1)).toBeLessThan(0.02);
    // The camera's spread lies within three pixels of the star, a disc; an eye's glare puts most of it farther out.
    expect(near(narrow, 0, 3)).toBeGreaterThan(0.9);
    expect(near(wide, 0, 3)).toBeLessThan(0.5);
    expect(near(wide, 4, size)).toBeGreaterThan(0.25);
    expect(wide.inspection.spread?.weights[0] ?? 1).toBeLessThan(narrow.inspection.spread?.weights[0] ?? 0);
});

test("a spread width of 0 or less throws", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createStarsPassWith(device, { output: "scene", format: "rgba32float" }, { debug: true });
    expect(() => pass.update({ spreadWidth: 0 })).toThrow(/spread width/);
    pass.destroy();
});

test("the brightest stars keep their spread light at long exposures in narrow views", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Sirius at EV100 -9 and -12 in 1° and 2° on 512 pixels, far past what the grid's half floats hold in display white.
    for (const [fov, displayEV100] of [
        [10, -12],
        [2, -9],
        [2, -12],
        [1, -9],
        [1, -12],
    ] as const) {
        const size = 512;
        const drawn = await drawOne(device, size, fov * DEG, -1.46, {}, displayEV100);
        let shown = 0;
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) shown += spreadLight(drawn, size, x, y) * drawn.solidAngle(x, y);
        expect(
            Math.abs(shown / (drawn.star.light * drawn.star.spread) - 1),
            `${fov}°, EV100 ${displayEV100}`,
        ).toBeLessThan(0.02);
    }
});

test("spread light holds the same light whatever the target's resolution", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const fov = 40 * DEG;
    // The light the spread light shows, its curve undone, summed over the target, of the light the knee sent it: the knee
    // itself takes more where a pixel spans more sky.
    const shown = async (size: number) => {
        const drawn = await drawOne(device, size, fov, -1.5, {});
        let sum = 0;
        for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) sum += spreadLight(drawn, size, x, y) * drawn.solidAngle(x, y);
        return sum / (drawn.star.light * drawn.star.spread);
    };
    const [small, large] = [await shown(128), await shown(512)];
    expect(Math.abs(small - 1)).toBeLessThan(0.02);
    expect(Math.abs(large - 1)).toBeLessThan(0.02);
});

test("without spread light nothing of it is made or run", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const made: string[] = [];
    const counting = new Proxy(device, {
        get(target, property) {
            if (property === "createBuffer" || property === "createTexture")
                return (descriptor: { label?: string }) => {
                    made.push(descriptor.label ?? "");
                    return (target[property] as (d: unknown) => unknown).call(target, descriptor);
                };
            const value = Reflect.get(target, property, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
    const catalog = { count: 1, data: new Float32Array([-1.5, 0, 0, 0, 0, 1, 1, 1]), compact: false };
    const set = { catalog, faint: null, deep: null, depth: null };
    const pass = await createStarsPassWith(counting, { output: "scene", format: "rgba32float" }, { set });
    const target = device.createTexture({
        size: [256, 256],
        format: "rgba32float",
        usage: GPUTextureUsage.STORAGE_BINDING,
    });
    const frame = (spread: number) => {
        pass.update({
            spread,
            displayEV100: -9,
            camera: { inverseViewProjection: eastward(40 * DEG), size: [256, 256], ev100: UNIT_EV100 },
        });
        const passes: string[] = [];
        const encoder = device.createCommandEncoder();
        const watched = new Proxy(encoder, {
            get(t, property) {
                if (property === "beginComputePass")
                    return (descriptor: GPUComputePassDescriptor) => {
                        passes.push(descriptor.label ?? "");
                        return t.beginComputePass(descriptor);
                    };
                const value = Reflect.get(t, property, t);
                return typeof value === "function" ? value.bind(t) : value;
            },
        });
        pass.encode(watched, target);
        device.queue.submit([encoder.finish()]);
        return passes;
    };
    expect(frame(0)).not.toContain("sternenheer:spread");
    expect(made.filter((label) => /spread/i.test(label))).toEqual([]);
    expect(frame(1)).toContain("sternenheer:spread");
    expect(made.filter((label) => /spread/i.test(label)).length).toBeGreaterThan(0);
    await device.queue.onSubmittedWorkDone();
    target.destroy();
    pass.destroy();
});
