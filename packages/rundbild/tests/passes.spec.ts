import { expect, test } from "@playwright/test";
import { decodeRgbe, encodeRgbe } from "../src/rgbe.js";
import { workgroupSum } from "../src/wgsl/reduce.js";
import { compileWgsl, fromHalf, gpuDevice, wgslSource } from "./gpu.js";

const OUTPUT = "@group(1) @binding(0) var rbOutput: texture_storage_2d<rgba16float, write>;";

test("the irradiance pass compiles from its declared fragments", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const code = [
        workgroupSum(64, false),
        ...["cube", "spiral", "lighting", "finite", "irradiance"].map(wgslSource),
    ].join("\n");
    expect(await compileWgsl(device, code)).toEqual([]);
});

test("the specular, split-sum and mip passes and the lighting snippet compile from their declared fragments", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const mipOutput = "@group(1) @binding(0) var rbMipOutput: texture_storage_2d_array<rgba32float, write>;";
    expect(
        await compileWgsl(
            device,
            [workgroupSum(64, false), wgslSource("cube"), wgslSource("finite"), wgslSource("specular.comp")].join("\n"),
        ),
    ).toEqual([]);
    expect(await compileWgsl(device, wgslSource("splitsum.comp"))).toEqual([]);
    expect(await compileWgsl(device, [wgslSource("cube"), mipOutput, wgslSource("mip.comp")].join("\n"))).toEqual([]);
    expect(await compileWgsl(device, wgslSource("lighting"))).toEqual([]);
});

test("the panorama pass compiles from its declared fragments", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const code = [
        wgslSource("cube"),
        wgslSource("panorama"),
        OUTPUT,
        wgslSource("finite"),
        wgslSource("panorama.comp"),
    ];
    expect(await compileWgsl(device, code.join("\n"))).toEqual([]);
});

test("the ground's directions compile", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    expect(await compileWgsl(device, wgslSource("ground"))).toEqual([]);
});

test("a Radiance HDR file holds a shared exponent per pixel, from the top row down", () => {
    const bytes = encodeRgbe(new Float32Array([1, 0.5, 0.25, 1, 0, 0, 0, 1]), 2, 1);
    const header = "#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 2\n";
    expect(new TextDecoder().decode(bytes.subarray(0, header.length))).toBe(header);
    // 1 = 0.5 * 2^1: the mantissas times 256 over 2^1, the exponent offset by 128.
    expect([...bytes.subarray(header.length)]).toEqual([128, 64, 32, 129, 0, 0, 0, 0]);
});

test("a Radiance HDR file reads as half floats, rounded to the nearest and held at 65504", () => {
    const pixels = new Float32Array([1, 0.5, 0.25, 1, 100000, 3e-5, 0, 1]);
    const file = encodeRgbe(pixels, 2, 1);
    const floats = decodeRgbe(file);
    const halves = decodeRgbe(file, { half: true });
    expect(halves.pixels).toBeInstanceOf(Uint16Array);
    expect([halves.width, halves.height]).toEqual([2, 1]);
    const back = Array.from(halves.pixels, fromHalf);
    back.forEach((v, i) => {
        const f = Math.min(floats.pixels[i] as number, 65504);
        expect(Math.abs(v - f)).toBeLessThanOrEqual(Math.max(Math.abs(f) * 2 ** -11, 2 ** -25));
    });
    expect(back[4]).toBe(65504);
    expect(halves.pixels[3]).toBe(0x3c00);
});

test("a Radiance HDR file that ends early or runs past its scanline throws", () => {
    const header = new TextEncoder().encode("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 8\n");
    const line = [2, 2, 0, 8, 136, 128, 136, 64, 136, 32, 8, 129, 129, 129, 129, 129, 129, 129, 129];
    expect(() => decodeRgbe(new Uint8Array([...header, ...line]))).toThrow(/ends early/);
    const past = [2, 2, 0, 8, 137, 128, 136, 64, 136, 32, 8, 129, 129, 129, 129, 129, 129, 129, 129];
    expect(() => decodeRgbe(new Uint8Array([...header, ...past, ...line]))).toThrow(/past its scanline/);
    expect(() => decodeRgbe(encodeRgbe(new Float32Array(16), 2, 2).subarray(0, -3))).toThrow(/ends early/);
});

test("a Radiance HDR file reads back within its precision, flat and run-length encoded", () => {
    const flat = decodeRgbe(encodeRgbe(new Float32Array([1, 0.5, 0.25, 1, 0, 0, 0, 1]), 2, 1));
    expect([flat.width, flat.height]).toEqual([2, 1]);
    [1, 0.5, 0.25, 1, 0, 0, 0, 1].forEach((v, i) => {
        expect(flat.pixels[i]).toBeCloseTo(v, 1);
    });
    // Eight pixels of one scanline: a run of eight per channel but for the exponent's dump of eight.
    const header = new TextEncoder().encode("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 8\n");
    const line = [2, 2, 0, 8, 136, 128, 136, 64, 136, 32, 8, 129, 129, 129, 129, 129, 129, 129, 129];
    const rle = decodeRgbe(new Uint8Array([...header, ...line]));
    expect(rle.pixels[28]).toBeCloseTo((128.5 * 2) / 256, 5);
    expect(rle.pixels[29]).toBeCloseTo((64.5 * 2) / 256, 5);
    expect(rle.pixels[30]).toBeCloseTo((32.5 * 2) / 256, 5);
});
