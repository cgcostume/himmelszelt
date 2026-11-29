// What the scripts here share: a Dawn device with timestamps, dunstkreis' sky behind the clouds and its light on them,
// a voxel cloud pass per set of options, pictures as 8 bit RGB, and GPU times interleaved. They take the packages as
// their `dist` builds them: `pnpm -r --filter "./packages/*" build` first.
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const PACKAGE = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(PACKAGE);
const { create, globals } = require("webgpu");
Object.assign(globalThis, globals);
// Held for the life of the process: collected, it takes the device with it.
export const instance = create(["disable-dawn-features=timestamp_quantization"]);

export const gw = await import("../../dist/index.js");
const dk = await import("../../../dunstkreis/dist/index.js");

const DEG = Math.PI / 180;
export const direction = (azimuth, altitude) => [
    Math.cos(altitude * DEG) * Math.sin(azimuth * DEG),
    Math.cos(altitude * DEG) * Math.cos(azimuth * DEG),
    Math.sin(altitude * DEG),
];

export async function gpu() {
    const adapter = await instance.requestAdapter({ powerPreference: "high-performance" });
    const needs = dk.skyRequirements({ format: "rgba16float", outputSize: 2560 }, adapter);
    const requiredFeatures = [...new Set([...needs.requiredFeatures, "timestamp-query"])].filter((f) =>
        adapter.features.has(f),
    );
    const device = await adapter.requestDevice({ requiredFeatures, requiredLimits: needs.requiredLimits });
    device.onuncapturederror = (e) => console.error("GPU ERROR:", e.error.message);
    return device;
}

/** A pinhole camera's inverse view projection, as dunstkreis' rays take it: looking to `azimuth`, `altitude`, degrees. */
export function view({ azimuth, altitude, fov }, width, height) {
    const f = direction(azimuth, altitude);
    const r = [Math.cos(azimuth * DEG), -Math.sin(azimuth * DEG), 0];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const ty = Math.tan((fov * DEG) / 2);
    const tx = (ty * width) / height;
    return new Float32Array([...r.map((c) => c * tx), 0, ...u.map((c) => c * ty), 0, 0, 0, 0, 1, ...f, 0]);
}

const UNIT_EV100 = -Math.log2(1.2);
const NORTH = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0];
const usage = () => GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;

/** The sky and the passes of a device, made once. */
export async function studio(device) {
    const luts = await dk.precomputeAtmosphere(device);
    const exact = { rebuildTolerance: { degrees: 0, heightRatio: 0 } };
    const sky = await dk.createSkyPass(device, { luts, output: "scene", veil: 0.005, ...exact });
    const lights = new Map();
    const passes = new Map();

    /** The light at the observer for a sun at [azimuth, altitude], from dunstkreis' sky. */
    async function lightOf(sun, heightM) {
        const key = `${sun},${heightM}`;
        if (lights.has(key)) return lights.get(key);
        const sunDirection = direction(...sun);
        const camera = {
            inverseViewProjection: NORTH,
            size: [0, 0],
            originKm: [0, 0, heightM / 1000],
            ev100: UNIT_EV100,
        };
        sky.update({ sunDirection, camera });
        const read = await sky.readLights();
        const sunIlluminance = [...read.sunIlluminance];
        const skyIrradiance = [...read.skyIrradiance];
        const light = {
            sunDirection,
            sunIlluminance,
            skyIrradiance,
            horizonLuminance: skyIrradiance.map((e) => e / Math.PI),
            groundIrradiance: sunIlluminance.map((e, i) => 0.2 * (e * Math.max(sunDirection[2], 0) + skyIrradiance[i])),
        };
        lights.set(key, light);
        return light;
    }

    /** A voxel cloud pass made with `options`, kept by them. */
    async function passOf(options) {
        const key = JSON.stringify(options);
        if (!passes.has(key))
            passes.set(
                key,
                await gw.createCloudPass(device, {
                    format: "rgba16float",
                    toneMap: "neutral",
                    lightTolerance: 0,
                    ...options,
                }),
            );
        return passes.get(key);
    }

    /**
     * What a pass is updated with for a shot: `{ camera: { azimuth, altitude, fov, heightM }, sun: [azimuth, altitude],
     * ev100, cloudscape, more }`, the cloudscape over the default, `more` over the frame's parameters.
     */
    async function paramsOf(shot, width, height) {
        const light = await lightOf(shot.sun, shot.camera.heightM);
        return {
            ...gw.DEFAULT_CLOUD_PARAMS,
            ...light,
            inverseViewProjection: view(shot.camera, width, height),
            projectionDistance: 0,
            observerHeightM: shot.camera.heightM,
            ev100: shot.ev100,
            timeS: 3600,
            planetRadiusKm: luts.model.planet.groundRadiusKm,
            corona: false,
            cloudscape: { ...gw.DEFAULT_CLOUD_PARAMS.cloudscape, evolution: 0, ...shot.cloudscape },
            ...shot.more,
        };
    }

    async function skyBehind(shot, width, height) {
        const target = device.createTexture({ size: [width, height], format: "rgba16float", usage: usage() });
        const encoder = device.createCommandEncoder();
        const camera = {
            inverseViewProjection: view(shot.camera, width, height),
            size: [width, height],
            originKm: [0, 0, shot.camera.heightM / 1000],
            ev100: UNIT_EV100,
        };
        sky.update(
            { camera, sunDirection: direction(...shot.sun), sunDiscCeiling: 2 * 1.2 * 2 ** shot.ev100 },
            encoder,
        );
        sky.encode(encoder, target);
        device.queue.submit([encoder.finish()]);
        return target;
    }

    // The clouds of a pass numbered for a cloudscape, once: see labels.mjs.
    const labelled = new Map();
    async function built(options, shot, width, height) {
        const pass = await passOf(options);
        const params = await paramsOf(shot, width, height);
        pass.update(params);
        if (shot.label) {
            const key = `${JSON.stringify(options)} ${JSON.stringify(params.cloudscape)}`;
            if (labelled.get(pass) !== key)
                console.log("  clouds:", JSON.stringify({ ...(await shot.label(device, pass)), number: undefined }));
            labelled.set(pass, key);
        }
        return { pass, params };
    }

    /** A shot rendered by a pass made with `options`, as 8 bit RGB, row after row. */
    async function render(options, shot, width = 1200, height = 675) {
        const { pass, params } = await built(options, shot, width, height);
        const background = await skyBehind(shot, width, height);
        const target = device.createTexture({ size: [width, height], format: "rgba16float", usage: usage() });
        const encoder = device.createCommandEncoder();
        pass.update(params, encoder);
        pass.encode(encoder, target, { background });
        device.queue.submit([encoder.finish()]);
        const rgb = await readRgb(device, target);
        background.destroy();
        target.destroy();
        return rgb;
    }

    /** The steps every ray of a shot takes, by a pass made with `options` and `GW_STUDY_STEPS`: mean, and the share at `maxSteps`. */
    async function steps(options, shot, width = 1200, height = 675) {
        const { pass, params } = await built(
            { ...options, study: { ...options.study, GW_STUDY_STEPS: 1 } },
            shot,
            width,
            height,
        );
        const background = await skyBehind(shot, width, height);
        const target = device.createTexture({ size: [width, height], format: "rgba16float", usage: usage() });
        const encoder = device.createCommandEncoder();
        pass.update(params, encoder);
        pass.encode(encoder, target, { background });
        device.queue.submit([encoder.finish()]);
        const halfs = new Uint16Array((await readBytes(device, pass.cloudsTexture, 8)).buffer);
        const counts = new Float32Array(halfs.length / 4);
        let [sum, out] = [0, 0];
        for (let i = 0; i < counts.length; i++) {
            counts[i] = half(halfs[i * 4]);
            sum += counts[i];
            if (counts[i] >= (options.maxSteps ?? 256)) out++;
        }
        background.destroy();
        target.destroy();
        return {
            counts,
            width: pass.cloudsTexture.width,
            height: pass.cloudsTexture.height,
            mean: sum / counts.length,
            exhausted: out / counts.length,
        };
    }

    return { luts, sky, lightOf, passOf, paramsOf, skyBehind, built, render, steps };
}

const half = (h) => {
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

/** An rgba16float texture of display values as 8 bit RGB. */
export async function readRgb(device, texture) {
    const { width, height } = texture;
    const stride = Math.ceil((width * 8) / 256) * 256;
    const buffer = device.createBuffer({
        size: stride * height,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: stride }, [width, height]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const rows = new Uint16Array(buffer.getMappedRange().slice(0));
    buffer.unmap();
    buffer.destroy();
    const rgb = new Uint8Array(width * height * 3);
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
            for (let c = 0; c < 3; c++) {
                const v = half(rows[(y * stride) / 2 + x * 4 + c]);
                rgb[(y * width + x) * 3 + c] = Math.round(Math.min(Math.max(v, 0), 1) * 255);
            }
    return rgb;
}

/** A texture's bytes, layer after layer, for formats of 4 bytes a texel. */
export async function readBytes(device, texture, bytesPerTexel = 4) {
    const { width, height, depthOrArrayLayers: depth } = texture;
    const stride = Math.ceil((width * bytesPerTexel) / 256) * 256;
    const size = stride * height * depth;
    const buffer = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({ texture }, { buffer, bytesPerRow: stride, rowsPerImage: height }, [
        width,
        height,
        depth,
    ]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const padded = new Uint8Array(buffer.getMappedRange().slice(0));
    buffer.unmap();
    buffer.destroy();
    const out = new Uint8Array(width * height * depth * bytesPerTexel);
    for (let row = 0; row < height * depth; row++)
        out.set(padded.subarray(row * stride, row * stride + width * bytesPerTexel), row * width * bytesPerTexel);
    return out;
}

/** How two pictures differ: the largest and the mean difference of a channel, of 255, and the share of pixels off by more than 2. */
export function difference(a, b) {
    let [max, sum, off] = [0, 0, 0];
    for (let p = 0; p < a.length / 3; p++) {
        let most = 0;
        for (let c = 0; c < 3; c++) {
            const d = Math.abs(a[p * 3 + c] - b[p * 3 + c]);
            sum += d;
            most = Math.max(most, d);
        }
        max = Math.max(max, most);
        if (most > 2) off++;
    }
    return { max, mean: sum / a.length, share: off / (a.length / 3) };
}

/** An amplified difference picture: red where `now` is brighter than `reference`, blue where darker. */
export function differenceRgb(reference, now, gain = 4) {
    const out = new Uint8Array(reference.length);
    for (let p = 0; p < out.length / 3; p++) {
        const y = (a) => 0.2126 * a[p * 3] + 0.7152 * a[p * 3 + 1] + 0.0722 * a[p * 3 + 2];
        const d = (y(now) - y(reference)) * gain;
        out[p * 3] = Math.min(Math.max(d, 0), 255);
        out[p * 3 + 2] = Math.min(Math.max(-d, 0), 255);
        out[p * 3 + 1] = Math.min(Math.abs(d) / 4, 255);
    }
    return out;
}

/** An 8 bit RGB PNG. */
export function png(path, width, height, rgb) {
    mkdirSync(fileURLToPath(new URL(".", `file://${path}`)), { recursive: true });
    const table = new Uint32Array(256).map((_, n) => {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        return c >>> 0;
    });
    const chunk = (type, body) => {
        const out = Buffer.alloc(12 + body.length);
        out.writeUInt32BE(body.length, 0);
        out.write(type, 4, "latin1");
        out.set(body, 8);
        let c = 0xffffffff;
        for (const b of out.subarray(4, 8 + body.length)) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
        out.writeUInt32BE((c ^ 0xffffffff) >>> 0, 8 + body.length);
        return out;
    };
    const head = Buffer.alloc(13);
    head.writeUInt32BE(width, 0);
    head.writeUInt32BE(height, 4);
    head.set([8, 2, 0, 0, 0], 8);
    const raw = Buffer.alloc((width * 3 + 1) * height);
    for (let y = 0; y < height; y++) raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1);
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    writeFileSync(
        path,
        Buffer.concat([
            signature,
            chunk("IHDR", head),
            chunk("IDAT", deflateSync(raw)),
            chunk("IEND", Buffer.alloc(0)),
        ]),
    );
}

// Every compute pass begun while a frame is stamped gets a pair of timestamps of its own, kept by its label.
const SLOTS = 16;
let stamp = null;
const begin = GPUCommandEncoder.prototype.beginComputePass;
GPUCommandEncoder.prototype.beginComputePass = function (d) {
    if (!stamp || d?.timestampWrites) return begin.call(this, d);
    const at = stamp.base + stamp.labels.length * 2;
    stamp.labels.push(d?.label ?? "");
    const timestampWrites = { querySet: stamp.querySet, beginningOfPassWriteIndex: at, endOfPassWriteIndex: at + 1 };
    return begin.call(this, { ...d, timestampWrites });
};

/**
 * Times `cases`, `{ name, record(encoder) }`, interleaved run by run: per case the median GPU time in ms of each of its
 * compute passes by label, and of their sum under `total`.
 */
export async function time(device, cases, runs = 41, warm = 6) {
    const frames = cases.length * (runs + warm);
    const querySet = device.createQuerySet({ type: "timestamp", count: Math.min(4096, SLOTS * frames) });
    if (SLOTS * frames > 4096) throw new Error("too many frames for one query set");
    const size = SLOTS * frames * 8;
    const resolve = device.createBuffer({ size, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    const read = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const labels = [];
    let frame = 0;
    for (let r = 0; r < runs + warm; r++)
        for (const c of cases) {
            const encoder = device.createCommandEncoder();
            stamp = { querySet, base: frame * SLOTS, labels: [] };
            await c.record(encoder);
            labels.push(stamp.labels);
            const count = stamp.labels.length * 2;
            stamp = null;
            if (count > 0) encoder.resolveQuerySet(querySet, frame * SLOTS, count, resolve, frame * SLOTS * 8);
            device.queue.submit([encoder.finish()]);
            await device.queue.onSubmittedWorkDone();
            frame++;
        }
    const encoder = device.createCommandEncoder();
    encoder.copyBufferToBuffer(resolve, 0, read, 0, size);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const stamps = new BigUint64Array(read.getMappedRange().slice(0));
    read.unmap();
    for (const b of [resolve, read]) b.destroy();
    querySet.destroy();
    const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
    const out = {};
    cases.forEach((c, k) => {
        const by = {};
        for (let r = warm; r < runs + warm; r++) {
            const f = r * cases.length + k;
            let total = 0;
            labels[f].forEach((label, i) => {
                const ms = Number(stamps[f * SLOTS + 2 * i + 1] - stamps[f * SLOTS + 2 * i]) / 1e6;
                by[label] ??= [];
                by[label].push(ms);
                total += ms;
            });
            by.total ??= [];
            by.total.push(total);
        }
        out[c.name] = Object.fromEntries(Object.entries(by).map(([label, v]) => [label, median(v)]));
    });
    return out;
}
