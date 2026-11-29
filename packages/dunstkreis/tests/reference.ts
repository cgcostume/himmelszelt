// The sky's own reference pictures: a dozen views across the day, twilight, a moonlit night and the station's orbit, in
// display and in scene output, drawn by `dist` under Dawn. `pnpm reference` makes them; the GPU tests compare them bit
// for bit. The pictures stay on the machine that made them (git-ignored), their manifest is kept.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { type AtmosphereLUTs, createSkyPass, precomputeAtmosphere, type SkyPass, skyCamera } from "../dist/index.js";

const DEG = Math.PI / 180;
export const REFERENCE_DIR = fileURLToPath(new URL("./reference/", import.meta.url));
export const MANIFEST = `${REFERENCE_DIR}manifest.json`;
export const SIZE = [480, 270] as const;

type Vec3 = [number, number, number];
/** A compass azimuth and an altitude, in degrees, as an ENU direction. */
const at = (azimuth: number, altitude: number): Vec3 => [
    Math.cos(altitude * DEG) * Math.sin(azimuth * DEG),
    Math.cos(altitude * DEG) * Math.cos(azimuth * DEG),
    Math.sin(altitude * DEG),
];

export interface View {
    name: string;
    output: "display" | "scene";
    /** The Sun and the camera's look, compass azimuth and altitude in degrees; the field of view across the height. */
    sun: readonly [number, number];
    look: readonly [number, number];
    fovY: number;
    heightM: number;
    ev100: number;
    moon?: { at: readonly [number, number]; lux: number };
}

const view = (name: string, output: View["output"], rest: Omit<View, "name" | "output">): View => ({
    name,
    output,
    ...rest,
});
const NOON = { sun: [180, 60], look: [180, 25], fovY: 70, heightM: 2, ev100: 15 } as const;
const SUNSET = { sun: [270, 0.2], look: [270, 2], fovY: 20, heightM: 2, ev100: 12 } as const;
const MOONLIT = {
    sun: [0, -30],
    look: [180, 20],
    fovY: 80,
    heightM: 2,
    ev100: -3,
    moon: { at: [170, 35], lux: 0.25 },
} as const;
const LIMB = { sun: [10, -21], look: [0, -19], fovY: 50, heightM: 408_000, ev100: 15 } as const;

export const VIEWS: readonly View[] = [
    view("noon", "display", NOON),
    view("morning", "display", { sun: [100, 10], look: [100, 10], fovY: 60, heightM: 2, ev100: 14 }),
    view("sunset", "display", SUNSET),
    view("civil", "display", { sun: [270, -4], look: [270, 10], fovY: 70, heightM: 2, ev100: 8 }),
    view("nautical", "display", { sun: [270, -9], look: [270, 15], fovY: 90, heightM: 2, ev100: 3 }),
    view("moonlit", "display", MOONLIT),
    view("limb", "display", LIMB),
    view("orbit", "display", { sun: [180, 40], look: [180, -60], fovY: 60, heightM: 408_000, ev100: 15 }),
    view("noon-scene", "scene", NOON),
    view("sunset-scene", "scene", SUNSET),
    view("moonlit-scene", "scene", MOONLIT),
    view("limb-scene", "scene", LIMB),
];

// One pass per output and moonlight, made once: exact rebuilds, every other option its default.
const passes = new Map<string, Promise<{ luts: AtmosphereLUTs; sky: SkyPass }>>();
let tables: Promise<AtmosphereLUTs> | undefined;
function passFor(device: GPUDevice, v: View) {
    const key = `${v.output} ${Boolean(v.moon)}`;
    let made = passes.get(key);
    if (!made) {
        made = (async () => {
            tables ??= precomputeAtmosphere(device);
            const luts = await tables;
            const exact = { rebuildTolerance: { degrees: 0, heightRatio: 0 } };
            return {
                luts,
                sky: await createSkyPass(device, { luts, output: v.output, moonlight: Boolean(v.moon), ...exact }),
            };
        })();
        passes.set(key, made);
    }
    return made;
}

/** The view as the pass writes it: rgba8unorm bytes in display output, rgba16float's halves in scene output. */
export async function render(device: GPUDevice, v: View): Promise<Uint8Array> {
    const { sky } = await passFor(device, v);
    const [width, height] = SIZE;
    const camera = {
        ...skyCamera({ forward: at(...v.look), fovY: v.fovY, aspect: width / height }),
        size: SIZE,
        ev100: v.ev100,
    };
    sky.update({
        camera: { ...camera, originKm: [0, 0, v.heightM / 1000] },
        sunDirection: at(...v.sun),
        moonDirection: v.moon ? at(...v.moon.at) : [0, 0, -1],
        moonIlluminance: v.moon?.lux ?? 0,
    });
    const format = v.output === "display" ? "rgba8unorm" : "rgba16float";
    const texelBytes = v.output === "display" ? 4 : 8;
    const target = device.createTexture({
        size: SIZE,
        format,
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const bytesPerRow = Math.ceil((width * texelBytes) / 256) * 256;
    const buffer = device.createBuffer({
        size: bytesPerRow * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    sky.encode(encoder, target);
    encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow }, SIZE);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const padded = new Uint8Array(buffer.getMappedRange());
    const bytes = new Uint8Array(width * height * texelBytes);
    for (let y = 0; y < height; y++)
        bytes.set(padded.subarray(y * bytesPerRow, y * bytesPerRow + width * texelBytes), y * width * texelBytes);
    buffer.unmap();
    buffer.destroy();
    target.destroy();
    return bytes;
}

const half = (bits: number) => {
    const exponent = (bits >> 10) & 0x1f;
    const mantissa = bits & 0x3ff;
    const value = exponent === 0 ? mantissa * 2 ** -24 : (1 + mantissa / 1024) * 2 ** (exponent - 15);
    return bits & 0x8000 ? -value : value;
};

/** 8-bit RGB to look at: display output as it is, scene output as x / (1 + x), sRGB encoded. */
export function shown(v: View, bytes: Uint8Array): Uint8Array {
    const n = SIZE[0] * SIZE[1];
    const rgb = new Uint8Array(n * 3);
    const halves = v.output === "scene" ? new Uint16Array(bytes.buffer, bytes.byteOffset, n * 4) : null;
    for (let i = 0; i < n; i++)
        for (let c = 0; c < 3; c++) {
            if (!halves) rgb[i * 3 + c] = bytes[i * 4 + c] as number;
            else {
                const x = Math.max(half(halves[i * 4 + c] as number), 0);
                const t = x / (1 + x);
                rgb[i * 3 + c] = Math.round(255 * (t <= 0.0031308 ? 12.92 * t : 1.055 * t ** (1 / 2.4) - 0.055));
            }
        }
    return rgb;
}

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

/** An 8-bit RGB PNG. */
export function png(rgb: Uint8Array, [width, height]: readonly [number, number] = SIZE): Buffer {
    const chunk = (type: string, data: Uint8Array) => {
        const out = Buffer.alloc(12 + data.length);
        out.writeUInt32BE(data.length, 0);
        out.write(type, 4, "ascii");
        out.set(data, 8);
        out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
        return out;
    };
    const header = Buffer.alloc(13);
    header.writeUInt32BE(width, 0);
    header.writeUInt32BE(height, 4);
    header.set([8, 2, 0, 0, 0], 8);
    const rows = Buffer.alloc(height * (1 + width * 3));
    for (let y = 0; y < height; y++)
        rows.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return Buffer.concat([
        signature,
        chunk("IHDR", header),
        chunk("IDAT", deflateSync(rows)),
        chunk("IEND", new Uint8Array()),
    ]);
}

export const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

export interface Manifest {
    made: string;
    /** The dist the pictures were drawn by. */
    dist: string;
    size: readonly [number, number];
    pictures: { view: View; sha256: string }[];
}

export const distHash = () => sha256(readFileSync(new URL("../dist/index.js", import.meta.url)));
