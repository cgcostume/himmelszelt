// Measures the hero, moep's figure, whole and stage by stage at 2560x1440: GPU timestamps between its stages and the
// CPU's time of its frame, while it plays at its clock's speed. Drives the figure through the debug hook it has under
// `pnpm dev` (src/components/hero/benchhook.ts), in Chromium with WebGPU on this machine's GPU, the cases in turn.
//
//   pnpm dev                                    (in another terminal)
//   pnpm bench:hero [--write] [--rounds 3] [--frames 120] [--warmup 150] [--only day,night] [--url http://localhost:4321]
//
// --write puts the result into src/components/hero/bench.json. Measure on a quiet machine: the GPU's load is printed
// before and after the run and kept in the result.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

const here = dirname(fileURLToPath(import.meta.url));
const { values: args } = parseArgs({
    options: {
        write: { type: "boolean", default: false },
        rounds: { type: "string", default: "3" },
        frames: { type: "string", default: "120" },
        warmup: { type: "string", default: "150" },
        url: { type: "string", default: "http://localhost:4321" },
        only: { type: "string" },
    },
});
const [WIDTH, HEIGHT] = [2560, 1440];
const DEG = Math.PI / 180;
const LOWEST = { scale: "0.3333", steps: "64", map: "256", highMap: "512", reach: "60", clearAt: "40", change: "off" };

// The cases: each a moment, a weather, a model and its dials, a view, and what the frame leaves out.
const CASES = {
    day: { moment: "day" },
    night: { moment: "night", weather: "clear", lock: "moon", camera: { fov: 30 * DEG } },
    sparse: { moment: "night", lock: "moon", clouds: false },
    sparseNoMilkyWay: { moment: "night", lock: "moon", clouds: false, milkyWay: false },
    layered: { moment: "day", model: "layered" },
    layeredLowest: { moment: "day", model: "layered", weather: "cirrus", dials: LOWEST },
    // The marks' own cost: the day with the first and the last mark alone.
    dayEndsOnly: { moment: "day", endsOnly: true },
};

const busyFile = readdirSync("/sys/class/drm", { withFileTypes: true })
    .map((entry) => `/sys/class/drm/${entry.name}/device/gpu_busy_percent`)
    .find((file) => existsSync(file));
const busy = () => (busyFile ? Number(readFileSync(busyFile, "utf8")) : Number.NaN);
const sample = async () => {
    const values = [];
    for (let i = 0; i < 10; i++) {
        values.push(busy());
        await new Promise((resolve) => setTimeout(resolve, 200));
    }
    return values;
};
const count = (pattern) => {
    try {
        return Number(execFileSync("pgrep", ["-fc", "--", pattern], { encoding: "utf8" }).trim());
    } catch {
        return 0;
    }
};
const busyBefore = await sample();
const otherBrowsers = count("ms-playwright.*--type=gpu-process");
const desktop = count("--type=gpu-process") - otherBrowsers;
console.log(
    `GPU busy before: ${busyBefore.join(" ")} %; headless Chromiums: ${otherBrowsers}, desktop browsers: ${desktop}`,
);

const browser = await chromium.launch({
    channel: "chromium",
    headless: true,
    args: [
        "--enable-unsafe-webgpu",
        "--enable-features=Vulkan",
        "--use-angle=vulkan",
        "--disable-dawn-features=timestamp_quantization",
    ],
});
const page = await browser.newPage({ viewport: { width: WIDTH + 100, height: HEIGHT + 200 }, deviceScaleFactor: 1 });
page.on("pageerror", (error) => console.error("page:", error.message));
page.on("console", (message) => {
    const text = message.text();
    if (message.type() === "error" || /WebGPU|GPUValidationError/.test(text)) console.error("page:", text);
});
await page.routeWebSocket(/.*/, () => {});
// A dev server whose optimized dependencies were wiped from disk by another process answers 504 for zdog, which the
// page imports through the sternzeit figures' compass: served from the package's own browser build instead.
const zdog = readFileSync(join(here, "../node_modules/zdog/dist/zdog.dist.js"), "utf8");
await page.route("**/node_modules/.vite/deps/zdog.js*", async (route) => {
    const response = await route.fetch();
    if (response.status() !== 504) return route.fulfill({ response });
    const body = `(function () {\n${zdog}\n}).call(globalThis);\nexport default globalThis.Zdog;\n`;
    return route.fulfill({ status: 200, contentType: "text/javascript", body });
});
// Again where the dev server answered with dependencies it had just optimized anew.
for (let tries = 3; ; tries--) {
    await page.goto(`${args.url.replace(/\/$/, "")}/moep/`, { waitUntil: "load" });
    const found = () => document.querySelector("figure[data-hero]")?.heroBench;
    const hooked = await page.waitForFunction(found, null, { timeout: 30_000 }).catch(() => null);
    if (hooked) break;
    if (tries <= 1) throw new Error("the hero's bench hook never showed: is `pnpm dev` running?");
}
// The view at exactly 2560x1440 pixels, a pixel to a CSS pixel, at the top of the window.
await page.evaluate(
    ([width, height]) => {
        const view = document.querySelector("figure[data-hero] .sky-view");
        for (const [name, value] of [
            ["width", `${width}px`],
            ["height", `${height}px`],
            ["max-width", "none"],
            ["max-height", "none"],
            ["aspect-ratio", "auto"],
        ])
            view.style.setProperty(name, value, "important");
        view.scrollIntoView({ block: "start" });
    },
    [WIDTH, HEIGHT],
);

const run = (c, warmup, frames) =>
    page.evaluate(
        async ({ c, warmup, frames }) => {
            const root = document.querySelector("figure[data-hero]");
            const hook = root.heroBench;
            // Frames that never come, as when the figure stopped drawing, end the run with what it shows.
            const within = (promise, seconds) =>
                Promise.race([
                    promise,
                    new Promise((_, reject) =>
                        setTimeout(() => {
                            const shown = root.querySelector('[data-field="timing"]')?.textContent;
                            reject(new Error(`no frames in ${seconds} s; ready ${hook.ready()}, status "${shown}"`));
                        }, seconds * 1000),
                    ),
                ]);
            hook.set(c);
            await within(hook.frames(3), 60);
            const until = performance.now() + 120_000;
            while (!hook.ready() && performance.now() < until) await within(hook.frames(1), 60);
            await within(hook.frames(warmup), 60);
            const size = hook.size();
            const got = await within(hook.frames(frames), 120);
            return { ...got, size };
        },
        { c, warmup, frames },
    );

const rounds = Number(args.rounds);
const frames = Number(args.frames);
const warmup = Number(args.warmup);
// --only day,night measures those cases alone, and never writes.
const names = args.only ? args.only.split(",") : Object.keys(CASES);
const taken = Object.fromEntries(names.map((name) => [name, { gpu: [], cpu: [], rounds: [] }]));
// A first pass over every case, untimed, so catalogs, maps and passes are there before the first round.
for (const name of names) {
    await run(CASES[name], warmup, 1);
    console.error(`bench: ${name} ready`);
}
for (let r = 0; r < rounds; r++) {
    for (const name of r % 2 ? [...names].reverse() : names) {
        const got = await run(CASES[name], warmup, frames);
        if (got.size.width !== WIDTH || got.size.height !== HEIGHT)
            throw new Error(`canvas ${got.size.width}x${got.size.height}, not ${WIDTH}x${HEIGHT}`);
        taken[name].gpu.push(...got.gpu);
        taken[name].cpu.push(...got.cpu);
        taken[name].rounds.push(got.gpu.length);
    }
    console.error(`bench: round ${r + 1} of ${rounds}`);
}
await page.evaluate(() => document.querySelector("figure[data-hero]").heroBench.stop());
const busyAfter = await sample();
await browser.close();

const quantile = (values, q) => {
    const sorted = [...values].sort((a, b) => a - b);
    if (sorted.length === 0) return 0;
    const at = q * (sorted.length - 1);
    const below = Math.floor(at);
    return sorted[below] + ((sorted[Math.ceil(at)] ?? sorted[below]) - sorted[below]) * (at - below);
};
const round4 = (v) => Math.round(v * 1e4) / 1e4;
const spread = (values, roundCount) => ({
    median: round4(quantile(values, 0.5)),
    p10: round4(quantile(values, 0.1)),
    p90: round4(quantile(values, 0.9)),
    rounds: roundCount,
});

const rows = {};
for (const name of names) {
    const { gpu, cpu, rounds: counts } = taken[name];
    const n = counts.length;
    rows[`${name}.frame`] = {
        ms: spread(
            gpu.map((f) => f.frame),
            n,
        ),
        frames: gpu.length,
    };
    // A stage's time in the frames it ran in, and the share of frames it ran in: the meter does every other.
    const stages = [...new Set(gpu.flatMap((f) => f.stages.map(([s]) => s)))];
    const spans = [...new Set(gpu.flatMap((f) => Object.keys(f.spans)))];
    for (const stage of stages) {
        const values = gpu.flatMap((f) => {
            const found = f.stages.filter(([s]) => s === stage);
            return found.length ? [found.reduce((sum, [, v]) => sum + v, 0)] : [];
        });
        rows[`${name}.${stage}`] = { ms: spread(values, n), ran: round4(values.length / gpu.length) };
    }
    for (const span of spans) {
        const values = gpu.flatMap((f) => (f.spans[span] > 0 ? [f.spans[span]] : []));
        if (values.length)
            rows[`${name}.pass ${span}`] = { ms: spread(values, n), ran: round4(values.length / gpu.length) };
    }
    for (const part of ["draw", "renderer", "over"])
        rows[`${name}.cpu ${part}`] = {
            ms: spread(
                cpu.map((c) => c[part]),
                n,
            ),
            frames: cpu.length,
        };
}

const measure = {
    gpu: "amd rdna-3",
    browser: `Chromium ${browser.version().split(".")[0]}`,
    date: new Date().toISOString().slice(0, 10),
    size: [WIDTH, HEIGHT],
    rounds,
    frames,
    warmup,
    cases: CASES,
    rows,
    machine: { busyBefore, busyAfter, otherBrowsers, desktop },
};
for (const name of names) {
    console.log(`\n${name}`);
    for (const [key, row] of Object.entries(rows).filter(([key]) => key.startsWith(`${name}.`))) {
        const { median, p10, p90 } = row.ms;
        const ran = row.ran !== undefined && row.ran < 1 ? `  (in ${Math.round(row.ran * 100)} % of frames)` : "";
        console.log(
            `  ${key.slice(name.length + 1).padEnd(22)} ${median.toFixed(3).padStart(8)}  [${p10.toFixed(3)}, ${p90.toFixed(3)}]${ran}`,
        );
    }
}
console.log(`\nGPU busy after: ${busyAfter.join(" ")} %`);
if (otherBrowsers > 0 || Math.max(...busyBefore) > 5)
    console.warn("The GPU was not idle before the run: other work may have shared it, rerun on a quiet machine.");
if (args.write && !args.only) {
    const file = join(here, "../src/components/hero/bench.json");
    writeFileSync(file, `${JSON.stringify(measure, null, 4)}\n`);
    try {
        execFileSync("pnpm", ["exec", "biome", "format", "--write", file], { stdio: "ignore" });
    } catch {}
    console.log(`wrote ${file}`);
}
