import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import {
    type AirTable,
    airAt,
    airTable,
    createAirTexture,
    DEFAULT_ATMOSPHERE_MODEL,
    liftedDirection,
    seeingUniformData,
} from "@himmelszelt/dunstkreis";
import type { DisplayOptions } from "@himmelszelt/helldunkel";
import { expect, test } from "@playwright/test";
import {
    createStarsPassWith,
    illuminanceFromMagnitude,
    MAGNITUDE_ZERO_ILLUMINANCE,
    type StarsParams,
} from "../dist-internal/internal.js";
import { starsOutput } from "../src/wgsl/output.js";
import { compileWgsl, gpuDevice } from "./gpu.js";

/** A shader by name, this package's or one of the fragments it bundles from the packages that own them. */
function wgslSource(name: string): string {
    if (name === "hz") return readFileSync(new URL("../../../reisszeug/hz.wgsl", import.meta.url), "utf8");
    const helldunkel = "../../helldunkel/src/wgsl";
    const dunstkreis = "../../dunstkreis/src/wgsl";
    const owner =
        {
            air: dunstkreis,
            seeing: dunstkreis,
            glare: helldunkel,
            whitebalance: helldunkel,
            tonemap: helldunkel,
            vision: helldunkel,
        }[name] ?? "../src/wgsl";
    const read = (file: string) => readFileSync(new URL(`${owner}/${file}`, import.meta.url), "utf8");
    // The zero point comes from light.ts, as src/wgsl/internal.ts prepends it.
    if (name === "params")
        return `const SH_MAGNITUDE_ZERO_LUX: f32 = ${MAGNITUDE_ZERO_ILLUMINANCE};\n${read("params.wgsl")}`;
    try {
        return read(`${name}.wgsl`);
    } catch {
        return read(`${name}.comp.wgsl`);
    }
}

// Each pass with exactly the fragments its header names, so none grows a dependency it does not declare.
const SHARED = ["air", "seeing", "params", "hz", "frame", "glare"];
const FINISH = [...SHARED, "whitebalance", "tonemap", "vision", "compose", "stars"];
const PASSES: Record<string, readonly string[]> = {
    bin: [...SHARED, "whitebalance", "vision", "bin", "stars"],
    compose: FINISH,
    spread: ["air", "seeing", "params", "hz", "spread"],
    cells: ["air", "seeing", "params", "hz", "frame", "cells"],
    lines: [...SHARED, "lineparams", "lines", "stars"],
    composelines: [...FINISH, "lineparams", "composelines"],
};

for (const [name, fragments] of Object.entries(PASSES)) {
    test(`the ${name} pass compiles from its declared fragments`, async () => {
        const device = await gpuDevice();
        test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
        if (!device) return;
        const errors = await compileWgsl(device, [starsOutput("rgba8unorm"), ...fragments.map(wgslSource)].join("\n"));
        expect(errors, `${name}:\n${errors.join("\n")}`).toEqual([]);
    });
}

const DEG = Math.PI / 180;

/** The pass from its source, for its uniform packer, its shaders imported as the strings the build inlines them as. */
function starsSource(): Promise<typeof import("../src/stars.js")> {
    registerHooks({
        load(url, context, nextLoad) {
            if (!url.endsWith(".wgsl")) return nextLoad(url, context);
            const source = `export default ${JSON.stringify(readFileSync(new URL(url), "utf8"))};`;
            return { format: "module", shortCircuit: true, source };
        },
    });
    return import("../src/stars.js");
}

/** Every param set, unlike the defaults, so each shows where it is packed. */
const PARAMS = {
    camera: { inverseViewProjection: new Float32Array(16), size: [640, 480] },
    skyRotation: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
    years: 26,
    whiteBalance: [1.1, 0, 0, 0, 1, 0, 0.2, 0, 0.9],
    displayEV100: null,
    horizonZ: -0.01,
    observerHeightM: null,
    // The texture is bound by the pass, not packed.
    air: { texture: {} as GPUTexture, table: { horizon: -0.5 } as AirTable },
    psfPixels: 0.8,
    knee: 1,
    spread: 1,
    spreadKnee: 0.25,
    spreadWidth: 0.1,
    seeing: { speed: 7700 },
    scintillation: 0.5,
    timeS: 0,
    glare: 1,
    viewerFov: 30,
    pixelRatio: 2,
    drawStars: true,
    drawMilkyWay: true,
    starCompensation: 1,
    milkyWayCompensation: -2,
    magnitudeLimit: 6.5,
    constellations: {
        names: ["Ori", "UMa"],
        opacity: 0.3,
        color: [0.45, 0.6, 0.85],
        widthPixels: 1.25,
        gapPixels: 3.5,
    },
    points: [],
} satisfies StarsParams;

test("the params pack to the uniform's size with the flags, the tiles' index bits and the seeing where the shader reads them", async () => {
    const { LINE_PARAMS_SIZE, lineParamsData, PARAMS_SIZE, paramsData } = await starsSource();
    const seeing = seeingUniformData({ speed: 7700 });
    const params = PARAMS;
    const frame = {
        width: 640,
        height: 480,
        tileSize: 16,
        capacity: 64,
        threshold: 1 / 2048,
        catalogCount: 9110,
        stars: true,
        faintCount: 7,
        milkyWay: 1.7e-3,
        milkyWayStops: 12,
        deepStars: false,
        background: false,
        indexBits: 14,
        magnitudeLimit: 6.5,
        limitAtUnit: 1e30,
        magnitudeFade: 0,
    };
    const data = paramsData(params, frame);
    expect(data.byteLength).toBe(PARAMS_SIZE);
    const u = new Uint32Array(data);
    const f = new Float32Array(data);
    // The air, the Milky Way, the stars and the twinkling; with a background, its flag.
    expect(u[24]).toBe(1 + 2 + 4 + 16);
    expect(new Uint32Array(paramsData(params, { ...frame, background: true }))[24]).toBe(1 + 2 + 4 + 16 + 32);
    expect(u[16]).toBe(14);
    expect(u[26]).toBe(40);
    // The camera's own exposure: none named for the display.
    expect(f[34]).toBe(0);
    expect(new Float32Array(paramsData({ ...params, displayEV100: -6 }, frame))[34]).toBeCloseTo(
        1 / (1.2 * 2 ** -6),
        4,
    );
    // 640 by 480 and a margin of 64 either side at half size: 384 by 304, room for eight levels, of which spread light 0.1
    // arcminutes of a 30° field wide, a thirty-eighth of a pixel, needs two.
    expect(u[37]).toBe(2);
    // The artistic offsets in stops: twice the stars, a quarter of the Milky Way.
    expect([f[19], f[20]]).toEqual([2, 0.25]);
    expect([f[21], f[22], f[23]]).toEqual([6.5, Math.fround(1e30), 0]);
    expect([u[30], u[31], u[38]]).toEqual([7, 0, 9110]);
    // The spread's curve, a display's look; none, linear, as 0.
    expect(f[39]).toBe(0.25);
    expect(new Float32Array(paramsData({ ...params, spreadKnee: Number.POSITIVE_INFINITY }, frame))[39]).toBe(0);
    // A wider spread leaves the finest level, which draws it as a disc around the star, less of its light.
    const finest = (spreadWidth: number) => new Float32Array(paramsData({ ...params, spreadWidth }, frame))[60] ?? 0;
    expect(finest(8)).toBeLessThan(0.5 * finest(0.1));
    // The spread's shares, finest level first, all of its light.
    const shares = Array.from(f.subarray(60, 68));
    expect(shares.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 5);
    expect(f[65]).toBe(0);
    // The seeing as dunstkreis packs it, its variance by the square of the strength, the speed in orbit.
    expect(f[40]).toBeCloseTo(seeing[0] ?? 0, 9);
    expect(f[41]).toBeCloseTo((seeing[1] ?? 0) * 0.25, 9);
    expect(f[45]).toBe(7700);
    // The white balance in three padded columns.
    expect([f[48], f[52], f[56], f[58], f[51]]).toEqual([Math.fround(1.1), 0, Math.fround(0.2), Math.fround(0.9), 0]);
    // The lines in a uniform of their own, width and gap in device pixels: Orion and the Great Bear, the 60th and the
    // 83rd of the 88, a bit each.
    const lines = lineParamsData(params);
    expect(lines.byteLength).toBe(LINE_PARAMS_SIZE);
    expect(Array.from(new Float32Array(lines, 0, 6))).toEqual([0.45, 0.6, 0.85, 0.3, 2.5, 7].map(Math.fround));
    expect(Array.from(new Uint32Array(lines, 32, 4))).toEqual([0, 1 << (59 - 32), 1 << (82 - 64), 0]);
    // No twinkling without the air, nor without a seeing; neither stars nor Milky Way switched off.
    expect(new Uint32Array(paramsData({ ...params, air: null }, frame))[24]).toBe(2 + 4);
    expect(new Uint32Array(paramsData({ ...params, seeing: null }, frame))[24]).toBe(1 + 2 + 4);
    expect(new Uint32Array(paramsData({ ...params, drawStars: false, drawMilkyWay: false }, frame))[24]).toBe(1 + 16);
});

test("the horizon is `horizonZ` where set, else nachtgestirn's for `observerHeightM` to the bit, else -1", async () => {
    const { horizonZFromHeight, paramsData } = await starsSource();
    const { horizonZ } = await import("../../nachtgestirn/src/orientation.js");
    for (const heightM of [0, 0.5, 1, 1.7, 2, 10, 100, 8848, 11_000, 408_000, 3.6e7]) {
        expect(horizonZFromHeight(heightM)).toBe(horizonZ(heightM));
        expect(horizonZFromHeight(heightM, 1737.4)).toBe(horizonZ(heightM, 1737.4));
    }
    const frame = { width: 64, height: 64, tileSize: 16, capacity: 64, threshold: 1 / 2048, catalogCount: 0 };
    const rest = { stars: false, faintCount: 0, milkyWay: null, milkyWayStops: 0, deepStars: false, background: false };
    const more = { indexBits: 14, magnitudeLimit: 6.5, limitAtUnit: 1e30, magnitudeFade: 0 };
    const at = (params: object, i: number) =>
        new Float32Array(
            paramsData({ ...PARAMS, horizonZ: null, spreadKnee: 0.25, ...params }, { ...frame, ...rest, ...more }),
        )[i];
    expect(at({}, 14)).toBe(-1);
    expect(at({ observerHeightM: 2 }, 14)).toBe(Math.fround(horizonZ(2)));
    expect(at({ horizonZ: -0.01, observerHeightM: 2 }, 14)).toBe(Math.fround(-0.01));
    expect(at({ horizonZ: null, observerHeightM: null }, 14)).toBe(-1);
    // No spread knee, linear, as Infinity: 0 in the uniform.
    expect(at({ spreadKnee: null }, 39)).toBe(0);
});

/** Draws `stars` (magnitude, right ascension, declination, all white) into a float target and reads it back. */
async function drawStars(
    device: GPUDevice,
    stars: readonly (readonly [number, number, number])[],
    size: number,
    options: {
        capacity?: number;
        tileSize?: number;
        threshold?: number;
        display?: DisplayOptions;
        blueNoise?: GPUTexture;
    },
    params: Partial<StarsParams> & { view: Float32Array; ev100?: number },
): Promise<Float32Array> {
    const data = new Float32Array(stars.length * 8);
    for (const [i, [magnitude, ra, de]] of stars.entries()) data.set([magnitude, ra, de, 0, 0, 1, 1, 1], i * 8);
    const pass = await createStarsPassWith(
        device,
        { output: options.display ? "display" : "scene", ...options },
        {
            format: "rgba32float",
            set: { catalog: { count: stars.length, data, compact: false }, faint: null, deep: null, depth: null },
        },
    );
    // Written in cd/m², an exposure of 1, unless the frame names one; no spread light.
    const { view, ev100 = -Math.log2(1.2), ...rest } = params;
    pass.update({ spread: 0, ...rest, camera: { inverseViewProjection: view, size: [size, size], ev100 } });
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

/** A camera looking along `forward` in ENU, a field of view of `fov` radians high and wide. */
function camera(forward: readonly number[], fov: number): Float32Array {
    const [x = 0, y = 0, z = 0] = forward;
    const horizontal = Math.hypot(x, y);
    const right = [y / horizontal, -x / horizontal, 0];
    const up = [-z * (x / horizontal), -z * (y / horizontal), horizontal];
    const t = Math.tan(fov / 2);
    return new Float32Array([...right.map((c) => c * t), 0, ...up.map((c) => c * t), 0, 0, 0, 0, 1, x, y, z, 0]);
}

test("a star low over the horizon lands where dunstkreis' table lifts it, dimmed by its transmittance and squeeze", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const table = airTable(DEFAULT_ATMOSPHERE_MODEL, 0);
    const texture = createAirTexture(device, table);
    // A star of magnitude 0 truly 1° up in the east: the identity rotation puts the equinox there on the horizon.
    const truth = [Math.cos(1 * DEG), 0, Math.sin(1 * DEG)] as const;
    const shown = liftedDirection(table, truth);
    const air = airAt(table, Math.asin(shown[2]) / DEG);
    if (!air) throw new Error("the star should show");
    const [size, fov] = [64, 1 * DEG];
    const pixels = await drawStars(
        device,
        [[0, 0, 1]],
        size,
        { threshold: 1e-9 },
        {
            view: camera(shown, fov),
            air: { texture, table },
            // Every core whole, none of its light given to spread light.
            knee: 1e30,
        },
    );
    let [sum, x, y] = [[0, 0, 0], 0, 0];
    for (let p = 0; p < size * size; p++) {
        const light = [0, 1, 2].map((c) => pixels[p * 4 + c] ?? 0);
        sum = sum.map((s, c) => s + (light[c] ?? 0));
        x += (light[1] ?? 0) * ((p % size) + 0.5);
        y += (light[1] ?? 0) * (Math.floor(p / size) + 0.5);
    }
    // In the middle of the view, within a fifth of a pixel, three arcseconds.
    expect(Math.abs(x / (sum[1] ?? 1) - size / 2)).toBeLessThan(0.2);
    expect(Math.abs(y / (sum[1] ?? 1) - size / 2)).toBeLessThan(0.2);
    const solidAngle = ((2 * Math.tan(fov / 2)) / size) ** 2;
    for (let c = 0; c < 3; c++) {
        const expected = illuminanceFromMagnitude(0) * (air.transmittance[c] ?? 0) * air.dilution;
        // Blue, the linear sRGB of what the air leaves of sunlight's spectrum this low, is none.
        expect(Math.abs((sum[c] ?? 0) * solidAngle - expected)).toBeLessThanOrEqual(expected * 0.02 + 1e-15);
    }
    // A tenth less light than the transmittance alone lets through, from the squeeze 1° up.
    expect(air.dilution).toBeLessThan(0.95);
    texture.destroy();
});

test("a full tile keeps its brightest stars, whichever order they come in", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Forty stars of distinct magnitudes within 3 pixels of the pixel (40, 40) of 64 over a degree looking east, the
    // target one tile.
    const [size, fov] = [64, 1 * DEG];
    const scale = 1 / size;
    const stars = Array.from({ length: 40 }, (_, i) => {
        const [dx, dy] = [8 + 3 * Math.cos(i * 2.4) * Math.sqrt(i / 40), 8 + 3 * Math.sin(i * 2.4) * Math.sqrt(i / 40)];
        return [1 + ((i * 7) % 40) * 0.1, (360 - dx * scale) % 360, -dy * scale] as const;
    });
    const brightest = [...stars].sort((a, b) => a[0] - b[0]).slice(0, 8);
    const view = { view: camera([1, 0, 0], fov) };
    const draw = (list: typeof stars, capacity: number) =>
        drawStars(device, list, size, { capacity, tileSize: 64, threshold: 1e-6 }, view);
    const full = await draw(stars, 8);
    const reversed = await draw([...stars].reverse(), 8);
    const alone = await draw(brightest, 64);
    const all = await draw(stars, 64);
    const differs = (a: Float32Array, b: Float32Array) =>
        a.reduce(
            (most, value, i) => Math.max(most, Math.abs(value - (b[i] ?? 0)) / Math.max(Math.abs(value), 1e-12)),
            0,
        );
    expect(differs(full, reversed)).toBeLessThan(1e-6);
    expect(differs(full, alone)).toBeLessThan(1e-6);
    expect(differs(full, all)).toBeGreaterThan(1e-3);
});

test("without dither the noise is never read; with it, no channel moves by a step or more", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const white = device.createTexture({
        size: [64, 64],
        format: "r8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture({ texture: white }, new Uint8Array(64 * 64).fill(255), { bytesPerRow: 64 }, [64, 64]);
    const size = 64;
    // A star of magnitude 2 in the middle, its glow falling off over the frame.
    const draw = (dither: boolean, blueNoise?: GPUTexture) =>
        drawStars(
            device,
            [[2, 0, 0]],
            size,
            { display: { toneMap: "neutral", dither }, threshold: 1e-9, ...(blueNoise ? { blueNoise } : {}) },
            { view: camera([1, 0, 0], 1 * DEG), ev100: -6 },
        );
    const plain = await draw(false);
    expect(new Uint32Array((await draw(false, white)).buffer)).toEqual(new Uint32Array(plain.buffer));
    const dithered = await draw(true);
    let moved = 0;
    for (let i = 0; i < plain.length; ++i) {
        const step = Math.abs((dithered[i] ?? 0) - (plain[i] ?? 0)) * 255;
        expect(step).toBeLessThan(1);
        if (step > 0.25) ++moved;
    }
    expect(moved).toBeGreaterThan(0);
    white.destroy();
});
