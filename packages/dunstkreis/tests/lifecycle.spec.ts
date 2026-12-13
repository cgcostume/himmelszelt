import { expect, test } from "@playwright/test";
// From the built package: the passes import their `.wgsl` files, which only the bundler inlines; `pnpm test` builds first.
import {
    AEROSOL_TYPES,
    aerosolLayer,
    createGroundGridPass,
    createShimmerPass,
    createSkyPass,
    dunstkreisRequirements,
    precomputeAtmosphere,
    type SkyPass,
    TEXTURE_CONFIGS,
} from "../dist/index.js";
import { cameraAt, gpuDevice } from "./gpu.js";

const DEG = Math.PI / 180;
const sunAt = (altitude: number): [number, number, number] => [0, Math.cos(altitude * DEG), Math.sin(altitude * DEG)];

test("options that cannot take effect throw, naming what was given and what is allowed", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    const bad = (options: object) => createSkyPass(device, { luts, ...options } as never);
    await expect(bad({ output: "linear" })).rejects.toThrow(/dunstkreis: output "linear"; "display" or "scene"/);
    await expect(bad({ format: "rgba32float" })).rejects.toThrow(/format "rgba32float" for display output/);
    await expect(bad({ output: "scene", format: "rgba8unorm" })).rejects.toThrow(/for scene output/);
    await expect(bad({ display: { headroom: 2 } })).rejects.toThrow(/headroom of 2/);
    await expect(bad({ display: { toneMap: "aces" } })).rejects.toThrow(/tone curve "aces"/);
    await expect(bad({ quality: "best" })).rejects.toThrow(/quality "best"/);
    await expect(bad({ veil: -1 })).rejects.toThrow(/veil of -1/);
    await expect(bad({ aureole: { share: 2, g: 0.9 } })).rejects.toThrow(/aureole/);
    await expect(bad({ aureole: { share: 2 } })).rejects.toThrow(/share 2 and g 0.98/);
    await expect(bad({ aerialPerspective: { depth: 0 } })).rejects.toThrow(/aerial perspective volume/);
    await expect(bad({ rebuildTolerance: { degrees: -1 } })).rejects.toThrow(/rebuildTolerance/);
    await expect(bad({ moonVeil: false })).rejects.toThrow(/`moonVeil` without `moonlight`/);
    await expect(bad({ sunDisc: false, solarCorona: true })).rejects.toThrow(/`solarCorona` with `sunDisc: false`/);
    await expect(precomputeAtmosphere(device, { quality: "best" as never })).rejects.toThrow(/quality "best"/);
    await expect(createShimmerPass(device, { format: "rgba8unorm" as never })).rejects.toThrow(/shimmer pass/);
    await expect(createGroundGridPass(device, { format: "r8unorm" })).rejects.toThrow(/ground grid/);

    const sky = await createSkyPass(device, { luts });
    const usage = GPUTextureUsage.STORAGE_BINDING;
    const target = device.createTexture({ size: [8, 8], format: "rgba8unorm", usage });
    const other = device.createTexture({ size: [8, 8], format: "rgba16float", usage });
    const encoder = device.createCommandEncoder();
    // Without a camera the target's own size holds; with one, the target has to match it.
    sky.encode(encoder, target);
    expect(() => sky.encode(encoder, other)).toThrow(/format "rgba16float"; this pass writes "rgba8unorm"/);
    sky.update({ camera: cameraAt(1, { size: [16, 8] }) });
    expect(() => sky.encode(encoder, target)).toThrow(/8x8; the camera's size, 16x8/);
    expect(() => sky.update({ camera: { inverseViewProjection: [1, 0], size: [8, 8] } })).toThrow(/16 numbers/);
    await expect(sky.createCubePass({ sunDisc: true })).rejects.toThrow(/rgba32float/);
    await expect(sky.createCubePass({ samples: 0 })).rejects.toThrow(/samples/);
    await expect(sky.createAerialPerspectivePass()).rejects.toThrow(/aerialPerspective/);
    device.queue.submit([encoder.finish()]);
    for (const made of [sky, target, other, luts]) made.destroy();
});

test("destroy is idempotent, every later call throws, and the passes made from a sky pass go with it", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    const sky = await createSkyPass(device, { luts, output: "scene", aerialPerspective: true });
    const cube = await sky.createCubePass();
    const aerial = await sky.createAerialPerspectivePass();
    const kept = await sky.createCubePass();
    const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING;
    const faces = device.createTexture({ size: [8, 8, 6], format: "rgba16float", usage });
    const target = device.createTexture({ size: [8, 8], format: "rgba16float", usage });
    const depth = device.createTexture({
        size: [8, 8],
        format: "depth32float",
        usage: GPUTextureUsage.TEXTURE_BINDING,
    });
    const encoder = device.createCommandEncoder();
    sky.update({});
    cube.encode(encoder, faces);
    cube.destroy();
    cube.destroy();
    expect(() => cube.encode(encoder, faces)).toThrow(/destroyed/);
    kept.encode(encoder, faces);
    device.queue.submit([encoder.finish()]);
    await device.queue.onSubmittedWorkDone();

    device.pushErrorScope("validation");
    const pending = sky.readLights().catch((error: Error) => error.name);
    sky.destroy();
    sky.destroy();
    expect(await device.popErrorScope()).toBeNull();
    expect(await pending).toBe("AbortError");
    const later = device.createCommandEncoder();
    expect(() => sky.update()).toThrow(/destroyed/);
    expect(() => sky.encode(later, target)).toThrow(/destroyed/);
    expect(() => sky.readLights()).toThrow(/destroyed/);
    await expect(sky.createCubePass()).rejects.toThrow(/destroyed/);
    expect(() => kept.encode(later, faces)).toThrow(/destroyed/);
    expect(() => aerial.encode(later, target, { color: target, depth })).toThrow(/destroyed/);

    const shimmer = await createShimmerPass(device);
    shimmer.destroy();
    shimmer.destroy();
    expect(() => shimmer.update()).toThrow(/destroyed/);
    for (const made of [faces, target, depth, luts]) made.destroy();
});

test("without `luts` the sky pass makes its own tables from plain data and frees them with itself", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const given = await precomputeAtmosphere(device, { aerosols: "urban", quality: "low" });
    await expect(createSkyPass(device, { luts: given, aerosols: "urban" })).rejects.toThrow(/`aerosols` with `luts`/);
    await expect(createSkyPass(device, { luts: given, model: given.model })).rejects.toThrow(/`model` with `luts`/);

    // A config part as a file holds it: what JSON keeps, the pass takes.
    const part = JSON.parse(JSON.stringify({ output: "scene", quality: "low", aerosols: "urban" }));
    const own = await createSkyPass(device, part);
    expect(own.luts.quality).toBe("low");
    expect(own.luts.model).toEqual(given.model);
    const theirs = await createSkyPass(device, { luts: given, output: "scene" });
    expect(theirs.luts).toBe(given);
    for (const sky of [own, theirs]) sky.update({ sunDirection: sunAt(20), camera: cameraAt(10) });
    expect(await own.readLights()).toEqual(await theirs.readLights());
    const fallback = await createSkyPass(device);
    expect(fallback.luts.quality).toBe("medium");
    fallback.destroy();

    // Copying from a destroyed table fails validation: the pass' own go with it, the caller's stay.
    const copied = async (luts: { transmittance: GPUTexture }) => {
        const into = device.createBuffer({ size: 256 * 64 * 8, usage: GPUBufferUsage.COPY_DST });
        const encoder = device.createCommandEncoder();
        encoder.copyTextureToBuffer({ texture: luts.transmittance }, { buffer: into, bytesPerRow: 256 * 8 }, [64, 1]);
        device.pushErrorScope("validation");
        device.queue.submit([encoder.finish()]);
        const error = await device.popErrorScope();
        into.destroy();
        return error === null;
    };
    const tables = own.luts;
    expect(await copied(tables)).toBe(true);
    own.destroy();
    theirs.destroy();
    expect(await copied(tables)).toBe(false);
    expect(await copied(given)).toBe(true);
    given.destroy();
});

/** Takes `params` over and resolves them: whether a table or the volume was rebuilt. */
async function resolved(sky: SkyPass, params: Parameters<SkyPass["update"]>[0]) {
    sky.update(params);
    return sky.prepare();
}

test("prepare() rebuilds past the tolerance and not below it, and says so", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    const sky = await createSkyPass(device, { luts, output: "scene", aerialPerspective: true, moonlight: true });
    const camera = cameraAt(100);
    expect(await resolved(sky, { sunDirection: sunAt(20), camera })).toBe(true);
    const first = (await sky.readLights()).sunIlluminance;
    expect(await resolved(sky, { sunDirection: sunAt(20), camera })).toBe(false);
    // A thousandth of a degree, a centimeter: below the tolerance, the tables and the lights stand.
    expect(await resolved(sky, { sunDirection: sunAt(20.001), camera: cameraAt(100.01) })).toBe(false);
    expect((await sky.readLights()).sunIlluminance).toEqual(first);
    // Past it the Sun's table is rebuilt, the lights follow.
    expect(await resolved(sky, { sunDirection: sunAt(20.02) })).toBe(true);
    expect((await sky.readLights()).sunIlluminance[2]).toBeGreaterThan(first[2]);
    expect(await resolved(sky, { camera: cameraAt(101) })).toBe(true);
    // The camera turned: the aerial perspective volume alone. Its exposure: the lights alone, no table.
    const turned = [0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0];
    expect(await resolved(sky, { camera: cameraAt(101, { inverseViewProjection: turned }) })).toBe(true);
    expect(await resolved(sky, { camera: cameraAt(101, { inverseViewProjection: turned, ev100: 9 }) })).toBe(false);
    expect((await sky.readLights()).exposure).toBeCloseTo(1 / (1.2 * 2 ** 9), 9);
    // The Moon's table with its light; gone again, the volume is rebuilt without it.
    expect(await resolved(sky, { moonDirection: sunAt(40), moonIlluminance: 0.2 })).toBe(true);
    expect(await resolved(sky, { moonIlluminance: 0.2 })).toBe(false);
    expect(await resolved(sky, { moonIlluminance: 0 })).toBe(true);
    sky.destroy();

    // Exact, every change rebuilds.
    const exact = await createSkyPass(device, {
        luts,
        output: "scene",
        rebuildTolerance: { degrees: 0, heightRatio: 0 },
    });
    expect(await resolved(exact, { sunDirection: sunAt(20), camera })).toBe(true);
    expect(await resolved(exact, { sunDirection: sunAt(20.0001) })).toBe(true);
    expect(await resolved(exact, { sunDirection: sunAt(20.0001) })).toBe(false);
    exact.destroy();
    luts.destroy();
});

test("the quality levels set the tables' sizes and what the sky pass leaves out", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    for (const quality of ["low", "medium", "high", "ultra"] as const) {
        const luts = await precomputeAtmosphere(device, { quality });
        expect(luts.config).toEqual(TEXTURE_CONFIGS[quality]);
        expect(luts.quality).toBe(quality);
        const sky = await createSkyPass(device, { luts, output: "scene" });
        sky.update({ sunDirection: sunAt(30), camera: cameraAt(10) });
        const lights = await sky.readLights();
        // The sky lights the ground at every level; the Sun's light is the same at each, within the tables.
        expect(lights.skyIrradiance[2]).toBeGreaterThan(1000);
        expect(lights.sunIlluminance[1] / 100_000).toBeCloseTo(0.87, 1);
        sky.destroy();
        luts.destroy();
    }
    const own = await precomputeAtmosphere(device, { config: TEXTURE_CONFIGS.low });
    expect(own.quality).toBeNull();
    own.destroy();
});

test("the requirements name every limit the passes use, within WebGPU's defaults", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { requiredLimits } = dunstkreisRequirements({
        format: "rgba8unorm",
        outputSize: 3840,
        aerialPerspective: true,
    });
    expect(requiredLimits.maxBindingsPerBindGroup).toBe(12);
    expect(requiredLimits.maxSampledTexturesPerShaderStage).toBe(6);
    expect(requiredLimits.maxStorageTexturesPerShaderStage).toBe(2);
    expect(requiredLimits.maxStorageBuffersPerShaderStage).toBe(2);
    expect(requiredLimits.maxUniformBuffersPerShaderStage).toBe(4);
    // WebGPU's default limits, which every device has.
    const defaults: Record<string, number> = {
        maxBindGroups: 4,
        maxBindingsPerBindGroup: 1000,
        maxUniformBuffersPerShaderStage: 12,
        maxSampledTexturesPerShaderStage: 16,
        maxSamplersPerShaderStage: 16,
        maxStorageBuffersPerShaderStage: 8,
        maxStorageTexturesPerShaderStage: 4,
        maxComputeInvocationsPerWorkgroup: 256,
        maxComputeWorkgroupSizeX: 256,
        maxComputeWorkgroupStorageSize: 16384,
        maxTextureDimension2D: 8192,
        maxTextureDimension3D: 2048,
    };
    for (const [name, value] of Object.entries(requiredLimits))
        expect(value, name).toBeLessThanOrEqual(defaults[name] ?? -1);
});

test("the tables take the haze by name or by its values, in place of the model's", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const clear = await precomputeAtmosphere(device);
    const urban = await precomputeAtmosphere(device, { aerosols: "urban" });
    const thick = await precomputeAtmosphere(device, { aerosols: { opticalDepth: 0.2 } });
    expect(urban.model.mie).toEqual(aerosolLayer(clear.model.wavelengths, AEROSOL_TYPES.urban));
    expect(thick.model.mie).toEqual(aerosolLayer(clear.model.wavelengths, { opticalDepth: 0.2 }));
    expect(urban.model.rayleigh).toBe(clear.model.rayleigh);
    await expect(precomputeAtmosphere(device, { aerosols: "smog" as never })).rejects.toThrow(/aerosols "smog"/);
});

test("memoryBytes counts what each pass owns, its own tables with the sky pass, and 0 once destroyed", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    // Transmittance 256x64 and multiple scattering 128x64 of rgba16float, the 192-byte model.
    expect(luts.memoryBytes).toBe((256 * 64 + 128 * 64) * 8 + 192);
    const shared = await createSkyPass(device, { luts });
    const own = await createSkyPass(device);
    const full = await createSkyPass(device, { luts, moonlight: true, aerialPerspective: true });
    // The sky view 128x256 and the aureole's 32x512 table, half floats; the parameters, the camera, the meter's 4096
    // samples with its horizon and a float per row of the table, the lights and their staging.
    const tables = 128 * 256 * 8 + 32 * 512 * 8;
    expect(shared.memoryBytes).toBe(tables + 208 + 128 + (48 + 32 * 16 + 4096 * 8 + 4 * 256) + 80 + 80);
    expect(own.memoryBytes).toBe(shared.memoryBytes + luts.memoryBytes);
    // The Moon's view and table, and two 32x32x32 volumes of half floats.
    expect(full.memoryBytes - shared.memoryBytes).toBe(128 * 256 * 8 + 32 * 512 * 8 + 2 * 32 ** 3 * 8);
    const cube = await shared.createCubePass();
    const shimmer = await createShimmerPass(device);
    const grid = await createGroundGridPass(device);
    expect(cube.memoryBytes).toBe(0);
    expect(shimmer.memoryBytes).toBeGreaterThan(0);
    grid.textureLike(
        device.createTexture({ size: [8, 4], format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING }),
    );
    expect(grid.memoryBytes).toBeGreaterThanOrEqual(8 * 4 * 4);
    for (const pass of [shared, own, full, shimmer, grid]) {
        pass.destroy();
        expect(pass.memoryBytes).toBe(0);
    }
    luts.destroy();
    expect(luts.memoryBytes).toBe(0);
});

test("updates only mark: one build at the next encode or prepare(), either drawing the same, bit for bit", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    const builds: string[] = [];
    const watch = (encoder: GPUCommandEncoder) =>
        new Proxy(encoder, {
            get(target, property) {
                if (property === "beginComputePass")
                    return (descriptor: GPUComputePassDescriptor) => {
                        builds.push(descriptor.label ?? "");
                        return target.beginComputePass(descriptor);
                    };
                const value = Reflect.get(target, property, target);
                return typeof value === "function" ? value.bind(target) : value;
            },
        });
    const counting = new Proxy(device, {
        get(target, property) {
            if (property === "createCommandEncoder")
                return (descriptor?: GPUCommandEncoderDescriptor) => watch(target.createCommandEncoder(descriptor));
            const value = Reflect.get(target, property, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
    const rebuilt = () => builds.filter((label) => label === "dunstkreis:skyView").length;
    device.pushErrorScope("validation");
    const options = { luts, output: "scene", format: "rgba32float", aerialPerspective: true } as const;
    const [ahead, lazy] = [await createSkyPass(counting, options), await createSkyPass(counting, options)];
    const size = 32;
    const draw = async (sky: SkyPass) => {
        const target = device.createTexture({
            size: [size, size],
            format: "rgba32float",
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
        });
        const staging = device.createBuffer({ size: size * size * 16, usage: GPUBufferUsage.COPY_DST | 1 });
        const encoder = watch(device.createCommandEncoder());
        sky.encode(encoder, target);
        encoder.copyTextureToBuffer({ texture: target }, { buffer: staging, bytesPerRow: size * 16 }, [size, size]);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const pixels = new Float32Array(staging.getMappedRange().slice(0));
        staging.destroy();
        target.destroy();
        return pixels;
    };
    for (const sky of [ahead, lazy]) {
        expect(sky.dirty).toBe(true);
        for (const altitude of [10, 15, 20]) sky.update({ sunDirection: sunAt(altitude), camera: cameraAt(10) });
        expect(sky.dirty).toBe(true);
    }
    expect(rebuilt()).toBe(0);
    expect(await ahead.prepare()).toBe(true);
    expect(ahead.dirty).toBe(false);
    expect(rebuilt()).toBe(1);
    const prepared = await draw(ahead);
    const drawn = await draw(lazy);
    expect(rebuilt()).toBe(2);
    expect(lazy.dirty).toBe(false);
    expect(drawn).toEqual(prepared);
    // Below the tolerance nothing is rebuilt, and the exposure alone writes the uniforms: not dirty.
    lazy.update({ sunDirection: sunAt(20.001) });
    lazy.update({ camera: cameraAt(10, { ev100: 9 }) });
    expect(lazy.dirty).toBe(true);
    expect(await lazy.prepare()).toBe(false);
    lazy.update({ camera: cameraAt(10, { ev100: 9 }) });
    expect(lazy.dirty).toBe(false);
    // An update after prepare() was called is not lost: the later state wins.
    const pending = ahead.prepare();
    ahead.update({ sunDirection: sunAt(30) });
    expect(ahead.dirty).toBe(true);
    expect(await pending).toBe(false);
    expect(ahead.dirty).toBe(true);
    expect(await ahead.prepare()).toBe(true);
    // Destroyed with a prepare() outstanding: no throw later.
    const late = await createSkyPass(device, options);
    late.update({ sunDirection: sunAt(40) });
    const outstanding = late.prepare();
    late.destroy();
    await outstanding;
    expect(late.dirty).toBe(false);
    await device.queue.onSubmittedWorkDone();
    expect(await device.popErrorScope()).toBeNull();
    for (const sky of [ahead, lazy]) sky.destroy();
    luts.destroy();
});
