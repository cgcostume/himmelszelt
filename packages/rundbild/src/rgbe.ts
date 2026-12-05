/**
 * Float RGBA pixels, row after row from the top, as the bytes of a Radiance HDR file: RGBE, a shared exponent for the
 * three channels (Ward 1991, "Real Pixels"), rounded down as Radiance's own `setcolr` does, in flat scanlines, which
 * every reader takes. Alpha is dropped and negative light becomes 0. Throws on fewer pixels than the size, and on a
 * value that is not finite or beyond RGBE's largest, 2^127.
 */
export function encodeRgbe(pixels: Float32Array, width: number, height: number): Uint8Array<ArrayBuffer> {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
        throw new Error(`rundbild: a Radiance HDR file of ${width}x${height} texels`);
    }
    if (pixels.length < width * height * 4) {
        throw new Error(`rundbild: ${pixels.length / 4} rgba pixels for a ${width}x${height} Radiance HDR file`);
    }
    const header = new TextEncoder().encode(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`);
    const bytes = new Uint8Array(header.length + width * height * 4);
    bytes.set(header);
    for (let i = 0, o = header.length; i < width * height * 4; i += 4, o += 4) {
        const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]].map((c = 0) => Math.max(c, 0)) as [
            number,
            number,
            number,
        ];
        const top = Math.max(r, g, b);
        if (!(top < 2 ** 127)) throw new Error(`rundbild: pixel ${i / 4} holds ${top}, which RGBE cannot`);
        if (!(top > 1e-32)) continue;
        // The exponent e with top / 2^e in [0.5, 1), as frexp gives it.
        let e = Math.floor(Math.log2(top)) + 1;
        if (top / 2 ** e >= 1) e += 1;
        const scale = 256 / 2 ** e;
        bytes.set([r * scale, g * scale, b * scale, e + 128], o);
    }
    return bytes;
}

/** Decoded pixels: rgba, row after row from the top, alpha 1, as floats or, with `half`, as half float bits. */
export interface RgbeImage<
    Pixels extends Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer> = Float32Array<ArrayBuffer>,
> {
    /** Columns, in texels. */
    width: number;
    /** Rows, in texels. */
    height: number;
    /** Four values a texel, rgba, row after row from the top. */
    pixels: Pixels;
}

/** How `decodeRgbe` returns the pixels. */
export interface RgbeDecodeOptions {
    /**
     * Half floats, IEEE 754 binary16 bits in a `Uint16Array`, to upload as rgba16float with `writeTexture` as they are,
     * rounded to the nearest and held at 65504, the largest: what the passes here read, with no `Float16Array` needed.
     * A Sun brighter than that is clipped without a word: Poly Haven's Golden Gate Hills peaks at 90,000 (1K) and
     * 101,000 (4K), and loses 9 and 13 % of its light on level ground. Off by default, floats in a `Float32Array`.
     */
    half?: boolean;
}

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);

/** The binary16 bits of a non-negative number, rounded to the nearest, ties to even, at most 65504. */
function toHalf(value: number): number {
    f32[0] = Math.min(value, 65504);
    const bits = u32[0] as number;
    const exponent = ((bits >>> 23) & 255) - 127 + 15;
    const mantissa = bits & 0x7fffff;
    if (exponent >= 1) {
        const half = (exponent << 10) | (mantissa >>> 13);
        const rest = mantissa & 0x1fff;
        return half + (rest > 0x1000 || (rest === 0x1000 && half & 1) ? 1 : 0);
    }
    if (exponent < -10) return 0;
    // Subnormal: the implicit one shifted in.
    const full = mantissa | 0x800000;
    const shift = 14 - exponent;
    const half = full >>> shift;
    const rest = full & ((1 << shift) - 1);
    const middle = 1 << (shift - 1);
    return half + (rest > middle || (rest === middle && half & 1) ? 1 : 0);
}

/**
 * The pixels of a Radiance HDR file, flat or run-length encoded by scanline, as HDRIs are shared, each channel its
 * mantissa plus a half times 2 to its exponent, as Radiance's `colr_color` reads it; scanlines run-length encoded
 * channel by channel, or by the older repeat of the last pixel, as Radiance's `color.c` writes them and its note "The
 * RADIANCE Picture File Format" describes them. Only the usual layout, rows from
 * the top and columns from the left. The file's `EXPOSURE` lines are left out of it, as most tools do. Throws on a file
 * that ends before its last pixel.
 */
export function decodeRgbe(file: ArrayBuffer | Uint8Array, options?: { half?: false }): RgbeImage;
export function decodeRgbe(
    file: ArrayBuffer | Uint8Array,
    options: { half: true },
): RgbeImage<Uint16Array<ArrayBuffer>>;
export function decodeRgbe(
    file: ArrayBuffer | Uint8Array,
    options?: RgbeDecodeOptions,
): RgbeImage | RgbeImage<Uint16Array<ArrayBuffer>>;
export function decodeRgbe(
    file: ArrayBuffer | Uint8Array,
    { half = false }: RgbeDecodeOptions = {},
): RgbeImage | RgbeImage<Uint16Array<ArrayBuffer>> {
    const bytes = file instanceof Uint8Array ? file : new Uint8Array(file);
    let at = 0;
    const line = () => {
        const start = at;
        while (at < bytes.length && bytes[at] !== 10) at += 1;
        at += 1;
        return new TextDecoder().decode(bytes.subarray(start, at - 1));
    };
    if (!line().startsWith("#?")) throw new Error("rundbild: not a Radiance HDR file");
    let format = "";
    for (let text = line(); text !== ""; text = line()) {
        if (at >= bytes.length) throw new Error("rundbild: a Radiance HDR file without pixels");
        if (text.startsWith("FORMAT=")) format = text.slice(7).trim();
    }
    if (format !== "32-bit_rle_rgbe")
        throw new Error(`rundbild: Radiance HDR format ${format || "unnamed"} is not RGBE`);
    const size = /^-Y (\d+) \+X (\d+)$/.exec(line().trim());
    if (!size) throw new Error("rundbild: only Radiance HDR rows from the top and columns from the left");
    const height = Number(size[1]);
    const width = Number(size[2]);
    const floats = half ? undefined : new Float32Array(width * height * 4);
    const halves = half ? new Uint16Array(width * height * 4) : undefined;
    const one = toHalf(1);
    const truncated = () => new Error(`rundbild: a Radiance HDR file of ${width}x${height} that ends early`);
    const scanline = new Uint8Array(width * 4);
    for (let y = 0; y < height; ++y) {
        const rle =
            width >= 8 &&
            width < 32768 &&
            bytes[at] === 2 &&
            bytes[at + 1] === 2 &&
            ((bytes[at + 2] as number) << 8) + (bytes[at + 3] as number) === width;
        if (rle) {
            at += 4;
            // Four runs, one channel after the other.
            for (let channel = 0; channel < 4; ++channel) {
                for (let x = 0; x < width; ) {
                    if (at >= bytes.length) throw truncated();
                    const count = bytes[at++] as number;
                    const run = count > 128 ? count - 128 : count;
                    if (run === 0 || x + run > width) throw new Error("rundbild: a Radiance HDR run past its scanline");
                    if (count > 128) {
                        if (at >= bytes.length) throw truncated();
                        scanline.fill(bytes[at++] as number, channel * width + x, channel * width + x + run);
                    } else {
                        if (at + run > bytes.length) throw truncated();
                        scanline.set(bytes.subarray(at, at + run), channel * width + x);
                        at += run;
                    }
                    x += run;
                }
            }
        } else {
            // Flat pixels, among them Radiance's older runs: a pixel 1, 1, 1 repeats the one before it its exponent
            // byte times, each further such pixel in a row 256 times more, as Radiance's `oldreadcolrs` reads them.
            for (let x = 0, shift = 0; x < width; ) {
                if (at + 4 > bytes.length) throw truncated();
                if (bytes[at] === 1 && bytes[at + 1] === 1 && bytes[at + 2] === 1) {
                    const run = (bytes[at + 3] as number) * 2 ** shift;
                    const last = x > 0 ? x - 1 : width - 1;
                    if (x === 0 && y === 0) throw new Error("rundbild: a Radiance HDR run before the first pixel");
                    if (x + run > width) throw new Error("rundbild: a Radiance HDR run past its scanline");
                    for (let c = 0; c < 4; ++c) {
                        scanline.fill(scanline[c * width + last] as number, c * width + x, c * width + x + run);
                    }
                    x += run;
                    shift += 8;
                } else {
                    for (let c = 0; c < 4; ++c) scanline[c * width + x] = bytes[at + c] as number;
                    x += 1;
                    shift = 0;
                }
                at += 4;
            }
        }
        for (let x = 0; x < width; ++x) {
            const channel = (c: number) => scanline[c * width + x] as number;
            const e = channel(3);
            const scale = e === 0 ? 0 : 2 ** (e - 136);
            const o = (y * width + x) * 4;
            for (let c = 0; c < 3; ++c) {
                const value = (channel(c) + (e ? 0.5 : 0)) * scale;
                if (halves) halves[o + c] = toHalf(value);
                else (floats as Float32Array)[o + c] = value;
            }
            if (halves) halves[o + 3] = one;
            else (floats as Float32Array)[o + 3] = 1;
        }
    }
    return halves ? { width, height, pixels: halves } : { width, height, pixels: floats as Float32Array<ArrayBuffer> };
}
