import { MOON_GEOMETRIC_ALBEDO, type Rgb } from "./orientation.js";
import * as wgsl from "./wgsl/internal.js";

/** The Moon's maps on the GPU, equirectangular, centered on 0° longitude with east to the right and north up, as NASA's
 *  CGI Moon Kit lays them out: the color map, sRGB-encoded in an rgba8unorm texture with mip levels, or BC1; the
 *  relief, its height in km and slopes towards east and north in an rgba16float texture with mip levels, or null; and
 *  the sampler to read them with. */
export interface MoonMaps {
    /** The color map, sRGB-encoded, with mip levels. */
    readonly color: GPUTexture;
    /** The relief, rgba16float with mip levels: height in km, slopes east and north, and the highest within a texel. */
    readonly relief: GPUTexture | null;
    /** The sampler the pass reads both with: linear, anisotropic, repeating around the Moon. */
    readonly sampler: GPUSampler;
    /** What the color map is multiplied by to read as normal albedo: the albedo asked for over the map's mean. */
    readonly albedoScale: number;
    /** And per channel: from the map's own mean color to the Moon's. */
    readonly albedoTint: Rgb;
    /** Frees the textures; idempotent. A pass made with the maps must not draw after it. */
    destroy(): void;
}

/**
 * The Moon's color, its reflectance per channel of linear sRGB relative to green: redder than the sunlight it reflects,
 * by a quarter of a magnitude in B-V (Thejll et al. 2014; 0.92 against the Sun's 0.65 in Allen's), which its
 * reflectance, rising towards red, makes red 1.21 and blue 0.79 of green through the CIE's color matching functions.
 * Outside the air a full Moon is a warm gray, and with the Sun's own color, `SUN_COLOR`, about 4,750 K.
 */
export const MOON_COLOR: Rgb = [1.21, 1, 0.79];

// The near side's mean of the CGI Moon Kit's color map, linear, as `pnpm data:maps` printed it, the same for the seen
// and the whole maps.
const KIT_REFLECTANCE = 0.396;
const KIT_COLOR: Rgb = [0.4125, 0.3924, 0.3828];

/** What `createMoonMaps` uploads, and how the color map is read. */
export interface MoonMapsOptions {
    /** The color map, decoded; `createImageBitmap` of its file with `colorSpaceConversion: "none"`. */
    color: ImageBitmap;
    /** The height map, decoded the same way: LOLA's 16-bit half meters, offset by 20,000 over the mean radius of
     *  1737.4 km, red the high byte and green the low one. Without, the Moon is shaded by its sphere alone. */
    heights?: ImageBitmap;
    /** The color map's mean reflectance over the near side, linear, 0 to 1: 0.396 by default, the CGI Moon Kit's, as
     *  `scripts/maps.mjs` prints it. NASA's map is balanced to look right, not to measure. */
    meanReflectance?: number;
    /** What the near side's mean is scaled to, as normal albedo: `MOON_GEOMETRIC_ALBEDO`, 0.158, by default, so the
     *  drawn full Moon is as bright as the real one. With a `meanReflectance` of 1 the map is read as that albedo
     *  times its own values. */
    geometricAlbedo?: number;
    /** The color map's mean color over the near side, linear, the Kit's by default: with `moonColor`, `MOON_COLOR` by
     *  default, it tints the map so its mean is the Moon's color while its own variations stay. Null for untinted. */
    meanColor?: Rgb | null;
    moonColor?: Rgb;
    /** Compress the color map to BC1 on the GPU, where the device has "texture-compression-bc", as desktop GPUs do: an
     *  eighth of its memory, 42.7 MiB down to 5.3 for the large maps, for colors a hundredth of a stop off. Off by
     *  default. The relief stays as it is: the shadows are marched through its heights. */
    compress?: boolean;
}

const mipLevels = (width: number, height: number) => Math.floor(Math.log2(Math.max(width, height))) + 1;
const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Uploads the maps and builds their mip levels on the GPU, so the disc stays smooth at any size on screen. Its
 * pipelines compile the first time, some 17 ms; the work itself is the GPU's, 8 ms for a 1K set, 37 ms for a 4K.
 */
export function createMoonMaps(device: GPUDevice, options: MoonMapsOptions): MoonMaps {
    const {
        color,
        heights,
        meanReflectance = KIT_REFLECTANCE,
        geometricAlbedo = MOON_GEOMETRIC_ALBEDO,
        meanColor = KIT_COLOR,
        moonColor = MOON_COLOR,
    } = options;
    if (!(meanReflectance > 0 && geometricAlbedo > 0))
        throw new Error(
            `nachtgestirn: a mean reflectance of ${meanReflectance} scaled to an albedo of ${geometricAlbedo}; both above 0`,
        );
    // Copied into from an image, which needs the render attachment usage too, and written level by level by the mip pass.
    const usage =
        GPUTextureUsage.TEXTURE_BINDING |
        GPUTextureUsage.STORAGE_BINDING |
        GPUTextureUsage.COPY_DST |
        GPUTextureUsage.RENDER_ATTACHMENT;
    const upload = (image: ImageBitmap, label: string, mips: boolean) => {
        const texture = device.createTexture({
            label,
            size: [image.width, image.height],
            format: "rgba8unorm",
            mipLevelCount: mips ? mipLevels(image.width, image.height) : 1,
            usage,
        });
        device.queue.copyExternalImageToTexture({ source: image }, { texture }, [image.width, image.height]);
        return texture;
    };
    const reliefOf = (image: ImageBitmap, label: string) => {
        const packed = upload(image, `${label}:heights`, false);
        const relief = device.createTexture({
            label: `${label}:relief`,
            size: [image.width, image.height],
            format: "rgba16float",
            mipLevelCount: mipLevels(image.width, image.height),
            usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
        });
        decodeRelief(device, packed, relief);
        buildMips(device, relief, "rgba16float", false);
        packed.destroy();
        return relief;
    };
    const compressible = (image: ImageBitmap) =>
        options.compress &&
        device.features.has("texture-compression-bc") &&
        image.width % 4 === 0 &&
        image.height % 4 === 0;
    let colorTexture = upload(color, "nachtgestirn:color", true);
    buildMips(device, colorTexture, "rgba8unorm", true);
    if (compressible(color)) colorTexture = compressBc1(device, colorTexture);
    const relief = heights ? reliefOf(heights, "nachtgestirn") : null;
    const sampler = device.createSampler({
        label: "nachtgestirn:maps",
        addressModeU: "repeat",
        addressModeV: "clamp-to-edge",
        magFilter: "linear",
        minFilter: "linear",
        mipmapFilter: "linear",
        // Up to sixteen taps along a footprint's long axis, at the poles and the limb.
        maxAnisotropy: 16,
    });
    // The tint keeps the luminance: the albedo scale alone sets the brightness.
    const tint = meanColor
        ? (moonColor.map(
              (c, i) => c / luminance(moonColor) / ((meanColor[i] ?? 1) / luminance(meanColor)),
          ) as unknown as Rgb)
        : ([1, 1, 1] as const);
    return {
        color: colorTexture,
        relief,
        sampler,
        albedoScale: geometricAlbedo / meanReflectance,
        albedoTint: tint,
        destroy() {
            colorTexture.destroy();
            relief?.destroy();
        },
    };
}

/** The sizes the maps come in, by how many texels around: 512, 1024, 2048, 4096 and 8192. */
export type MoonMapSize = "512" | "1k" | "2k" | "4k" | "8k";

/** Where a set of maps lies, and the color map's mean reflectance and color over the near side, `MoonMapsOptions`'. */
export interface MoonMapFiles {
    /** The color map: an image a browser decodes, sRGB, equirectangular, centered on 0° longitude, north up. */
    color: string | URL;
    /** The height map, laid out alike: LOLA's 16-bit half meters offset by 20,000, red the high byte, green the low,
     *  lossless. Without, no relief. */
    heights?: string | URL;
    /** The color map's width in texels. */
    width?: number;
    /** The color map's mean reflectance and color over the near side, linear: the CGI Moon Kit's where left out. */
    meanReflectance?: number;
    meanColor?: Rgb;
}

/** `loadMoonMaps`' options besides the maps': how far the files have come, in bytes, as they come. */
export interface LoadMoonMapsOptions extends Omit<MoonMapsOptions, "color" | "heights"> {
    /** Hears how many bytes of all the files have come, of how many, once every file has said its size. */
    onProgress?: (loaded: number, total: number) => void;
}

const WIDTHS: Readonly<Record<MoonMapSize, number>> = { "512": 512, "1k": 1024, "2k": 2048, "4k": 4096, "8k": 8192 };

// A set's files, each URL built when it is read.
const files = (size: MoonMapSize, color: () => URL, heights: () => URL): Readonly<MoonMapFiles> =>
    Object.freeze({
        get color() {
            return color();
        },
        get heights() {
            return heights();
        },
        width: WIDTHS[size],
        meanReflectance: KIT_REFLECTANCE,
        meanColor: KIT_COLOR,
    });

const UNSHIPPED = "; maps the package does not ship are made by `npx @himmelszelt/nachtgestirn data`";

/**
 * The seen maps, the default: made by `pnpm data:maps` from NASA's CGI Moon Kit, the color map and the heights from
 * LOLA's 64 texels per degree, where the part of the Moon no libration ever turns to Earth is that part's own mean
 * color at no height, which makes them a third smaller. For views from Earth or a low orbit around it; a globe, a
 * camera that orbits the Moon, or anything else that shows the far side takes `MOON_MAPS_WHOLE`. By how many texels
 * around, each as far as it gives a texel to a pixel at the disc's middle (`moonMapsFor`): "512", 142 KiB, for a disc
 * up to 163 pixels across, and "1k", 537 KiB, up to 326, both shipped; "2k", 2.0 MiB, up to 652, "4k", 7.4 MiB, up to
 * 1,304, and "8k", 27 MiB, beyond, made on request by `npx @himmelszelt/nachtgestirn data maps --size 2k,4k,8k` and
 * absent until then. Resolved next to the package's own files, which bundlers that know `new URL(...,
 * import.meta.url)` copy along. The files' names and encodings are part of the package's API: see the README's Data.
 */
export const MOON_MAPS: Readonly<Record<MoonMapSize, Readonly<MoonMapFiles>>> = /* @__PURE__ */ Object.freeze({
    "512": /* @__PURE__ */ files(
        "512",
        () => new URL("../maps/moon-color-seen-512.webp", import.meta.url),
        () => new URL("../maps/moon-height-seen-512.webp", import.meta.url),
    ),
    "1k": /* @__PURE__ */ files(
        "1k",
        () => new URL("../maps/moon-color-seen-1k.webp", import.meta.url),
        () => new URL("../maps/moon-height-seen-1k.webp", import.meta.url),
    ),
    "2k": /* @__PURE__ */ files(
        "2k",
        () => new URL("../maps/moon-color-seen-2k.webp", import.meta.url),
        () => new URL("../maps/moon-height-seen-2k.webp", import.meta.url),
    ),
    "4k": /* @__PURE__ */ files(
        "4k",
        () => new URL("../maps/moon-color-seen-4k.webp", import.meta.url),
        () => new URL("../maps/moon-height-seen-4k.webp", import.meta.url),
    ),
    "8k": /* @__PURE__ */ files(
        "8k",
        () => new URL("../maps/moon-color-seen-8k.webp", import.meta.url),
        () => new URL("../maps/moon-height-seen-8k.webp", import.meta.url),
    ),
});

/**
 * The whole maps, the far side too, as `MOON_MAPS` otherwise: for a globe, a camera that orbits the Moon, or anything
 * else that shows the part Earth never sees. Not shipped: `npx @himmelszelt/nachtgestirn data maps --whole --size
 * 512,1k,2k,4k,8k` makes them next to the package's own files. "512", 207 KiB, "1k", 799 KiB, "2k", 2.9 MiB, "4k",
 * 11.0 MiB, "8k", 40.5 MiB.
 */
export const MOON_MAPS_WHOLE: Readonly<Record<MoonMapSize, Readonly<MoonMapFiles>>> = /* @__PURE__ */ Object.freeze({
    "512": /* @__PURE__ */ files(
        "512",
        () => new URL("../maps/moon-color-512.webp", import.meta.url),
        () => new URL("../maps/moon-height-512.webp", import.meta.url),
    ),
    "1k": /* @__PURE__ */ files(
        "1k",
        () => new URL("../maps/moon-color-1k.webp", import.meta.url),
        () => new URL("../maps/moon-height-1k.webp", import.meta.url),
    ),
    "2k": /* @__PURE__ */ files(
        "2k",
        () => new URL("../maps/moon-color-2k.webp", import.meta.url),
        () => new URL("../maps/moon-height-2k.webp", import.meta.url),
    ),
    "4k": /* @__PURE__ */ files(
        "4k",
        () => new URL("../maps/moon-color-4k.webp", import.meta.url),
        () => new URL("../maps/moon-height-4k.webp", import.meta.url),
    ),
    "8k": /* @__PURE__ */ files(
        "8k",
        () => new URL("../maps/moon-color-8k.webp", import.meta.url),
        () => new URL("../maps/moon-height-8k.webp", import.meta.url),
    ),
});

/**
 * The smallest maps that give a disc `discPixels` across a texel to a pixel at its middle, a map π times the disc's
 * width, as a key of `MOON_MAPS` and `MOON_MAPS_WHOLE`: "512" up to 163 pixels, "1k" to 326, "2k" to 652, "4k"
 * beyond. Never finer than `largest`, "4k" by default: the "8k" maps, for a disc past 1,304 pixels, are 130 MiB on the
 * GPU more.
 */
export function moonMapsFor(discPixels: number, largest: MoonMapSize = "4k"): MoonMapSize {
    const sizes = Object.keys(WIDTHS) as MoonMapSize[];
    const last = sizes.indexOf(largest);
    const first = sizes.findIndex((size) => WIDTHS[size] >= Math.PI * discPixels);
    return sizes[first < 0 ? last : Math.min(first, last)] ?? "4k";
}

/**
 * Fetches and decodes a set of maps, as a browser does, and uploads them: `createMoonMaps` with the images, which it
 * closes after. The package's seen 1K set by default. `onProgress` hears how many bytes of all the files have come, of
 * how many, once every file has said its size.
 */
export async function loadMoonMaps(
    device: GPUDevice,
    files: MoonMapFiles = MOON_MAPS["1k"],
    options: LoadMoonMapsOptions = {},
): Promise<MoonMaps> {
    const { onProgress, ...rest } = options;
    const urls = [files.color, files.heights];
    const loaded = urls.map(() => 0);
    const sizes = urls.map((url) => (url ? Number.NaN : 0));
    const report = () => {
        const total = sizes.reduce((a, b) => a + b, 0);
        if (onProgress && Number.isFinite(total))
            onProgress(
                Math.min(
                    loaded.reduce((a, b) => a + b, 0),
                    total,
                ),
                total,
            );
    };
    const decode = async (url: string | URL | undefined, i: number) => {
        if (!url) return null;
        const response = await fetch(url);
        if (!response.ok) throw new Error(`nachtgestirn: ${url} gave ${response.status}${UNSHIPPED}`);
        const type = response.headers.get("content-type") ?? "";
        sizes[i] = Number(response.headers.get("content-length")) || 0;
        let blob: Blob;
        if (onProgress && response.body) {
            const pieces: Uint8Array[] = [];
            const reader = response.body.getReader();
            for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
                pieces.push(piece.value);
                loaded[i] = (loaded[i] ?? 0) + piece.value.length;
                report();
            }
            blob = new Blob(pieces as BlobPart[], { type });
        } else {
            blob = await response.blob();
        }
        return createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    };
    // Each image closed whatever fails: a file that does not come, or the upload.
    const decoded = await Promise.allSettled(urls.map(decode));
    const [color, heights] = decoded.map((d) => (d.status === "fulfilled" ? d.value : null));
    try {
        for (const d of decoded) if (d.status === "rejected") throw d.reason;
        if (!color) throw new Error("nachtgestirn: no color map; a set of maps with `color`");
        const meanReflectance = rest.meanReflectance ?? files.meanReflectance;
        const meanColor = rest.meanColor === undefined ? files.meanColor : rest.meanColor;
        return createMoonMaps(device, {
            color,
            ...(heights ? { heights } : {}),
            ...rest,
            ...(meanReflectance === undefined ? {} : { meanReflectance }),
            ...(meanColor === undefined ? {} : { meanColor }),
        });
    } finally {
        color?.close();
        heights?.close();
    }
}

const pipelines = new WeakMap<GPUDevice, Map<string, GPUComputePipeline>>();

function pipeline(device: GPUDevice, key: string, make: () => GPUComputePipeline) {
    const byDevice = pipelines.get(device) ?? new Map<string, GPUComputePipeline>();
    pipelines.set(device, byDevice);
    let found = byDevice.get(key);
    if (!found) {
        found = make();
        byDevice.set(key, found);
    }
    return found;
}

const compute = (device: GPUDevice, label: string, code: string, entryPoint: string, constants = {}) =>
    device.createComputePipeline({
        label,
        layout: "auto",
        compute: { module: device.createShaderModule({ label, code }), entryPoint, constants },
    });

function dispatch(
    device: GPUDevice,
    encoder: GPUCommandEncoder,
    pipe: GPUComputePipeline,
    source: GPUTextureView,
    target: GPUTextureView,
    width: number,
    height: number,
) {
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipe);
    const group = (index: number, resource: GPUTextureView) =>
        device.createBindGroup({ layout: pipe.getBindGroupLayout(index), entries: [{ binding: 0, resource }] });
    pass.setBindGroup(0, group(0, source));
    pass.setBindGroup(1, group(1, target));
    pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
    pass.end();
}

function decodeRelief(device: GPUDevice, packed: GPUTexture, relief: GPUTexture) {
    const pipe = pipeline(device, "relief", () =>
        compute(
            device,
            "nachtgestirn:relief",
            [wgsl.moonOutput("rgba16float"), wgsl.surface, wgsl.relief].join("\n"),
            "ngRelief",
        ),
    );
    const encoder = device.createCommandEncoder({ label: "nachtgestirn:relief" });
    const target = relief.createView({ baseMipLevel: 0, mipLevelCount: 1 });
    dispatch(device, encoder, pipe, packed.createView(), target, relief.width, relief.height);
    device.queue.submit([encoder.finish()]);
}

function buildMips(device: GPUDevice, texture: GPUTexture, format: GPUTextureFormat, srgb: boolean) {
    const pipe = pipeline(device, `mips ${format} ${srgb}`, () =>
        compute(
            device,
            "nachtgestirn:mips",
            [wgsl.moonOutput(format), wgsl.surface, wgsl.mips].join("\n"),
            "ngDownsample",
            { NG_MIP_SRGB: srgb ? 1 : 0 },
        ),
    );
    const encoder = device.createCommandEncoder({ label: "nachtgestirn:mips" });
    for (let level = 1; level < texture.mipLevelCount; level++) {
        const source = texture.createView({ baseMipLevel: level - 1, mipLevelCount: 1 });
        const target = texture.createView({ baseMipLevel: level, mipLevelCount: 1 });
        const width = Math.max(1, texture.width >> level);
        const height = Math.max(1, texture.height >> level);
        dispatch(device, encoder, pipe, source, target, width, height);
    }
    device.queue.submit([encoder.finish()]);
}

/** The color map with its levels as BC1, encoded on the GPU level by level; the uncompressed one destroyed. */
function compressBc1(device: GPUDevice, texture: GPUTexture): GPUTexture {
    const pipe = pipeline(device, "bc1", () => compute(device, "nachtgestirn:bc1", wgsl.bc1, "ngEncodeBc1"));
    const compressed = device.createTexture({
        label: texture.label,
        size: [texture.width, texture.height],
        format: "bc1-rgba-unorm",
        mipLevelCount: texture.mipLevelCount,
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    });
    // Each level's blocks, a row padded to 256 bytes, one after the other.
    const levels = Array.from({ length: texture.mipLevelCount }, (_, level) => {
        const across = Math.ceil(Math.max(1, texture.width >> level) / 4);
        const down = Math.ceil(Math.max(1, texture.height >> level) / 4);
        return { level, across, down, row: Math.ceil((across * 8) / 256) * 256 };
    });
    let offset = 0;
    const placed = levels.map((l) => {
        const at = offset;
        offset += l.row * l.down;
        return { ...l, offset: at };
    });
    const blocks = device.createBuffer({
        label: "nachtgestirn:bc1",
        size: offset,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    const encoder = device.createCommandEncoder({ label: "nachtgestirn:bc1" });
    for (const { level, across, down, row, offset } of placed) {
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipe);
        pass.setBindGroup(
            0,
            device.createBindGroup({
                layout: pipe.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: texture.createView({ baseMipLevel: level, mipLevelCount: 1 }) },
                    { binding: 1, resource: { buffer: blocks, offset, size: row * down } },
                ],
            }),
        );
        pass.dispatchWorkgroups(Math.ceil(across / 8), Math.ceil(down / 8));
        pass.end();
        encoder.copyBufferToTexture(
            { buffer: blocks, offset, bytesPerRow: row, rowsPerImage: down },
            { texture: compressed, mipLevel: level },
            [across * 4, down * 4],
        );
    }
    device.queue.submit([encoder.finish()]);
    blocks.destroy();
    texture.destroy();
    return compressed;
}

/**
 * The roughness maps, made by `pnpm data:roughness` from Rosenburg et al. 2011's LOLA maps: red the median slope over
 * 57 m in tenths of a degree, green the Hurst exponent from 57 m to 2.7 km, 0.5 to 1 over 0 to 255. Optional, for a
 * pass that draws the slopes below the relief's texels, `MoonParams.roughnessMap`. Seen, as `MOON_MAPS`, and whole, as
 * `MOON_MAPS_WHOLE`, by the same reasoning. None is shipped: `npx @himmelszelt/nachtgestirn data roughness --size
 * 512,1k,2k,4k [--whole]` makes them next to the package's own files, 129 KiB, 501 KiB, 1.8 MiB and 5.3 MiB seen. The
 * 4K, 7.7 MiB whole, is as fine as the source goes. They only set how steep the noise is, so a smaller one than the
 * color map serves.
 */
export const MOON_ROUGHNESS: Readonly<Record<Exclude<MoonMapSize, "8k">, URL>> = /* @__PURE__ */ Object.freeze({
    get "512"() {
        return new URL("../maps/moon-roughness-seen-512.webp", import.meta.url);
    },
    get "1k"() {
        return new URL("../maps/moon-roughness-seen-1k.webp", import.meta.url);
    },
    get "2k"() {
        return new URL("../maps/moon-roughness-seen-2k.webp", import.meta.url);
    },
    get "4k"() {
        return new URL("../maps/moon-roughness-seen-4k.webp", import.meta.url);
    },
});

/** The whole roughness maps, the far side too, for what `MOON_MAPS_WHOLE` is for. Not shipped, made on request. */
export const MOON_ROUGHNESS_WHOLE: Readonly<Record<Exclude<MoonMapSize, "8k">, URL>> = /* @__PURE__ */ Object.freeze({
    get "512"() {
        return new URL("../maps/moon-roughness-512.webp", import.meta.url);
    },
    get "1k"() {
        return new URL("../maps/moon-roughness-1k.webp", import.meta.url);
    },
    get "2k"() {
        return new URL("../maps/moon-roughness-2k.webp", import.meta.url);
    },
    get "4k"() {
        return new URL("../maps/moon-roughness-4k.webp", import.meta.url);
    },
});

/** Uploads a roughness map, decoded without color conversion or premultiplied alpha, for `MoonParams.roughnessMap`:
 *  an rgba8unorm texture, the caller's to destroy. */
export function createMoonRoughness(device: GPUDevice, image: ImageBitmap): GPUTexture {
    const texture = device.createTexture({
        label: "nachtgestirn:roughness",
        size: [image.width, image.height],
        format: "rgba8unorm",
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    device.queue.copyExternalImageToTexture({ source: image }, { texture }, [image.width, image.height]);
    return texture;
}

/** Fetches, decodes and uploads a roughness map, one of `MOON_ROUGHNESS` once made, or yours: `createMoonRoughness`
 *  with the image, which it closes after. */
export async function loadMoonRoughness(device: GPUDevice, from: string | URL): Promise<GPUTexture> {
    const response = await fetch(from);
    if (!response.ok) throw new Error(`nachtgestirn: ${from} gave ${response.status}${UNSHIPPED}`);
    const image = await createImageBitmap(await response.blob(), {
        colorSpaceConversion: "none",
        premultiplyAlpha: "none",
    });
    try {
        return createMoonRoughness(device, image);
    } finally {
        image.close();
    }
}
