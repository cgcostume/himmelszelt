#!/usr/bin/env node
// The Milky Way's map per cell of the sky, beside the map: for each of N by N equal-area cells (pbrt's octahedral
// equal-area square) the map's mean luminance and the light of the stars fainter than V 6.5 that the calibration
// counted, the shipped catalog's and the Hipparcos stars', both in cd/m². The stars pass takes it to keep, cell by cell,
// the light map and stars showed when the map was calibrated: what its own stars to the camera's limit add, the map
// gives up, and what they leave out, it carries.
//
// Rerunnable: `pnpm data:cells [--cells 32] [--out <dir>] [--force]`, from the shipped 4K map, `brightstars.csv` and
// `hipparcos.csv`; `data:milkyway` runs it after writing the maps. Writes `milkyway-cells.bin`: a header of four
// 32-bit words, "SHMW", version 1, N and the magnitude the stars are counted from as a float, then N² floats of the
// map and N² of the stars, row by row, little-endian.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DATA, options, sharp, upToDate } from "./common.mjs";

const { out, force, option } = options();
const N = Number(option("--cells", "32"));
// Brighter stars the pass keeps out of the map's share: their light would show nowhere if given to the map, and two
// catalogs list a few of them differently, a nova at maximum or a variable, which would light a cell.
const FROM = 6.5;
const STOPS = 12;
const MAGNITUDE_ZERO_LUX = 128_000 * 10 ** (0.4 * -26.74);
const RAD = Math.PI / 180;
// The map where the maps were just written, else the package's.
const maps = existsSync(join(out, "milkyway-4k.webp")) ? out : DATA;
const MAP = join(maps, "milkyway-4k.webp");
const LUMINANCE = JSON.parse(readFileSync(join(maps, "milkyway.json"), "utf8")).luminance;
const files = [
    [join(DATA, "brightstars.csv"), 15],
    [join(DATA, "hipparcos.csv"), 1],
];
const output = join(out, "milkyway-cells.bin");
if (!files.every(([file]) => existsSync(file))) throw new Error("cells: needs brightstars.csv and hipparcos.csv");
if (upToDate(output, [MAP, ...files.map(([file]) => file), fileURLToPath(import.meta.url)], force)) {
    console.log(`${output} is up to date`);
    process.exit(0);
}

/** The cell of a unit vector in J2000 equatorial coordinates: pbrt-v4's EqualAreaSphereToSquare, row by row. */
function equalAreaCell(n, x, y, z) {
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
const cellAt = (ra, de) =>
    equalAreaCell(
        N,
        Math.cos(de * RAD) * Math.cos(ra * RAD),
        Math.cos(de * RAD) * Math.sin(ra * RAD),
        Math.sin(de * RAD),
    );

// The map as the pass reads it, each texel's luminance weighted by its solid angle, right ascension 0 in the middle.
const { data, info } = await (await sharp())(MAP).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const light = (byte) => (byte === 0 ? 0 : 2 ** ((byte / 255 - 1) * STOPS));
const map = new Float64Array(N * N);
const weight = new Float64Array(N * N);
for (let y = 0; y < info.height; y++) {
    const de = 90 - ((y + 0.5) * 180) / info.height;
    const w = Math.cos(de * RAD);
    for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * 4;
        const l = 0.2126 * light(data[i]) + 0.7152 * light(data[i + 1]) + 0.0722 * light(data[i + 2]);
        const cell = cellAt((0.5 - (x + 0.5) / info.width) * 360, de);
        map[cell] += l * w;
        weight[cell] += w;
    }
}
const stars = new Float64Array(N * N);
const solidAngle = (4 * Math.PI) / (N * N);
for (const [file, hours] of files)
    for (const row of readFileSync(file, "utf8").trim().split("\n").slice(1)) {
        const [vmag, ra, de] = row.split(",").map(Number);
        if (vmag > FROM) stars[cellAt(ra * hours, de)] += (MAGNITUDE_ZERO_LUX * 10 ** (-0.4 * vmag)) / solidAngle;
    }
const bytes = new ArrayBuffer(16 + N * N * 8);
new Uint32Array(bytes, 0, 3).set([0x574d4853, 1, N]);
new Float32Array(bytes, 12, 1)[0] = FROM;
const cells = new Float32Array(bytes, 16);
for (let c = 0; c < N * N; c++) {
    cells[c] = weight[c] > 0 ? (map[c] / weight[c]) * LUMINANCE : 0;
    cells[N * N + c] = stars[c];
}
writeFileSync(output, new Uint8Array(bytes));
console.log(
    `wrote milkyway-cells.bin, ${N} by ${N} cells of ${(41253 / (N * N)).toFixed(2)} square degrees, ${bytes.byteLength} bytes`,
);
