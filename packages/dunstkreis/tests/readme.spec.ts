// The README's quick start, run as a user would run it against the built package, into a canvas of this test's own.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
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

test("the README's quick start runs and draws a sky with the Sun in it", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    expect(quickStart).toContain("createSkyPass");
    const body = quickStart.replace(/import \{([^}]*)\} from "([^"]+)";/g, (_, names: string, from: string) => {
        if (from !== "@himmelszelt/dunstkreis") throw new Error(`the README imports ${from}`);
        return `const {${names}} = entries;`;
    });
    // A canvas as the example asks for it: what it is configured with, and the texture it hands out.
    const [width, height] = [96, 64];
    let configured: GPUCanvasConfiguration | null = null;
    let texture: GPUTexture | null = null;
    const context = {
        configure(configuration: GPUCanvasConfiguration) {
            configured = configuration;
            const usage = configuration.usage ?? 0;
            texture = device.createTexture({
                size: [width, height],
                format: configuration.format,
                usage: usage | GPUTextureUsage.COPY_SRC,
            });
        },
        getCurrentTexture: () => texture,
    };
    const canvas = { width, height, getContext: () => context };
    device.pushErrorScope("validation");
    await new AsyncFunction("entries", "device", "canvas", body)(main, device, canvas);
    expect(await device.popErrorScope()).toBeNull();
    expect((configured as GPUCanvasConfiguration | null)?.format).toBe("rgba8unorm");
    if (!texture) throw new Error("the quick start configured no canvas");

    const staging = device.createBuffer({
        size: 256 * 4 * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture }, { buffer: staging, bytesPerRow: 256 * 4 }, [width, height]);
    device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const pixels = new Uint8Array(staging.getMappedRange().slice(0));
    const at = (x: number, y: number) => [...pixels.subarray((y * 256 + x) * 4, (y * 256 + x) * 4 + 4)];
    // The camera looks at the Sun, half a pixel wide here: near white in the middle, sky blue at the top's corner,
    // opaque everywhere.
    const [sun, sky] = [at(width / 2, height / 2), at(2, 2)];
    expect(Math.min(...sun.slice(0, 3))).toBeGreaterThan(200);
    expect(sun[0] as number).toBeGreaterThan(sky[0] as number);
    expect(sky[2] as number).toBeGreaterThan(sky[0] as number);
    expect(sky[2] as number).toBeGreaterThan(40);
    expect(sky[3]).toBe(255);
    staging.destroy();
    (texture as GPUTexture).destroy();
});

test("every name the README's examples import is an export of the built package", () => {
    expect(examples.length).toBeGreaterThan(0);
    for (const code of examples)
        for (const [, names, from] of code.matchAll(/import \{([^}]*)\} from "(@himmelszelt\/dunstkreis[^"]*)"/g))
            for (const name of (names ?? "").split(",").map((n) => n.trim()))
                expect(
                    Object.keys(from === "@himmelszelt/dunstkreis" ? main : wgsl),
                    `${name} in the README`,
                ).toContain(name);
});

test("every export, of values, types and WGSL strings, is named in the README", () => {
    const types = [...declarations.matchAll(/export (?:type )?\{([^}]*)\}/g)]
        .flatMap((m) => (m[1] ?? "").split(","))
        .map(
            (n) =>
                n
                    .trim()
                    .replace(/^type /, "")
                    .split(" as ")
                    .pop() ?? "",
        )
        .filter(Boolean);
    const names = [...Object.keys(main), ...Object.keys(wgsl), ...types];
    expect(names.filter((name) => !new RegExp(`\\b${name}\\b`).test(readme))).toEqual([]);
});
