// Today's look of the stars as reference pictures: the table of pictures, the renderer under Dawn, the
// files they are kept in and the comparison later steps run against them. `pnpm reference` makes them, the GPU tests
// compare. The pass is taken as `dist` builds it.
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { airTable, createAirTexture, DEFAULT_ATMOSPHERE_MODEL } from "@himmelszelt/dunstkreis";
import {
    ev100FromLuminance,
    lowLightCompensation,
    MOON_WHITE,
    NO_WHITE_BALANCE,
    whiteBalance,
} from "@himmelszelt/helldunkel";
import { type AstronomicalTime, equatorialToVector, julianEphemerisDay, stars as sky } from "@himmelszelt/sternzeit";
import sharp from "sharp";
import {
    createMilkyWay,
    createStarsPassWith,
    type DeepStars,
    HIPPARCOS,
    loadCatalog,
    loadDeepStars,
    loadFaintStars,
    loadStars,
    MILKY_WAY_MAPS,
    type MilkyWay,
    type PackedStars,
    STAR_FILES,
    type StarCatalog,
    type Stars,
    type StarsParams,
    type StarsPass,
    type StarsReport,
    starAt,
    TYCHO,
} from "../dist-internal/internal.js";

const DEG = Math.PI / 180;
export const REFERENCE_DIR = fileURLToPath(new URL("./reference/", import.meta.url));
/** `STERNENHEER_STARS=tiers` draws the pictures with the stars `loadStars` gives, the three tiers for Hipparcos' and
 *  Tycho-2's sets and Yale's original for Yale's, to compare against the references made with today's catalogs. */
export const TIERS = process.env.STERNENHEER_STARS === "tiers";
/** `STERNENHEER_LIMIT` holds the stars to that magnitude, 8 say, the reference's own depth for the tiers. */
const LIMIT = Number(process.env.STERNENHEER_LIMIT ?? 99);
export const MANIFEST = `${REFERENCE_DIR}manifest.json`;

/** The site's metered exposure (sternenheer/meter.ts) on a moonless night, from what the stars pass knows: the sky's
 *  light lowered for a dim scene, held at NIGHT_EV100 -6.5 there. The sky's light comes from dunstkreis' pass, which is
 *  not drawn here; any sky under some 2.6e-4 cd/m² meters the same -6.5, as the winter pictures' sky does, the Sun 55°
 *  under the horizon. */
export function meteredEV100(skyLuminance = 0): number {
    return Math.min(Math.max(ev100FromLuminance(skyLuminance) - lowLightCompensation(skyLuminance), -6.5), 20);
}

/** What every picture shares: the size, the moments and place, the pass' options and params as the site sets them. */
export const FIXED = {
    width: 1920,
    height: 1080,
    // The site's default place, sternzeit's state.ts.
    place: { latitude: 52.3920607, longitude: 13.0925765, heightM: 1 },
    moments: {
        // A new Moon, 57° under the horizon, the Sun 55° under it; Orion 32° up in the SSW, the pole 52°.
        winter: { year: 2026, month: 1, day: 18, hour: 22, minute: 0, second: 0, utcOffsetSeconds: 0 },
        // The galactic center 6.3° up in the SSW (az 200), the Sun 17.0° and the new Moon 17.2° under the horizon: from
        // 52.4° N the center never rises past 8.7°, and in the weeks it is up at night the Sun stays within 19° of the
        // horizon.
        summer: { year: 2026, month: 8, day: 12, hour: 21, minute: 0, second: 0, utcOffsetSeconds: 0 },
    } satisfies Record<string, AstronomicalTime>,
    // The catalogs as the loaders' defaults: compact.
    catalogs: "compact",
    // As the site's renderer.ts makes its pass.
    options: { capacity: 256, tileSize: 16 },
    toneMap: "neutral",
    // SDR, as the stars figure renders without an HDR display; the hero on an HDR display renders at the page's
    // headroom, 4 by default, which these pictures leave out.
    headroom: 1,
    // As the site's renderer.ts updates the pass: the eye's veil (glare) never set, so 0; the figures' "glare" switch is
    // the spread light, on, its strength 1; no twinkling (the figure's switch is off, the hero passes false); no lines.
    params: {
        knee: 1,
        spread: 1,
        glare: 0,
        psfPixels: 0.7,
        viewerFov: 30,
        seeing: null,
        scintillation: 1,
        timeS: 0,
        constellations: false,
        starCompensation: 0,
        milkyWayCompensation: 0,
    } satisfies Partial<StarsParams>,
    exposures: {
        // Both looks on a moonless night: the stars figure metered (its "metered" button starts pressed) and the hero
        // (ev100 null, and hero.ts' nightStops 0 for a sky under 0.001 cd/m²).
        metered: meteredEV100(),
        // The stars figure with "metered" off: its slider starts at EV100 -9.
        long: -9,
        // The first set's raw exposures: the metered night and a nautical twilight's sky, some 0.03 cd/m², metered.
        night: -2.5,
        twilight: 0,
    },
} as const;

/** How the frame is finished, by the stars pass' own display output: the eye at night, each star judged by its own
 *  light, and no white balance beside it, as the site has it since the eye's shift is the one tint. `camera` is the
 *  first set's raw pass: neither. */
export const LOOKS = {
    // sternenheer/Stars.astro and stars.ts at their defaults: "night vision" pressed, metered.
    // Made with the night vision of then, Jensen et al.'s model, which these looks keep by name.
    figure: { nightVision: "jensen", whiteBalance: false },
    // The same figure with "metered" off, at its slider's start.
    manual: { nightVision: "jensen", whiteBalance: false },
    // hero.ts: night vision on, glare true, milkyWay true, air true, metered.
    hero: { nightVision: "jensen", whiteBalance: false },
    camera: { nightVision: false, whiteBalance: false },
} as const;

/** The looks whose display picture the freeze moved, until the references are remade: night vision judges each star
 *  by its own light, and the figure's and the manual look's white balance on the Moon's white is gone. Their light,
 *  the linear pictures and the totals, is compared as before. */
export const DISPLAY_MOVED: readonly Look[] = ["figure", "manual", "hero"];

export type Look = keyof typeof LOOKS;
export type Moment = keyof typeof FIXED.moments;
export type Exposure = keyof typeof FIXED.exposures;
/** Y the Yale catalog, H Hipparcos' faint stars, T Tycho-2's deep stars. */
export type StarSets = "Y" | "YH" | "YHT";
export type Light = "sum" | "stars" | "milkyWay";

/** A wanted difference, in place of pixel equality: the total light within a share, no display value darker than the
 *  reference by more than `by` (0 to 1), the aperture light of the catalog's stars brighter than V `brighterThan`
 *  within a share each. */
export type Expectation =
    | { kind: "totalLight"; of: Light; within: number }
    | { kind: "noDarker"; by: number }
    | { kind: "brightStars"; brighterThan: number; within: number };

export interface Picture {
    name: string;
    look: Look;
    moment: Moment;
    /** Vertical field of view in degrees, as the site's camera: a pinhole up to 100°, bent towards a fisheye beyond. */
    fov: number;
    /** Where the view looks: a J2000 direction in degrees, or a compass azimuth and altitude. */
    towards: { ra: number; dec: number; label: string } | { azimuth: number; altitude: number; label: string };
    air: boolean;
    exposure: Exposure;
    sets: StarSets;
    expect?: Expectation[];
}

const GC = { ra: 266.405, dec: -28.936, label: "galactic center" };
const ORION = { ra: 83.9, dec: -3.3, label: "Orion" };
const POLE = { ra: 0, dec: 90, label: "north pole" };
const ZENITH = { azimuth: 180, altitude: 90, label: "zenith" };
const HORIZON = { azimuth: 150, altitude: 10, label: "horizon SSE" };
// The views the two figures open with: Stars.astro's camera, yaw 180°, pitch 35°, fov 120°; hero.ts' 205°, 20°, 85°.
const FIGURE_VIEW = { azimuth: 180, altitude: 35, label: "figure's view S" };
const HERO_VIEW = { azimuth: 205, altitude: 20, label: "hero's view SSW" };

const figure = { look: "figure", moment: "winter", air: true, exposure: "metered", sets: "YH" } as const;
const hero = { look: "hero", moment: "winter", air: true, exposure: "metered" } as const;
const manual = { look: "manual", air: true, exposure: "long", sets: "YH" } as const;
const camera = { look: "camera", moment: "winter", air: true, sets: "YH" } as const;

// The stars figure loads the catalogs the page's setting picks, Yale and Hipparcos by default, at any field of view;
// the hero Hipparcos' under 100° and Tycho-2's under 30° (FAINT_UNDER, DEEP_UNDER), so at 30° not yet.
export const PICTURES: readonly Picture[] = [
    { name: "01-figure-default120", ...figure, fov: 120, towards: FIGURE_VIEW },
    { name: "02-figure-zenith100", ...figure, fov: 100, towards: ZENITH },
    { name: "03-figure-orion60", ...figure, fov: 60, towards: ORION },
    { name: "04-figure-orion40", ...figure, fov: 40, towards: ORION },
    { name: "05-figure-orion10", ...figure, fov: 10, towards: ORION },
    { name: "06-figure-pole40", ...figure, fov: 40, towards: POLE },
    { name: "07-figure-horizon60", ...figure, fov: 60, towards: HORIZON },
    { name: "08-hero-85", ...hero, fov: 85, towards: HERO_VIEW, sets: "YH" },
    { name: "09-hero-60", ...hero, fov: 60, towards: HERO_VIEW, sets: "YH" },
    { name: "10-hero-30", ...hero, fov: 30, towards: HERO_VIEW, sets: "YH" },
    { name: "11-manual-gc100-summer", ...manual, moment: "summer", fov: 100, towards: GC },
    { name: "12-manual-gc60-summer", ...manual, moment: "summer", fov: 60, towards: GC },
    { name: "13-manual-gc60-summer-vacuum", ...manual, moment: "summer", fov: 60, towards: GC, air: false },
    { name: "14-manual-gc40-summer-tycho", ...manual, moment: "summer", fov: 40, towards: GC, sets: "YHT" },
    { name: "15-manual-gc10-summer-tycho", ...manual, moment: "summer", fov: 10, towards: GC, sets: "YHT" },
    { name: "16-manual-figure120", ...manual, moment: "winter", fov: 120, towards: FIGURE_VIEW },
    { name: "17-manual-zenith100", ...manual, moment: "winter", fov: 100, towards: ZENITH },
    { name: "18-manual-zenith100-yale", ...manual, moment: "winter", fov: 100, towards: ZENITH, sets: "Y" },
    // Three of the first set's dark ones, as they were.
    { name: "19-camera-zenith100-night", ...camera, fov: 100, towards: ZENITH, exposure: "night" },
    { name: "20-camera-zenith100-twilight", ...camera, fov: 100, towards: ZENITH, exposure: "twilight" },
    { name: "21-camera-horizon60-twilight", ...camera, fov: 60, towards: HORIZON, exposure: "twilight" },
];

/** The site's projection: its d (skycamera.ts' projectionDistance) and the image plane's half height. */
function projection(fov: number) {
    const d = Math.min(1, Math.max(0, (fov * DEG - 100 * DEG) / (100 * DEG)));
    const theta = (fov * DEG) / 2;
    return { d, ty: ((d + 1) * Math.sin(theta)) / (d + Math.cos(theta)) };
}

/** The Milky Way map the site's renderer picks for a view (mapForPixel): by the angle the middle pixel spans. */
export function mapFor(picture: Picture): "4k" | "8k" {
    const pixel = 2 * Math.atan(projection(picture.fov).ty / FIXED.height);
    return pixel < (2 * Math.PI) / MILKY_WAY_MAPS["4k"].width ? "8k" : "4k";
}

// The loaders fetch; here the package's files come off the disk.
const fetchFile = (async (url: string | URL) =>
    new Response(readFileSync(url instanceof URL ? url : new URL(url)))) as typeof fetch;

/** The files a picture needs that are made locally and may be missing on this machine. */
export function missingFiles(picture: Picture): string[] {
    const needed = TIERS
        ? picture.sets === "Y"
            ? [STAR_FILES.yale]
            : [STAR_FILES[1], STAR_FILES[2], STAR_FILES[3]]
        : [...(picture.sets.includes("H") ? [HIPPARCOS.compact] : [])];
    if (!TIERS && picture.sets.includes("T")) needed.push(TYCHO.compact);
    needed.push(MILKY_WAY_MAPS[mapFor(picture)].url as URL);
    return needed.filter((url) => !existsSync(url)).map((url) => fileURLToPath(url));
}

interface Data {
    catalog: StarCatalog;
    faint: PackedStars | null;
    deep: DeepStars | null;
    maps: Map<string, MilkyWay>;
    tiers?: Stars;
    yale?: Stars;
}
let data: Data | null = null;

async function loaded(device: GPUDevice, picture: Picture): Promise<Data> {
    const realFetch = globalThis.fetch;
    globalThis.fetch = fetchFile;
    try {
        data ??= { catalog: await loadCatalog(), faint: null, deep: null, maps: new Map() };
        if (picture.sets.includes("H") && !TIERS) data.faint ??= await loadFaintStars();
        if (picture.sets.includes("T") && !TIERS) data.deep ??= await loadDeepStars();
        if (TIERS && picture.sets === "Y") data.yale ??= await loadStars({ catalog: "yale" });
        if (TIERS && picture.sets !== "Y") {
            const [one, two, three] = await Promise.all(([1, 2, 3] as const).map((tier) => loadStars({ tier })));
            if (one && two && three) data.tiers ??= one.with(two).with(three);
        }
    } finally {
        globalThis.fetch = realFetch;
    }
    const size = mapFor(picture);
    if (!data.maps.has(size)) {
        const path = fileURLToPath(MILKY_WAY_MAPS[size].url as URL);
        const { data: bytes, info } = await sharp(path, { limitInputPixels: false })
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
        const image = { width: info.width, height: info.height, data: new Uint8Array(bytes.buffer, bytes.byteOffset) };
        const cells = readFileSync(MILKY_WAY_MAPS[size].cells as URL);
        data.maps.set(size, createMilkyWay(device, image, { cells: new Uint8Array(cells).buffer }));
    }
    return data;
}

/** The view as the site's cameraBasis makes it, and the sky's rotation and years for the picture's moment. */
function aim(picture: Picture) {
    const time = FIXED.moments[picture.moment];
    const rotation = sky.horizontalMatrix(time, FIXED.place);
    const t = picture.towards;
    const forward =
        "ra" in t
            ? sky.applyMatrix3(rotation, equatorialToVector({ rightAscension: t.ra, declination: t.dec }))
            : [
                  Math.cos(t.altitude * DEG) * Math.sin(t.azimuth * DEG),
                  Math.cos(t.altitude * DEG) * Math.cos(t.azimuth * DEG),
                  Math.sin(t.altitude * DEG),
              ];
    // Yaw a compass azimuth; the zenith looked at facing its azimuth.
    const yaw = "ra" in t || t.altitude < 90 ? Math.atan2(forward[0] ?? 0, forward[1] ?? 0) : t.azimuth * DEG;
    const pitch = Math.asin(Math.min(Math.max(forward[2] ?? 0, -1), 1));
    const f = [Math.cos(pitch) * Math.sin(yaw), Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch)] as const;
    const r = [Math.cos(yaw), -Math.sin(yaw), 0] as const;
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] as const;
    const { d, ty } = projection(picture.fov);
    const tx = (ty * FIXED.width) / FIXED.height;
    const inverseViewProjection = new Float32Array([
        ...r.map((c) => c * tx),
        0,
        ...u.map((c) => c * ty),
        0,
        0,
        0,
        0,
        1,
        ...f,
        0,
    ]);
    const years = (julianEphemerisDay(time) - 2451545) / 365.25;
    return { skyRotation: rotation, years, inverseViewProjection, d, f, r, u, tx, ty };
}

/** A picture rendered: the linear light in cd/m² (RGB), the stars' and the Milky Way's luminance alone, the display
 *  picture tone mapped (RGB, sRGB encoded), and the catalog's stars brighter than V 8 the frame drew, with their
 *  aperture light. */
export interface Rendered {
    linear: Float32Array;
    stars: Float32Array;
    milkyWay: Float32Array;
    display: Float32Array;
    bright: BrightStar[];
    /** How deep the linear frame drew, with the stars of `loadStars`. */
    depth?: StarsReport["counts"] | null;
}

export interface BrightStar {
    index: number;
    magnitude: number;
    pixel: [number, number];
    light: number;
}

// The radius in pixels the aperture of a bright star sums its light over.
const APERTURE = 3;

/** Draws a picture four times: all of it linear, the stars alone, the Milky Way alone, and all of it for a display;
 *  over another map of the Milky Way where one is given. */
export async function renderPicture(device: GPUDevice, picture: Picture, map?: MilkyWay): Promise<Rendered> {
    const data = await loaded(device, picture);
    const { faint, deep, maps } = data;
    const tiered = TIERS ? (picture.sets === "Y" ? data.yale : data.tiers) : undefined;
    const { width, height } = FIXED;
    const view = aim(picture);
    const table = picture.air ? airTable(DEFAULT_ATMOSPHERE_MODEL, FIXED.place.heightM) : null;
    const airTexture = table ? createAirTexture(device, table) : null;
    const radius = DEFAULT_ATMOSPHERE_MODEL.planet.groundRadiusKm;
    const ratio = radius / (radius + FIXED.place.heightM / 1000);
    const ev100 = FIXED.exposures[picture.exposure];
    const made = {
        ...(tiered && { stars: tiered }),
        milkyWay: map ?? maps.get(mapFor(picture)) ?? null,
        ...FIXED.options,
    };
    // The references' stars: Yale's catalog, Hipparcos' faint and Tycho-2's deep stars as the loaders before the tiers
    // gave them, which the internal entry still reads.
    const set = tiered
        ? {}
        : {
              set: {
                  catalog: data.catalog,
                  faint: picture.sets.includes("H") ? faint : null,
                  deep: picture.sets.includes("T") ? deep : null,
                  depth: null,
              },
          };
    const camera = (at: number) => ({
        inverseViewProjection: view.inverseViewProjection,
        projectionDistance: view.d,
        size: [width, height] as const,
        ev100: at,
    });
    const params: Partial<StarsParams> = {
        ...FIXED.params,
        // `STERNENHEER_PSF` draws with another core width, for a comparison beside the references.
        psfPixels: Number(process.env.STERNENHEER_PSF ?? FIXED.params.psfPixels),
        skyRotation: view.skyRotation,
        years: view.years,
        horizonZ: table ? -Math.sqrt(Math.max(1 - ratio * ratio, 0)) : -1,
        air: table && airTexture ? { texture: airTexture, horizon: table.horizon } : null,
        magnitudeLimit: LIMIT,
    };
    const target = device.createTexture({
        size: [width, height],
        format: "rgba32float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const read = device.createBuffer({
        size: width * height * 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    async function frame(pass: StarsPass, more: Partial<StarsParams>) {
        pass.update({ ...params, ...more });
        const encoder = device.createCommandEncoder();
        pass.encode(encoder, target);
        encoder.copyTextureToBuffer({ texture: target }, { buffer: read, bytesPerRow: width * 16 }, [width, height]);
        device.queue.submit([encoder.finish()]);
        await read.mapAsync(GPUMapMode.READ);
        const pixels = new Float32Array(read.getMappedRange().slice(0));
        read.unmap();
        return pixels;
    }
    const linearPass = await createStarsPassWith(device, { ...made, output: "scene", format: "rgba32float" }, set);
    // Written in cd/m², the cut-off, the knee and the spread at the display's exposure, as the site has it.
    const linear = { camera: camera(-Math.log2(1.2)), displayEV100: ev100 };
    const all = await frame(linearPass, { ...linear, drawStars: true, drawMilkyWay: true });
    const depth = linearPass.report()?.counts ?? null;
    const starsAlone = luminance(await frame(linearPass, { ...linear, drawStars: true, drawMilkyWay: false }));
    const catalog = linearPass.catalog() ?? data.catalog;
    const images = await linearPass.readStars(0, catalog.count);
    const milkyWay = luminance(await frame(linearPass, { ...linear, drawStars: false, drawMilkyWay: true }));
    linearPass.destroy();
    // The display: the look's eye and white balance in the pass' own finish, as helldunkel's display pass has them,
    // into a float target, so a step of 16 bits shows.
    const look = LOOKS[picture.look];
    const displayPass = await createStarsPassWith(
        device,
        {
            ...made,
            display: {
                toneMap: FIXED.toneMap,
                headroom: FIXED.headroom,
                nightVision: look.nightVision,
                whiteBalance: look.whiteBalance ? whiteBalance(MOON_WHITE) : NO_WHITE_BALANCE,
                dither: false,
            },
        },
        { format: "rgba32float", ...set },
    );
    const display = rgb(await frame(displayPass, { camera: camera(ev100), drawStars: true, drawMilkyWay: true }));
    displayPass.destroy();
    target.destroy();
    read.destroy();
    airTexture?.destroy();
    const bright: BrightStar[] = [];
    for (const [index, image] of images.entries()) {
        const [x, y] = image.pixel;
        if (!image.drawn || x < APERTURE || y < APERTURE || x > width - APERTURE || y > height - APERTURE) continue;
        const { magnitude } = starAt(catalog, index);
        if (magnitude >= 8) continue;
        bright.push({ index, magnitude, pixel: [x, y], light: aperture(starsAlone, x, y) });
    }
    return { linear: rgb(all), stars: starsAlone, milkyWay, display, bright, depth };
}

/** The luminance of a star's image: the stars' luminance summed over the pixels within `APERTURE` of its middle. */
export function aperture(plane: Float32Array, x: number, y: number): number {
    let sum = 0;
    for (let j = Math.floor(y - APERTURE); j <= Math.ceil(y + APERTURE); j++)
        for (let i = Math.floor(x - APERTURE); i <= Math.ceil(x + APERTURE); i++) {
            if (i < 0 || j < 0 || i >= FIXED.width || j >= FIXED.height) continue;
            if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= APERTURE * APERTURE) sum += plane[j * FIXED.width + i] ?? 0;
        }
    return sum;
}

const rgb = (rgba: Float32Array) => {
    const out = new Float32Array((rgba.length / 4) * 3);
    for (let p = 0; p < rgba.length / 4; p++) out.set(rgba.subarray(p * 4, p * 4 + 3), p * 3);
    return out;
};
const luminance = (rgba: Float32Array) => {
    const out = new Float32Array(rgba.length / 4);
    for (let p = 0; p < out.length; p++)
        out[p] = 0.2126 * (rgba[p * 4] ?? 0) + 0.7152 * (rgba[p * 4 + 1] ?? 0) + 0.0722 * (rgba[p * 4 + 2] ?? 0);
    return out;
};

/** The solid angle of each pixel, in steradians: the quad between the rays through its corners, each ray as
 *  dunstkreis' hzProjectRay bends it. */
function solidAngles(picture: Picture): Float32Array {
    const { width, height } = FIXED;
    const { d, f, r, u, tx, ty } = aim(picture);
    const ray = (i: number, j: number) => {
        const [x, y] = [(i / width) * 2 - 1, 1 - (j / height) * 2];
        const v = [0, 1, 2].map((k) => (r[k] ?? 0) * tx * x + (u[k] ?? 0) * ty * y + (f[k] ?? 0));
        const length = Math.hypot(...v);
        const view = v.map((c) => c / length);
        if (d <= 0) return view;
        const along = view.reduce((sum, c, k) => sum + c * (f[k] ?? 0), 0);
        const offset = view.map((c, k) => c - (f[k] ?? 0) * along);
        const rho = Math.hypot(...offset) / along;
        if (rho < 1e-7) return [...f];
        const q = rho / (d + 1);
        const cos = (Math.sqrt(1 + q * q * (1 - d * d)) - q * q * d) / (1 + q * q);
        const sin = Math.sqrt(Math.max(1 - cos * cos, 0));
        const o = Math.hypot(...offset);
        return offset.map((c, k) => (f[k] ?? 0) * cos + (c / o) * sin);
    };
    const corners: number[][] = [];
    for (let j = 0; j <= height; j++) for (let i = 0; i <= width; i++) corners.push(ray(i, j));
    const at = (i: number, j: number) => corners[j * (width + 1) + i] ?? [0, 0, 0];
    const out = new Float32Array(width * height);
    for (let j = 0; j < height; j++)
        for (let i = 0; i < width; i++) {
            const [a, b, c, e] = [at(i, j), at(i + 1, j + 1), at(i + 1, j), at(i, j + 1)];
            const p = [0, 1, 2].map((k) => (b[k] ?? 0) - (a[k] ?? 0));
            const q = [0, 1, 2].map((k) => (c[k] ?? 0) - (e[k] ?? 0));
            const [p0 = 0, p1 = 0, p2 = 0] = p;
            const [q0 = 0, q1 = 0, q2 = 0] = q;
            const n = [p1 * q2 - p2 * q1, p2 * q0 - p0 * q2, p0 * q1 - p1 * q0];
            out[j * width + i] = 0.5 * Math.hypot(...n);
        }
    return out;
}

/** The total light of the frame: the luminance summed over the pixels, in cd/m², and times each pixel's solid angle,
 *  the illuminance it all gives at the eye, in lux. */
export interface Totals {
    sum: { luminance: number; lux: number };
    stars: { luminance: number; lux: number };
    milkyWay: { luminance: number; lux: number };
}

export function totals(picture: Picture, rendered: Rendered): Totals {
    const omega = solidAngles(picture);
    const add = (plane: Float32Array, stride: number) => {
        let [l, e] = [0, 0];
        for (let p = 0; p < omega.length; p++) {
            const y =
                stride === 1
                    ? (plane[p] ?? 0)
                    : 0.2126 * (plane[p * 3] ?? 0) +
                      0.7152 * (plane[p * 3 + 1] ?? 0) +
                      0.0722 * (plane[p * 3 + 2] ?? 0);
            l += y;
            e += y * (omega[p] ?? 0);
        }
        return { luminance: l, lux: e };
    };
    return { sum: add(rendered.linear, 3), stars: add(rendered.stars, 1), milkyWay: add(rendered.milkyWay, 1) };
}

/** Display values in 16-bit steps, clamped to the SDR range: the precision the PNG keeps and the comparison runs at. */
export function steps(display: Float32Array): Uint16Array {
    return Uint16Array.from(display, (v) => Math.round(Math.min(Math.max(v, 0), 1) * 65535));
}

export interface DisplayDifference {
    /** The largest and the mean absolute difference over all channels, in 16-bit steps, and the pixels with a channel
     *  more than `beyond` steps apart. */
    max: number;
    mean: number;
    beyond: number;
    pixels: number;
    /** The largest step by which a channel came out darker than the reference. */
    darker: number;
}

export function displayDifference(a: Uint16Array, b: Uint16Array, beyond: number): DisplayDifference {
    let [max, sum, pixels, darker] = [0, 0, 0, 0];
    for (let p = 0; p < a.length / 3; p++) {
        let most = 0;
        for (let c = 0; c < 3; c++) {
            const d = (b[p * 3 + c] ?? 0) - (a[p * 3 + c] ?? 0);
            most = Math.max(most, Math.abs(d));
            darker = Math.max(darker, -d);
            sum += Math.abs(d);
        }
        max = Math.max(max, most);
        if (most > beyond) pixels++;
    }
    return { max, mean: sum / a.length, beyond, pixels, darker };
}

// The files of a picture, beside the manifest.
export const files = (name: string) => ({
    png: `${name}.png`,
    linear: `${name}.linear.f32.gz`,
    stars: `${name}.stars.f32.gz`,
    milkyWay: `${name}.milkyway.f32.gz`,
    bright: `${name}.bright.json`,
});
export type FileKind = keyof ReturnType<typeof files>;

export const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const bytesOf = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

/** A 16-bit RGB PNG of display steps. */
export function png(stepped: Uint16Array): Promise<Buffer> {
    // sharp takes 16-bit raw input from a Uint16Array, not from a Buffer of its bytes.
    return sharp(stepped, { raw: { width: FIXED.width, height: FIXED.height, channels: 3 } })
        .toColourspace("rgb16")
        .png({ compressionLevel: 9 })
        .toBuffer();
}

export async function readPng(path: string): Promise<Uint16Array> {
    const { data: raw } = await sharp(path).toColourspace("rgb16").raw({ depth: "ushort" }).toBuffer({
        resolveWithObject: true,
    });
    return new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
}

/** Writes a picture's files; the hash of each is of its content, uncompressed for the float planes. */
export async function writePicture(picture: Picture, rendered: Rendered): Promise<Record<FileKind, string>> {
    mkdirSync(REFERENCE_DIR, { recursive: true });
    const names = files(picture.name);
    const stepped = steps(rendered.display);
    const bright = JSON.stringify(rendered.bright);
    const planes = { linear: rendered.linear, stars: rendered.stars, milkyWay: rendered.milkyWay } as const;
    writeFileSync(`${REFERENCE_DIR}${names.png}`, await png(stepped));
    writeFileSync(`${REFERENCE_DIR}${names.bright}`, bright);
    for (const [kind, plane] of Object.entries(planes))
        writeFileSync(`${REFERENCE_DIR}${names[kind as FileKind]}`, gzipSync(bytesOf(plane), { level: 6 }));
    return {
        png: sha256(bytesOf(stepped)),
        linear: sha256(bytesOf(rendered.linear)),
        stars: sha256(bytesOf(rendered.stars)),
        milkyWay: sha256(bytesOf(rendered.milkyWay)),
        bright: sha256(bright),
    };
}

/** A reference read back, its hashes checked against the manifest's. */
export async function readPicture(
    picture: Picture,
    hashes: Record<FileKind, string>,
): Promise<{
    display: Uint16Array;
    linear: Float32Array;
    stars: Float32Array;
    milkyWay: Float32Array;
    bright: BrightStar[];
}> {
    const names = files(picture.name);
    const plane = (kind: FileKind) => {
        const raw = gunzipSync(readFileSync(`${REFERENCE_DIR}${names[kind]}`));
        return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    };
    const display = await readPng(`${REFERENCE_DIR}${names.png}`);
    const linear = plane("linear");
    const stars = plane("stars");
    const milkyWay = plane("milkyWay");
    const brightText = readFileSync(`${REFERENCE_DIR}${names.bright}`, "utf8");
    const found = {
        png: sha256(bytesOf(display)),
        linear: sha256(bytesOf(linear)),
        stars: sha256(bytesOf(stars)),
        milkyWay: sha256(bytesOf(milkyWay)),
        bright: sha256(brightText),
    };
    for (const kind of Object.keys(found) as FileKind[])
        if (found[kind] !== hashes[kind]) throw new Error(`${names[kind]} does not match the manifest's SHA-256`);
    return { display, linear, stars, milkyWay, bright: JSON.parse(brightText) };
}

/** The commit the references are made at, and whether the package's sources differ from it. */
export function commit(): { commit: string; sourcesClean: boolean } {
    const at = fileURLToPath(new URL("..", import.meta.url));
    const run = (command: string) => execSync(command, { cwd: at, encoding: "utf8" }).trim();
    return { commit: run("git rev-parse HEAD"), sourcesClean: run("git status --porcelain -- src") === "" };
}

/** An amplified difference picture, 8 bits: red where the new picture is brighter, blue where darker, by the display's
 *  luminance, `gain` times. */
export function differencePng(reference: Uint16Array, now: Uint16Array, gain: number): Promise<Buffer> {
    const out = new Uint8Array(FIXED.width * FIXED.height * 3);
    for (let p = 0; p < out.length / 3; p++) {
        const y = (a: Uint16Array) =>
            (0.2126 * (a[p * 3] ?? 0) + 0.7152 * (a[p * 3 + 1] ?? 0) + 0.0722 * (a[p * 3 + 2] ?? 0)) / 65535;
        const d = (y(now) - y(reference)) * gain * 255;
        out[p * 3] = Math.min(Math.max(d, 0), 255);
        out[p * 3 + 2] = Math.min(Math.max(-d, 0), 255);
    }
    return sharp(out, { raw: { width: FIXED.width, height: FIXED.height, channels: 3 } })
        .png()
        .toBuffer();
}

/** One sheet of all references' display pictures, four across, each labeled. */
export async function contactSheet(pictures: readonly Picture[], path: string): Promise<void> {
    const [w, h, label, across] = [480, 270, 34, 4];
    const rows = Math.ceil(pictures.length / across);
    const tiles = await Promise.all(
        pictures.map(async (picture, i) => {
            const thumb = await sharp(`${REFERENCE_DIR}${files(picture.name).png}`)
                .resize(w, h, { kernel: "lanczos3" })
                .toColourspace("srgb")
                .png()
                .toBuffer();
            const t = picture.towards;
            const text = `${picture.name.slice(0, 2)} ${picture.look}: ${t.label} ${picture.fov}°, ${picture.moment}, ${
                picture.air ? "air" : "no air"
            }, EV ${FIXED.exposures[picture.exposure]}, ${picture.sets}`;
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${label}"><text x="6" y="22" font-family="sans-serif" font-size="14" fill="#ddd">${text}</text></svg>`;
            const [x, y] = [(i % across) * w, Math.floor(i / across) * (h + label)];
            return [
                { input: thumb, left: x, top: y },
                { input: Buffer.from(svg), left: x, top: y + h },
            ];
        }),
    );
    await sharp({
        create: { width: across * w, height: rows * (h + label), channels: 3, background: { r: 24, g: 24, b: 28 } },
    })
        .composite(tiles.flat())
        .png()
        .toFile(path);
}

/** What the manifest keeps of a picture. */
export interface ManifestEntry {
    picture: Picture;
    map: string;
    ev100: number;
    totals: Totals;
    /** Drawing the same picture twice: the display's difference in 16-bit steps, the largest share any total moved,
     *  and the largest absolute difference of a linear value, relative to the frame's brightest. */
    repeat: { display: DisplayDifference; totals: number; linear: number };
    files: Record<FileKind, string>;
}

export interface Manifest {
    made: string;
    commit: string;
    sourcesClean: boolean;
    fixed: typeof FIXED;
    pictures: ManifestEntry[];
}

export const readManifest = (): Manifest | null =>
    existsSync(MANIFEST) ? (JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest) : null;

/** The largest share by which two sets of totals differ. */
export function totalsMoved(a: Totals, b: Totals): number {
    return Math.max(
        ...(["sum", "stars", "milkyWay"] as const).map(
            (k) => Math.abs(b[k].luminance - a[k].luminance) / Math.max(a[k].luminance, 1e-30),
        ),
    );
}

/** The largest absolute difference of two linear planes, relative to the first's brightest value. */
export function linearMoved(a: Float32Array, b: Float32Array): number {
    let [most, top] = [0, 0];
    for (let i = 0; i < a.length; i++) {
        most = Math.max(most, Math.abs((a[i] ?? 0) - (b[i] ?? 0)));
        top = Math.max(top, Math.abs(a[i] ?? 0));
    }
    return top > 0 ? most / top : most;
}
