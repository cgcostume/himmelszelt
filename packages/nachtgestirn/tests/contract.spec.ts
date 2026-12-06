// The Moon pass against the frame's contract and the family's lifecycle: what it writes, how it composes, what it
// leaves alone, and what it refuses.
import { airAt, airTable, createAirTexture, DEFAULT_ATMOSPHERE_MODEL } from "@himmelszelt/dunstkreis";
import { expect, test } from "@playwright/test";
import {
    cameraData,
    createMoonPass,
    type MoonEncodeOptions,
    type MoonPass,
    nachtgestirnRequirements,
    refractionTable,
} from "../dist/index.js";
import { discBox } from "../dist-internal/internal.js";
import { gpuDevice } from "./gpu.js";
import { mapsOf } from "./reference.js";

const SIZE = 64;
const DEG = Math.PI / 180;
/** A camera looking along `forward` with the zenith up, `fov` degrees across the target. */
function cameraAt(forward: readonly [number, number, number], fov: number, ev100 = -Math.log2(1.2), size = SIZE) {
    const horizontal = Math.hypot(forward[0], forward[1]);
    const right = [forward[1] / horizontal, -forward[0] / horizontal, 0] as const;
    const up = [-forward[2] * right[1], forward[2] * right[0], horizontal];
    const half = Math.tan((fov / 2) * DEG);
    const inverseViewProjection = [...right.map((c) => c * half), 0, ...up.map((c) => c * half), 0, 0, 0, 0, 1];
    return { inverseViewProjection: [...inverseViewProjection, ...forward, 0], size: [size, size], ev100 } as const;
}
const NORTH = [0, 1, 0] as const;
// A new Moon without earthshine, half the frame wide: a dark disc.
const DARK = {
    direction: NORTH,
    angularDiameter: 0.5,
    sunDirectionFromMoon: NORTH,
    sunIlluminance: [0, 0, 0],
    earthshine: [0, 0, 0],
} as const;
// A full Moon of 128,000 lux from behind the viewer, without earthshine.
const FULL = {
    direction: NORTH,
    angularDiameter: 0.5,
    sunDirectionFromMoon: [0, -1, 0],
    earthshine: [0, 0, 0],
} as const;

function textureOf(device: GPUDevice, usage: number, format: GPUTextureFormat = "rgba32float", size = SIZE) {
    return device.createTexture({ size: [size, size], format, usage });
}
function filled(device: GPUDevice, value: readonly [number, number, number, number]) {
    const texture = textureOf(device, GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST);
    const data = new Float32Array(SIZE * SIZE * 4);
    for (let i = 0; i < SIZE * SIZE; i++) data.set(value, i * 4);
    device.queue.writeTexture({ texture }, data, { bytesPerRow: SIZE * 16 }, [SIZE, SIZE]);
    return texture;
}
// STORAGE_BINDING | TEXTURE_BINDING | COPY_SRC | COPY_DST, as numbers: the constants come with the device.
const TARGET = 0x08 | 0x04 | 0x01 | 0x02;

/** Float targets' pixels after the commands recorded so far, submitted. */
async function pixelsOf(device: GPUDevice, encoder: GPUCommandEncoder, targets: GPUTexture[], size = SIZE) {
    const bytes = size * size * 16;
    const read = device.createBuffer({
        size: bytes * targets.length,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    for (const [i, texture] of targets.entries())
        encoder.copyTextureToBuffer({ texture }, { buffer: read, offset: i * bytes, bytesPerRow: size * 16 }, [
            size,
            size,
        ]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const all = new Float32Array(read.getMappedRange().slice(0));
    read.destroy();
    return targets.map((_, i) => all.subarray(i * size * size * 4, (i + 1) * size * size * 4));
}
async function drawn(device: GPUDevice, pass: MoonPass, options: MoonEncodeOptions = {}, target?: GPUTexture) {
    const into = target ?? textureOf(device, TARGET);
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, into, options);
    const [pixels] = await pixelsOf(device, encoder, [into]);
    if (!target) into.destroy();
    return pixels as Float32Array;
}
const at = (pixels: Float32Array, x: number, y: number, c = 0) => pixels[(y * SIZE + x) * 4 + c] ?? 0;
const luminance = (pixels: Float32Array, x: number, y: number) =>
    0.2126 * at(pixels, x, y, 0) + 0.7152 * at(pixels, x, y, 1) + 0.0722 * at(pixels, x, y, 2);

test("options and params that cannot take effect throw, naming what was given and what is allowed", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    await expect(createMoonPass(device, { output: "linear" as "scene" })).rejects.toThrow(
        /nachtgestirn: output "linear"/,
    );
    await expect(createMoonPass(device, { format: "rgba32float" })).rejects.toThrow(/for display output; rgba8unorm/);
    await expect(createMoonPass(device, { output: "scene", format: "rgba8unorm" })).rejects.toThrow(/for scene output/);
    await expect(createMoonPass(device, { output: "scene", display: {} })).rejects.toThrow(/`display` group in scene/);
    await expect(createMoonPass(device, { display: { headroom: 2 } })).rejects.toThrow(/headroom of 2/);
    await expect(createMoonPass(device, { quality: "best" as "high" })).rejects.toThrow(/quality "best"/);
    await expect(createMoonPass(device, { samples: 0 })).rejects.toThrow(/0 rays per pixel/);
    const pass = await createMoonPass(device, { output: "scene" });
    expect(() => pass.update({ whiteBalance: [1, 0, 0, 0, 1, 0, 0, 0, 1] })).toThrow(/`whiteBalance` in scene output/);
    expect(() => pass.update({ earthshine: "on" as "auto" })).toThrow(/earthshine "on"/);
    expect(() => pass.update({ orientation: new Float32Array(4) })).toThrow(/orientation of 4 numbers/);
    const eclipse = { axis: NORTH, moonCenterKm: [0, 384_400, 0], umbraKm: 9000, penumbraKm: 8200 } as const;
    expect(() => pass.update({ eclipse })).toThrow(/umbra of 9000 km/);
    const table = airTable(DEFAULT_ATMOSPHERE_MODEL, 1);
    const air = { texture: createAirTexture(device, table), table };
    expect(() => pass.update({ air, refraction: refractionTable(NORTH, 0.5, () => 0) })).toThrow(
        /`air` and `refraction`/,
    );
    const roughnessMap = textureOf(device, GPUTextureUsage.TEXTURE_BINDING, "rgba8unorm");
    expect(() => pass.update({ roughnessMap })).toThrow(/roughness map in a pass without the relief/);
    // A target of another format or size, and a layer of another size.
    pass.update({ camera: cameraAt(NORTH, 1) });
    const encoder = device.createCommandEncoder();
    const wrong = textureOf(device, TARGET, "rgba32float");
    expect(() => pass.encode(encoder, wrong)).toThrow(/target of format "rgba32float"/);
    const small = textureOf(device, TARGET, "rgba16float", 32);
    expect(() => pass.encode(encoder, small)).toThrow(/target of 32 by 32; the camera's size, 64 by 64/);
    const target = textureOf(device, TARGET, "rgba16float");
    const layer = textureOf(device, GPUTextureUsage.TEXTURE_BINDING, "rgba16float", 32);
    expect(() => pass.encode(encoder, target, { background: layer })).toThrow(/background of 32 by 32/);
    for (const resource of [air.texture, roughnessMap, wrong, small, target, layer]) resource.destroy();
    pass.destroy();
});

test("destroy is idempotent and every later call throws", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createMoonPass(device, { output: "scene" });
    const target = textureOf(device, TARGET, "rgba16float");
    pass.destroy();
    pass.destroy();
    expect(() => pass.update({})).toThrow(/was destroyed/);
    expect(() => pass.encode(device.createCommandEncoder(), target)).toThrow(/was destroyed/);
    expect(() => pass.box).toThrow(/was destroyed/);
    target.destroy();
});

test("scene output is the frame's layer: light times the camera's exposure, and in alpha what the disc leaves", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createMoonPass(device, { output: "scene", format: "rgba32float" });
    pass.update({ ...FULL, camera: cameraAt(NORTH, 1) });
    const plain = await drawn(device, pass);
    // The disc half the frame wide: its center covered, the limb partly, beside it not at all; a corner, outside the
    // disc's box, not written.
    expect(at(plain, 32, 32, 3)).toBe(0);
    expect(at(plain, 10, 10, 3)).toBe(1);
    expect(at(plain, 10, 10)).toBe(0);
    expect(at(plain, 1, 1, 3)).toBe(0);
    let partly = 0;
    for (let i = 0; i < SIZE * SIZE; i++)
        if ((plain[i * 4 + 3] ?? 0) > 0.02 && (plain[i * 4 + 3] ?? 0) < 0.98) partly++;
    expect(partly).toBeGreaterThan(40);
    expect(partly).toBeLessThan(200);
    // Premultiplied: a limb pixel's light is its coverage's share of the disc's.
    const center = luminance(plain, 32, 32);
    for (let x = 8; x < SIZE - 8; x++) {
        const coverage = 1 - at(plain, x, 20, 3);
        if (coverage > 0.02) expect(luminance(plain, x, 20) / coverage / center).toBeGreaterThan(0.9);
    }
    // Two stops less exposure: a quarter of the light, the alpha as it was; a stop of compensation, twice the disc's.
    pass.update({ camera: cameraAt(NORTH, 1, -Math.log2(1.2) + 2) });
    const darker = await drawn(device, pass);
    expect(luminance(darker, 32, 32) / center).toBeCloseTo(0.25, 5);
    expect(at(darker, 20, 32, 3)).toBe(at(plain, 20, 32, 3));
    pass.update({ exposureCompensation: 1 });
    expect(luminance(await drawn(device, pass), 32, 32) / center).toBeCloseTo(0.5, 5);
    pass.destroy();
    // Half floats hold 65504 at most: a channel past it is scaled down to it, the color kept.
    const half = await createMoonPass(device, { output: "scene" });
    half.update({ ...FULL, camera: cameraAt(NORTH, 1, -8) });
    const target = textureOf(device, TARGET, "rgba16float");
    const copy = textureOf(device, TARGET);
    const encoder = device.createCommandEncoder();
    half.encode(encoder, target);
    device.queue.submit([encoder.finish()]);
    // Read through a second pass as its background, into a float target.
    const reader = await createMoonPass(device, { output: "scene", format: "rgba32float" });
    reader.update({ ...DARK, direction: [0, -1, 0], camera: cameraAt(NORTH, 1, -Math.log2(1.2)) });
    const bright = await drawn(device, reader, { background: target }, copy);
    const top = Math.max(at(bright, 32, 32, 0), at(bright, 32, 32, 1), at(bright, 32, 32, 2));
    expect(top).toBeGreaterThan(65400);
    expect(top).toBeLessThanOrEqual(65504);
    expect(at(bright, 32, 32, 2) / at(bright, 32, 32, 0)).toBeCloseTo(at(plain, 32, 32, 2) / at(plain, 32, 32, 0), 2);
    for (const resource of [target, copy]) resource.destroy();
    half.destroy();
    reader.destroy();
});

test("the pass composes over(background, over(moon, behind)): the sky's light whole, what lies behind by the disc's leave", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createMoonPass(device, { output: "scene", format: "rgba32float" });
    pass.update({ ...DARK, camera: cameraAt(NORTH, 1) });
    const [sky, stars, ground] = [
        filled(device, [2, 2, 2, 1]),
        filled(device, [8, 8, 8, 1]),
        filled(device, [2, 2, 2, 0]),
    ];
    // The disc's center shows the sky alone, a corner the sky and what lies behind; nothing more shows through the disc.
    const both = await drawn(device, pass, { background: sky, behind: stars });
    expect(at(both, 32, 32)).toBeCloseTo(2, 5);
    expect(at(both, 1, 1)).toBeCloseTo(10, 5);
    expect(at(both, 32, 32, 3)).toBe(0);
    expect(at(both, 1, 1, 3)).toBe(1);
    // Either alone.
    const behind = await drawn(device, pass, { behind: stars });
    expect([at(behind, 32, 32), at(behind, 1, 1)]).toEqual([0, 8]);
    const background = await drawn(device, pass, { background: sky });
    expect([at(background, 32, 32), at(background, 1, 1)]).toEqual([2, 2]);
    // Where the ground hides the sky, its alpha 0, it hides the Moon and what lies behind too.
    pass.update({ ...FULL });
    const hidden = await drawn(device, pass, { background: ground, behind: stars });
    expect([at(hidden, 32, 32), at(hidden, 1, 1), at(hidden, 32, 32, 3)]).toEqual([2, 2, 0]);
    // The layers hold light times the camera's exposure: at another exposure the same layers give the same sum.
    pass.update({ ...DARK, camera: cameraAt(NORTH, 1, 3) });
    const exposed = await drawn(device, pass, { background: sky, behind: stars });
    expect(at(exposed, 1, 1)).toBeCloseTo(10, 4);
    pass.destroy();
    // Display output finishes the same sum, opaque: the disc black, around it what lies behind, half of display white,
    // through helldunkel's clip, which lifts mid gray by 1.728, and its sRGB encoding.
    const display = await createMoonPass(device, { format: "rgba16float", display: { toneMap: "clip" } });
    display.update({ ...DARK, camera: cameraAt(NORTH, 1) });
    const target = textureOf(device, TARGET, "rgba16float");
    const encoder = device.createCommandEncoder();
    display.encode(encoder, target, { behind: filled(device, [0.5, 0.5, 0.5, 1]) });
    device.queue.submit([encoder.finish()]);
    const reader = await createMoonPass(device, { output: "scene", format: "rgba32float" });
    reader.update({ ...DARK, direction: [0, -1, 0], camera: cameraAt(NORTH, 1) });
    const shown = await drawn(device, reader, { background: target });
    expect(at(shown, 32, 32)).toBe(0);
    expect(at(shown, 1, 1)).toBeCloseTo(1.055 * (0.5 * 1.728) ** (1 / 2.4) - 0.055, 2);
    expect([at(shown, 32, 32, 3), at(shown, 1, 1, 3)]).toEqual([1, 1]);
    for (const resource of [sky, stars, ground, target]) resource.destroy();
    display.destroy();
    reader.destroy();
});

test("display output is helldunkel's finish of the frame's layer: the same picture through both", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { createDisplayPass, MOON_WHITE, whiteBalance } = await import("@himmelszelt/helldunkel");
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    const eight = () => device.createTexture({ size: [SIZE, SIZE], format: "rgba8unorm", usage });
    const [direct, finished, layer] = [eight(), eight(), textureOf(device, TARGET)];
    // A gibbous Moon over a sky of 300 cd/m², balanced on the Moon's white, exposed for the Moon.
    const balance = whiteBalance(MOON_WHITE);
    const frame = { ...FULL, sunDirectionFromMoon: [0.6, -0.8, 0], camera: cameraAt(NORTH, 1, 13) } as const;
    const exposure = 1 / (1.2 * 2 ** 13);
    const sky = filled(device, [300 * exposure, 400 * exposure, 600 * exposure, 1]);
    const display = await createMoonPass(device, { display: { toneMap: "neutral", dither: false } });
    const scene = await createMoonPass(device, { output: "scene", format: "rgba32float" });
    const finish = await createDisplayPass(device, { format: "rgba8unorm" });
    display.update({ ...frame, whiteBalance: balance });
    scene.update(frame);
    const encoder = device.createCommandEncoder();
    display.encode(encoder, direct, { background: sky });
    scene.encode(encoder, layer, { background: sky });
    finish.encode(encoder, layer, finished, { toneMap: "neutral", dither: false, whiteBalance: balance });
    const read = device.createBuffer({
        size: SIZE * SIZE * 8,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    for (const [i, texture] of [direct, finished].entries())
        encoder.copyTextureToBuffer({ texture }, { buffer: read, offset: i * SIZE * SIZE * 4, bytesPerRow: SIZE * 4 }, [
            SIZE,
            SIZE,
        ]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const bytes = new Uint8Array(read.getMappedRange().slice(0));
    let [apart, lit] = [0, 0];
    for (let i = 0; i < SIZE * SIZE * 4; i++) {
        apart = Math.max(apart, Math.abs((bytes[i] as number) - (bytes[SIZE * SIZE * 4 + i] as number)));
        if (i % 4 === 0 && (bytes[i] as number) > 100) lit++;
    }
    // The same to a step of 255, and a picture with the Moon in it.
    expect(apart).toBeLessThanOrEqual(1);
    expect(lit).toBeGreaterThan(300);
    for (const resource of [direct, finished, layer, sky, read]) resource.destroy();
    for (const pass of [display, scene, finish]) pass.destroy();
});

test("without layers scene output writes the disc's box alone and reports it; with one, every pixel", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createMoonPass(device, { output: "scene", format: "rgba32float" });
    expect(pass.box).toBeNull();
    // A disc of 6.4 pixels, up and to the right of the middle.
    const direction = [Math.sin(2 * DEG), Math.cos(2 * DEG) * Math.cos(1.5 * DEG), Math.sin(1.5 * DEG)] as const;
    pass.update({ ...FULL, direction, camera: cameraAt(NORTH, 5) });
    const box = pass.box;
    if (!box) throw new Error("no box");
    const [x, y, width, height] = box;
    expect(width).toBeLessThan(24);
    expect(height).toBeLessThan(24);
    expect(x + width / 2).toBeGreaterThan(50);
    expect(y + height / 2).toBeLessThan(20);
    // A target full of sevens: outside the box they stay, inside the layer is written, empty where the disc is not.
    const target = textureOf(device, TARGET);
    const sevens = new Float32Array(SIZE * SIZE * 4).fill(7);
    device.queue.writeTexture({ texture: target }, sevens, { bytesPerRow: SIZE * 16 }, [SIZE, SIZE]);
    const sparse = await drawn(device, pass, {}, target);
    let [lit, kept] = [0, 0];
    for (let py = 0; py < SIZE; py++)
        for (let px = 0; px < SIZE; px++) {
            const inside = px >= x && px < x + width && py >= y && py < y + height;
            if (!inside) {
                expect(at(sparse, px, py, 3)).toBe(7);
                kept++;
            } else {
                expect(at(sparse, px, py, 3)).toBeLessThanOrEqual(1);
                if (at(sparse, px, py, 3) < 1) lit++;
                else expect(at(sparse, px, py)).toBe(0);
            }
        }
    expect(kept).toBeGreaterThan(SIZE * SIZE * 0.8);
    // Every pixel the disc touches lies in the box, with room: the same frame over a layer, written whole.
    const whole = await drawn(device, pass, { behind: filled(device, [0, 0, 0, 1]) }, target);
    let outside = 0;
    for (let i = 0; i < SIZE * SIZE; i++) {
        expect(whole[i * 4 + 3]).toBeLessThanOrEqual(1);
        if ((whole[i * 4 + 3] ?? 1) < 1) outside++;
    }
    expect(outside).toBe(lit);
    expect(lit).toBeGreaterThan(20);
    // Out of view: no box, nothing written.
    pass.update({ direction: [0, -1, 0] });
    expect(pass.box).toBeNull();
    device.queue.writeTexture({ texture: target }, sevens, { bytesPerRow: SIZE * 16 }, [SIZE, SIZE]);
    expect((await drawn(device, pass, {}, target)).every((value) => value === 7)).toBe(true);
    // The box holds from the ground to orbit, a fisheye's view included: the disc lifted by the air lies inside it.
    for (const heightM of [1, 10_000, 408_000]) {
        const table = airTable(DEFAULT_ATMOSPHERE_MODEL, heightM);
        const air = { texture: createAirTexture(device, table), table };
        const altitude = table.trueHorizon + 0.3;
        const low = [0, Math.cos(altitude * DEG), Math.sin(altitude * DEG)] as const;
        const camera = {
            ...cameraAt([0, Math.cos(table.horizon * DEG), Math.sin(table.horizon * DEG)], 4),
            projectionDistance: 1,
        };
        pass.update({ ...FULL, direction: low, camera: { ...camera, originKm: [0, 0, heightM / 1000] }, air });
        const found = pass.box;
        if (!found) throw new Error(`no box at ${heightM} m`);
        const through = await drawn(device, pass, { behind: filled(device, [0, 0, 0, 1]) }, target);
        let seen = 0;
        for (let py = 0; py < SIZE; py++)
            for (let px = 0; px < SIZE; px++) {
                if (at(through, px, py, 3) === 1) continue;
                seen++;
                expect(px >= found[0] && px < found[0] + found[2] && py >= found[1] && py < found[1] + found[3]).toBe(
                    true,
                );
            }
        expect(seen, `${heightM} m`).toBeGreaterThan(10);
        pass.update({ air: null });
        air.texture.destroy();
    }
    target.destroy();
    pass.destroy();
    // A disc partly past what a rectilinear view reaches: anywhere.
    expect(discBox({ ...cameraAt(NORTH, 90), size: [64, 64] }, [1, 0.001, 0], 0.25)).toEqual([0, 0, 64, 64]);
});

test("two encodes before one submit with different cameras and Moons give two right pictures", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createMoonPass(device, { output: "scene", format: "rgba32float" });
    const [first, second] = [textureOf(device, TARGET), textureOf(device, TARGET)];
    const encoder = device.createCommandEncoder();
    pass.update({ ...FULL, camera: cameraAt(NORTH, 1) });
    pass.encode(encoder, first);
    // The second looks away from the Moon, a stop darker.
    pass.update({
        camera: cameraAt([1, 0, 0], 1, 1 - Math.log2(1.2)),
        direction: [1, 0, 0],
        sunDirectionFromMoon: [-1, 0, 0],
    });
    pass.encode(encoder, second);
    const [a, b] = (await pixelsOf(device, encoder, [first, second])) as [Float32Array, Float32Array];
    expect(at(a, 32, 32, 3)).toBe(0);
    expect(at(b, 32, 32, 3)).toBe(0);
    expect(luminance(b, 32, 32) / luminance(a, 32, 32)).toBeCloseTo(0.5, 4);
    for (const resource of [first, second]) resource.destroy();
    pass.destroy();
});

test("a shared camera buffer gives the rays and the exposure, written on the GPU alone", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const camera = cameraAt(NORTH, 1);
    const buffer = device.createBuffer({ size: 128, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, cameraData(camera) as Float32Array<ArrayBuffer>);
    const pass = await createMoonPass(device, { output: "scene", format: "rgba32float", camera: buffer });
    pass.update({ ...FULL, camera });
    const before = await drawn(device, pass);
    // The exposure halved in the buffer, the pass not told.
    device.queue.writeBuffer(buffer, 96, new Float32Array([0.5]));
    const after = await drawn(device, pass);
    expect(luminance(after, 32, 32) / luminance(before, 32, 32)).toBeCloseTo(0.5, 6);
    await expect(
        createMoonPass(device, { camera: device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM }) }),
    ).rejects.toThrow(/camera buffer of 64 bytes/);
    buffer.destroy();
    pass.destroy();
});

test("dunstkreis' air table and the refraction table made from it draw the same Moon at 1 m, 10 km and 408 km", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createMoonPass(device, { output: "scene", format: "rgba32float" });
    for (const heightM of [1, 10_000, 408_000]) {
        const table = airTable(DEFAULT_ATMOSPHERE_MODEL, heightM);
        const air = { texture: createAirTexture(device, table), table };
        // The Moon's lower limb on the true horizon of that height; the camera on the horizon as the air shows it.
        const altitude = table.trueHorizon + 0.3;
        const direction = [0, Math.cos(altitude * DEG), Math.sin(altitude * DEG)] as const;
        const shownAt = (table.horizon + 0.3) * DEG;
        const camera = {
            ...cameraAt([0, Math.cos(shownAt), Math.sin(shownAt)], 1.2),
            originKm: [0, 0, heightM / 1000] as const,
        };
        pass.update({ ...FULL, direction, camera, air, refraction: null });
        const byAir = await drawn(device, pass, { behind: filled(device, [0, 0, 0, 1]) });
        const refraction = refractionTable(
            direction,
            0.5,
            (a) => airAt(table, a)?.bend ?? null,
            (a) => airAt(table, a)?.transmittance ?? null,
        );
        pass.update({ air: null, refraction });
        const byTable = await drawn(device, pass, { behind: filled(device, [0, 0, 0, 1]) });
        // The same disc: its coverage, row by row and in all, and its light.
        const sum = (pixels: Float32Array, channel: number) => {
            let total = 0;
            for (let i = 0; i < SIZE * SIZE; i++)
                total += channel === 3 ? 1 - (pixels[i * 4 + 3] ?? 1) : (pixels[i * 4 + channel] ?? 0);
            return total;
        };
        const [covered, coveredByTable] = [sum(byAir, 3), sum(byTable, 3)];
        expect(covered, `${heightM} m: the disc shows`).toBeGreaterThan(50);
        expect(Math.abs(coveredByTable / covered - 1), `${heightM} m: coverage`).toBeLessThan(0.02);
        for (const c of [0, 1, 2])
            expect(Math.abs(sum(byTable, c) - sum(byAir, c)), `${heightM} m: light ${c}`).toBeLessThanOrEqual(
                // The refraction table holds the air at 32 altitudes, the air table at 256: within the coarser one's steps.
                0.06 * sum(byAir, c),
            );
        const rows = (pixels: Float32Array) =>
            Array.from({ length: SIZE }, (_, y) =>
                Array.from({ length: SIZE }, (_, x) => 1 - at(pixels, x, y, 3)).reduce((a, b) => a + b, 0),
            );
        const [airRows, tableRows] = [rows(byAir), rows(byTable)];
        for (let y = 0; y < SIZE; y++)
            expect(Math.abs((airRows[y] ?? 0) - (tableRows[y] ?? 0)), `${heightM} m: row ${y}`).toBeLessThan(1.5);
        // Squeezed: lower than wide, the more the higher the eye.
        const tall = airRows.filter((row) => row > 0.5).length;
        const wide = Math.max(...airRows);
        expect(tall / wide, `${heightM} m: squeeze`).toBeLessThan(heightM > 100_000 ? 0.6 : 0.95);
        air.texture.destroy();
    }
    pass.destroy();
});

/** The device, counting the compute passes recorded and the pipelines made by label, its encoders' too. */
function counting(device: GPUDevice) {
    const passes: string[] = [];
    const pipelines: string[] = [];
    const encoders = { made: 0 };
    const watch = (encoder: GPUCommandEncoder) =>
        new Proxy(encoder, {
            get(target, property) {
                if (property === "beginComputePass")
                    return (descriptor: GPUComputePassDescriptor) => {
                        passes.push(descriptor.label ?? "");
                        return target.beginComputePass(descriptor);
                    };
                const value = Reflect.get(target, property, target);
                return typeof value === "function" ? value.bind(target) : value;
            },
        });
    const proxy = new Proxy(device, {
        get(target, property) {
            if (property === "createCommandEncoder")
                return (descriptor?: GPUCommandEncoderDescriptor) => {
                    encoders.made++;
                    return watch(target.createCommandEncoder(descriptor));
                };
            if (property === "createComputePipeline" || property === "createComputePipelineAsync")
                return (descriptor: GPUComputePipelineDescriptor) => {
                    pipelines.push(descriptor.label ?? "");
                    return (target[property] as (d: unknown) => unknown).call(target, descriptor);
                };
            const value = Reflect.get(target, property, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
    const count = (list: string[], label: string) => list.filter((l) => l === label).length;
    return { proxy, watch, passes, pipelines, encoders, count };
}

test("update only marks; prepare() makes the shadow map and noise once, ahead, says so; encode alone too", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const size = 256;
    const maps = await mapsOf(device, "512");
    const roughnessMap = textureOf(device, GPUTextureUsage.TEXTURE_BINDING, "rgba8unorm");
    const options = { output: "scene", format: "rgba32float", maps } as const;
    const [ahead, behind] = [counting(device), counting(device)];
    device.pushErrorScope("validation");
    const prepared = await createMoonPass(ahead.proxy, options);
    const lazy = await createMoonPass(behind.proxy, options);
    const camera = cameraAt(NORTH, 0.6, 12, size);
    const quarter = { direction: NORTH, angularDiameter: 0.5, sunDirectionFromMoon: [1, 0, 0], roughnessMap } as const;
    const moved = [Math.cos(DEG), Math.sin(DEG), 0] as const;
    const frame = async (pass: MoonPass, made: ReturnType<typeof counting>) => {
        const target = textureOf(device, TARGET, "rgba32float", size);
        const encoder = made.watch(device.createCommandEncoder());
        pass.encode(encoder, target);
        const [pixels] = await pixelsOf(device, encoder, [target], size);
        target.destroy();
        return pixels as Float32Array;
    };
    // A disc of 213 pixels casts shadows. Several updates, nothing made until it is resolved.
    for (const pass of [prepared, lazy]) {
        expect(pass.dirty).toBe(false);
        pass.update({ ...quarter, camera });
        pass.update({ sunDirectionFromMoon: moved });
        pass.update({ sunDirectionFromMoon: [1, 0, 0] });
        expect(pass.dirty).toBe(true);
    }
    for (const made of [ahead, behind]) {
        expect(made.passes).toEqual([]);
        expect(made.encoders.made).toBe(0);
        expect(made.count(made.pipelines, "nachtgestirn:noise")).toBe(0);
    }
    // An update while prepare() runs is not lost: the later state wins.
    const running = prepared.prepare();
    prepared.update({ sunDirectionFromMoon: moved });
    expect(prepared.dirty).toBe(true);
    expect(await running).toBe(true);
    expect(prepared.dirty).toBe(false);
    expect(await prepared.prepare()).toBe(false);
    expect(ahead.count(ahead.passes, "nachtgestirn:shadows")).toBe(1);
    expect(ahead.count(ahead.passes, "nachtgestirn:noise")).toBe(1);
    const first = await frame(prepared, ahead);
    expect(ahead.count(ahead.passes, "nachtgestirn:shadows")).toBe(1);
    expect(prepared.dirty).toBe(false);

    // Without prepare() the encode makes both itself, once; the pipeline fitted to the frame's flags comes later.
    lazy.update({ sunDirectionFromMoon: moved });
    const unsettled = await frame(lazy, behind);
    expect(behind.count(behind.passes, "nachtgestirn:shadows")).toBe(1);
    expect(behind.count(behind.passes, "nachtgestirn:noise")).toBe(1);
    expect(behind.count(behind.pipelines, "nachtgestirn:noise")).toBe(1);
    expect(await lazy.prepare()).toBe(false);
    expect(lazy.dirty).toBe(false);
    expect(await frame(lazy, behind)).toEqual(first);
    // The pipeline for every frame rounds a little differently from the fitted one, in the last bits.
    expect(unsettled.filter((v, i) => Math.abs(v - (first[i] ?? 0)) > 1e-3 * Math.abs(v)).length).toBeLessThan(100);
    expect(behind.count(behind.passes, "nachtgestirn:shadows")).toBe(1);

    // The Sun back by a degree: remade. The same again holds it, and too small a disc casts none.
    prepared.update({ sunDirectionFromMoon: [1, 0, 0] });
    expect(prepared.dirty).toBe(true);
    expect(await prepared.prepare()).toBe(true);
    prepared.update({ sunDirectionFromMoon: [1, 0, 0] });
    expect(await prepared.prepare()).toBe(false);
    prepared.update({ camera: cameraAt(NORTH, 5, 12, size), sunDirectionFromMoon: [0, 0, 1] });
    expect(await prepared.prepare()).toBe(false);
    // A camera without its size plans at the last target's.
    prepared.update({ camera: { ...camera, size: [0, 0] }, sunDirectionFromMoon: moved });
    expect(prepared.dirty).toBe(true);
    expect(await prepared.prepare()).toBe(true);

    // Destroyed while it prepares: no throw later.
    const late = await createMoonPass(device, options);
    late.update({ ...quarter, camera });
    const pending = late.prepare();
    late.destroy();
    await pending;
    expect(late.dirty).toBe(false);
    await device.queue.onSubmittedWorkDone();
    expect(await device.popErrorScope()).toBeNull();
    for (const pass of [prepared, lazy]) pass.destroy();
    roughnessMap.destroy();
});

test("the requirements are within WebGPU's defaults, and the tests' device has no more than those", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { requiredFeatures, requiredLimits } = nachtgestirnRequirements({ outputSize: 3840, mapWidth: 8192 });
    expect(requiredFeatures).toEqual([]);
    expect(nachtgestirnRequirements({ format: "bgra8unorm" }).requiredFeatures).toEqual(["bgra8unorm-storage"]);
    const limits = device.limits as unknown as Record<string, number>;
    for (const [name, value] of Object.entries(requiredLimits))
        expect(value, name).toBeLessThanOrEqual(limits[name] ?? 0);
    // The device the tests draw every pass with asked for nothing.
    expect(device.limits.maxSampledTexturesPerShaderStage).toBe(16);
    expect(device.limits.maxDynamicUniformBuffersPerPipelineLayout).toBeLessThanOrEqual(16);
});
