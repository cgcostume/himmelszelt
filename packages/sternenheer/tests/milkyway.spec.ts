import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import {
    createMilkyWay,
    createStarsPass,
    createStarsPassWith,
    loadMilkyWay,
    MILKY_WAY_CELLS,
    MILKY_WAY_LUMINANCE,
    MILKY_WAY_MAPS,
    MILKY_WAY_STOPS,
    type MilkyWay,
    type MilkyWayImage,
    S10_LUMINANCE,
    type StarDepth,
} from "../dist-internal/internal.js";
import { gpuDevice } from "./gpu.js";

const DEG = Math.PI / 180;

/** A camera looking along `forward` in ENU, a field of view of `fov` radians high and wide. */
function camera(forward: readonly number[], fov: number): Float32Array {
    const [x = 0, y = 0, z = 0] = forward;
    const horizontal = Math.hypot(x, y);
    const right = [y / horizontal, -x / horizontal, 0];
    const up = [-z * (x / horizontal), -z * (y / horizontal), horizontal];
    const t = Math.tan(fov / 2);
    return new Float32Array([...right.map((c) => c * t), 0, ...up.map((c) => c * t), 0, 0, 0, 0, 1, x, y, z, 0]);
}

/** The frame's camera for a matrix, in cd/m²: an exposure of 1. */
const view = (inverseViewProjection: Float32Array, size: number) => ({
    inverseViewProjection,
    size: [size, size] as const,
    ev100: -Math.log2(1.2),
});

/** The direction of a right ascension and declination in degrees, under the default rotation: J2000 is ENU. */
const towards = (ra: number, de: number) => [
    Math.cos(de * DEG) * Math.cos(ra * DEG),
    Math.cos(de * DEG) * Math.sin(ra * DEG),
    Math.sin(de * DEG),
];

/** The Milky Way alone, in cd/m², along `forward` over a square `size` pixels across, read back. */
async function drawMilkyWay(
    device: GPUDevice,
    milkyWay: MilkyWay,
    forward: readonly number[],
    fov: number,
    size: number,
) {
    // One star, too faint to show.
    const catalog = { count: 1, data: new Float32Array([30, 0, -89, 0, 0, 1, 1, 1]), compact: false };
    const set = { catalog, faint: null, deep: null, depth: null };
    const pass = await createStarsPassWith(device, { output: "scene", format: "rgba32float", milkyWay }, { set });
    pass.update({ spread: 0, camera: view(camera(forward, fov), size) });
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
    read.destroy();
    target.destroy();
    pass.destroy();
    return pixels;
}

const green = (pixels: Float32Array, size: number, x: number, y: number) => pixels[(y * size + x) * 4 + 1] ?? 0;
const meanGreen = (pixels: Float32Array) =>
    pixels.filter((_, i) => i % 4 === 1).reduce((a, b) => a + b, 0) / (pixels.length / 4);

/** A map's RGBA bytes, black but where `paint` says otherwise. */
function blankMap(width: number, height: number, paint: (x: number, y: number) => number): MilkyWayImage {
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const v = paint(x, y);
            if (v > 0) data.fill(v, (y * width + x) * 4, (y * width + x) * 4 + 3);
            data[(y * width + x) * 4 + 3] = 255;
        }
    return { width, height, data };
}

test("a view of a wide sky reads the mean of the light from the mipmaps, not the mean of the logarithms", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Columns of value 1 and of black in turn: half the light where many fall into a pixel.
    const map = createMilkyWay(
        device,
        blankMap(2048, 1024, (x) => (x % 2 === 0 ? 255 : 0)),
    );
    const size = 16;
    const wide = await drawMilkyWay(device, map, towards(0, 0), 90 * DEG, size);
    expect(green(wide, size, 8, 8) / MILKY_WAY_LUMINANCE).toBeCloseTo(0.5, 1);
    // Half a texel to a pixel resolves the columns again, read between the texels in logarithms.
    const near = await drawMilkyWay(device, map, towards(0, 0), (360 / 2048) * 8 * DEG, size);
    const lit = Array.from({ length: size }, (_, x) => green(near, size, x, 8) / MILKY_WAY_LUMINANCE);
    expect(Math.max(...lit) / Math.min(...lit)).toBeGreaterThan(30);
    map.destroy();
});

/** A built map's file decoded by sharp into RGBA bytes, null where it is not built. */
async function decode(file: URL): Promise<MilkyWayImage | null> {
    const path = fileURLToPath(file);
    if (!existsSync(path)) return null;
    const { data, info } = await sharp(path, { limitInputPixels: false })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
}

test("the 8K map, where built, shows the sky the 4K map does, on both sides of its middle", async () => {
    test.setTimeout(120_000);
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const image = await decode(MILKY_WAY_MAPS["8k"]);
    test.skip(image === null, "not built: pnpm data:milkyway --size 8k");
    const reference = await decode(MILKY_WAY_MAPS["4k"]);
    if (!image || !reference) return;
    const [large, map] = [createMilkyWay(device, reference), createMilkyWay(device, image)];
    expect([map.stops, map.texture.width, map.texture.mipLevelCount]).toEqual([MILKY_WAY_STOPS, 8192, 14]);
    // Around Deneb in the right half, around Canopus' Milky Way in the left, both 4° across at 64 pixels: a pixel
    // spans 3.75 arcminutes, the 4K map's level 0, so both maps blur the same stars away.
    for (const [ra, de] of [
        [310, 42],
        [120, -45],
    ] as const) {
        const view = [towards(ra, de), 4 * DEG, 64] as const;
        const [a, b] = [await drawMilkyWay(device, large, ...view), await drawMilkyWay(device, map, ...view)];
        expect(meanGreen(b) / meanGreen(a)).toBeGreaterThan(0.9);
        expect(meanGreen(b) / meanGreen(a)).toBeLessThan(1.1);
    }
    large.destroy();
    map.destroy();
});

// The swap rule: in each cell of the sky the map gives up the light of the stars drawn there and carries that of the
// stars the calibration counted there and the frame leaves out.
const CELLS = 32;
const CELL_SOLID_ANGLE = (4 * Math.PI) / (CELLS * CELLS);

/** A place (i, j) in cells of pbrt's octahedral equal-area square, the middle of a cell at a half, as right ascension
 *  and declination in degrees. */
function cellMiddle(i: number, j: number, at = 0.5): [number, number] {
    const [u, v] = [((i + at) / CELLS) * 2 - 1, ((j + at) / CELLS) * 2 - 1];
    const signed = 1 - (Math.abs(u) + Math.abs(v));
    const r = 1 - Math.abs(signed);
    const phi = (r === 0 ? 1 : (Math.abs(v) - Math.abs(u)) / r + 1) * (Math.PI / 4);
    const z = Math.sign(signed) * (1 - r * r);
    const s = r * Math.sqrt(2 - r * r);
    const [x, y] = [Math.sign(u) * Math.abs(Math.cos(phi)) * s, Math.sign(v) * Math.abs(Math.sin(phi)) * s];
    return [(((Math.atan2(y, x) / DEG) % 360) + 360) % 360, Math.asin(z) / DEG];
}

/** A file of cells as `scripts/cells.mjs` writes it, every cell's map `map` and stars `stars`, in cd/m². */
function cellsFile(map: number, stars: number): ArrayBuffer {
    const bytes = new ArrayBuffer(20 + CELLS * CELLS * 8);
    new Uint32Array(bytes, 0, 3).set([0x574d4853, 2, CELLS]);
    new Float32Array(bytes, 12, 2).set([6.5, 11.5]);
    new Float32Array(bytes, 20, CELLS * CELLS).fill(map);
    new Float32Array(bytes, 20 + CELLS * CELLS * 4, CELLS * CELLS).fill(stars);
    return bytes;
}

test("the cells: the map 37.5 S10 over the sky at the scripts' unit, the stars from V 6.5 to 11.5 39.4", async () => {
    const { readFileSync } = await import("node:fs");
    const scripts: string = "../scripts/common.mjs";
    expect(((await import(scripts)) as { MILKY_WAY_LUMINANCE: number }).MILKY_WAY_LUMINANCE).toBe(MILKY_WAY_LUMINANCE);
    const bytes = new Uint8Array(readFileSync(MILKY_WAY_CELLS)).buffer;
    expect(bytes.byteLength).toBe(20 + CELLS * CELLS * 8);
    expect([...new Uint32Array(bytes, 0, 3), ...new Float32Array(bytes, 12, 2)]).toEqual([
        0x574d4853,
        2,
        CELLS,
        6.5,
        11.5,
    ]);
    const map = new Float32Array(bytes, 20, CELLS * CELLS);
    const stars = new Float32Array(bytes, 20 + CELLS * CELLS * 4, CELLS * CELLS);
    // No cell without light of its own: the swap divides by the map's.
    expect(map.every((m) => m > 0) && stars.every((s) => s > 0)).toBe(true);
    const s10 = (cells: Float32Array) => cells.reduce((a, b) => a + b, 0) / cells.length / S10_LUMINANCE;
    expect(s10(map)).toBeCloseTo(37.5, 1);
    expect(s10(stars)).toBeCloseTo(39.4, 1);
    // A file of the first version, or one counting the stars to another magnitude, is refused.
    const device = await gpuDevice();
    if (!device) return;
    const old = bytes.slice(0);
    new Uint32Array(old, 4, 1)[0] = 1;
    const other = bytes.slice(0);
    new Float32Array(other, 16, 1)[0] = 11;
    for (const cells of [old, other])
        expect(() =>
            createMilkyWay(
                device,
                blankMap(8, 4, () => 255),
                { cells },
            ),
        ).toThrow(/Milky Way's cells/);
});

test("the depth table: the light of the stars fainter than V 6.5 a frame draws to 13.875, faded, summed over the sky", async () => {
    const { starsFromList, starSet, illuminanceFromMagnitude } = await import("../dist-internal/internal.js");
    const magnitudes = [5, 6.6, 7, 7.2, 7.9, 8.1];
    const list = magnitudes.map((magnitude, k) => ({
        magnitude,
        rightAscension: 40 * k,
        declination: 10 * k - 20,
        properMotionRightAscension: 0,
        properMotionDeclination: 0,
        color: [1, 1, 1] as [number, number, number],
    }));
    const depth = starSet(starsFromList(list)).depth as StarDepth;
    const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
    for (let level = 0; level < 60; level++) {
        const limit = 6.5 + level * 0.125;
        let sky = 0;
        for (let cell = 0; cell < CELLS * CELLS; cell++)
            sky += (depth.cells[cell * 60 + level] ?? 0) * CELL_SOLID_ANGLE;
        const exact = magnitudes
            .filter((m) => m > 6.5)
            .reduce((s, m) => s + illuminanceFromMagnitude(m) * smooth((limit - m) / 0.5), 0);
        expect(Math.abs(sky - exact)).toBeLessThan(exact * 1e-5 + 1e-15);
    }
});

test("the swap rule on the GPU: the map gives up the drawn stars' light, never below 0, smoothly as the limit moves", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { starsFromList, illuminanceFromMagnitude } = await import("../dist-internal/internal.js");
    // Fifty stars of V 6.8 in the middle of one cell, one of V 8 far away so the stars are complete to 8.
    const [ra, de] = cellMiddle(10, 17);
    const star = (magnitude: number, rightAscension: number, declination: number) => ({
        magnitude,
        rightAscension,
        declination,
        properMotionRightAscension: 0,
        properMotionDeclination: 0,
        color: [1, 1, 1] as [number, number, number],
    });
    const list = [...Array.from({ length: 50 }, () => star(6.8, ra, de)), star(8, (ra + 180) % 360, -de)];
    const stars = starsFromList(list);
    const [map, reference] = [MILKY_WAY_LUMINANCE, 2e-4];
    const drawn = (50 * illuminanceFromMagnitude(6.8)) / CELL_SOLID_ANGLE;
    const milkyWay = createMilkyWay(
        device,
        blankMap(256, 128, () => 255),
        { cells: cellsFile(map, reference) },
    );
    const pass = await createStarsPass(device, { output: "scene", format: "rgba32float", stars, milkyWay });
    const size = 16;
    const target = device.createTexture({
        size: [size, size],
        format: "rgba32float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const read = device.createBuffer({
        size: size * size * 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const gpu = device;
    async function factor(limit: number) {
        pass.update({
            displayEV100: -12,
            drawStars: false,
            spread: 0,
            magnitudeLimit: limit,
            camera: view(camera(towards(ra, de), 0.1 * DEG), size),
        });
        const encoder = gpu.createCommandEncoder();
        pass.encode(encoder, target);
        encoder.copyTextureToBuffer({ texture: target }, { buffer: read, bytesPerRow: size * 16 }, [size, size]);
        gpu.queue.submit([encoder.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const value = new Float32Array(read.getMappedRange().slice(0))[(8 * size + 8) * 4 + 1] ?? 0;
        read.unmap();
        return value / map;
    }
    // Before the stars show the map carries the calibration's stars; with them all drawn it gives up their light.
    expect(await factor(6.5)).toBeCloseTo(1 + reference / map, 2);
    expect(await factor(7.3)).toBeCloseTo(1 + (reference - drawn) / map, 2);
    expect(await factor(7.05)).toBeCloseTo(1 + (reference - drawn / 2) / map, 2);
    // Map and drawn stars together keep the cell's total at every limit between: continuous, never a jump.
    let last = await factor(6.5);
    for (let limit = 6.55; limit <= 7.5; limit += 0.05) {
        const now = await factor(limit);
        expect(now).toBeLessThanOrEqual(last + 1e-3);
        expect(last - now).toBeLessThan((0.3 * drawn) / map);
        last = now;
    }
    // More drawn than the cell held: the map goes to nothing, not below.
    const dark = createMilkyWay(
        device,
        blankMap(256, 128, () => 255),
        { cells: cellsFile(map / 100, 0) },
    );
    const darkPass = await createStarsPass(device, { output: "scene", format: "rgba32float", stars, milkyWay: dark });
    darkPass.update({
        displayEV100: -12,
        drawStars: false,
        spread: 0,
        magnitudeLimit: 7.5,
        camera: view(camera(towards(ra, de), 0.1 * DEG), size),
    });
    const encoder = device.createCommandEncoder();
    darkPass.encode(encoder, target);
    encoder.copyTextureToBuffer({ texture: target }, { buffer: read, bytesPerRow: size * 16 }, [size, size]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const pixels = new Float32Array(read.getMappedRange().slice(0));
    read.unmap();
    expect(drawn).toBeGreaterThan(map / 100);
    expect(Math.min(...pixels.filter((_, i) => i % 4 < 3))).toBe(0);
    for (const p of [pass, darkPass]) p.destroy();
    for (const m of [milkyWay, dark]) m.destroy();
    target.destroy();
    read.destroy();
});

test("loadMilkyWay names a missing file as loadStars does, and fetches no cells for a map of one's own", async () => {
    const realFetch = globalThis.fetch;
    const asked: string[] = [];
    globalThis.fetch = (async (url: string | URL) => {
        asked.push(String(url));
        return new Response(null, { status: 404 });
    }) as typeof fetch;
    try {
        const device = {} as GPUDevice;
        await expect(loadMilkyWay(device)).rejects.toThrow(
            `sternenheer: 404 fetching ${MILKY_WAY_MAPS["2k"]}; the Milky Way's map`,
        );
        expect(asked).toEqual([String(MILKY_WAY_MAPS["2k"]), String(MILKY_WAY_CELLS)]);
        asked.length = 0;
        await expect(loadMilkyWay(device, { from: "https://example.invalid/map.webp" })).rejects.toThrow(/404/);
        expect(asked).toEqual(["https://example.invalid/map.webp"]);
    } finally {
        globalThis.fetch = realFetch;
    }
});
