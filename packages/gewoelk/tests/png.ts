// 8-bit RGB PNGs without a dependency: written with the Up filter, read with any of the five.
import { deflateSync, inflateSync } from "node:zlib";

const CRC = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});
const crc32 = (bytes: Uint8Array) => {
    let c = 0xffffffff;
    for (const b of bytes) c = (CRC[(c ^ b) & 0xff] as number) ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
};

function chunk(type: string, data: Uint8Array): Buffer {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, "latin1");
    out.set(data, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
}

/** A PNG of `rgb`, three bytes a pixel, row after row. */
export function encodePng(rgb: Uint8Array, width: number, height: number): Buffer {
    const stride = width * 3;
    const raw = Buffer.alloc((stride + 1) * height);
    for (let y = 0; y < height; y++) {
        raw[y * (stride + 1)] = y === 0 ? 0 : 2;
        for (let x = 0; x < stride; x++) {
            const v = rgb[y * stride + x] as number;
            raw[y * (stride + 1) + 1 + x] = y === 0 ? v : (v - (rgb[(y - 1) * stride + x] as number)) & 0xff;
        }
    }
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 2, 0, 0, 0], 8);
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const idat = chunk("IDAT", deflateSync(raw, { level: 9 }));
    return Buffer.concat([signature, chunk("IHDR", header), idat, chunk("IEND", new Uint8Array(0))]);
}

/** The pixels of an 8-bit RGB PNG, as `encodePng` takes them. */
export function decodePng(png: Uint8Array): { rgb: Uint8Array; width: number; height: number } {
    const view = Buffer.from(png.buffer, png.byteOffset, png.byteLength);
    let [at, width, height] = [8, 0, 0];
    const data: Buffer[] = [];
    while (at < view.length) {
        const length = view.readUInt32BE(at);
        const type = view.toString("latin1", at + 4, at + 8);
        const body = view.subarray(at + 8, at + 8 + length);
        if (type === "IHDR") {
            [width, height] = [body.readUInt32BE(0), body.readUInt32BE(4)];
            if (body[8] !== 8 || body[9] !== 2 || body[12] !== 0)
                throw new Error("only 8-bit RGB PNGs, not interlaced");
        }
        if (type === "IDAT") data.push(body);
        at += 12 + length;
    }
    const raw = inflateSync(Buffer.concat(data));
    const stride = width * 3;
    const rgb = new Uint8Array(stride * height);
    for (let y = 0; y < height; y++) {
        const filter = raw[y * (stride + 1)];
        for (let x = 0; x < stride; x++) {
            const a = x >= 3 ? (rgb[y * stride + x - 3] as number) : 0;
            const b = y > 0 ? (rgb[(y - 1) * stride + x] as number) : 0;
            const c = x >= 3 && y > 0 ? (rgb[(y - 1) * stride + x - 3] as number) : 0;
            const p = a + b - c;
            const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
            const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
            const predicted = [0, a, b, (a + b) >> 1, paeth][filter as number] as number;
            rgb[y * stride + x] = ((raw[y * (stride + 1) + 1 + x] as number) + predicted) & 0xff;
        }
    }
    return { rgb, width, height };
}
