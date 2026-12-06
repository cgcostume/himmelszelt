import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { createStarsPassWith, loadCatalog, loadConstellations, type StarsParams } from "../dist-internal/internal.js";
import { gpuDevice } from "./gpu.js";

// The loaders fetch; here the package's files come off the disk.
globalThis.fetch = (async (url: string | URL) =>
    new Response(readFileSync(url instanceof URL ? url : new URL(url)))) as typeof fetch;

const SIZE = 256;
// Every identifier the lines bring, none of which a pass without them may compile.
const LINE_CODE = /shLine|shPieces|ShPiece|SH_LINE|shComposeLines/;

/** Orion, 60° wide, looking east with the sky turned so 5h 35m, -5° stands there. */
function orion(): Partial<StarsParams> {
    const [ra, de] = [(83.8 * Math.PI) / 180, (-5 * Math.PI) / 180];
    const d = [Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)];
    const across = Math.hypot(d[0] ?? 0, d[1] ?? 0);
    const e2 = [-(d[1] ?? 0) / across, (d[0] ?? 0) / across, 0];
    const e3 = [-(d[2] ?? 0) * (e2[1] ?? 0), (d[2] ?? 0) * (e2[0] ?? 0), across];
    const t = Math.tan(Math.PI / 6);
    return {
        skyRotation: new Float32Array([0, 1, 2].flatMap((j) => [d[j] ?? 0, e2[j] ?? 0, e3[j] ?? 0])),
        camera: {
            inverseViewProjection: new Float32Array([0, -t, 0, 0, 0, 0, t, 0, 0, 0, 0, 1, 1, 0, 0, 0]),
            size: [SIZE, SIZE],
            ev100: -6,
        },
    };
}

/** The device, recording what it is asked to make and which buffers are destroyed again. */
function recording(device: GPUDevice) {
    const buffers = new Map<GPUBuffer, { label: string; size: number; freed: boolean }>();
    const modules: { label: string; code: string }[] = [];
    const pipelines: string[] = [];
    const counting = new Proxy(device, {
        get(target, property) {
            if (property === "createBuffer")
                return (descriptor: GPUBufferDescriptor) => {
                    const buffer = target.createBuffer(descriptor);
                    const entry = { label: descriptor.label ?? "", size: descriptor.size, freed: false };
                    buffers.set(buffer, entry);
                    const destroy = buffer.destroy.bind(buffer);
                    buffer.destroy = () => {
                        entry.freed = true;
                        destroy();
                    };
                    return buffer;
                };
            if (property === "createShaderModule")
                return (descriptor: GPUShaderModuleDescriptor) => {
                    modules.push({ label: descriptor.label ?? "", code: descriptor.code });
                    return target.createShaderModule(descriptor);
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
    const alive = (pattern: RegExp) =>
        [...buffers.values()].filter((b) => !b.freed && pattern.test(b.label)).reduce((sum, b) => sum + b.size, 0);
    return { counting, buffers, modules, pipelines, alive };
}

/** The largest difference between two pictures, relative to the brighter of each pair of channels: the order the
 *  stars of a tile are summed in, which atomics decide, moves the last bit. */
function apart(a: Float32Array, b: Float32Array): number {
    let most = 0;
    for (let i = 0; i < a.length; i++)
        most = Math.max(
            most,
            Math.abs((a[i] ?? 0) - (b[i] ?? 0)) / Math.max(Math.abs(a[i] ?? 0), Math.abs(b[i] ?? 0), 1e-9),
        );
    return most;
}

/** Draws a frame of `pass` into a float target and returns its pixels and the passes it began. */
async function frame(device: GPUDevice, pass: Awaited<ReturnType<typeof createStarsPassWith>>) {
    const target = device.createTexture({
        size: [SIZE, SIZE],
        format: "rgba32float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const read = device.createBuffer({
        size: SIZE * SIZE * 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    const passes: string[] = [];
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
    encoder.copyTextureToBuffer({ texture: target }, { buffer: read, bytesPerRow: SIZE * 16 }, [SIZE, SIZE]);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const pixels = new Float32Array(read.getMappedRange().slice(0));
    read.unmap();
    read.destroy();
    target.destroy();
    return { pixels, passes };
}

test("switched off, the lines make no buffer and no pipeline, and the compose pass holds none of their code", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const [catalog, constellations] = [await loadCatalog(), await loadConstellations()];
    const made = recording(device);
    const options = { output: "scene", format: "rgba32float" } as const;
    const set = { catalog, faint: null, deep: null, depth: null };
    const pass = await createStarsPassWith(made.counting, { ...options, constellations }, { set });
    const plain = await createStarsPassWith(device, options, { set });
    pass.update(orion());
    plain.update(orion());
    const lineBuffers = /line/i;
    const off = [
        { constellations: false },
        { constellations: { names: null, opacity: 0 } },
        { constellations: { names: [] } },
    ] as const;
    for (const params of off) {
        pass.update(params);
        const drawn = await frame(device, pass);
        expect(drawn.passes).not.toContain("sternenheer:lines");
        expect(made.alive(lineBuffers)).toBe(0);
        // The same picture as a pass that never got the lines.
        expect(apart(drawn.pixels, (await frame(device, plain)).pixels)).toBeLessThan(1e-5);
    }
    expect([...made.buffers.values()].filter((b) => lineBuffers.test(b.label))).toEqual([]);
    expect(made.pipelines.filter((label) => lineBuffers.test(label))).toEqual([]);
    expect(made.modules.filter(({ code }) => LINE_CODE.test(code)).map(({ label }) => label)).toEqual([]);
    const compose = made.modules.find(({ label }) => label === "sternenheer:compose");
    expect(compose?.code).toContain("fn shCompose(");
    expect(compose?.code).not.toMatch(/@binding\((9|10|11|17)\)/);

    // On, the lines come with their own buffers and pipelines, and draw over the stars.
    pass.update({ constellations: { names: ["Ori"], opacity: 0.5 } });
    const on = await frame(device, pass);
    expect(on.passes).toContain("sternenheer:lines");
    expect(made.alive(lineBuffers)).toBeGreaterThan(0);
    expect(made.pipelines).toContain("sternenheer:composeLines");
    const without = (await frame(device, plain)).pixels;
    let [brighter, darker] = [0, 0];
    for (let i = 0; i < without.length; i++) {
        const [a, b] = [on.pixels[i] ?? 0, without[i] ?? 0];
        if (a > b * (1 + 1e-5) + 1e-9) brighter++;
        if (a < b * (1 - 1e-5) - 1e-9) darker++;
    }
    expect(brighter).toBeGreaterThan(100);
    expect(darker).toBe(0);

    // Off again, the buffers go, and the pipelines are kept for the next time.
    const compiled = made.pipelines.length;
    pass.update({ constellations: { names: [] } });
    await frame(device, pass);
    expect(made.alive(lineBuffers)).toBe(0);
    pass.update({ constellations: { names: null } });
    expect((await frame(device, pass)).passes).toContain("sternenheer:lines");
    expect(made.pipelines.length).toBe(compiled);
    await device.queue.onSubmittedWorkDone();
    pass.destroy();
    plain.destroy();
});

test("updates only mark: prepare() compiles the lines ahead, once, and encode without it draws the same", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const [catalog, constellations] = [await loadCatalog(), await loadConstellations()];
    const set = { catalog, faint: null, deep: null, depth: null };
    const options = { output: "scene", format: "rgba32float", constellations } as const;
    device.pushErrorScope("validation");
    const ahead = recording(device);
    const behind = recording(device);
    const prepared = await createStarsPassWith(ahead.counting, options, { set });
    const lazy = await createStarsPassWith(behind.counting, options, { set });
    const lines = (made: ReturnType<typeof recording>) => made.pipelines.filter((label) => /line/i.test(label)).length;
    for (const pass of [prepared, lazy]) {
        pass.update(orion());
        expect(pass.dirty).toBe(false);
        for (const opacity of [0.2, 0.4, 0.5]) pass.update({ constellations: { names: ["Ori"], opacity } });
        expect(pass.dirty).toBe(true);
    }
    expect(lines(ahead) + lines(behind)).toBe(0);

    // An update while prepare() runs is not lost: the later state wins, and it stays dirty until resolved.
    const running = prepared.prepare();
    prepared.update({ constellations: { names: null } });
    expect(prepared.dirty).toBe(true);
    expect(await running).toBe(false);
    expect(prepared.dirty).toBe(false);
    expect(await prepared.prepare()).toBe(false);
    expect(lines(ahead)).toBe(2);
    for (const pass of [prepared, lazy]) pass.update({ constellations: { names: ["Ori"] } });
    const [a, b] = [await frame(device, prepared), await frame(device, lazy)];
    expect(lines(ahead)).toBe(2);
    expect(lines(behind)).toBe(2);
    expect(lazy.dirty).toBe(false);
    // Not bit for bit: the lines' pieces of a tile are blended in the order atomics give, so even two frames of one
    // pass differ where pieces overlap, a few dozen values here; without the lines only the last bit moves.
    const moved = (x: Float32Array, y: Float32Array) => x.filter((v, i) => v !== y[i]).length;
    expect(moved(a.pixels, b.pixels)).toBeLessThan(200);
    prepared.update({ constellations: false });
    lazy.update({ constellations: false });
    expect(apart((await frame(device, prepared)).pixels, (await frame(device, lazy)).pixels)).toBeLessThan(1e-5);

    // A pass destroyed while it prepares does not throw later.
    const late = await createStarsPassWith(device, options, { set });
    late.update({ ...orion(), constellations: { names: ["Ori"], opacity: 0.5 } });
    const pending = late.prepare();
    late.destroy();
    expect(await pending).toBe(false);
    expect(late.dirty).toBe(false);
    await device.queue.onSubmittedWorkDone();
    expect(await device.popErrorScope()).toBeNull();
    prepared.destroy();
    lazy.destroy();
});
