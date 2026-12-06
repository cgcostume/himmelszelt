// The stars pass timed at 2560x1440 under Dawn: `node tests/bench.mjs [dist] [--old] [--quality]`, GPU milliseconds
// between two empty passes around the stars' own, the CPU's time for `update` and `encode` with the camera turning,
// and the memory the pass holds.
// `--old` drives a build from before the freeze; `--quality` times the four levels, each with the tiers it stops at.
// Run under the GPU lock, after `pnpm build`.
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { airTable, createAirTexture, DEFAULT_ATMOSPHERE_MODEL } from "@himmelszelt/dunstkreis";
import { stars as sky } from "@himmelszelt/sternzeit";
import sharp from "sharp";
import { create, globals } from "webgpu";

const args = process.argv.slice(2);
const old = args.includes("--old");
const dist = args.find((a) => !a.startsWith("--")) ?? fileURLToPath(new URL("../dist/", import.meta.url));
const sh = await import(pathToFileURL(`${dist.replace(/\/$/, "")}/index.js`).href);
const data = (name) => new URL(`../data/${name}`, import.meta.url);
Object.assign(globalThis, globals);
const gpu = create(["disable-dawn-features=timestamp_quantization"]);
const adapter = await gpu.requestAdapter();
const device = await adapter.requestDevice({ requiredFeatures: ["timestamp-query"] });
const [width, height] = [2560, 1440];
const DEG = Math.PI / 180;

const tier = async (n) => sh.loadStars({ from: new Uint8Array(readFileSync(data(`stars-${n}.bin.gz`))).buffer });
const one = await tier(1);
const all = one.with(await tier(2)).with(await tier(3));
const { data: bytes, info } = await sharp(fileURLToPath(data("milkyway-4k.webp")), { limitInputPixels: false })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
const image = { width: info.width, height: info.height, data: new Uint8Array(bytes.buffer, bytes.byteOffset) };
const cells = new Uint8Array(readFileSync(data("milkyway-cells.bin"))).buffer;
const milkyWay = old ? sh.createMilkyWay(device, image, undefined, cells) : sh.createMilkyWay(device, image, { cells });
const table = airTable(DEFAULT_ATMOSPHERE_MODEL, 1);
// Both shapes of the air, so a baseline dist of before the table reads it too.
const air = { texture: createAirTexture(device, table), table, horizon: table.horizon };
const time = { year: 2026, month: 1, day: 18, hour: 22, minute: 0, second: 0, utcOffsetSeconds: 0 };
const skyRotation = sky.horizontalMatrix(time, { latitude: 52.3920607, longitude: 13.0925765, heightM: 1 });

function matrix(fov, yaw) {
    const pitch = 20 * DEG;
    const f = [Math.cos(pitch) * Math.sin(yaw), Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch)];
    const r = [Math.cos(yaw), -Math.sin(yaw), 0];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const ty = Math.tan((fov * DEG) / 2);
    const tx = (ty * width) / height;
    return new Float32Array([...r.map((c) => c * tx), 0, ...u.map((c) => c * ty), 0, 0, 0, 0, 1, ...f, 0]);
}

const queries = device.createQuerySet({ type: "timestamp", count: 2 });
const resolved = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
const staging = device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
const target = device.createTexture({
    size: [width, height],
    format: "rgba32float",
    usage: GPUTextureUsage.STORAGE_BINDING,
});
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const UNIT = -Math.log2(1.2);

async function run(name, stars, fov, ev100, quality = "high") {
    const pass = old
        ? await sh.createStarsPass(device, {
              format: "rgba32float",
              toneMap: false,
              background: false,
              ...sh.starsPassOptions(stars),
              milkyWay,
              capacity: 256,
          })
        : await sh.createStarsPass(device, { output: "scene", format: "rgba32float", stars, milkyWay, quality });
    const [gpuMs, cpuMs] = [[], []];
    for (let frame = 0; frame < 72; frame++) {
        const inverseViewProjection = matrix(fov, (205 + frame * 0.05) * DEG);
        const encoder = device.createCommandEncoder();
        const mark = (at) =>
            encoder
                .beginComputePass({
                    timestampWrites: { querySet: queries, [at]: at === "beginningOfPassWriteIndex" ? 0 : 1 },
                })
                .end();
        mark("beginningOfPassWriteIndex");
        const started = performance.now();
        if (old) pass.update({ skyRotation, inverseViewProjection, ev100: UNIT, displayEV100: ev100, air });
        else
            pass.update({
                skyRotation,
                camera: { inverseViewProjection, size: [width, height], ev100: UNIT },
                displayEV100: ev100,
                air,
            });
        pass.encode(encoder, target);
        cpuMs.push(performance.now() - started);
        mark("endOfPassWriteIndex");
        encoder.resolveQuerySet(queries, 0, 2, resolved, 0);
        encoder.copyBufferToBuffer(resolved, 0, staging, 0, 16);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const ns = new BigInt64Array(staging.getMappedRange().slice(0));
        staging.unmap();
        if (frame >= 8) gpuMs.push(Number(ns[1] - ns[0]) / 1e6);
    }
    const mib = old ? "" : `  ${(pass.memoryBytes / 2 ** 20).toFixed(1)} MiB`;
    pass.destroy();
    console.log(
        `${name.padEnd(8)} fov ${String(fov).padStart(2)} EV100 ${String(ev100).padStart(4)}  gpu ${median(gpuMs).toFixed(3)} ms  cpu ${median(cpuMs.slice(8)).toFixed(3)} ms${mib}`,
    );
}

if (args.includes("--quality")) {
    const two = one.with(await tier(2));
    const four = all.with(await tier(4));
    const levels = [
        ["low", one],
        ["medium", two],
        ["high", all],
        ["ultra", four],
    ];
    for (const round of [1, 2])
        for (const [quality, stars] of levels)
            for (const fov of [85, 30]) await run(`${round} ${quality}`, stars, fov, -6.5, quality);
    process.exit(0);
}
for (const round of [1, 2])
    for (const [name, stars] of [
        ["tier 1", one],
        ["tiers 1-3", all],
    ])
        for (const fov of [85, 30, 10])
            for (const ev100 of [-6.5, -2.5]) await run(`${round} ${name}`, stars, fov, ev100);
process.exit(0);
