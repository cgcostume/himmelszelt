// Radiance HDR files made by hand from the format's definition (Ward 1991; Radiance's `color.c` and `header.c`), as
// other tools write them: comments and variables in the header, flat scanlines below 8 pixels, run-length encoded ones
// from 8 on, each channel in runs of a repeated byte (128 + count, byte) and dumps (count, bytes).
import { expect, test } from "@playwright/test";
import { decodeRgbe, encodeRgbe } from "../src/rgbe.js";

const ascii = (text: string) => [...new TextEncoder().encode(text)];
/** Radiance's `colr_color`: each mantissa plus a half, times 2^(exponent - 136); exponent 0 is black. */
const value = (mantissa: number, exponent: number) => (exponent === 0 ? 0 : (mantissa + 0.5) * 2 ** (exponent - 136));

test("a header with comments, other variables and the program type RGBE reads as Radiance's own", () => {
    const header = ascii(
        "#?RGBE\n# made by hand\nSOFTWARE=a tool\nGAMMA=1\nPRIMARIES=0.64 0.33 0.3 0.6 0.15 0.06 0.3127 0.329\n" +
            "EXPOSURE=2.5\nFORMAT=32-bit_rle_rgbe\nVIEW= -vta -vh 180\n\n-Y 1 +X 5\n",
    );
    // Five pixels, flat: below 8 a scanline cannot be run-length encoded.
    const pixels = [128, 64, 32, 129, 255, 0, 1, 136, 1, 2, 3, 0, 200, 100, 50, 100, 0, 0, 0, 0];
    const image = decodeRgbe(new Uint8Array([...header, ...pixels]));
    expect([image.width, image.height]).toEqual([5, 1]);
    const expected = [0, 1, 2, 3, 4].flatMap((p) => {
        const e = pixels[p * 4 + 3] as number;
        return [0, 1, 2].map((c) => value(pixels[p * 4 + c] as number, e)).concat(1);
    });
    expect([...image.pixels]).toEqual(expected);
    // EXPOSURE is left out, as most readers do: 1.0 stays (128 + 0.5) / 128.
    expect(image.pixels[0]).toBe(128.5 / 128);
});

test("run-length encoded scanlines with runs and dumps in every channel read back exactly", () => {
    // Two scanlines of 10: red a run of 6 then a dump of 4, green a dump of 3 then a run of 7, blue one run of 10,
    // the exponent a dump of 10; the second line all runs.
    const red = [6, 6, 6, 6, 6, 6, 10, 20, 30, 40];
    const green = [1, 2, 3, 9, 9, 9, 9, 9, 9, 9];
    const blue = Array<number>(10).fill(77);
    const exponent = [129, 130, 131, 132, 133, 134, 135, 136, 137, 128];
    const line1 = [
        ...[2, 2, 0, 10],
        ...[128 + 6, 6, 4, 10, 20, 30, 40],
        ...[3, 1, 2, 3, 128 + 7, 9],
        ...[128 + 10, 77],
        ...[10, ...exponent],
    ];
    const line2 = [2, 2, 0, 10, 128 + 10, 200, 128 + 10, 100, 128 + 10, 0, 128 + 10, 140];
    const file = new Uint8Array([...ascii("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 10\n"), ...line1, ...line2]);
    const image = decodeRgbe(file);
    expect([image.width, image.height]).toEqual([10, 2]);
    for (let x = 0; x < 10; ++x) {
        const e = exponent[x] as number;
        expect([...image.pixels.subarray(x * 4, x * 4 + 4)]).toEqual([
            value(red[x] as number, e),
            value(green[x] as number, e),
            value(blue[x] as number, e),
            1,
        ]);
        expect([...image.pixels.subarray(40 + x * 4, 40 + x * 4 + 4)]).toEqual([
            value(200, 140),
            value(100, 140),
            value(0, 140),
            1,
        ]);
    }
});

test("Radiance's older runs, a pixel 1, 1, 1 repeating the one before, read as its oldreadcolrs reads them", () => {
    const file = (width: number, height: number, pixels: number[]) =>
        new Uint8Array([...ascii(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`), ...pixels]);
    const [a, b, c] = [
        [200, 100, 50, 130],
        [10, 20, 30, 140],
        [128, 0, 64, 120],
    ];
    // 300 wide. Line 1: a, a run of 43, then a run byte of 1 right after a run, which counts 256: 1 + 43 + 256.
    const line1 = [...a, 1, 1, 1, 43, 1, 1, 1, 1];
    // Line 2 opens with a run of the last line's last pixel; a run of 0 still makes the next one count 256.
    const line2 = [1, 1, 1, 5, ...b, 1, 1, 1, 0, 1, 1, 1, 1, ...Array.from({ length: 38 }, () => c).flat()];
    const image = decodeRgbe(file(300, 2, [...line1, ...line2]));
    const color = (p: number[]) => [0, 1, 2].map((i) => value(p[i] as number, p[3] as number)).concat(1);
    const runs: [number, number, number[]][] = [
        [0, 300, a],
        [300, 305, a],
        [305, 562, b],
        [562, 600, c],
    ];
    for (const [from, to, p] of runs) {
        for (const x of [from, to - 1])
            expect([...image.pixels.subarray(x * 4, x * 4 + 4)], `pixel ${x}`).toEqual(color(p));
    }
    expect(() => decodeRgbe(file(8, 1, [1, 1, 1, 3, ...Array(28).fill(0)]))).toThrow(/before the first pixel/);
    expect(() => decodeRgbe(file(8, 1, [...a, 1, 1, 1, 8]))).toThrow(/past its scanline/);
    expect(() => decodeRgbe(file(300, 1, [...a, 1, 1, 1, 43]))).toThrow(/ends early/);
});

test("files it cannot read correctly throw rather than give wrong pixels", () => {
    const tail = [128, 128, 128, 129];
    expect(() =>
        decodeRgbe(new Uint8Array([...ascii("RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 1\n"), ...tail])),
    ).toThrow(/not a Radiance HDR file/);
    expect(() =>
        decodeRgbe(new Uint8Array([...ascii("#?RADIANCE\nFORMAT=32-bit_rle_xyze\n\n-Y 1 +X 1\n"), ...tail])),
    ).toThrow(/xyze is not RGBE/);
    expect(() => decodeRgbe(new Uint8Array([...ascii("#?RADIANCE\n\n-Y 1 +X 1\n"), ...tail]))).toThrow(/unnamed/);
    expect(() =>
        decodeRgbe(new Uint8Array([...ascii("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n+Y 1 +X 1\n"), ...tail])),
    ).toThrow(/rows from the top/);
    expect(() => decodeRgbe(new Uint8Array(ascii("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n")))).toThrow(/without pixels/);
});

test("encodeRgbe writes the bytes Radiance's setcolr writes, and reads back within half a step", () => {
    // frexp: 1 = 0.5 * 2^1, 0.3 = 0.6 * 2^-1, 3 = 0.75 * 2^2; each channel times 256 * mantissa / max, rounded down.
    const pixels = new Float32Array([1, 1, 1, 1, 0.3, 0.15, 0, 1, 3, 1, 0.5, 1, 1e-33, 0, 0, 1, -2, 4, 0, 1]);
    const bytes = encodeRgbe(pixels, 5, 1);
    const header = "#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 1 +X 5\n";
    expect([...bytes.subarray(header.length)]).toEqual([
        ...[128, 128, 128, 129],
        ...[153, 76, 0, 127],
        ...[192, 64, 32, 130],
        ...[0, 0, 0, 0],
        ...[0, 128, 0, 131],
    ]);
    const back = decodeRgbe(bytes).pixels;
    [1, 1, 1, 0.3, 0.15, 0, 3, 1, 0.5, 0, 0, 0, 0, 4, 0].forEach((v, i) => {
        const p = Math.floor(i / 3) * 4 + (i % 3);
        const top = Math.max(...[0, 1, 2].map((c) => Math.max(pixels[Math.floor(i / 3) * 4 + c] as number, 0)));
        expect(Math.abs((back[p] as number) - v), `channel ${i}`).toBeLessThanOrEqual(top > 1e-32 ? top / 128 : 0);
    });
});

test("encodeRgbe throws on what RGBE cannot hold or a size the pixels do not fill", () => {
    expect(() => encodeRgbe(new Float32Array([Number.NaN, 0, 0, 1]), 1, 1)).toThrow(/pixel 0 holds NaN/);
    expect(() => encodeRgbe(new Float32Array([0, 0, 0, 1, 0, Number.POSITIVE_INFINITY, 0, 1]), 2, 1)).toThrow(
        /pixel 1/,
    );
    expect(() => encodeRgbe(new Float32Array([2 ** 127, 0, 0, 1]), 1, 1)).toThrow(/RGBE cannot/);
    expect(() => encodeRgbe(new Float32Array(4), 2, 1)).toThrow(/1 rgba pixels for a 2x1/);
    expect(() => encodeRgbe(new Float32Array(4), 0, 1)).toThrow(/of 0x1 texels/);
    // The largest RGBE holds: just under 2^127.
    const largest = decodeRgbe(encodeRgbe(new Float32Array([2 ** 126 * 1.99, 0, 0, 1]), 1, 1)).pixels[0] as number;
    expect(Math.abs(largest / (2 ** 126 * 1.99) - 1)).toBeLessThan(1 / 128);
});
