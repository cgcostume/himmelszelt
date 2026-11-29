// Today's look of the clouds as reference pictures, and what they cost: the views, the renderer under Dawn, the files
// the pictures are kept in, and the GPU timing and memory of a pass. Both models are taken as `dist` builds them, over
// dunstkreis' sky, as the hero has them: the start view, a weather, the light the sky pass reads at the observer.
// `pnpm reference` makes the pictures, `pnpm baseline` the numbers and the sheets; the GPU tests compare.
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import {
    type AtmosphereLUTs,
    createSkyPass,
    precomputeAtmosphere,
    type SkyPass,
    skyRequirements,
} from "@himmelszelt/dunstkreis";
import {
    type CloudParams,
    type CloudPass,
    cloudQuality,
    createCloudPass,
    createLayeredCloudPass,
    DEFAULT_CLOUD_PARAMS,
    type LayeredCloudParams,
    type LayeredCloudPass,
    layeredSky,
    type QualityLevel,
    WEATHER,
    type WeatherName,
} from "../dist/index.js";
import { type Contrail, contrailBehind } from "../src/contrails.js";
import { decodePng, encodePng } from "./png.js";

const DEG = Math.PI / 180;
export const REFERENCE_DIR = fileURLToPath(new URL("./reference/", import.meta.url));
export const MANIFEST = `${REFERENCE_DIR}manifest.json`;

type Vec3 = [number, number, number];
const direction = (azimuth: number, altitude: number): Vec3 => [
    Math.cos(altitude * DEG) * Math.sin(azimuth * DEG),
    Math.cos(altitude * DEG) * Math.cos(azimuth * DEG),
    Math.sin(altitude * DEG),
];
const toward = (at: readonly [number, number]) => direction(at[0], at[1]);

/** What every picture shares. */
export const FIXED = {
    picture: { width: 1200, height: 675 },
    // The size the costs are measured at, Q-05's.
    bench: { width: 2560, height: 1440 },
    // The hero's start: hero.ts' camera, yaw 205°, pitch 20°, fov 85°, from a rooftop 20 m up.
    camera: { azimuth: 205, altitude: 20, fov: 85 },
    observerHeightM: 20,
    // hero.ts' WIND and SHEAR; the clouds static, at an hour past the epoch.
    wind: { fromDeg: 250, mps: 12 },
    shear: 0.3,
    timeS: 3600,
    toneMap: "neutral",
    headroom: 1,
} as const;

/** The moments: the Sun, the Moon, and the EV100 the frame is exposed at, dunstkreis' meter rounded to a half stop. */
export const MOMENTS = {
    noon: { label: "noon, Sun 35°", sun: [180, 35], ev100: 14.5, moon: null },
    sun3: { label: "Sun 3°", sun: [235, 3], ev100: 13, moon: null },
    // At full Moon the Sun stands opposite it; the clouds are lit by the Moon, as the hero lights them.
    fullMoon: { label: "full Moon", sun: [340, -30], ev100: -5, moon: { at: [160, 30], lux: 0.25 } },
} as const satisfies Record<
    string,
    {
        label: string;
        sun: readonly [number, number];
        ev100: number;
        moon: { at: readonly [number, number]; lux: number } | null;
    }
>;

export type Moment = keyof typeof MOMENTS;
export type Model = "layered" | "voxel";
export type Output = "display" | "linear";

export interface Picture {
    name: string;
    model: Model;
    weather: WeatherName;
    moment: Moment;
    /** "display": tone mapped over the sky, as a figure shows it; "linear": the clouds alone, premultiplied, cd/m². */
    output: Output;
    quality: QualityLevel;
    contrails?: boolean;
}

/** D1's four weathers (Q-60). */
export const D1_WEATHERS = ["fair", "scattered", "towering", "overcast"] as const satisfies readonly WeatherName[];
export const MODELS = ["layered", "voxel"] as const satisfies readonly Model[];

const picture = (moment: Moment, weather: WeatherName, model: Model, more: Partial<Picture> = {}): Picture => ({
    name: `${moment}-${weather}-${model}${more.output === "linear" ? "-linear" : ""}${more.contrails ? "-trails" : ""}`,
    model,
    weather,
    moment,
    output: "display",
    quality: "medium",
    ...more,
});

// D1's 24, then the extras: both linear outputs, the weathers with a deep layer or a sheet of their own, contrails.
export const PICTURES: readonly Picture[] = [
    ...(Object.keys(MOMENTS) as Moment[]).flatMap((moment) =>
        D1_WEATHERS.flatMap((weather) => MODELS.map((model) => picture(moment, weather, model))),
    ),
    picture("noon", "scattered", "layered", { output: "linear" }),
    picture("noon", "scattered", "voxel", { output: "linear" }),
    picture("noon", "showers", "layered"),
    picture("noon", "frontAhead", "layered"),
    picture("noon", "frontAhead", "voxel"),
    picture("noon", "cirrus", "layered"),
    picture("sun3", "altocumulus", "layered"),
    picture("noon", "fair", "layered", { contrails: true }),
];

// The device: Dawn through the `webgpu` package, held for the life of the process, timestamps unquantized.
let devicePromise: Promise<GPUDevice | null> | undefined;
let instance: GPU | undefined;
export function referenceDevice(): Promise<GPUDevice | null> {
    devicePromise ??= (async () => {
        if (process.env.GEWOELK_GPU !== "1") return null;
        const { create, globals } = await import("webgpu");
        Object.assign(globalThis, globals);
        instance = create(["disable-dawn-features=timestamp_quantization"]);
        const adapter = await instance.requestAdapter({ powerPreference: "high-performance" });
        if (!adapter) return null;
        const needs = skyRequirements({ format: "rgba16float", outputSize: FIXED.bench.width }, adapter);
        const requiredFeatures = [...new Set([...needs.requiredFeatures, "timestamp-query" as GPUFeatureName])].filter(
            (f) => adapter.features.has(f),
        );
        const device = await adapter.requestDevice({ requiredFeatures, requiredLimits: needs.requiredLimits });
        device.onuncapturederror = (event) => console.error("GPU:", event.error.message);
        return device;
    })();
    return devicePromise;
}

/** The camera at a size, as dunstkreis' rays take it: a pinhole, the view's translation left out. */
export function view(width: number, height: number) {
    const { azimuth, altitude, fov } = FIXED.camera;
    const f = direction(azimuth, altitude);
    const r: Vec3 = [Math.cos(azimuth * DEG), -Math.sin(azimuth * DEG), 0];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const ty = Math.tan((fov * DEG) / 2);
    const tx = (ty * width) / height;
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
    return { inverseViewProjection, projectionDistance: 0 };
}

/** The light of a moment at the observer, from dunstkreis' sky, and what lights the clouds. */
export interface Light {
    sunDirection: Vec3;
    sunIlluminance: Vec3;
    skyIrradiance: Vec3;
    horizonLuminance: Vec3;
    groundIrradiance: Vec3;
    ev100: number;
    /** Whether the key light is the Sun: by the Moon the corona is off, as in the hero. */
    sunUp: boolean;
}

interface Scene {
    luts: AtmosphereLUTs;
    sky: SkyPass;
    lights: Map<Moment, Light>;
    skies: Map<string, GPUTexture>;
}
let scenes = new WeakMap<GPUDevice, Promise<Scene>>();

function scene(device: GPUDevice): Promise<Scene> {
    let made = scenes.get(device);
    if (!made) {
        made = (async () => {
            const luts = await precomputeAtmosphere(device);
            // The frame's layer, with the lens' veil in it and exact rebuilds, as the references were made.
            const exact = { rebuildTolerance: { degrees: 0, heightRatio: 0 } };
            const sky = await createSkyPass(device, { luts, output: "scene", veil: 0.005, moonlight: true, ...exact });
            return { luts, sky, lights: new Map(), skies: new Map() };
        })();
        scenes.set(device, made);
    }
    return made;
}

/** Forgets the sky and its tables, for a test that wants to make them anew. */
export function forgetScenes(): void {
    scenes = new WeakMap();
}

// The sky pass writes cd/m²: its exposure 1.
const UNIT_EV100 = -Math.log2(1.2);

const NORTH = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0];
/** The sky pass' camera at the fixed height, its exposure 1. */
const cameraAt = (inverseViewProjection: ArrayLike<number>, size: readonly [number, number]) => ({
    inverseViewProjection,
    size,
    originKm: [0, 0, FIXED.observerHeightM / 1000] as const,
    ev100: UNIT_EV100,
});

async function lightOf(device: GPUDevice, moment: Moment): Promise<Light> {
    const s = await scene(device);
    const known = s.lights.get(moment);
    if (known) return known;
    const m = MOMENTS[moment];
    // By the Moon: the sky's light with the Sun where the Moon is, times the Moon's share of the Sun's light.
    const key = m.moon ? toward(m.moon.at) : toward(m.sun);
    const share = m.moon ? m.moon.lux / s.luts.model.solarIlluminance : 1;
    s.sky.update({ sunDirection: key, camera: cameraAt(NORTH, [0, 0]), moonIlluminance: 0 });
    const read = await s.sky.readLights();
    const sun = read.sunIlluminance.map((e) => e * share) as Vec3;
    const sky = read.skyIrradiance.map((e) => e * share) as Vec3;
    const light: Light = {
        sunDirection: key,
        sunIlluminance: sun,
        skyIrradiance: sky,
        horizonLuminance: sky.map((e) => e / Math.PI) as Vec3,
        // frame.mjs' ground: a fifth of the light on it sent back.
        groundIrradiance: sun.map((e, i) => 0.2 * (e * Math.max(key[2], 0) + (sky[i] ?? 0))) as Vec3,
        ev100: m.ev100,
        sunUp: !m.moon,
    };
    s.lights.set(moment, light);
    return light;
}

// A function: the globals exist once the device is made.
const targetUsage = () => GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;

/** The sky behind the clouds at a moment and size, in cd/m², rgba16float. */
async function skyBehind(device: GPUDevice, moment: Moment, width: number, height: number): Promise<GPUTexture> {
    const s = await scene(device);
    const key = `${moment} ${width}x${height}`;
    const known = s.skies.get(key);
    if (known) return known;
    const m = MOMENTS[moment];
    const target = device.createTexture({ size: [width, height], format: "rgba16float", usage: targetUsage() });
    const encoder = device.createCommandEncoder();
    const { inverseViewProjection } = view(width, height);
    s.sky.update(
        {
            camera: cameraAt(inverseViewProjection, [width, height]),
            sunDirection: toward(m.sun),
            // frame.mjs' ceiling: twice what the display shows as white, so the disc's edge stays smooth.
            sunDiscCeiling: 2 * 1.2 * 2 ** m.ev100,
            moonDirection: m.moon ? toward(m.moon.at) : [0, 0, -1],
            moonIlluminance: m.moon?.lux ?? 0,
        },
        encoder,
    );
    s.sky.encode(encoder, target);
    device.queue.submit([encoder.finish()]);
    s.skies.set(key, target);
    return target;
}

/** The wind east and north in m/s, from where hero.ts' blows. */
const wind = (): [number, number] => {
    const to = (FIXED.wind.fromDeg + 180) * DEG;
    return [Math.sin(to) * FIXED.wind.mps, Math.cos(to) * FIXED.wind.mps];
};

/** Six aircraft that left trails across the view, an hour's worth of the hero's air. */
function contrails(): Contrail[] {
    const air = { persistenceS: 720, spreadMps: 3, opticalDepth: 0.3, wind: wind() };
    return [
        [-30, 20, 100],
        [-10, 35, 80],
        [15, 25, 300],
        [-45, -5, 40],
        [5, 60, 120],
        [-25, 50, 250],
    ].map(([e, n, headingDeg]) =>
        contrailBehind({ atKm: [e as number, n as number], headingDeg: headingDeg as number }, air),
    );
}

export type AnyPass = { model: "voxel"; pass: CloudPass } | { model: "layered"; pass: LayeredCloudPass };

/** A pass of a model as the hero makes it, at a quality: display output tone mapped over a background, or linear. */
export async function makePass(
    device: GPUDevice,
    model: Model,
    output: Output,
    quality: QualityLevel,
    extras: { high?: boolean; deep?: boolean } = {},
): Promise<AnyPass> {
    const q = cloudQuality(quality);
    const shown =
        output === "display" ? { toneMap: FIXED.toneMap, headroom: FIXED.headroom } : { toneMap: false as const };
    const common = { format: "rgba16float" as const, ...shown, background: output === "display" };
    if (model === "voxel") {
        const { high = true, deep = true } = extras;
        const pass = await createCloudPass(device, {
            ...common,
            ...q.voxel,
            keyframes: false,
            ...(high && { high: { mapSize: q.layered.highMapSize } }),
            ...(deep && { deep: true }),
        });
        return { model, pass };
    }
    return { model, pass: await createLayeredCloudPass(device, { ...common, quality: q.layered }) };
}

export interface CloudInputs {
    weather: WeatherName;
    moment: Moment;
    quality: QualityLevel;
    contrails?: boolean;
    corona?: boolean;
}

/** What a pass is updated with for a weather at a moment, as hero.ts updates either model. */
export async function updateWith(
    device: GPUDevice,
    p: AnyPass,
    inputs: CloudInputs,
    width: number,
    height: number,
    encoder: GPUCommandEncoder,
): Promise<boolean> {
    const s = await scene(device);
    const light = await lightOf(device, inputs.moment);
    const q = cloudQuality(inputs.quality);
    const sky = layeredSky(WEATHER[inputs.weather].layers ?? {});
    const corona = inputs.corona ?? light.sunUp;
    const shared = {
        ...view(width, height),
        observerHeightM: FIXED.observerHeightM,
        sunDirection: light.sunDirection,
        sunIlluminance: light.sunIlluminance,
        skyIrradiance: light.skyIrradiance,
        horizonLuminance: light.horizonLuminance,
        groundIrradiance: light.groundIrradiance,
        ev100: light.ev100,
        timeS: FIXED.timeS,
        ...(!corona && { corona: false as const }),
        ...(inputs.contrails && { contrails: contrails() }),
    };
    if (p.model === "voxel") {
        // A deep layer only for a front, as the hero has it: the voxels are the towers.
        const front = sky.deep.kind === "front" && sky.deep.coverage > 0 ? sky.deep : null;
        const params: Partial<CloudParams> = {
            ...DEFAULT_CLOUD_PARAMS,
            ...shared,
            planetRadiusKm: s.luts.model.planet.groundRadiusKm,
            cloudscape: {
                ...DEFAULT_CLOUD_PARAMS.cloudscape,
                ...WEATHER[inputs.weather].cloudscape,
                wind: wind(),
                evolution: 0,
                ...q.clearing,
            },
            high: sky.high,
            highWind: wind(),
            deep: front,
            deepSinceS: FIXED.timeS,
        };
        return p.pass.update(params, encoder);
    }
    const params: LayeredCloudParams = {
        ...shared,
        weather: sky,
        wind: wind(),
        highWind: wind(),
        shear: FIXED.shear,
        evolution: 0,
        ...q.clearing,
        march: q.march,
    };
    return p.pass.update(params, encoder);
}

const BYTES_PER_PIXEL = 8;
const rowBytes = (width: number) => Math.ceil((width * BYTES_PER_PIXEL) / 256) * 256;

/** An rgba16float texture's half floats, row after row, unpadded. */
export async function readHalfs(device: GPUDevice, texture: GPUTexture): Promise<Uint16Array> {
    const { width, height } = texture;
    const stride = rowBytes(width);
    const buffer = device.createBuffer({
        size: stride * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: stride }, [width, height]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const rows = new Uint8Array(buffer.getMappedRange());
    const out = new Uint8Array(width * height * BYTES_PER_PIXEL);
    for (let y = 0; y < height; y++)
        out.set(rows.subarray(y * stride, y * stride + width * BYTES_PER_PIXEL), y * width * BYTES_PER_PIXEL);
    buffer.unmap();
    buffer.destroy();
    return new Uint16Array(out.buffer);
}

const half = (h: number) => {
    const e = (h >> 10) & 0x1f;
    const m = h & 0x3ff;
    const v =
        e === 0
            ? m * 2 ** -24
            : e === 31
              ? m
                  ? Number.NaN
                  : Number.POSITIVE_INFINITY
              : (1 + m / 1024) * 2 ** (e - 15);
    return h & 0x8000 ? -v : v;
};
const srgb = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);

/** The 8-bit picture of a pass' output: display output as it is, linear output exposed at the moment's EV100. */
export function shown(halfs: Uint16Array, output: Output, ev100: number): Uint8Array {
    const exposure = 1 / (1.2 * 2 ** ev100);
    const rgb = new Uint8Array((halfs.length / 4) * 3);
    for (let p = 0; p < halfs.length / 4; p++)
        for (let c = 0; c < 3; c++) {
            const v = half(halfs[p * 4 + c] as number);
            const d = output === "display" ? v : srgb(Math.min(Math.max(v * exposure, 0), 1));
            rgb[p * 3 + c] = Math.round(Math.min(Math.max(d, 0), 1) * 255);
        }
    return rgb;
}

/** A picture rendered by a pass of its own, made for it: the output's half floats, untouched. */
export async function renderPicture(device: GPUDevice, picture: Picture): Promise<Uint16Array> {
    const { width, height } = FIXED.picture;
    const p = await makePass(device, picture.model, picture.output, picture.quality);
    const background = await skyBehind(device, picture.moment, width, height);
    const target = device.createTexture({ size: [width, height], format: "rgba16float", usage: targetUsage() });
    const encoder = device.createCommandEncoder();
    await updateWith(device, p, picture, width, height, encoder);
    if (p.model === "voxel") p.pass.encode(encoder, target, picture.output === "display" ? { background } : {});
    else p.pass.encode(encoder, target, picture.output === "display" ? { background } : {});
    device.queue.submit([encoder.finish()]);
    const halfs = await readHalfs(device, target);
    p.pass.destroy();
    target.destroy();
    return halfs;
}

// The files of a picture beside the manifest: what it looks like, and for linear output its half floats.
export const files = (picture: Picture) => ({
    png: `${picture.name}.png`,
    ...(picture.output === "linear" && { halfs: `${picture.name}.f16.gz` }),
});

export const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const bytesOf = (a: ArrayBufferView) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

export interface ManifestEntry {
    picture: Picture;
    ev100: number;
    /** SHA-256 of the output's half floats, and of the 8-bit picture's pixels. */
    halfs: string;
    png: string;
    /** Drawn twice by two passes: whether the half floats came out the same. */
    repeatable: boolean;
}

export interface Manifest {
    made: string;
    commit: string;
    sourcesClean: boolean;
    /** SHA-256 of the bundles the pictures were drawn with: gewoelk's and those it bundles or draws the sky by. */
    dist: Record<string, string>;
    fixed: typeof FIXED;
    moments: typeof MOMENTS;
    pictures: ManifestEntry[];
}

export const readManifest = (): Manifest | null =>
    existsSync(MANIFEST) ? (JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest) : null;

/** Writes a picture's files and returns its entry's hashes. */
export function writePicture(picture: Picture, halfs: Uint16Array): { halfs: string; png: string } {
    mkdirSync(REFERENCE_DIR, { recursive: true });
    const { width, height } = FIXED.picture;
    const rgb = shown(halfs, picture.output, MOMENTS[picture.moment].ev100);
    const names = files(picture);
    writeFileSync(`${REFERENCE_DIR}${names.png}`, encodePng(rgb, width, height));
    if (names.halfs) writeFileSync(`${REFERENCE_DIR}${names.halfs}`, gzipSync(bytesOf(halfs), { level: 9 }));
    return { halfs: sha256(bytesOf(halfs)), png: sha256(rgb) };
}

/** A reference's 8-bit pixels, and its half floats where kept, checked against the manifest. */
export function readPicture(entry: ManifestEntry): { rgb: Uint8Array; halfs: Uint16Array | null } {
    const names = files(entry.picture);
    const { rgb } = decodePng(readFileSync(`${REFERENCE_DIR}${names.png}`));
    if (sha256(rgb) !== entry.png) throw new Error(`${names.png} does not match the manifest's SHA-256`);
    if (!names.halfs) return { rgb, halfs: null };
    const raw = gunzipSync(readFileSync(`${REFERENCE_DIR}${names.halfs}`));
    const halfs = new Uint16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    if (sha256(bytesOf(halfs)) !== entry.halfs) throw new Error(`${names.halfs} does not match the manifest's SHA-256`);
    return { rgb, halfs };
}

/** How far two 8-bit pictures are apart: the largest step of a channel, the mean, and the pixels more than a step off. */
export function difference(a: Uint8Array, b: Uint8Array): { max: number; mean: number; pixels: number } {
    let [max, sum, pixels] = [0, 0, 0];
    for (let p = 0; p < a.length / 3; p++) {
        let most = 0;
        for (let c = 0; c < 3; c++)
            most = Math.max(most, Math.abs((a[p * 3 + c] as number) - (b[p * 3 + c] as number)));
        for (let c = 0; c < 3; c++) sum += Math.abs((a[p * 3 + c] as number) - (b[p * 3 + c] as number));
        max = Math.max(max, most);
        if (most > 1) pixels++;
    }
    return { max, mean: sum / a.length, pixels };
}

/** An amplified difference picture: red where the new picture is brighter, blue where darker, `gain` times. */
export function differencePng(reference: Uint8Array, now: Uint8Array, gain: number): Buffer {
    const { width, height } = FIXED.picture;
    const out = new Uint8Array(reference.length);
    for (let p = 0; p < out.length / 3; p++) {
        const y = (a: Uint8Array) =>
            0.2126 * (a[p * 3] as number) + 0.7152 * (a[p * 3 + 1] as number) + 0.0722 * (a[p * 3 + 2] as number);
        const d = (y(now) - y(reference)) * gain;
        out[p * 3] = Math.min(Math.max(d, 0), 255);
        out[p * 3 + 2] = Math.min(Math.max(-d, 0), 255);
    }
    return encodePng(out, width, height);
}

export const pngOf = (picture: Picture, halfs: Uint16Array) =>
    encodePng(shown(halfs, picture.output, MOMENTS[picture.moment].ev100), FIXED.picture.width, FIXED.picture.height);

/** The commit the references are made at, whether the package's sources differ from it, and the bundles' hashes. */
export function provenance(): Pick<Manifest, "commit" | "sourcesClean" | "dist"> {
    const at = fileURLToPath(new URL("..", import.meta.url));
    const run = (command: string) => execSync(command, { cwd: at, encoding: "utf8" }).trim();
    const bundle = (path: string) => sha256(readFileSync(new URL(path, import.meta.url)));
    return {
        commit: run("git rev-parse HEAD"),
        sourcesClean: run("git status --porcelain -- src") === "",
        dist: {
            gewoelk: bundle("../dist/index.js"),
            dunstkreis: bundle("../../dunstkreis/dist/index.js"),
            helldunkel: bundle("../../helldunkel/dist/index.js"),
        },
    };
}
