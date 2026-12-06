// The README against the built package: every export named, every name its examples import an export, and its quick
// start run as a user would run it, into a canvas of this test's own, the package's files off the disk.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import * as main from "../dist/index.js";
import * as wgsl from "../dist/wgsl.js";
import { gpuDevice } from "./gpu.js";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const declarations = readFileSync(new URL("../dist/index.d.ts", import.meta.url), "utf8");
const examples = [...readme.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1] ?? "");
const quickStart = /## Quick start\n\n```js\n([\s\S]*?)```/.exec(readme)?.[1] ?? "";
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (
    ...args: string[]
) => (...values: unknown[]) => Promise<void>;

test("every export of both entries, values and types, is named in the README", () => {
    const types = /export type \{([^}]*)\}/.exec(declarations)?.[1]?.split(",") ?? [];
    const names = [...Object.keys(main), ...Object.keys(wgsl), ...types.map((t) => t.trim().split(" as ").pop() ?? "")];
    expect(names.length).toBeGreaterThan(60);
    const missing = names.filter((name) => name && !new RegExp(`\\b${name}\\b`).test(readme));
    expect(missing).toEqual([]);
});

test("every name the README's examples import from the package is an export of it", () => {
    expect(examples.length).toBeGreaterThan(0);
    for (const code of examples)
        for (const [, names, from] of code.matchAll(/import \{([^}]*)\} from "(@himmelszelt\/sternenheer[^"]*)"/g))
            for (const name of (names ?? "").split(",").map((n) => n.trim()))
                expect(Object.keys(from === "@himmelszelt/sternenheer" ? main : wgsl), name).toContain(name);
});

test("the README's quick start runs and draws stars, the Milky Way's bitmap closed after its upload", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    expect(quickStart).toContain("createStarsPass");
    const body = quickStart.replace(/import \{([^}]*)\} from "([^"]+)";/g, (_, names: string, from: string) => {
        if (from !== "@himmelszelt/sternenheer") throw new Error(`the README imports ${from}`);
        return `const {${names}} = entries;`;
    });
    const [realFetch, realBitmap] = [globalThis.fetch, globalThis.createImageBitmap];
    globalThis.fetch = (async (url: string | URL) =>
        new Response(readFileSync(url instanceof URL ? url : new URL(url)))) as typeof fetch;
    // Node has no image decoder: sharp's pixels as a bitmap, which tells whether it was closed.
    let closed = 0;
    globalThis.createImageBitmap = (async (blob: Blob) => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        const pixels = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        return { width: info.width, height: info.height, data: pixels, close: () => closed++ };
    }) as unknown as typeof createImageBitmap;
    const [width, height] = [128, 96];
    let texture: GPUTexture | null = null;
    const context = {
        configure(configuration: GPUCanvasConfiguration) {
            const usage = (configuration.usage ?? 0) | GPUTextureUsage.COPY_SRC;
            texture = device.createTexture({ size: [width, height], format: configuration.format, usage });
        },
        getCurrentTexture: () => texture,
    };
    const canvas = { width, height, getContext: () => context };
    try {
        device.pushErrorScope("validation");
        await new AsyncFunction("entries", "device", "canvas", body)(main, device, canvas);
        expect(await device.popErrorScope()).toBeNull();
    } finally {
        globalThis.fetch = realFetch;
        globalThis.createImageBitmap = realBitmap;
    }
    expect(closed).toBe(1);
    if (!texture) throw new Error("the quick start configured no canvas");
    const staging = device.createBuffer({
        size: 512 * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture }, { buffer: staging, bytesPerRow: 512 }, [width, height]);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const pixels = new Uint8Array(staging.getMappedRange().slice(0));
    let [lit, opaque] = [0, 0];
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const at = y * 512 + x * 4;
            if (Math.max(pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0) > 8) lit++;
            if (pixels[at + 3] === 255) opaque++;
        }
    expect(lit).toBeGreaterThan(20);
    expect(opaque).toBe(width * height);
    staging.destroy();
    (texture as GPUTexture).destroy();
});
