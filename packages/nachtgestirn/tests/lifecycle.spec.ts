// The pass and the maps over their life: the pipelines fixed to a frame's flags against the one for every frame, the
// memory the pass owns, the maps' mip levels, and loading the maps as a browser does, with what it closes.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { createMoonMaps, loadMoonMaps, MOON_MAPS } from "../dist/index.js";
import { gpuDevice } from "./gpu.js";
import { passOf, render, settled, shimImages, VIEWS } from "./reference.js";

const named = (name: string) => VIEWS.find((v) => v.name === name) as (typeof VIEWS)[number];

test("the pipelines fixed to a frame's flags draw as the one for every frame, the first frames' pipeline", async () => {
    test.setTimeout(120_000);
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    for (const name of ["full", "terminator", "eclipse-partial", "horizon"]) {
        const v = named(name);
        const pass = await passOf(device, v);
        const first = await render(device, v, pass);
        const later = await settled(device, v, pass);
        let [differ, most] = [0, 0];
        for (let i = 0; i < first.length; i++) {
            const d = Math.abs((first[i] as number) - (later[i] as number));
            if (d > 0) differ++;
            most = Math.max(most, d);
        }
        // Both round alike but for the last bits, which textured detail can lift to a few steps in a few pixels.
        expect(most, name).toBeLessThanOrEqual(8);
        expect(differ / first.length, name).toBeLessThan(0.01);
        pass.destroy();
    }
});

test("the pass counts the memory it owns: the ring, the shadow map once drawn, nothing destroyed", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const v = named("terminator");
    const pass = await passOf(device, v);
    // The ring of 64 uniform slots, 160 KiB, and the 1 by 1 placeholders.
    const fresh = pass.memoryBytes;
    expect(fresh).toBeGreaterThanOrEqual(160 * 1024);
    expect(fresh).toBeLessThan(161 * 1024);
    await render(device, v, pass);
    // The 900 px disc's terminator throws shadows: a map for them, within the default budget of 16 MiB.
    const drawn = pass.memoryBytes;
    expect(drawn).toBeGreaterThan(fresh + 64 * 1024);
    expect(drawn - fresh).toBeLessThanOrEqual(16 * 1024 * 1024 + 256 * 64 * 4);
    pass.destroy();
    expect(pass.memoryBytes).toBe(0);
    expect(() => pass.encode(device.createCommandEncoder(), {} as GPUTexture)).toThrow();
});

/** Each texel of `level` as floats, by a compute pass, since the maps' textures cannot be copied from. */
async function levelOf(device: GPUDevice, texture: GPUTexture, level: number) {
    const [width, height] = [Math.max(1, texture.width >> level), Math.max(1, texture.height >> level)];
    const code = `
        @group(0) @binding(0) var source: texture_2d<f32>;
        @group(0) @binding(1) var<storage, read_write> values: array<vec4f>;
        @compute @workgroup_size(1) fn main(@builtin(global_invocation_id) id: vec3u) {
            values[id.y * ${width}u + id.x] = textureLoad(source, id.xy, ${level});
        }`;
    const pipeline = device.createComputePipeline({
        layout: "auto",
        compute: { module: device.createShaderModule({ code }), entryPoint: "main" },
    });
    const size = width * height * 16;
    const values = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const staging = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    const entries = [
        { binding: 0, resource: texture.createView() },
        { binding: 1, resource: { buffer: values } },
    ];
    pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries }));
    pass.dispatchWorkgroups(width, height);
    pass.end();
    encoder.copyBufferToBuffer(values, 0, staging, 0, size);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const floats = new Float32Array(staging.getMappedRange()).slice();
    staging.unmap();
    for (const buffer of [values, staging]) buffer.destroy();
    return { width, at: (x: number, y: number) => [...floats.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)] };
}

// An image as Dawn's shim takes it: its bytes.
const image = (width: number, height: number, texel: (x: number, y: number) => readonly number[]) => {
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(texel(x, y), (y * width + x) * 4);
    return { width, height, data, close() {} } as unknown as ImageBitmap;
};

test("the color map's levels average light, not its sRGB codes; the relief's keep each peak's height", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    shimImages(device);
    // Black and white columns; flat ground at the mean radius, but for one peak 2 km high.
    const color = image(16, 8, (x) => (x % 2 ? [255, 255, 255, 255] : [0, 0, 0, 255]));
    const halfMeters = (x: number, y: number) => 20_000 + (x === 5 && y === 2 ? 4000 : 0);
    const heights = image(16, 8, (x, y) => [halfMeters(x, y) >> 8, halfMeters(x, y) & 255, 0, 255]);
    const maps = createMoonMaps(device, { color, heights });
    expect(maps.color.mipLevelCount).toBe(5);
    // Half the light, 0.5 linear, is 188 of 255 in sRGB; averaging the codes would give 128.
    const gray = (await levelOf(device, maps.color, 1)).at(3, 2);
    for (const c of [0, 1, 2]) expect(Math.abs((gray[c] as number) * 255 - 187.5)).toBeLessThan(1.5);
    const relief = maps.relief as GPUTexture;
    const level1 = await levelOf(device, relief, 1);
    expect(level1.at(2, 1)[3]).toBeCloseTo(2, 2);
    expect(level1.at(2, 1)[0]).toBeCloseTo(0.5, 2);
    const top = await levelOf(device, relief, relief.mipLevelCount - 1);
    expect(top.at(0, 0)[3]).toBeCloseTo(2, 2);
    expect(level1.at(6, 3)[3]).toBeCloseTo(0, 3);
    maps.destroy();
});

test("loadMoonMaps reports its progress, closes both images, and closes them when a file does not come", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    shimImages(device);
    const [fetchBefore, bitmapBefore] = [globalThis.fetch, globalThis.createImageBitmap];
    const closed: string[] = [];
    let missing: string | null = null;
    // A browser's fetch and decoder over the package's files: the bytes in pieces, an image whose close is heard.
    globalThis.fetch = (async (url: string | URL) => {
        if (String(url) === missing) return new Response(null, { status: 404 });
        const bytes = readFileSync(fileURLToPath(url));
        const body = new ReadableStream({
            start(controller) {
                for (let at = 0; at < bytes.length; at += 8192) controller.enqueue(bytes.subarray(at, at + 8192));
                controller.close();
            },
        });
        return new Response(body, { headers: { "content-type": "image/webp", "content-length": `${bytes.length}` } });
    }) as typeof fetch;
    const sharp = (await import("sharp")).default;
    globalThis.createImageBitmap = (async (blob: Blob) => {
        const { data, info } = await sharp(Buffer.from(await blob.arrayBuffer()))
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
        const name = `${info.width}x${info.height} ${closed.length}`;
        return { width: info.width, height: info.height, data: new Uint8Array(data), close: () => closed.push(name) };
    }) as unknown as typeof createImageBitmap;
    try {
        const files = MOON_MAPS["512"];
        const heard: [number, number][] = [];
        const maps = await loadMoonMaps(device, files, { onProgress: (loaded, total) => heard.push([loaded, total]) });
        const total = ["color", "heights"]
            .map((k) => readFileSync(fileURLToPath(files[k as "color"])).length)
            .reduce((a, b) => a + b);
        expect(heard.length).toBeGreaterThan(2);
        expect(heard.at(-1)).toEqual([total, total]);
        expect(heard.every(([loaded, of], i) => of === total && loaded >= (heard[i - 1]?.[0] ?? 0))).toBe(true);
        expect(closed.length).toBe(2);
        expect(maps.relief).not.toBeNull();
        maps.destroy();
        // The heights do not come: the error names the file and its status, and the color map is closed anyway.
        closed.length = 0;
        missing = String(files.heights);
        await expect(loadMoonMaps(device, files)).rejects.toThrow(/moon-height-seen-512\.webp gave 404/);
        expect(closed.length).toBe(1);
    } finally {
        globalThis.fetch = fetchBefore;
        globalThis.createImageBitmap = bitmapBefore;
    }
});
