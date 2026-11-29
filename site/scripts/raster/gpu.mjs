// The GPU for the rasterized benchmark: Dawn in node with timestamps unquantized, what the packages' loaders need
// outside a browser, a timer that stamps every pass by the frame's stage, and a device that counts what each pass holds.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { skyRequirements } from "@himmelszelt/dunstkreis";
import sharp from "sharp";

// Held for the life of the process: collected, the instance takes the device with it.
let instance = null;

export async function createDevice() {
    const require = createRequire(new URL("../../../packages/dunstkreis/package.json", import.meta.url));
    const { create, globals } = require("webgpu");
    Object.assign(globalThis, globals);
    instance = create(["disable-dawn-features=timestamp_quantization"]);
    const adapter = await instance.requestAdapter({ powerPreference: "high-performance" });
    if (!adapter) throw new Error("no WebGPU adapter");
    const needs = skyRequirements(
        { format: "rgba16float", outputSize: 4096, cube: { format: "rgba16float" } },
        adapter,
    );
    const wanted = ["timestamp-query", "texture-compression-bc", "float32-filterable", "bgra8unorm-storage"];
    const requiredFeatures = [...new Set([...needs.requiredFeatures, ...wanted])].filter((f) =>
        adapter.features.has(f),
    );
    const device = await adapter.requestDevice({ requiredFeatures, requiredLimits: needs.requiredLimits });
    device.onuncapturederror = (event) => console.error("GPU:", event.error.message);
    shimQueue(device.queue);
    shimFetch();
    return { device, adapter: `${adapter.info.vendor} ${adapter.info.architecture}`.trim() };
}

// The packages upload decoded images by `copyExternalImageToTexture`; outside a browser a decoded image is its bytes.
function shimQueue(queue) {
    const copy = queue.copyExternalImageToTexture.bind(queue);
    queue.copyExternalImageToTexture = (source, destination, size) => {
        const image = source.source;
        if (!(image?.data instanceof Uint8Array)) return copy(source, destination, size);
        const [width, height] = Array.isArray(size) ? size : [size.width, size.height ?? 1];
        queue.writeTexture(
            { texture: destination.texture, mipLevel: destination.mipLevel ?? 0, origin: destination.origin ?? [0, 0] },
            image.data,
            { bytesPerRow: image.width * 4, rowsPerImage: image.height },
            [width, height],
        );
    };
}

const TYPES = { ".gz": "application/gzip", ".bin": "application/octet-stream", ".webp": "image/webp" };

// The packages fetch their shipped data next to their own files, by file: URLs here.
function shimFetch() {
    const original = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
        const url = input instanceof URL ? input : new URL(String(input), "file:///");
        if (url.protocol !== "file:") return original(input, init);
        try {
            const bytes = readFileSync(fileURLToPath(url));
            const type = TYPES[extname(url.pathname)] ?? "application/octet-stream";
            return new Response(bytes, { status: 200, headers: { "content-type": type } });
        } catch {
            return new Response(null, { status: 404 });
        }
    };
}

/** A file decoded to RGBA bytes as the packages take a decoded image outside the browser, no color conversion. */
export async function decodeImage(url) {
    const { data, info } = await sharp(fileURLToPath(url)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
}

const TEXEL_BYTES = {
    r8unorm: 1,
    r16float: 2,
    rg8unorm: 2,
    r32float: 4,
    r32uint: 4,
    rg16float: 4,
    rgba8unorm: 4,
    bgra8unorm: 4,
    rg32float: 8,
    rgba16float: 8,
    rgba32float: 16,
    depth32float: 4,
    "bc1-rgba-unorm": 0.5,
};

/** The bytes of a texture with all its levels, a 3D one's shrinking in depth too. */
export function textureBytes(t) {
    let texels = 0;
    for (let mip = 0; mip < t.mipLevelCount; mip++)
        texels +=
            Math.max(1, t.width >> mip) *
            Math.max(1, t.height >> mip) *
            (t.dimension === "3d" ? Math.max(1, t.depthOrArrayLayers >> mip) : t.depthOrArrayLayers);
    return texels * (TEXEL_BYTES[t.format] ?? 4);
}

/**
 * `device` as a pass sees it: every texture and buffer it creates is counted into `account.live` until destroyed,
 * staging buffers left out, and, given a `skip`, its shaders are patched to skip covered pixels (see skip.mjs).
 */
export function tracked(device, account, skip = null) {
    const hold = (object, bytes) => {
        account.live += bytes;
        const destroy = object.destroy.bind(object);
        let gone = false;
        object.destroy = () => {
            if (!gone) account.live -= bytes;
            gone = true;
            destroy();
        };
        return object;
    };
    return new Proxy(device, {
        get(target, property) {
            if (property === "createTexture")
                return (descriptor) => {
                    const texture = target.createTexture(descriptor);
                    return hold(texture, textureBytes(texture));
                };
            if (property === "createBuffer")
                return (descriptor) => {
                    const buffer = target.createBuffer(descriptor);
                    const mapped = descriptor.usage & (GPUBufferUsage.MAP_READ | GPUBufferUsage.MAP_WRITE);
                    return mapped ? buffer : hold(buffer, descriptor.size);
                };
            const own = skip?.intercept(target, property);
            if (own) return own;
            const value = Reflect.get(target, property, target);
            return typeof value === "function" ? value.bind(target) : value;
        },
    });
}

const QUERIES = 4096;

/**
 * Timestamps around every compute and render pass any encoder begins while on, each kept with the stage the frame was
 * in (`stage`) and the pass' label. `flush` resolves them and returns each pass' frame, stage, label and span in ms.
 */
export function createTimer(device) {
    const querySet = device.createQuerySet({ type: "timestamp", count: QUERIES });
    const resolved = device.createBuffer({
        size: QUERIES * 8,
        usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC,
    });
    const read = device.createBuffer({ size: QUERIES * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    let on = false;
    let stage = "";
    let frame = 0;
    let next = 0;
    let entries = [];
    const inject = (descriptor) => {
        if (!on || descriptor?.timestampWrites || next + 2 > QUERIES) return descriptor;
        entries.push({ frame, stage, label: descriptor?.label ?? "", at: next });
        next += 2;
        const timestampWrites = { querySet, beginningOfPassWriteIndex: next - 2, endOfPassWriteIndex: next - 1 };
        return { ...descriptor, timestampWrites };
    };
    const proto = GPUCommandEncoder.prototype;
    const { beginComputePass, beginRenderPass } = proto;
    proto.beginComputePass = function (descriptor) {
        return beginComputePass.call(this, inject(descriptor));
    };
    proto.beginRenderPass = function (descriptor) {
        return beginRenderPass.call(this, inject(descriptor));
    };
    return {
        set stage(name) {
            stage = name;
        },
        set on(value) {
            on = value;
        },
        nextFrame() {
            frame++;
        },
        /** Whether `passes` more fit before the next flush. */
        room: (passes) => next + 2 * passes <= QUERIES,
        async flush() {
            if (next === 0) return [];
            const used = next;
            const encoder = device.createCommandEncoder();
            encoder.resolveQuerySet(querySet, 0, used, resolved, 0);
            encoder.copyBufferToBuffer(resolved, 0, read, 0, used * 8);
            device.queue.submit([encoder.finish()]);
            await read.mapAsync(GPUMapMode.READ, 0, used * 8);
            const ns = new BigInt64Array(read.getMappedRange(0, used * 8).slice(0));
            read.unmap();
            const spans = entries.map((e) => ({
                frame: e.frame,
                stage: e.stage,
                label: e.label,
                begin: ns[e.at],
                end: ns[e.at + 1],
                ms: Number(ns[e.at + 1] - ns[e.at]) / 1e6,
            }));
            entries = [];
            next = 0;
            return spans;
        },
    };
}

/** The GPU's load in percent where the kernel tells it (amdgpu), sampled `count` times 200 ms apart. */
export async function gpuBusy(count = 10) {
    const { existsSync, readdirSync } = await import("node:fs");
    const file = readdirSync("/sys/class/drm", { withFileTypes: true })
        .map((entry) => `/sys/class/drm/${entry.name}/device/gpu_busy_percent`)
        .find((f) => existsSync(f));
    const values = [];
    for (let i = 0; i < count; i++) {
        values.push(file ? Number(readFileSync(file, "utf8")) : Number.NaN);
        await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return values;
}
