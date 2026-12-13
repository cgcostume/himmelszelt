import { expect, test } from "@playwright/test";
import { cloudQuality, createCloudPass, DEFAULT_CLOUD_PARAMS } from "../dist/index.js";
import { coveredAt, HIGH_COVERED, LAYER_COVERED, TOWERS_COVERED, thresholdOf, VOXEL_COVERED } from "../src/coverage.js";
import { coverageBuilt, DEFAULT_CLOUDSCAPE, mapCells, sizedCloudscape } from "../src/params.js";
import { summedAlongTheRay } from "./direct.js";
import { gpuDevice } from "./gpu.js";
import { readHalfs, shown, view } from "./reference.js";

test("the tile is 32 km by default and holds a whole number of the map's cells, whatever its size", () => {
    expect(DEFAULT_CLOUDSCAPE.extentKm).toBe(32);
    expect(mapCells(DEFAULT_CLOUDSCAPE)).toBe(8);
    expect(mapCells({ ...DEFAULT_CLOUDSCAPE, extentKm: 16 })).toBe(4);
    expect(mapCells({ ...DEFAULT_CLOUDSCAPE, extentKm: 40 })).toBe(10);
    expect(mapCells({ ...DEFAULT_CLOUDSCAPE, extentKm: 30 })).toBe(8);
    expect(mapCells(sizedCloudscape({ ...DEFAULT_CLOUDSCAPE, size: 2 }))).toBe(8);
});

test("the volume is read twice from the quality high on", () => {
    expect((["low", "medium", "high", "ultra"] as const).map((level) => cloudQuality(level).voxel.readTwice)).toEqual([
        false,
        false,
        true,
        true,
    ]);
});

test("coverage, a share of the ground, is the threshold its table leaves that share by", () => {
    expect(coverageBuilt(0, false)).toBe(0);
    for (const t of [0.15, 0.3, 0.5, 0.7, 0.85])
        expect(coverageBuilt(coveredAt(VOXEL_COVERED, t), false)).toBeCloseTo(t, 9);
    expect(coverageBuilt(1, false)).toBe(0.95);
    for (const table of [LAYER_COVERED, TOWERS_COVERED, HIGH_COVERED]) {
        expect(thresholdOf(table, 0)).toBe(0);
        expect(thresholdOf(table, 1.01)).toBe(1);
        for (const t of [0.2, 0.5, 0.8]) expect(thresholdOf(table, coveredAt(table, t))).toBeCloseTo(t, 9);
    }
});

test("two readings are each built with less coverage, none at none and all at all", () => {
    expect(coverageBuilt(0, true)).toBe(0);
    expect(coverageBuilt(1, true)).toBeGreaterThan(0.85);
    let last = 0;
    for (let c = 0.05; c < 1; c += 0.05) {
        const each = coverageBuilt(c, true);
        expect(each).toBeLessThan(coverageBuilt(c, false));
        expect(each).toBeGreaterThanOrEqual(last);
        last = each;
    }
});

const [WIDTH, HEIGHT] = [480, 270];
const usage = () => GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;

/** The clouds alone, exposed at EV100 14 and linear, as 8 bit values, by a pass made with `options` of a cloudscape `over` the default. */
async function drawn(device: GPUDevice, options: object, over: object = {}): Promise<Uint8Array> {
    const pass = await createCloudPass(device, {
        ...{ format: "rgba16float", toneMap: false, background: false, lightTolerance: 0 },
        ...options,
    });
    const target = device.createTexture({ size: [WIDTH, HEIGHT], format: "rgba16float", usage: usage() });
    const encoder = device.createCommandEncoder();
    const cloudscape = { ...DEFAULT_CLOUD_PARAMS.cloudscape, ...over };
    pass.update({ ...view(WIDTH, HEIGHT), observerHeightM: 20, corona: false, cloudscape }, encoder);
    pass.encode(encoder, target);
    device.pushErrorScope("validation");
    device.queue.submit([encoder.finish()]);
    const error = await device.popErrorScope();
    expect(error?.message).toBeUndefined();
    const rgb = shown(await readHalfs(device, target), "display", 14);
    pass.destroy();
    target.destroy();
    // Clouds over a good part of the picture, or there is nothing to compare.
    expect(rgb.filter((v) => v > 40).length / rgb.length).toBeGreaterThan(0.2);
    return rgb;
}

/** The mean difference of two pictures' channels, of 255. */
const apart = (a: Uint8Array, b: Uint8Array) =>
    a.reduce((sum, v, i) => sum + Math.abs(v - (b[i] as number)), 0) / a.length;

test("a tile outside 16 to 64 km is refused, and the pass keeps what it had", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createCloudPass(device, { format: "rgba16float", grid: { size: 64, layers: 16 } });
    const tile = (extentKm: number) => ({ cloudscape: { ...DEFAULT_CLOUD_PARAMS.cloudscape, extentKm } });
    for (const extentKm of [15.9, 64.1, 0, Number.NaN])
        expect(() => pass.update(tile(extentKm))).toThrow(/extentKm is 16 to 64 km/);
    for (const extentKm of [16, 40, 64]) expect(() => pass.update(tile(extentKm))).not.toThrow();
    pass.destroy();
});

// The floors are the one reading's own: far clouds' grain against a march that takes every step as inside a cloud
// (0.30 of 255 when written), and the light grid's sums smeared into the edge voxels (0.70). A second reading adds
// nothing to either: its distances are conservative and its light exact, so the differences stay where they were.
test("read once or twice, the march by the distance field draws what a march without it draws", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const off: number[] = [];
    for (const readTwice of [false, true]) {
        const marched = await drawn(device, { readTwice });
        // A distance field that reaches a meter: every step is the march's own, as inside a cloud.
        const brute = await drawn(device, { readTwice, maxSteps: 16384 }, { sdfRangeKm: 1e-3 });
        off.push(apart(marched, brute));
    }
    const [once, twice] = off as [number, number];
    expect(once).toBeLessThan(0.5);
    expect(twice).toBeLessThan(once + 0.1);
});

test("read once or twice, the light grid lights the clouds as the density summed along the ray does", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const off: number[] = [];
    for (const readTwice of [false, true]) {
        const grid = await drawn(device, { readTwice });
        const ray = await drawn(summedAlongTheRay(device), { readTwice });
        // The two differ, or the ray's sum never reached the march.
        expect(apart(grid, ray)).toBeGreaterThan(0.05);
        off.push(apart(grid, ray));
    }
    const [once, twice] = off as [number, number];
    expect(once).toBeLessThan(1);
    expect(twice).toBeLessThan(once + 0.1);
});
