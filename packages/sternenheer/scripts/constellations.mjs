#!/usr/bin/env node
// Makes data/constellations.bin from data/constellations.csv, the checked-in source of truth, d3-celestial's lines: a
// tag, "SHCL", a version and the count, then per line the constellation's index among the abbreviations in sorted
// order, as `CONSTELLATIONS` in `src/constellations.ts` lists them, a byte each, padded to four, then per line its two
// ends as Float32, J2000 right ascension and declination in degrees. Rerunnable: `pnpm data:constellations [--out <dir>] [--force]`, which skips the work
// while the file is newer than the CSV and the script.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DATA, notice, options, upToDate } from "./common.mjs";

const { out, force } = options();
const inPath = join(DATA, "constellations.csv");
const outPath = join(out, "constellations.bin");
notice("constellations");
if (upToDate(outPath, [inPath, fileURLToPath(import.meta.url)], force)) {
    console.log(`${outPath} is up to date`);
    process.exit(0);
}

const [header, ...rows] = readFileSync(inPath, "utf8").trim().split("\n");
if (header !== "constellation,fromRightAscension,fromDeclination,toRightAscension,toDeclination")
    throw new Error(`Unexpected columns: ${header}`);

const lines = rows.map((row) => row.split(","));
const abbreviations = [...new Set(lines.map(([abbreviation]) => abbreviation))].sort();
const head = 12 + Math.ceil(lines.length / 4) * 4;
const bytes = new Uint8Array(head + lines.length * 16);
new Uint32Array(bytes.buffer, 0, 3).set([0x4c434853, 1, lines.length]);
const ends = new Float32Array(bytes.buffer, head, lines.length * 4);
lines.forEach(([abbreviation, ...places], i) => {
    const numbers = places.map(Number);
    if (numbers.length !== 4 || numbers.some((n) => !Number.isFinite(n)))
        throw new Error(`Row ${i} did not parse: "${rows[i]}"`);
    bytes[12 + i] = abbreviations.indexOf(abbreviation);
    ends.set(numbers, i * 4);
});

writeFileSync(outPath, bytes);
console.log(
    `Wrote ${lines.length} lines of ${abbreviations.length} constellations (${bytes.byteLength.toLocaleString()} bytes) to ${outPath}`,
);
