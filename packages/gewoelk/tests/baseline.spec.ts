import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, test } from "@playwright/test";
import { WEATHER, type WeatherName } from "../dist/index.js";
import { type Cost, FRAMES, measure, tracked } from "./bench.js";
import {
    D1_WEATHERS,
    FIXED,
    MODELS,
    MOMENTS,
    type Model,
    type Moment,
    makePass,
    PICTURES,
    type Picture,
    pngOf,
    REFERENCE_DIR,
    referenceDevice,
    renderPicture,
} from "./reference.js";

// `node tests/reference.mjs baseline [--sheets dir]` sets these: the numbers into the reference folder, and D1's
// pictures and contact sheets into `dir`.
const RUN = process.env.GEWOELK_BASELINE === "1";
const SHEETS = process.env.GEWOELK_SHEETS;
const LEVELS = ["low", "medium", "high", "ultra"] as const;

const row = (c: Cost) => ({
    ms: +c.ms.toFixed(3),
    p10: +c.p10.toFixed(3),
    p90: +c.p90.toFixed(3),
    passes: c.passes,
    buildMs: +c.buildMs.toFixed(3),
    reportedMiB: +c.reportedMiB.toFixed(1),
    heldMiB: +c.heldMiB.toFixed(1),
});

test("the baselines are measured", async () => {
    test.skip(!RUN, "measured by pnpm baseline");
    test.setTimeout(60 * 60_000);
    const device = await referenceDevice();
    if (!device) throw new Error("pnpm baseline needs the GPU");
    if (!device.features.has("timestamp-query")) throw new Error("the device has no timestamp queries");

    // D1: the same camera and moments in both models, each a pass of its own.
    const d1: Record<string, ReturnType<typeof row>> = {};
    for (const moment of Object.keys(MOMENTS) as Moment[])
        for (const weather of D1_WEATHERS)
            for (const model of MODELS) {
                d1[`${moment}-${weather}-${model}`] = row(
                    await measure(device, model, { weather, moment, quality: "medium" }),
                );
                console.log(`D1 ${moment} ${weather} ${model}: ${JSON.stringify(d1[`${moment}-${weather}-${model}`])}`);
            }

    // gw-087: every weather at every level in both models, at noon; one pass per model and level.
    const table: Record<string, Record<string, Record<string, ReturnType<typeof row>>>> = {};
    for (const model of MODELS)
        for (const quality of LEVELS) {
            const counted = tracked(device);
            const p = await makePass(counted.device, model, "display", quality);
            const level: Record<string, ReturnType<typeof row>> = {};
            for (const weather of Object.keys(WEATHER) as WeatherName[]) {
                const made = { p, live: counted.live };
                level[weather] = row(await measure(device, model, { weather, moment: "noon", quality }, { made }));
            }
            table[model] = { ...table[model], [quality]: level };
            console.log(`table ${model} ${quality}: ${JSON.stringify(level)}`);
            p.pass.destroy();
        }

    // The extras, each against the same frame without it.
    const noon = (weather: WeatherName, more = {}) => ({
        weather,
        moment: "noon" as const,
        quality: "medium" as const,
        ...more,
    });
    const extras: Record<string, ReturnType<typeof row>> = {};
    const add = async (name: string, model: Model, inputs: ReturnType<typeof noon>, options = {}) => {
        extras[name] = row(await measure(device, model, inputs, options));
        console.log(`extra ${name}: ${JSON.stringify(extras[name])}`);
    };
    for (const model of MODELS) {
        await add(`${model} fair`, model, noon("fair"));
        await add(`${model} fair + contrails`, model, noon("fair", { contrails: true }));
        await add(`${model} cirrus`, model, noon("cirrus"));
        await add(`${model} cirrus, no corona`, model, noon("cirrus", { corona: false }));
        await add(`${model} scattered, linear`, model, noon("scattered"), { output: "linear" });
    }
    await add("voxel scattered, no high sheet", "voxel", noon("scattered"), { extras: { high: false } });
    await add("voxel scattered, no deep layer", "voxel", noon("scattered"), { extras: { deep: false } });
    await add("voxel scattered, neither", "voxel", noon("scattered"), { extras: { high: false, deep: false } });
    await add("voxel frontAhead", "voxel", noon("frontAhead"));

    const adapter = (device as GPUDevice & { adapterInfo?: GPUAdapterInfo }).adapterInfo;
    const baseline = {
        made: new Date().toISOString(),
        adapter: adapter ? `${adapter.vendor} ${adapter.architecture} ${adapter.description}`.trim() : "",
        size: FIXED.bench,
        frames: FRAMES,
        d1,
        table,
        extras,
    };
    mkdirSync(REFERENCE_DIR, { recursive: true });
    writeFileSync(`${REFERENCE_DIR}baseline.json`, `${JSON.stringify(baseline, null, 4)}\n`);

    if (!SHEETS) return;
    mkdirSync(SHEETS, { recursive: true });
    const pictures = PICTURES.filter((p) => p.output === "display" && p.quality === "medium" && !p.contrails);
    const png = new Map<string, string>();
    for (const moment of Object.keys(MOMENTS) as Moment[])
        for (const weather of D1_WEATHERS)
            for (const model of MODELS) {
                const picture = pictures.find(
                    (p) => p.moment === moment && p.weather === weather && p.model === model,
                ) as Picture;
                const bytes = pngOf(picture, await renderPicture(device, picture));
                writeFileSync(`${SHEETS}/${picture.name}.png`, bytes);
                png.set(picture.name, bytes.toString("base64"));
            }
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 2400, height: 800 } });
    for (const moment of Object.keys(MOMENTS) as Moment[]) {
        await page.setContent(sheet(moment, d1, png));
        await page.screenshot({ path: `${SHEETS}/sheet-${moment}.png`, fullPage: true });
    }
    await browser.close();
});

/** One moment's sheet, about 2400 px across: the weathers down, the two models across, each cell with its cost. */
function sheet(moment: Moment, d1: Record<string, ReturnType<typeof row>>, png: Map<string, string>): string {
    const { width, height } = FIXED.bench;
    const cells = D1_WEATHERS.map((weather) => {
        const pictures = MODELS.map((model) => {
            const name = `${moment}-${weather}-${model}`;
            const c = d1[name];
            const cost = c
                ? `${c.ms.toFixed(2)} ms · ${c.reportedMiB.toFixed(0)} MiB (${c.heldMiB.toFixed(0)} MiB held)`
                : "";
            return `<figure><img src="data:image/png;base64,${png.get(name)}"><figcaption><b>${model}</b> ${cost}</figcaption></figure>`;
        });
        return `<div class="weather">${weather}</div>${pictures.join("")}`;
    });
    const note = `quality "medium", pictures 1200×675; ms: the clouds' GPU frame at ${width}×${height} under Dawn, median of ${FRAMES.timed}; MiB: the pass' memoryBytes, and what the device holds for it`;
    return `<!doctype html><meta charset="utf-8"><style>
body { margin: 0; padding: 16px 20px; background: #16161a; color: #ddd; font: 18px/1.3 system-ui, sans-serif; width: 2360px; }
h1 { font-size: 26px; margin: 0 0 4px; } p { margin: 0 0 12px; color: #aaa; }
.grid { display: grid; grid-template-columns: 150px 1100px 1100px; gap: 10px; align-items: start; }
.head { font-weight: 600; font-size: 22px; text-align: center; } .weather { font-size: 22px; font-weight: 600; padding-top: 8px; }
figure { margin: 0; } img { width: 1100px; height: auto; display: block; } figcaption { padding: 4px 0 8px; font-size: 20px; }
</style><h1>Q-60, D1: the default model of the low place · ${MOMENTS[moment].label}</h1><p>${note}</p>
<div class="grid"><div></div><div class="head">layered</div><div class="head">voxel</div>${cells.join("")}</div>`;
}
