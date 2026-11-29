#!/usr/bin/env node
// The Milky Way's map per cell of the sky, beside the map: for each of N by N equal-area cells (pbrt's octahedral
// equal-area square) the map's mean luminance and the light of the stars the map lacks and a frame may leave out, both
// in cd/m². NASA's layer holds Gaia's stars from G 11.5 on and none of the Hipparcos and Tycho stars, so the stars
// counted are all the tiers' from V 6.5 to 11.5, to where Tycho-2 is complete. The stars pass keeps the two together
// cell by cell: what its own stars to the camera's limit add of them, the map gives up, and what they leave out, it
// carries.
//
// Rerunnable: `pnpm data:cells [--cells 32] [--out <dir>] [--force]`, from the shipped 4K map and the tiers
// `stars-1.bin.gz` to `stars-3.bin.gz` of `pnpm data:stars`; `data:milkyway` runs it after writing the maps. Writes
// `milkyway-cells.bin`: a header of five 32-bit words, "SHMW", version 2, N and as floats the magnitudes the stars are
// counted from and to, then N² floats of the map and N² of the stars, row by row, little-endian.
//
// `pnpm data:cells --shares [--cache <dir>]` writes nothing and prints what NASA's layer holds of the tiers' stars
// around 11.5, per quarter magnitude: `MAP_SHARES` in src/milkyway.ts. It reads NASA's file from the cache
// `data:milkyway` leaves, and all four tiers.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { BLOCK, CELLS, cellDirection, DATA, MAGNITUDE_ZERO_LUX, options, sharp, upToDate } from "./common.mjs";
import { readExr } from "./exr.mjs";

const { out, cache, force, option, flag } = options();
const N = Number(option("--cells", "32"));
// Brighter stars stay out of the swap: their light would show nowhere if given to the map, and two catalogs list a
// few of them differently, a nova at maximum or a variable, which would light a cell.
const FROM = 6.5;
const TO = 11.5;
const STOPS = 12;
const RAD = Math.PI / 180;
// The map and the tiers where they were just written, else the package's.
const beside = (name) => (existsSync(join(out, name)) ? join(out, name) : join(DATA, name));
const MAP = beside("milkyway-4k.webp");
const LUMINANCE = JSON.parse(readFileSync(beside("milkyway.json"), "utf8")).luminance;
const tiers = (flag("--shares") ? [1, 2, 3, 4] : [1, 2, 3]).map((tier) => beside(`stars-${tier}.bin.gz`));
const output = join(out, "milkyway-cells.bin");
if (!tiers.every(existsSync)) {
    // Without ESA's stars the shipped cells stand: `assets` fetches the tiers from the mirror alone.
    if (flag("--shares") || !existsSync(beside("milkyway-cells.bin")))
        throw new Error("cells: needs the star tiers, pnpm data:stars");
    console.log("milkyway-cells.bin kept: remaking it needs the star tiers, pnpm data:stars");
    process.exit(0);
}
if (!flag("--shares") && upToDate(output, [MAP, ...tiers, fileURLToPath(import.meta.url)], force)) {
    console.log(`${output} is up to date`);
    process.exit(0);
}

/** A tier's stars as [V, x, y, z], J2000: V in hundredths where the file has a side record, else its sixteenth. */
function* tierStars(file) {
    const bytes = gunzipSync(readFileSync(file));
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const [blocks, sides] = [view.getUint32(28, true), view.getUint32(44, true)];
    const [slots, start] = [blocks * BLOCK, 64 + CELLS * 4];
    const plane = (k, r) => bytes[start + k * slots + r];
    const side = (k, s) => bytes[start + slots * 6 + k * sides + s];
    let [block, s] = [0, 0];
    for (let cell = 0; cell < CELLS; cell++)
        for (let b = 0; b < view.getUint16(64 + cell * 4, true); b++, block++)
            for (let k = 0; k < BLOCK; k++) {
                const r = block * BLOCK + k;
                const exact =
                    b < view.getUint16(66 + cell * 4, true) ? (((side(5, s) << 8) | side(4, s++)) << 16) >> 16 : null;
                if (plane(4, r) === 255 && plane(5, r) === 255) continue;
                const place = (i) => ((plane(i, r) | (plane(i + 1, r) << 8)) + 0.5) / 65536;
                yield [
                    exact === null ? plane(4, r) * 0.0625 - 2 : exact / 100,
                    plane(4, r),
                    ...cellDirection(cell, place(0), place(2)),
                ];
            }
}
const lux = (v) => MAGNITUDE_ZERO_LUX * 10 ** (-0.4 * v);

if (flag("--shares")) {
    // Each star's light found in NASA's layer, 5 by 5 texels over the mean of the ring around them, against its own:
    // away from the Milky Way and the poles of the map, where a texel holds few stars.
    const { data, width, height } = readExr(join(cache, "milkyway_2020_4k.exr"));
    const at = (x, y) => {
        const i = (y * width + ((x + width) % width)) * 3;
        return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    };
    const pole = [192.85948 * RAD, 27.12825 * RAD];
    const galacticPole = [
        Math.cos(pole[1]) * Math.cos(pole[0]),
        Math.cos(pole[1]) * Math.sin(pole[0]),
        Math.sin(pole[1]),
    ];
    const [found, own] = [new Float64Array(64), new Float64Array(64)];
    for (const file of tiers)
        for (const [v, , x, y, z] of tierStars(file)) {
            const bin = Math.floor(v * 4);
            if (bin < 44 || bin > 52 || Math.abs(z) > Math.sin(60 * RAD)) continue;
            if (Math.abs(x * galacticPole[0] + y * galacticPole[1] + z * galacticPole[2]) < 0.5) continue;
            const tx = Math.floor(((((0.5 - Math.atan2(y, x) / (2 * Math.PI)) % 1) + 1) % 1) * width);
            const ty = Math.floor((0.5 - Math.asin(z) / Math.PI) * height);
            let [inner, ring, n] = [0, 0, 0];
            for (let dy = -6; dy <= 6; dy++)
                for (let dx = -6; dx <= 6; dx++) {
                    const reach = Math.max(Math.abs(dx), Math.abs(dy));
                    if (reach <= 2) inner += at(tx + dx, ty + dy);
                    else if (reach >= 5 && ++n) ring += at(tx + dx, ty + dy);
                }
            found[bin] += (inner - (25 * ring) / n) * LUMINANCE * ((2 * Math.PI) / width) ** 2 * Math.sqrt(1 - z * z);
            own[bin] += lux(v);
        }
    for (let bin = 44; bin <= 52; bin++)
        console.log(
            `V ${(bin / 4).toFixed(2)} to ${(bin / 4 + 0.25).toFixed(2)}: ${(found[bin] / own[bin]).toFixed(3)}`,
        );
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

// The map as the pass reads it, each texel's luminance weighted by its solid angle, right ascension 0 in the middle.
const { data, info } = await (await sharp())(MAP).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const light = (byte) => (byte === 0 ? 0 : 2 ** ((byte / 255 - 1) * STOPS));
const map = new Float64Array(N * N);
const weight = new Float64Array(N * N);
for (let y = 0; y < info.height; y++) {
    const de = (90 - ((y + 0.5) * 180) / info.height) * RAD;
    for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * 4;
        const l = 0.2126 * light(data[i]) + 0.7152 * light(data[i + 1]) + 0.0722 * light(data[i + 2]);
        const ra = (0.5 - (x + 0.5) / info.width) * 2 * Math.PI;
        const cell = equalAreaCell(N, Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de));
        map[cell] += l * Math.cos(de);
        weight[cell] += Math.cos(de);
    }
}
// The stars as the pass tallies them with all three tiers drawn: to the sixteenth of a magnitude `TO` rounds to.
const stars = new Float64Array(N * N);
const solidAngle = (4 * Math.PI) / (N * N);
const top = Math.round((TO + 2) / 0.0625);
for (const file of tiers)
    for (const [v, code, x, y, z] of tierStars(file))
        if (v > FROM && code <= top) stars[equalAreaCell(N, x, y, z)] += lux(v) / solidAngle;
const bytes = new ArrayBuffer(20 + N * N * 8);
new Uint32Array(bytes, 0, 3).set([0x574d4853, 2, N]);
new Float32Array(bytes, 12, 2).set([FROM, TO]);
const cells = new Float32Array(bytes, 20);
for (let c = 0; c < N * N; c++) {
    cells[c] = weight[c] > 0 ? (map[c] / weight[c]) * LUMINANCE : 0;
    cells[N * N + c] = stars[c];
}
writeFileSync(output, new Uint8Array(bytes));
// In S10, stars of magnitude 10 a square degree, as means over the sky.
const s10 = (values) => values.reduce((a, b) => a + b, 0) / (N * N) / (lux(10) * (180 / Math.PI) ** 2);
console.log(
    `wrote milkyway-cells.bin, ${N} by ${N} cells of ${(41253 / (N * N)).toFixed(2)} square degrees, ${bytes.byteLength} bytes: ` +
        `the map ${s10(cells.subarray(0, N * N)).toFixed(1)} S10, the stars from V ${FROM} to ${TO} ${s10(stars).toFixed(1)} S10`,
);
