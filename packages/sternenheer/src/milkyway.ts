// The Milky Way's map on the GPU, the ones the package ships and the larger one its data command builds.
import downsample from "./wgsl/milkyway.comp.wgsl";

/** Where a map lies, with its width in texels, the luminance in cd/m² a texel of value 1 stands for, and the stops
 *  below 1 its 8 bits span, each channel's logarithm; 0 or none for an sRGB-encoded map. */
export interface MilkyWayFiles {
    url: string | URL;
    width: number;
    luminance: number;
    stops?: number;
    /** For a map the package does not ship: the command that builds it, named when it is missing. */
    build?: string;
    /** For the package's maps: where the map per cell of the sky lies, `milkyway-cells.bin`, with which a pass swaps
     *  light between map and stars in each direction, so that none is counted twice and none is lost. */
    cells?: string | URL;
}

/**
 * A texel of value 1 of the package's maps, in cd/m²; the same for the 8K map, which `scripts/milkyway.mjs` scales by
 * its texels' area. With it the maps' mean over the sky is 37.5 S10, the light of the stars they hold, Gaia's from G
 * 11.5 on. Known to about a tenth, and more likely low than high: counts of Gaia's stars per magnitude give those stars
 * 39 S10, between 32 and 42 by how the counts run on past magnitude 17, and the map shows its own stars of G 11.5 to
 * 14 at 0.85 of their light in V. A number of the maps shipped, which a recalibrated map changes with its file.
 */
export const MILKY_WAY_LUMINANCE = 1.1554e-3;
/** The stops below 1 the package's maps' 8 bits span: 255 steps of 3.3% each, so the dark sky between the clouds
 *  resolves as finely as the clouds. */
export const MILKY_WAY_STOPS = 12;

/** Where the package's maps' cells lie, `milkyway-cells.bin`, 8 KB: the one place that says where they are fetched
 *  from. */
export const MILKY_WAY_CELLS: URL = /* @__PURE__ */ new URL("../data/milkyway-cells.bin", import.meta.url);
const SHIPPED = { luminance: MILKY_WAY_LUMINANCE, stops: MILKY_WAY_STOPS, cells: MILKY_WAY_CELLS };

/** The cells `milkyway-cells.bin` and a pass' depth table are laid out in: pbrt's octahedral equal-area square, this
 *  many across, 40 square degrees a cell: fine enough for the Milky Way's clouds, coarse enough that the stars
 *  counted in a cell are many, and read filtered, so no edge shows. */
export const CELLS = 32;
/** The limiting magnitudes a depth table holds, from `CELL_FROM` in steps of `CELL_STEP`: brighter stars stay out of
 *  the map's share, and fainter than 13.875, where the tiers' magnitude code ends, no star the pass draws goes. */
export const CELL_FROM = 6.5;
export const CELL_STEP = 0.125;
export const CELL_LEVELS = 60;
/** The magnitude the cells count the stars to, where Tycho-2 is complete and NASA's map begins: a star to it is none
 *  of the map's, so the map carries its light until the pass draws it. */
export const CELL_TO = 11.5;
/** What the map holds of the light of a star past `CELL_TO`, per quarter magnitude of the tiers' V, all of it from
 *  12.75 on: NASA's layer begins at Gaia's G 11.5, V 11.7 for a star of the Sun's color, so a fainter star by Tycho-2
 *  is in it or not by its color and the error of its magnitude. Measured on the tiers' stars away from the Milky Way
 *  against the map at `MILKY_WAY_LUMINANCE`, `pnpm data:cells --shares`. Drawn, such a star takes this share of its
 *  light from the map; the rest was in neither. */
const MAP_SHARES = [0.3, 0.59, 0.76, 0.86, 0.96];
export const mapShare = (magnitude: number): number =>
    MAP_SHARES[Math.floor((Math.max(magnitude, CELL_TO) - CELL_TO) * 4)] ?? 1;

/** The cell of a unit vector in J2000 equatorial coordinates: pbrt-v4's EqualAreaSphereToSquare, row by row. */
export function equalAreaCell(n: number, x: number, y: number, z: number): number {
    const [ax, ay] = [Math.abs(x), Math.abs(y)];
    const r = Math.sqrt(Math.max(1 - Math.abs(z), 0));
    const big = Math.max(ax, ay);
    let phi = big === 0 ? 0 : (Math.atan(Math.min(ax, ay) / big) * 2) / Math.PI;
    if (ax < ay) phi = 1 - phi;
    let [u, v] = [r - phi * r, phi * r];
    if (z < 0) [u, v] = [1 - v, 1 - u];
    const i = Math.min(Math.floor(((x < 0 ? -u : u) + 1) * 0.5 * n), n - 1);
    const j = Math.min(Math.floor(((y < 0 ? -v : v) + 1) * 0.5 * n), n - 1);
    return j * n + i;
}

/** The map per cell, as `scripts/cells.mjs` writes it: each cell's mean luminance, and the light of the stars the
 *  map lacks and a frame may leave out, the tiers' from V `from` to `CELL_TO`, in cd/m². */
export interface MilkyWayCells {
    readonly from: number;
    readonly map: Float32Array;
    readonly stars: Float32Array;
}

function cellsFromBuffer(buffer: ArrayBuffer): MilkyWayCells {
    const head = new Uint32Array(buffer, 0, 3);
    if (buffer.byteLength !== 20 + CELLS * CELLS * 8 || head[0] !== 0x574d4853 || head[1] !== 2 || head[2] !== CELLS)
        throw new Error(`sternenheer: not the Milky Way's cells, ${CELLS} by ${CELLS}, version 2`);
    const [from = CELL_FROM, to] = new Float32Array(buffer, 12, 2);
    if (to !== CELL_TO) throw new Error(`sternenheer: the Milky Way's cells count the stars to another magnitude`);
    return {
        from,
        map: new Float32Array(buffer, 20, CELLS * CELLS),
        stars: new Float32Array(buffer, 20 + CELLS * CELLS * 4, CELLS * CELLS),
    };
}

/**
 * The package's maps, made by `pnpm data:milkyway` from NASA's Deep Star Maps 2020: the light of the stars past the
 * Hipparcos and Tycho stars, Gaia DR2's from G 11.5 on, in J2000 equatorial coordinates, plate carrée with right
 * ascension increasing to the left, each channel's logarithm in 8 bits, the stars that stood out as points taken out
 * and their light spread around them. Shipped: "2k", 2048 texels around, 810 KB, a texel 10 arcminutes, enough for a
 * view of the whole sky; "4k", 4096, 4 MB, for zooming in. Built on request from NASA's 8K map, and absent until then:
 * "8k", 19 MB, 171 MB on the GPU, for views where a pixel spans less than the 4K map's texel of 5.3 arcminutes.
 * Resolved next to the package's own files, which bundlers that know `new URL(..., import.meta.url)` copy along.
 */
export const MILKY_WAY_MAPS = {
    "2k": { url: /* @__PURE__ */ new URL("../data/milkyway-2k.webp", import.meta.url), width: 2048, ...SHIPPED },
    "4k": { url: /* @__PURE__ */ new URL("../data/milkyway-4k.webp", import.meta.url), width: 4096, ...SHIPPED },
    "8k": {
        url: /* @__PURE__ */ new URL("../data/milkyway-8k.webp", import.meta.url),
        width: 8192,
        ...SHIPPED,
        build: "npx @himmelszelt/sternenheer data milkyway --size 8k, or pnpm data:milkyway --size 8k in the repository",
    },
} as const satisfies Readonly<Record<string, MilkyWayFiles>>;

/** A map uploaded: its texture, the sampler, its luminance and its stops, as `MilkyWayFiles` has them. */
export interface MilkyWay {
    readonly texture: GPUTexture;
    readonly sampler: GPUSampler;
    readonly luminance: number;
    readonly stops: number;
    /** The map per cell, for the package's maps; null for a map of one's own, which the pass draws as it is. */
    readonly cells: MilkyWayCells | null;
    destroy(): void;
}

/** A decoded map: `createImageBitmap` of its file with `colorSpaceConversion: "none"`, or its texels
 *  as RGBA bytes, row by row, as a decoder outside the browser gives them. */
export type MilkyWayImage = ImageBitmap | { width: number; height: number; data: Uint8Array };

const pipelines = new WeakMap<GPUDevice, Map<number, GPUComputePipeline>>();

/** Fills a logarithmic map's mipmap levels in light, not in logarithms, so a level holds the mean of the light. */
function fillMipmaps(device: GPUDevice, texture: GPUTexture, stops: number): void {
    const cached = pipelines.get(device) ?? new Map<number, GPUComputePipeline>();
    pipelines.set(device, cached);
    let pipeline = cached.get(stops);
    if (!pipeline) {
        const module = device.createShaderModule({ label: "sternenheer:milkyway-mipmaps", code: downsample });
        pipeline = device.createComputePipeline({
            label: "sternenheer:milkyway-mipmaps",
            layout: "auto",
            compute: { module, entryPoint: "shMilkyWayDown", constants: { SH_STOPS: stops } },
        });
        cached.set(stops, pipeline);
    }
    const encoder = device.createCommandEncoder({ label: "sternenheer:milkyway-mipmaps" });
    for (let level = 1; level < texture.mipLevelCount; level++) {
        const view = (baseMipLevel: number) => texture.createView({ baseMipLevel, mipLevelCount: 1 });
        const bindGroup = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: view(level - 1) },
                { binding: 1, resource: view(level) },
            ],
        });
        const pass = encoder.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bindGroup);
        pass.dispatchWorkgroups(
            Math.ceil(Math.max(1, texture.width >> level) / 8),
            Math.ceil(Math.max(1, texture.height >> level) / 8),
        );
        pass.end();
    }
    device.queue.submit([encoder.finish()]);
}

/** How a decoded map is read, the package's encoding by default: the luminance in cd/m² a texel of value 1 stands
 *  for, the stops below 1 its 8 bits span, 0 for an sRGB-encoded map, and for the package's maps the bytes of
 *  `milkyway-cells.bin`, with which a pass keeps the light of map and stars together in each direction. */
export interface MilkyWayOptions {
    luminance?: number;
    stops?: number;
    cells?: ArrayBuffer | null;
}

/** Uploads a decoded map. An sRGB-encoded map, `stops` 0, the shader reads linear. A logarithmic map gets mipmaps, a
 *  third more memory, so a view of the whole sky averages its light instead of picking texels. */
export function createMilkyWay(device: GPUDevice, image: MilkyWayImage, options: MilkyWayOptions = {}): MilkyWay {
    const { luminance = MILKY_WAY_LUMINANCE, stops = MILKY_WAY_STOPS, cells = null } = options;
    const { width, height } = image;
    const mipLevelCount = stops > 0 ? Math.floor(Math.log2(Math.max(width, height))) + 1 : 1;
    const texture = device.createTexture({
        label: "sternenheer:milkyway",
        size: [width, height],
        format: stops > 0 ? "rgba8unorm" : "rgba8unorm-srgb",
        mipLevelCount,
        usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT |
            (mipLevelCount > 1 ? GPUTextureUsage.STORAGE_BINDING : 0),
    });
    if ("data" in image)
        device.queue.writeTexture({ texture }, image.data, { bytesPerRow: width * 4 }, [width, height]);
    else device.queue.copyExternalImageToTexture({ source: image }, { texture }, [width, height]);
    if (mipLevelCount > 1) fillMipmaps(device, texture, stops);
    const sampler = device.createSampler({
        label: "sternenheer:milkyway",
        addressModeU: "repeat",
        addressModeV: "clamp-to-edge",
        magFilter: "linear",
        minFilter: "linear",
        mipmapFilter: "linear",
    });
    return {
        texture,
        sampler,
        luminance,
        stops,
        cells: cells ? cellsFromBuffer(cells) : null,
        destroy: () => texture.destroy(),
    };
}

/** Fetches, decodes and uploads a map, the shipped "2k" by default, with its cells where `files` names them. A map
 *  not built yet throws, naming the command that builds it. */
export async function loadMilkyWay(device: GPUDevice, files: MilkyWayFiles = MILKY_WAY_MAPS["2k"]): Promise<MilkyWay> {
    const response = await fetch(files.url).catch(() => null);
    // A static server's fallback page is no map either.
    if (!response?.ok || response.headers.get("content-type")?.startsWith("text/html"))
        throw new Error(
            `sternenheer: no Milky Way map at ${files.url}${files.build ? `; build it with ${files.build}` : ""}`,
        );
    const image = await createImageBitmap(await response.blob(), {
        colorSpaceConversion: "none",
        premultiplyAlpha: "none",
    });
    let cells: ArrayBuffer | null = null;
    if (files.cells) {
        const fetched = await fetch(files.cells).catch(() => null);
        if (!fetched?.ok || fetched.headers.get("content-type")?.startsWith("text/html"))
            throw new Error(`sternenheer: no Milky Way cells at ${files.cells}`);
        cells = await fetched.arrayBuffer();
    }
    return createMilkyWay(device, image, { luminance: files.luminance, stops: files.stops ?? 0, cells });
}
