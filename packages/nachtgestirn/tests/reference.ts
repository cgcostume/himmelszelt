// The Moon's own reference pictures: a dozen views that pin the maps, the phases, the terminator's shadows, the
// displaced limb, earthshine, both eclipses, the disc small and large, the air near the horizon and a background, drawn
// by `dist` under Dawn. `pnpm reference` makes them; the GPU tests compare them bit for bit. The pictures stay on the
// machine that made them (git-ignored), their manifest is kept.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import sharp from "sharp";
import {
    createMoonMaps,
    createMoonPass,
    EARTH_COLOR,
    type EarthShadow,
    MOON_MAPS,
    type MoonMaps,
    type MoonPass,
    type MoonPassOptions,
    moonOrientation,
    refractedSunlight,
    refractionTable,
    SUN_COLOR,
} from "../dist/index.js";
// Where the model air lifts the Moon's center, to aim the camera by: the package's own solver, behind its entry.
import { liftedDirection } from "../dist-internal/internal.js";

const DEG = Math.PI / 180;
export const REFERENCE_DIR = fileURLToPath(new URL("./reference/", import.meta.url));
export const MANIFEST = `${REFERENCE_DIR}manifest.json`;
export const SIZE = [256, 256] as const;
const DIAMETER = 0.518;

type Vec3 = [number, number, number];

export interface View {
    name: string;
    /** "display": display output, tone mapped rgba8unorm. "linear": scene output, the Moon alone, premultiplied,
     *  rgba16float. All four channels are compared, the display's alpha 1, the layer's what the disc leaves behind. */
    output: "display" | "linear";
    /** Which of the shipped maps, or none: a disc of even albedo. */
    maps: "512" | "1k" | null;
    /** The disc's width in pixels, and where the view's center lies on it, in disc radii from its center. */
    disc: number;
    offset?: readonly [number, number];
    /** The phase angle in degrees, the Sun to the east of the Moon, and how far it stands above the view's level. */
    phase: number;
    sunTilt?: number;
    ev100: number;
    libration?: { longitude: number; latitude: number };
    /** Earth's light at the Moon, in lux. */
    earthshine?: number;
    /** Earth's shadow, the Moon's center `offKm` from its axis: the pass' own umbra, or `refractedSunlight`'s. */
    eclipse?: { offKm: number; umbra: "typical" | "refracted"; umbraLight?: number };
    /** The Moon's true altitude in degrees, seen through a model air from the ground. */
    air?: number;
    /** A sky behind the Moon, in cd/m², linear sRGB, at the picture's top and bottom. */
    background?: { top: Vec3; bottom: Vec3 };
}

const view = (name: string, rest: Omit<View, "name">): View => ({ name, ...rest });

export const VIEWS: readonly View[] = [
    view("full", { output: "display", maps: "1k", disc: 220, phase: 7, ev100: 13.5 }),
    view("gibbous-512", { output: "display", maps: "512", disc: 220, phase: 50, sunTilt: 20, ev100: 13 }),
    view("quarter", { output: "display", maps: "1k", disc: 220, phase: 90, ev100: 12.5 }),
    view("libration", {
        output: "display",
        maps: "1k",
        disc: 220,
        phase: 110,
        sunTilt: -15,
        ev100: 12,
        libration: { longitude: 7.5, latitude: -6.5 },
    }),
    view("terminator", { output: "display", maps: "1k", disc: 900, offset: [0.05, -0.45], phase: 85, ev100: 12 }),
    view("limb", { output: "display", maps: "1k", disc: 1400, offset: [0.3, -0.93], phase: 100, ev100: 11.5 }),
    view("crescent", { output: "display", maps: "1k", disc: 220, phase: 150, ev100: 10.5 }),
    view("earthshine", { output: "display", maps: "1k", disc: 220, phase: 165, ev100: 1.5, earthshine: 8.2 }),
    view("eclipse-partial", {
        output: "display",
        maps: "1k",
        disc: 220,
        phase: 0.6,
        ev100: 4,
        eclipse: { offKm: 4300, umbra: "refracted" },
    }),
    view("eclipse-total", {
        output: "display",
        maps: "1k",
        disc: 220,
        phase: 0.4,
        ev100: 3,
        eclipse: { offKm: 2135, umbra: "typical" },
    }),
    view("small", { output: "display", maps: "512", disc: 20, phase: 60, ev100: 13 }),
    view("horizon", {
        output: "display",
        maps: "512",
        disc: 160,
        phase: 20,
        ev100: 8,
        air: -0.4,
        background: { top: [8, 12, 22], bottom: [45, 30, 20] },
    }),
    view("daylight", {
        output: "display",
        maps: "512",
        disc: 160,
        phase: 75,
        ev100: 13.5,
        background: { top: [1500, 2600, 5200], bottom: [2100, 3100, 5400] },
    }),
    view("plain-linear", { output: "linear", maps: null, disc: 220, phase: 30, ev100: 13 }),
    view("quarter-linear", { output: "linear", maps: "1k", disc: 220, phase: 90, ev100: 12.5 }),
];

// A model air from the ground, in closed form, so the views do not move with another package's atmosphere: Bennett's
// refraction, and Kasten and Young's air mass over a zenith optical depth per channel.
const bend = (altitude: number) =>
    altitude < 0 ? null : 1 / Math.tan((altitude + 7.31 / (altitude + 4.4)) * DEG) / 60;
const through = (altitude: number): Vec3 | null => {
    if (altitude < 0) return null;
    const airMass = 1 / (Math.sin(altitude * DEG) + 0.50572 * (altitude + 6.07995) ** -1.6364);
    return [Math.exp(-0.09 * airMass), Math.exp(-0.14 * airMass), Math.exp(-0.26 * airMass)];
};
// And the same air around Earth's limb for the umbra: the bend of a ray grazing `heightKm` up, and what gets through.
const refracted = () =>
    refractedSunlight({
        deflection: (heightKm) => (0.0203 / DEG) * Math.exp(-heightKm / 7.6),
        transmittance: (heightKm) => {
            const air = 75 * Math.exp(-heightKm / 7.6);
            return [Math.exp(-0.09 * air), Math.exp(-0.14 * air), Math.exp(-0.26 * air)];
        },
        umbraKm: 4600,
        penumbraKm: 8200,
        distanceKm: 384_400,
    });

// Dawn has no images to copy from: a decoded image is its bytes, written as they are.
export function shimImages(device: GPUDevice) {
    const queue = device.queue as GPUQueue & { shimmed?: boolean };
    if (queue.shimmed) return;
    queue.shimmed = true;
    queue.copyExternalImageToTexture = (source, destination, size) => {
        const image = source.source as unknown as { data: Uint8Array; width: number; height: number };
        const [width, height] = size as [number, number];
        queue.writeTexture(
            { texture: destination.texture, mipLevel: destination.mipLevel ?? 0 },
            image.data as Uint8Array<ArrayBuffer>,
            { bytesPerRow: image.width * 4, rowsPerImage: image.height },
            [width, height],
        );
    };
}
export async function decoded(url: string | URL): Promise<ImageBitmap> {
    const { data, info } = await sharp(fileURLToPath(url)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.length);
    return { width: info.width, height: info.height, data: bytes } as unknown as ImageBitmap;
}

const mapsMade = new Map<string, Promise<MoonMaps>>();
/** A shipped set of maps on the test device, decoded by sharp. */
export function mapsOf(device: GPUDevice, size: "512" | "1k") {
    let made = mapsMade.get(size);
    if (!made) {
        shimImages(device);
        const { color, heights, meanReflectance, meanColor } = MOON_MAPS[size];
        made = (async () =>
            createMoonMaps(device, {
                color: await decoded(color),
                heights: await decoded(heights as URL),
                ...(meanReflectance === undefined ? {} : { meanReflectance }),
                ...(meanColor === undefined ? {} : { meanColor }),
            }))();
        mapsMade.set(size, made);
    }
    return made;
}

/** A pass for a view: its output, undithered in display output, its maps, every other option its default. */
export async function passOf(device: GPUDevice, v: View, options: MoonPassOptions = {}): Promise<MoonPass> {
    return createMoonPass(device, {
        maps: v.maps ? await mapsOf(device, v.maps) : null,
        ...(v.output === "display" ? { display: { dither: false } } : { output: "scene" }),
        ...options,
    });
}

// One pass per output, maps and background, every other option its default.
const passes = new Map<string, Promise<MoonPass>>();
function passFor(device: GPUDevice, v: View) {
    const key = `${v.output} ${v.maps} ${Boolean(v.background)}`;
    let made = passes.get(key);
    if (!made) {
        made = passOf(device, v);
        passes.set(key, made);
    }
    return made;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vec3): Vec3 => a.map((c) => c / Math.hypot(...a)) as Vec3;
const along = (a: Vec3, b: Vec3, c: Vec3, [x, y, z]: Vec3): Vec3 =>
    [0, 1, 2].map((k) => (a[k] as number) * x + (b[k] as number) * y + (c[k] as number) * z) as Vec3;

const half = (bits: number) => {
    const exponent = (bits >> 10) & 0x1f;
    const mantissa = bits & 0x3ff;
    const value = exponent === 0 ? mantissa * 2 ** -24 : (1 + mantissa / 1024) * 2 ** (exponent - 15);
    return bits & 0x8000 ? -value : value;
};

const toHalf = (value: number) => {
    const floats = new Float32Array([value]);
    const bits = new Uint32Array(floats.buffer)[0] as number;
    const exponent = ((bits >> 23) & 0xff) - 127 + 15;
    if (exponent <= 0) return 0;
    if (exponent >= 31) return 0x7c00;
    return ((bits >> 16) & 0x8000) | (exponent << 10) | ((bits >> 13) & 0x3ff);
};

// The sky's layer: its cd/m², as half floats hold them, times the camera's exposure, with nothing hidden.
function backgroundOf(device: GPUDevice, { top, bottom }: NonNullable<View["background"]>, exposure: number) {
    const [width, height] = SIZE;
    const floats = new Float32Array(width * height * 4);
    for (let y = 0; y < height; y++) {
        const t = y / (height - 1);
        const texel = [0, 1, 2].map(
            (c) => half(toHalf((top[c] as number) * (1 - t) + (bottom[c] as number) * t)) * exposure,
        );
        for (let x = 0; x < width; x++) floats.set([...texel, 1], (y * width + x) * 4);
    }
    const texture = device.createTexture({
        size: [...SIZE],
        format: "rgba32float",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    device.queue.writeTexture({ texture }, floats, { bytesPerRow: width * 16 }, SIZE);
    return texture;
}

/** The view as the pass writes it: rgba8unorm bytes in display output, rgba16float's halves in linear output. By the
 *  pass for the view's output, maps and background, or by `own`, made with the same. */
export async function render(device: GPUDevice, v: View, own?: MoonPass): Promise<Uint8Array> {
    const pass = own ?? (await passFor(device, v));
    const [width, height] = SIZE;
    // The Moon in the west, at its true altitude through the air or 30° up without it, and the frame it is seen in.
    const altitude = (v.air ?? 30) * DEG;
    const trueDirection: Vec3 = [-Math.cos(altitude), 0, Math.sin(altitude)];
    const shown = v.air === undefined ? trueDirection : (liftedDirection(trueDirection, bend) as Vec3);
    const right = unit(cross(shown, [0, 0, 1]));
    const up = cross(right, shown);
    // The Sun `phase` off the line from the Moon to the viewer, to the right, and `sunTilt` up.
    const [phase, tilt] = [v.phase * DEG, (v.sunTilt ?? 0) * DEG];
    const toViewer: Vec3 = [-trueDirection[0], -trueDirection[1], -trueDirection[2]];
    const trueRight = unit(cross(trueDirection, [0, 0, 1]));
    const sunDirectionFromMoon = along(trueRight, cross(trueRight, trueDirection), toViewer, [
        Math.sin(phase) * Math.cos(tilt),
        Math.sin(phase) * Math.sin(tilt),
        Math.cos(phase),
    ]);
    const radius = (DIAMETER / 2) * DEG;
    const pixel = (DIAMETER * DEG) / v.disc;
    const [hx, hy] = [Math.tan((pixel * width) / 2), Math.tan((pixel * height) / 2)];
    const [ox, oy] = [Math.tan((v.offset?.[0] ?? 0) * radius), Math.tan((v.offset?.[1] ?? 0) * radius)];
    const forward = along(right, up, shown, [ox, oy, 1]);
    const inverseViewProjection = new Float32Array([
        ...right.map((c) => c * hx),
        0,
        ...up.map((c) => c * hy),
        0,
        ...[0, 0, 0, 1],
        ...forward,
        0,
    ]);
    const eclipse: EarthShadow | null = v.eclipse
        ? {
              axis: trueDirection,
              moonCenterKm: along(trueRight, cross(trueRight, trueDirection), trueDirection, [
                  v.eclipse.offKm,
                  0,
                  384_400,
              ]),
              umbraKm: 4600,
              penumbraKm: 8200,
              ...(v.eclipse.umbra === "refracted" ? { refracted: refracted() } : {}),
              ...(v.eclipse.umbraLight === undefined ? {} : { umbraLight: v.eclipse.umbraLight }),
          }
        : null;
    pass.update({
        direction: trueDirection,
        angularDiameter: DIAMETER,
        sunDirectionFromMoon,
        orientation: moonOrientation({
            direction: trueDirection,
            libration: v.libration ?? { longitude: 0, latitude: 0 },
            positionAngleOfAxis: 0,
            parallacticAngle: 0,
        }),
        camera: { inverseViewProjection, size: SIZE, ev100: v.ev100 },
        earthshine: [0, 1, 2].map(
            (c) => (v.earthshine ?? 0) * (SUN_COLOR[c] as number) * (EARTH_COLOR[c] as number),
        ) as Vec3,
        eclipse,
        refraction: v.air === undefined ? null : refractionTable(trueDirection, DIAMETER, bend, through),
    });
    const [format, texelBytes] = v.output === "display" ? (["rgba8unorm", 4] as const) : (["rgba16float", 8] as const);
    const target = device.createTexture({
        size: [...SIZE],
        format,
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const background = v.background ? backgroundOf(device, v.background, 1 / (1.2 * 2 ** v.ev100)) : null;
    const bytesPerRow = Math.ceil((width * texelBytes) / 256) * 256;
    const buffer = device.createBuffer({
        size: bytesPerRow * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    pass.encode(encoder, target, background ? { background } : {});
    encoder.copyTextureToBuffer({ texture: target }, { buffer, bytesPerRow }, SIZE);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const padded = new Uint8Array(buffer.getMappedRange());
    const bytes = new Uint8Array(width * height * texelBytes);
    for (let y = 0; y < height; y++)
        bytes.set(padded.subarray(y * bytesPerRow, y * bytesPerRow + width * texelBytes), y * width * texelBytes);
    buffer.unmap();
    for (const resource of [buffer, target, background]) resource?.destroy();
    return bytes;
}

/**
 * The view once the pass draws it alike twice in a row: its first frames come from the pipeline for every frame, the
 * later ones from one fixed to the frame's flags, made in the background, and the two round differently.
 */
export async function settled(device: GPUDevice, v: View, own?: MoonPass): Promise<Uint8Array> {
    let bytes = await render(device, v, own);
    for (let tries = 0; tries < 40; tries++) {
        await new Promise((resolve) => setTimeout(resolve, 50));
        const again = await render(device, v, own);
        const same = sha256(bytes) === sha256(again);
        bytes = again;
        if (tries >= 4 && same) break;
    }
    return bytes;
}

/** 8-bit RGB to look at: display output as it is, the linear layer as x / (1 + x), sRGB encoded. */
export function shown(v: View, bytes: Uint8Array): Uint8Array {
    if (v.output === "display") {
        const rgb = new Uint8Array((bytes.length / 4) * 3);
        for (let i = 0; i < bytes.length / 4; i++) rgb.set(bytes.subarray(i * 4, i * 4 + 3), i * 3);
        return rgb;
    }
    const n = SIZE[0] * SIZE[1];
    const rgb = new Uint8Array(n * 3);
    const halves = new Uint16Array(bytes.buffer, bytes.byteOffset, n * 4);
    for (let i = 0; i < n; i++)
        for (let c = 0; c < 3; c++) {
            const x = Math.max(half(halves[i * 4 + c] as number), 0);
            const t = x / (1 + x);
            rgb[i * 3 + c] = Math.round(255 * (t <= 0.0031308 ? 12.92 * t : 1.055 * t ** (1 / 2.4) - 0.055));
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
