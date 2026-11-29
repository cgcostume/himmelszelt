// The frame contract and the lifecycle the frozen surface promises: outputs, alpha, the background, the camera on the
// GPU, several encodes before a submit, points, `setStars`, `destroy`, and WebGPU's default limits.
import { expect, test } from "@playwright/test";
import {
    CAMERA_OFFSETS,
    type Camera,
    cameraData,
    colorFromColorIndex,
    createStarsPass,
    createStarsPassWith,
    illuminanceFromMagnitude,
    type Star,
    type StarsParams,
    type StarsPass,
    type StarsPassOptions,
    starsFromList,
    sternenheerRequirements,
} from "../dist-internal/internal.js";
import { gpuDevice } from "./gpu.js";

const DEG = Math.PI / 180;
const SIZE = 64;
const UNIT_EV100 = -Math.log2(1.2);
const Y = [0.2126, 0.7152, 0.0722] as const;

/** A pinhole looking along `forward` in ENU, `fov` radians high and wide, over a square of `size` pixels. */
function camera(forward: readonly [number, number, number], fov: number, ev100 = UNIT_EV100, size = SIZE): Camera {
    const [x, y, z] = forward;
    const horizontal = Math.hypot(x, y);
    const right = [y / horizontal, -x / horizontal, 0];
    const up = [-z * (x / horizontal), -z * (y / horizontal), horizontal];
    const t = Math.tan(fov / 2);
    const inverseViewProjection = [...right.map((c) => c * t), 0, ...up.map((c) => c * t), 0, 0, 0, 0, 1, x, y, z, 0];
    return { inverseViewProjection, size: [size, size], ev100 };
}

const star = (magnitude: number, rightAscension: number, declination: number, colorIndex = 0.65): Star => ({
    magnitude,
    rightAscension,
    declination,
    properMotionRightAscension: 0,
    properMotionDeclination: 0,
    color: colorFromColorIndex(colorIndex),
    colorIndex,
});

/** Under the default rotation J2000 is ENU: right ascension 0 on the equator is east. */
const EAST = [1, 0, 0] as const;
const NORTH = [0, 1, 0] as const;

function targetOf(device: GPUDevice, format: GPUTextureFormat, size = SIZE) {
    return device.createTexture({
        size: [size, size],
        format,
        usage:
            GPUTextureUsage.STORAGE_BINDING |
            GPUTextureUsage.COPY_SRC |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.TEXTURE_BINDING,
    });
}

/** A float target's pixels after the commands recorded so far. */
async function pixelsOf(device: GPUDevice, encoder: GPUCommandEncoder, targets: GPUTexture[]) {
    const bytes = SIZE * SIZE * 16;
    const read = device.createBuffer({
        size: bytes * targets.length,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    for (const [i, texture] of targets.entries()) {
        const layout = { buffer: read, offset: i * bytes, bytesPerRow: SIZE * 16 };
        encoder.copyTextureToBuffer({ texture }, layout, [SIZE, SIZE]);
    }
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const all = new Float32Array(read.getMappedRange().slice(0));
    read.destroy();
    return targets.map((_, i) => all.subarray(i * SIZE * SIZE * 4, (i + 1) * SIZE * SIZE * 4));
}

/** The luminance summed over a picture, and its center of light in pixels. */
function lightOf(pixels: Float32Array) {
    let [sum, x, y] = [0, 0, 0];
    for (let p = 0; p < SIZE * SIZE; p++) {
        const light = Y.reduce((s, w, c) => s + w * (pixels[p * 4 + c] ?? 0), 0);
        sum += light;
        x += light * ((p % SIZE) + 0.5);
        y += light * (Math.floor(p / SIZE) + 0.5);
    }
    return { sum, x: x / sum, y: y / sum };
}

async function draw(
    device: GPUDevice,
    pass: StarsPass,
    params: Partial<StarsParams>,
    format: GPUTextureFormat = "rgba32float",
) {
    const target = targetOf(device, format);
    pass.update(params);
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, target);
    const [pixels] = await pixelsOf(device, encoder, [target]);
    target.destroy();
    return pixels as Float32Array;
}

const scene: StarsPassOptions = { output: "scene", format: "rgba32float" };

test("options and params that cannot take effect throw, naming what was given and what is allowed", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const make = (options: object) => createStarsPass(device, options as StarsPassOptions);
    await expect(make({ output: "linear" })).rejects.toThrow(/sternenheer: output "linear"; "display" or "scene"/);
    await expect(make({ format: "rgba32float" })).rejects.toThrow(/format "rgba32float" for display output/);
    await expect(make({ output: "scene", format: "rgba8unorm" })).rejects.toThrow(/for scene output/);
    await expect(make({ output: "scene", display: {} })).rejects.toThrow(/`display` group in scene output/);
    await expect(make({ display: { headroom: 2 } })).rejects.toThrow(/headroom of 2/);
    await expect(make({ quality: "best" })).rejects.toThrow(/quality "best"/);
    await expect(make({ capacity: 0 })).rejects.toThrow(/capacity of 0/);
    const small = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM });
    await expect(make({ camera: small })).rejects.toThrow(/camera buffer of 64 bytes; 128/);
    small.destroy();
    const pass = await createStarsPass(device, scene);
    expect(() => pass.update({ whiteBalance: [1, 0, 0, 0, 1, 0, 0, 0, 1] })).toThrow(/`whiteBalance` in scene output/);
    expect(() => pass.update({ points: [{ direction: EAST, illuminance: 1 }] })).toThrow(
        /points in a pass without stars/,
    );
    expect(() => pass.update({ constellations: { names: ["Xyz"] } })).toThrow(/constellation "Xyz"/);
    // A target of another size than the camera's.
    pass.update({ camera: camera(EAST, DEG, UNIT_EV100, 32) });
    const target = targetOf(device, "rgba32float");
    expect(() => pass.encode(device.createCommandEncoder(), target)).toThrow(
        /target of 64 by 64; the camera's size, 32 by 32/,
    );
    target.destroy();
    pass.destroy();
});

test("destroy is idempotent and every later call throws", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createStarsPass(device, scene);
    pass.destroy();
    pass.destroy();
    const gone = /the stars pass was destroyed/;
    expect(() => pass.update({})).toThrow(gone);
    expect(() => pass.report()).toThrow(gone);
    expect(() => pass.setStars(null)).toThrow(gone);
    const target = targetOf(device, "rgba32float");
    expect(() => pass.encode(device.createCommandEncoder(), target)).toThrow(gone);
    target.destroy();
});

test("memoryBytes is what the pass has allocated and not freed, as it grows with the target and the spread", async () => {
    const real = await gpuDevice();
    test.skip(real === null, "GPU tests disabled; run pnpm test:gpu");
    if (!real) return;
    // The device as the pass sees it, every buffer and texture it makes counted until destroyed.
    const live = new Map<object, number>();
    const texel: Record<string, number> = { rgba8unorm: 4, rgba16float: 8, rgba32float: 16 };
    const counted = <T extends GPUBuffer | GPUTexture>(made: T, bytes: number): T => {
        live.set(made, bytes);
        const destroy = made.destroy.bind(made);
        made.destroy = () => {
            live.delete(made);
            destroy();
        };
        return made;
    };
    const device = new Proxy(real, {
        get(target, key) {
            if (key === "createBuffer") return (d: GPUBufferDescriptor) => counted(target.createBuffer(d), d.size);
            if (key === "createTexture")
                return (d: GPUTextureDescriptor) => {
                    const made = target.createTexture(d);
                    // helldunkel's blue noise is a cache per device, the family's, not the pass'.
                    if (d.label?.startsWith("helldunkel:")) return made;
                    return counted(made, made.width * made.height * (texel[made.format] ?? Number.NaN));
                };
            const value = Reflect.get(target, key, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
    const allocated = () => [...live.values()].reduce((a, b) => a + b, 0);
    const stars = starsFromList([star(0, 0, 0), star(2, 1, 1), star(4, 2, 2)]);
    const pass = await createStarsPass(device, { output: "display", format: "rgba16float", stars });
    expect(pass.memoryBytes).toBe(allocated());
    const before = pass.memoryBytes;
    for (const size of [SIZE, 256]) {
        const target = targetOf(real, "rgba16float", size);
        pass.update({ camera: camera(EAST, 60 * DEG, -6, size) });
        pass.encode(real.createCommandEncoder(), target);
        target.destroy();
        expect(pass.memoryBytes).toBe(allocated());
    }
    expect(pass.memoryBytes).toBeGreaterThan(before);
    pass.destroy();
    expect([pass.memoryBytes, allocated()]).toEqual([0, 0]);
});

test("both outputs write alpha 1; the layer is light times the camera's exposure, over a background where given", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const stars = starsFromList([star(2, 0, 0)]);
    const pass = await createStarsPass(device, { ...scene, stars, threshold: 1e-9 });
    const view = { knee: 1e30, spread: 0, magnitudeLimit: 99 };
    const cdm2 = await draw(device, pass, { ...view, camera: camera(EAST, DEG), displayEV100: -6 });
    const exposed = await draw(device, pass, { ...view, camera: camera(EAST, DEG, -6), displayEV100: null });
    expect(cdm2.filter((_, i) => i % 4 === 3).every((a) => a === 1)).toBe(true);
    const solidAngle = ((2 * Math.tan(DEG / 2)) / SIZE) ** 2;
    expect(lightOf(cdm2).sum * solidAngle).toBeCloseTo(illuminanceFromMagnitude(2), 9);
    // The same star through a camera at EV100 -6: every value times its exposure.
    expect(lightOf(exposed).sum / lightOf(cdm2).sum).toBeCloseTo(1 / (1.2 * 2 ** -6), 2);
    // Over a background, the frame's layer: added whole, as stars hide nothing.
    const background = targetOf(device, "rgba32float");
    device.queue.writeTexture(
        { texture: background },
        new Float32Array(SIZE * SIZE * 4).fill(3),
        { bytesPerRow: SIZE * 16 },
        [SIZE, SIZE],
    );
    const target = targetOf(device, "rgba32float");
    pass.update({ ...view, camera: camera(EAST, DEG), displayEV100: -6 });
    const encoder = device.createCommandEncoder();
    // A view of the target, as a cube map's face comes.
    pass.encode(encoder, { view: target.createView(), width: SIZE, height: SIZE }, { background });
    const [over] = await pixelsOf(device, encoder, [target]);
    expect(over?.[0]).toBeCloseTo((cdm2[0] ?? 0) + 3, 4);
    expect(over?.[3]).toBe(1);
    const middle = (SIZE / 2) * SIZE * 4 + (SIZE / 2) * 4;
    expect((over?.[middle] ?? 0) - 3).toBeCloseTo(cdm2[middle] ?? 0, -1);
    // Display output: finished, opaque, within the display's range.
    const shown = await createStarsPassWith(device, { stars, display: { dither: false } }, { format: "rgba32float" });
    const picture = await draw(device, shown, { camera: camera(EAST, DEG, -6) });
    expect(picture.filter((_, i) => i % 4 === 3).every((a) => a === 1)).toBe(true);
    expect(Math.max(...picture)).toBeLessThanOrEqual(1);
    expect(picture[middle]).toBeGreaterThan(0.5);
    for (const texture of [background, target]) texture.destroy();
    pass.destroy();
    shown.destroy();
});

test("two encodes before one submit with different cameras give two right pictures", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // One star east, another twice as bright north.
    const stars = starsFromList([star(2, 0, 0), star(2 - 2.5 * Math.log10(2), 90, 0)]);
    const pass = await createStarsPass(device, { ...scene, stars, threshold: 1e-9 });
    const view = { knee: 1e30, spread: 0, displayEV100: -6 };
    const [first, second] = [targetOf(device, "rgba32float"), targetOf(device, "rgba32float")];
    const encoder = device.createCommandEncoder();
    pass.update({ ...view, camera: camera(EAST, DEG) });
    pass.encode(encoder, first);
    pass.update({ ...view, camera: camera(NORTH, DEG) });
    pass.encode(encoder, second);
    const [east, north] = (await pixelsOf(device, encoder, [first, second])).map(lightOf);
    const solidAngle = ((2 * Math.tan(DEG / 2)) / SIZE) ** 2;
    expect((east?.sum ?? 0) * solidAngle).toBeCloseTo(illuminanceFromMagnitude(2), 9);
    expect((north?.sum ?? 0) / (east?.sum ?? 1)).toBeCloseTo(2, 2);
    for (const texture of [first, second]) texture.destroy();
    pass.destroy();
});

test("a point of the frame's own is drawn as a star is, where it stands, with its light", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // A star far from the view, so the pass draws stars at all.
    const pass = await createStarsPass(device, {
        ...scene,
        stars: starsFromList([star(8, 180, -80)]),
        threshold: 1e-9,
    });
    const view = { knee: 1e30, spread: 0, displayEV100: -6, camera: camera(EAST, DEG) };
    // A quarter of the view up from the middle: a quarter of a degree north of east on the horizon.
    const up = 0.25 * DEG;
    const venus = {
        direction: [Math.cos(up), 0, Math.sin(up)],
        illuminance: illuminanceFromMagnitude(-4),
        color: [1.1, 1, 0.8],
    } as const;
    const light = lightOf(await draw(device, pass, { ...view, points: [venus] }));
    const solidAngle = ((2 * Math.tan(DEG / 2)) / SIZE) ** 2;
    const expected = illuminanceFromMagnitude(-4) * (Y[0] * 1.1 + Y[1] + Y[2] * 0.8);
    expect((light.sum * solidAngle) / expected).toBeCloseTo(1, 2);
    expect(light.x).toBeCloseTo(SIZE / 2, 0);
    expect(light.y).toBeCloseTo(SIZE / 4, 0);
    // None again: nothing is left of it.
    expect(lightOf(await draw(device, pass, { ...view, points: [] })).sum).toBe(0);
    expect(() => pass.update({ points: Array.from({ length: 65 }, () => venus) })).toThrow(/65 points; 64 at most/);
    pass.destroy();
});

test("setStars replaces the stars, and the report says how deep a frame drew", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const pass = await createStarsPass(device, { ...scene, threshold: 1e-9 });
    const view = { knee: 1e30, spread: 0, displayEV100: -6, camera: camera(EAST, DEG) };
    expect(lightOf(await draw(device, pass, view)).sum).toBe(0);
    expect(pass.report()).toBeNull();
    pass.setStars(starsFromList([star(2, 0, 0), star(7, 0.1, 0.1)]));
    const solidAngle = ((2 * Math.tan(DEG / 2)) / SIZE) ** 2;
    const both = illuminanceFromMagnitude(2) + illuminanceFromMagnitude(7);
    expect((lightOf(await draw(device, pass, view)).sum * solidAngle) / both).toBeCloseTo(1, 3);
    // The list ends half a magnitude past its faintest, 7: the camera's cut-off lies far past it, both stars drawn.
    const counts = pass.report()?.counts;
    expect(counts?.drawnMagnitude).toBe(7.5);
    expect(counts?.cutoffMagnitude).toBeGreaterThan(15);
    expect(counts?.stars).toBe(2);
    // Held to magnitude 5, the star of 7 is left out.
    const held = lightOf(await draw(device, pass, { ...view, magnitudeLimit: 5 })).sum * solidAngle;
    expect(held / illuminanceFromMagnitude(2)).toBeCloseTo(1, 3);
    pass.setStars(null);
    expect(lightOf(await draw(device, pass, view)).sum).toBe(0);
    pass.destroy();
});

test("with a shared camera buffer the exposure written on the GPU moves the stars' limit without the CPU", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const shared = device.createBuffer({ size: 128, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    // A star of magnitude 3 over 60°: its core's peak passes the default threshold at a night's exposure, not by day.
    const pass = await createStarsPass(device, { ...scene, camera: shared, stars: starsFromList([star(3, 0, 0)]) });
    const night = camera(EAST, 60 * DEG, -6);
    device.queue.writeBuffer(shared, 0, cameraData(night));
    const lit = lightOf(await draw(device, pass, { camera: night, spread: 0 })).sum;
    expect(lit).toBeGreaterThan(0);
    // The exposure alone rewritten, four bytes, as a meter on the GPU would: `update` hears nothing of it.
    device.queue.writeBuffer(shared, CAMERA_OFFSETS.exposure, new Float32Array([1 / (1.2 * 2 ** 10)]));
    const target = targetOf(device, "rgba32float");
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, target);
    const [day] = await pixelsOf(device, encoder, [target]);
    expect(lightOf(day as Float32Array).sum || 0).toBe(0);
    target.destroy();
    shared.destroy();
    pass.destroy();
});

test("under night vision a bright star keeps its color at a long exposure, and a faint one goes to the rods", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Two orange stars, B-V 1.5: one of magnitude 0, far past the knee, its color in its spread light, one of 7.
    const colors = async (magnitude: number, nightVision: boolean) => {
        const stars = starsFromList([star(magnitude, 0, 0, 1.5)]);
        const display = { nightVision, dither: false };
        const pass = await createStarsPassWith(device, { stars, display }, { format: "rgba32float" });
        const pixels = await draw(device, pass, { camera: camera(EAST, 40 * DEG, -9) });
        pass.destroy();
        let [r, b] = [0, 0];
        for (let p = 0; p < SIZE * SIZE; p++) [r, b] = [r + (pixels[p * 4] ?? 0), b + (pixels[p * 4 + 2] ?? 0)];
        return r / b;
    };
    const [bright, faint] = [await colors(0, false), await colors(7, false)];
    expect(Math.min(bright, faint)).toBeGreaterThan(1.1);
    // By the eye at night the bright one is as orange as a camera sees it, the faint one has lost most of its color.
    expect((await colors(0, true)) / bright).toBeGreaterThan(0.9);
    const seen = await colors(7, true);
    expect(seen / faint, `${bright} ${faint} ${seen}`).toBeLessThan(0.7);
});

test("the requirements are within WebGPU's defaults, and the tests' device has no more than those", async () => {
    const { requiredFeatures, requiredLimits } = sternenheerRequirements({ format: "rgba8unorm", outputSize: 3840 });
    expect(requiredFeatures).toEqual([]);
    // WebGPU's default limits, as the specification lists them.
    const defaults: Record<string, number> = {
        maxBindGroups: 4,
        maxBindingsPerBindGroup: 1000,
        maxUniformBuffersPerShaderStage: 12,
        maxStorageBuffersPerShaderStage: 8,
        maxSampledTexturesPerShaderStage: 16,
        maxSamplersPerShaderStage: 16,
        maxStorageTexturesPerShaderStage: 4,
        maxComputeInvocationsPerWorkgroup: 256,
        maxComputeWorkgroupSizeX: 256,
        maxTextureDimension2D: 8192,
    };
    for (const [name, value] of Object.entries(requiredLimits))
        expect(value, name).toBeLessThanOrEqual(defaults[name] ?? -1);
    expect(sternenheerRequirements({ format: "bgra8unorm" }).requiredFeatures).toEqual(["bgra8unorm-storage"]);
    expect(sternenheerRequirements({ outputSize: 5120 }).requiredLimits.maxStorageBufferBindingSize).toBe(
        5120 * 2880 * 12,
    );
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Every GPU test of this package runs on a device made without asking for a limit: the passes fit the defaults.
    expect(device.limits.maxStorageBuffersPerShaderStage).toBe(8);
    expect(device.limits.maxSampledTexturesPerShaderStage).toBe(16);
    expect(device.limits.maxStorageBufferBindingSize).toBe(134217728);
});
