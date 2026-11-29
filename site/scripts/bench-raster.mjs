// Measures the sky passes as a renderer runs them under a classically rasterized scene: a pinhole camera over a faked
// terrain whose depth and color a compute pass leaves behind (scripts/raster/scene.comp.wgsl), the sky only where depth
// is clear, against the same passes in the site's setting, where the whole frame is sky. GPU timestamps around every
// pass under Dawn in node, the cases of one size in turn, round after round (every other backwards), so whatever else
// loads the GPU falls on both settings alike. No dev server needed: the packages' built `dist` is imported directly, so
// run `pnpm build` first after a change.
//
//   pnpm bench:raster [--sizes 1920x1080,2560x1440,3840x2160] [--rounds 3] [--frames 24] [--warmup 8]
//                     [--only text,text] [--images dir] [--write]
//
// --write merges the sizes measured into scripts/raster/bench.json, every row with its own count of frames. Each size is a comparison of its own: a size can be
// measured again alone. --only keeps the cases whose name holds one of the texts; with --write their rows replace those
// of the same name, a comparison only among themselves. --images writes every case's displayed frame into a folder as
// PNG, to see what was measured.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { createStarsPassWith } from "../../packages/sternenheer/dist-internal/internal.js";
import { groundHeight, moonInView, pinhole, SITE, sampling, siteCamera, VIEWS } from "./raster/camera.mjs";
import { createFrame, MOMENTS, STAGES } from "./raster/frame.mjs";
import { createDevice, createTimer, gpuBusy } from "./raster/gpu.mjs";

const { values: args } = parseArgs({
    options: {
        sizes: { type: "string", default: "1920x1080,2560x1440,3840x2160" },
        rounds: { type: "string", default: "3" },
        frames: { type: "string", default: "24" },
        warmup: { type: "string", default: "8" },
        only: { type: "string" },
        images: { type: "string" },
        write: { type: "boolean", default: false },
    },
});
const FOVS = [45, 60, 90];
const NIGHT_AND_DAY = ["day", "sunset", "night", "moon"];
const rounds = Number(args.rounds);
const frames = Number(args.frames);
const warmup = Number(args.warmup);
const sizes = args.sizes.split(",").map((s) => s.split("x").map(Number));

// The stars over 52° N at a local sidereal time of 20 h, the Milky Way high in the south: J2000 equatorial into ENU.
function skyRotation(latitude = 52, siderealHours = 20) {
    const [phi, l] = [(latitude * Math.PI) / 180, (siderealHours / 12) * Math.PI];
    const [sl, cl, sp, cp] = [Math.sin(l), Math.cos(l), Math.sin(phi), Math.cos(phi)];
    return new Float32Array([-sl, -cl * sp, cl * cp, cl, -sl * sp, sl * cp, 0, cp, sp]);
}
const SKY_ROTATION = skyRotation();

/** Every case of a size: the rasterized views, those skipping covered pixels, the site's cameras, and the movers. */
function casesOf(width, height, frame) {
    const aspect = width / height;
    const moments = width === 2560 ? [...NIGHT_AND_DAY, "dayVoxel"] : NIGHT_AND_DAY;
    const cases = [];
    const add = (c) => {
        const m = MOMENTS[c.moment];
        if (m.moon) {
            const moon = frame.moonFor(c);
            c.moonParams = moon.params;
            c.moonLux = moon.lux;
        }
        c.skyRotation = SKY_ROTATION;
        cases.push(c);
    };
    for (const [view, v] of Object.entries(VIEWS)) {
        const eyeM = [v.eye[0], v.eye[1], groundHeight(v.eye[0], v.eye[1]) + v.eye[2]];
        for (const fov of FOVS)
            for (const moment of moments)
                for (const skip of [false, true]) {
                    const camera = pinhole(v.yaw, v.pitch, fov, aspect);
                    const name = `raster ${view} ${fov} ${moment}${skip ? " skip" : ""}`;
                    const moonDirection = moonInView(v.yaw, v.pitch, fov);
                    const heightM = Math.max(eyeM[2], 1);
                    add({
                        name,
                        setting: "raster",
                        raster: true,
                        skip,
                        view,
                        fov,
                        moment,
                        width,
                        height,
                        camera,
                        eyeM,
                        heightM,
                        moonDirection,
                    });
                }
    }
    for (const [view, s] of Object.entries(SITE))
        for (const moment of moments) {
            const camera = siteCamera(s.yaw, s.pitch, s.fov, aspect);
            const moonDirection = moonInView(s.yaw, s.pitch, Math.min(s.fov, 120));
            add({
                name: `site ${view} ${moment}`,
                setting: "site",
                raster: false,
                skip: false,
                view,
                fov: s.fov,
                moment,
                width,
                height,
                camera,
                eyeM: [0, 0, 1.7],
                heightM: 1.7,
                moonDirection,
            });
        }
    // The Sun or the camera moving every frame: what the tables, the lights and the aerial volume cost then.
    if (width === 2560) {
        const v = VIEWS.horizon;
        const eyeM = [v.eye[0], v.eye[1], groundHeight(v.eye[0], v.eye[1]) + v.eye[2]];
        for (const moment of ["day", "moon"])
            for (const moving of ["sun", "camera"]) {
                const raster = {
                    name: `raster horizon 60 ${moment} moving ${moving}`,
                    setting: "raster",
                    raster: true,
                    skip: false,
                    view: "horizon",
                    fov: 60,
                    moment,
                    width,
                    height,
                    moving,
                    camera: pinhole(v.yaw, v.pitch, 60, aspect),
                    cameraAt: (i) => pinhole(v.yaw + (i % 2 ? 0.02 : 0), v.pitch, 60, aspect),
                    eyeM,
                    heightM: Math.max(eyeM[2], 1),
                    moonDirection: moonInView(v.yaw, v.pitch, 60),
                };
                add(raster);
                const s = SITE.hero;
                add({
                    ...raster,
                    name: `site hero ${moment} moving ${moving}`,
                    setting: "site",
                    raster: false,
                    view: "hero",
                    fov: s.fov,
                    camera: siteCamera(s.yaw, s.pitch, s.fov, aspect),
                    cameraAt: (i) => siteCamera(s.yaw + (i % 2 ? 0.02 : 0), s.pitch, s.fov, aspect),
                    eyeM: [0, 0, 1.7],
                    heightM: 1.7,
                    moonDirection: moonInView(s.yaw, s.pitch, s.fov),
                });
            }
    }
    const only = args.only?.split(",");
    return only ? cases.filter((c) => only.some((text) => c.name.includes(text))) : cases;
}

const quantile = (values, q) => {
    const sorted = [...values].sort((a, b) => a - b);
    if (sorted.length === 0) return 0;
    const at = q * (sorted.length - 1);
    const below = Math.floor(at);
    return sorted[below] + ((sorted[Math.ceil(at)] ?? sorted[below]) - sorted[below]) * (at - below);
};
const round4 = (v) => Math.round(v * 1e4) / 1e4;
// A spread as [median, 10th percentile, 90th percentile] over a case's frames, in ms.
const spread = (values) => [0.5, 0.1, 0.9].map((q) => round4(quantile(values, q)));

const { device, adapter } = await createDevice();
const busyBefore = await gpuBusy();
console.error(`GPU busy before: ${busyBefore.join(" ")} %`);
const frame = await createFrame(device);
const timer = createTimer(device);
let frameNumber = 0;

/** One case: its scene, `warmup` frames untimed, then `count` timed, every pass' span by stage. */
async function measure(c, count) {
    const scene = await frame.prepareScene({ ...c, readMask: !c.stats && c.raster });
    if (scene) c.scene = scene;
    // Up to six frames in flight, so the GPU is never left waiting on the CPU between them.
    const flight = [];
    const encode = async () => {
        const encoder = device.createCommandEncoder();
        frame.draw(encoder, c, timer, frameNumber++);
        device.queue.submit([encoder.finish()]);
        flight.push(device.queue.onSubmittedWorkDone());
        if (flight.length > 6) await flight.shift();
    };
    for (let i = 0; i < warmup; i++) await encode();
    await device.queue.onSubmittedWorkDone();
    flight.length = 0;
    const spans = [];
    timer.on = true;
    for (let i = 0; i < count; i++) {
        if (!timer.room(64)) {
            timer.on = false;
            await device.queue.onSubmittedWorkDone();
            flight.length = 0;
            spans.push(...(await timer.flush()));
            timer.on = true;
        }
        await encode();
        timer.nextFrame();
    }
    timer.on = false;
    await device.queue.onSubmittedWorkDone();
    spans.push(...(await timer.flush()));
    const byFrame = new Map();
    for (const s of spans) byFrame.set(s.frame, [...(byFrame.get(s.frame) ?? []), s]);
    return [...byFrame.values()].map((passes) => {
        const begin = passes.reduce((a, s) => (s.begin < a ? s.begin : a), passes[0].begin);
        const end = passes.reduce((a, s) => (s.end > a ? s.end : a), passes[0].end);
        const stages = {};
        for (const s of passes) stages[s.stage] = (stages[s.stage] ?? 0) + s.ms;
        return { frame: Number(end - begin) / 1e6, sum: passes.reduce((a, s) => a + s.ms, 0), stages };
    });
}

/** The share of the frame that shows sky, the rows it reaches down to, and how evenly the camera samples it. */
function statsOf(c) {
    const { width, height } = c;
    if (!c.raster) return { skyShare: 1, skyRows: 1, sampling: sampling(c.camera, width, height, () => true) };
    const { depth, stride } = c.scene;
    let [sky, lowest] = [0, -1];
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
            if (depth[y * stride + x] === 0) {
                sky++;
                lowest = y;
            }
    const shows = (px, py) => depth[Math.floor(py) * stride + Math.floor(px)] === 0;
    return {
        skyShare: sky / (width * height),
        skyRows: (lowest + 1) / height,
        sampling: sampling(c.camera, width, height, shows),
    };
}

const file = new URL("./raster/bench.json", import.meta.url);
const kept = args.write && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { sizes: {} };
for (const [width, height] of sizes) {
    const cases = casesOf(width, height, frame);
    for (const c of cases) await frame.lightFor(c.moment, c.heightM);
    const taken = new Map(cases.map((c) => [c, []]));
    // A first frame of every case, untimed: tables, voxels and pipelines are made before the first round, and the stats.
    for (const c of cases) {
        const twin = cases.find((o) => o !== c && o.raster && o.view === c.view && o.fov === c.fov && o.stats);
        if (c.raster && twin) c.stats = twin.stats;
        await measure(c, 1);
        c.stats ??= statsOf(c);
        if (args.images) {
            const { width: w, height: h, data } = await frame.readDisplay();
            const name = `${width}x${height} ${c.name}`.replaceAll(" ", "-");
            await sharp(data, { raw: { width: w, height: h, channels: 4 } })
                .png()
                .toFile(`${args.images}/${name}.png`);
        }
        c.scene = null;
    }
    console.error(`bench: ${width}x${height}, ${cases.length} cases ready`);
    for (let r = 0; r < rounds; r++) {
        for (const c of r % 2 ? [...cases].reverse() : cases) taken.get(c).push(...(await measure(c, frames)));
        console.error(`bench: ${width}x${height} round ${r + 1} of ${rounds}`);
    }
    const rows = cases.map((c) => {
        const got = taken.get(c);
        const stages = {};
        for (const stage of STAGES) {
            const values = got.map((f) => f.stages[stage]).filter((v) => v !== undefined);
            if (values.length) stages[stage] = spread(values);
        }
        const { stats } = c;
        return {
            name: c.name,
            setting: c.setting,
            view: c.view,
            fov: c.fov,
            moment: c.moment,
            skip: c.skip,
            moving: c.moving ?? null,
            skyShare: round4(stats.skyShare),
            skyRows: round4(stats.skyRows),
            // Solid angles in microsteradians: a pixel's smallest, largest and mean over the sky, and the sky's in view.
            pixelSr: stats.sampling && {
                least: round4(stats.sampling.least * 1e6),
                most: round4(stats.sampling.most * 1e6),
                mean: round4(stats.sampling.mean * 1e6),
                sky: Math.round(stats.sampling.skySr * 1e6),
            },
            frame: spread(got.map((f) => f.frame)),
            frames: got.length,
            stages,
        };
    });
    const memory = Object.fromEntries(Object.entries(frame.memory).map(([name, { live }]) => [name, live]));
    const key = `${width}x${height}`;
    // Measured alone, the rows replace those of the same name and the rest stay as they were.
    const merged =
        args.only && kept.sizes[key]
            ? [...kept.sizes[key].rows.filter((r) => !rows.some((o) => o.name === r.name)), ...rows]
            : rows;
    kept.sizes[key] =
        args.only && kept.sizes[key]
            ? { ...kept.sizes[key], rows: merged }
            : { rows, memory, layers: frame.layerBytes(width, height) };
    for (const row of rows) {
        const parts = Object.entries(row.stages).map(([s, v]) => `${s} ${v[0].toFixed(3)}`);
        console.log(
            `${width}x${height} ${row.name.padEnd(40)} sky ${(row.skyShare * 100).toFixed(0).padStart(3)} %  frame ${row.frame[0].toFixed(3)} [${row.frame[1].toFixed(3)}, ${row.frame[2].toFixed(3)}]  ${parts.join(", ")}`,
        );
    }
}

// The stars' tiles at 2560x1440 by night, one frame each, from a pass made with `debug`: how many stars reach a tile.
const probes = {};
if (!args.only) {
    const [width, height] = [2560, 1440];
    frame.resize(width, height);
    const { catalog, milkyWay } = await frame.starsInputs();
    const set = { catalog, faint: null, deep: null, depth: null };
    const debug = await createStarsPassWith(device, { output: "scene", milkyWay }, { debug: true, set });
    const target = device.createTexture({
        size: [width, height],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
    });
    const cameras = [
        ...Object.entries(VIEWS).flatMap(([view, v]) =>
            FOVS.map((fov) => [`raster ${view} ${fov}`, pinhole(v.yaw, v.pitch, fov, width / height), v.eye[2]]),
        ),
        ...Object.entries(SITE).map(([view, s]) => [
            `site ${view}`,
            siteCamera(s.yaw, s.pitch, s.fov, width / height),
            1.7,
        ]),
    ];
    for (const [name, camera, above] of cameras) {
        const air = frame.airFor(Math.max(above, 1));
        debug.update({
            camera: {
                inverseViewProjection: camera.inverseViewProjection,
                projectionDistance: camera.projectionDistance,
                size: [width, height],
                ev100: MOMENTS.night.ev100,
            },
            skyRotation: SKY_ROTATION,
            years: 26.9,
            air: { texture: air.texture, horizon: air.table.horizon },
        });
        const encoder = device.createCommandEncoder();
        debug.encode(encoder, target);
        device.queue.submit([encoder.finish()]);
        const seen = await debug.inspect();
        const loads = [...seen.tiles.stars].filter((n) => n > 0);
        probes[name] = {
            tiles: seen.tiles.columns * seen.tiles.rows,
            withStars: loads.length,
            meanLoad: round4(loads.reduce((a, n) => a + n, 0) / Math.max(loads.length, 1)),
            maxLoad: Math.max(0, ...loads),
            full: loads.filter((n) => n > seen.tiles.capacity).length,
            capacity: seen.tiles.capacity,
            drawn: seen.stars.drawn,
        };
        console.log(`stars ${name.padEnd(20)} ${JSON.stringify(probes[name])}`);
    }
    debug.destroy();
    target.destroy();
}

const busyAfter = await gpuBusy();
console.error(`GPU busy after: ${busyAfter.join(" ")} %`);
const result = {
    ...kept,
    gpu: adapter,
    runtime: `Dawn (webgpu ${JSON.parse(readFileSync(new URL("../../node_modules/.pnpm/webgpu@0.6.1/node_modules/webgpu/package.json", import.meta.url), "utf8")).version}) in node ${process.version}`,
    moments: Object.fromEntries(Object.entries(MOMENTS).map(([k, m]) => [k, m.what])),
    views: Object.fromEntries(Object.entries(VIEWS).map(([k, v]) => [k, v.what])),
    site: Object.fromEntries(Object.entries(SITE).map(([k, v]) => [k, v.what])),
    skippedPipelines: frame.skippedPipelines(),
    irradiance: frame.hasIrradiance(),
    ...(Object.keys(probes).length ? { probes } : {}),
    // Every run that wrote here, with what it measured and the GPU's load before and right after it.
    runs: [
        ...(kept.runs ?? []),
        {
            date: new Date().toISOString().slice(0, 16),
            sizes: sizes.map((s) => s.join("x")),
            only: args.only ?? null,
            rounds,
            frames,
            warmup,
            busyBefore,
            busyAfter,
        },
    ],
};
console.log(JSON.stringify({ skippedPipelines: result.skippedPipelines, irradiance: result.irradiance }));
if (args.write) {
    writeFileSync(file, `${JSON.stringify(result, null, 4)}\n`);
    // In the repository's own format, so the check stays clean.
    try {
        execFileSync("pnpm", ["exec", "biome", "format", "--write", file.pathname], { stdio: "ignore" });
    } catch {}
    console.log(`wrote ${file.pathname}`);
}
process.exit(0);
