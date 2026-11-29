#!/usr/bin/env node
// Dev script: writes src/data/vsop87.json, Earth's heliocentric longitude, latitude and radius of VSOP87D, truncated.
// Run via `pnpm data:vsop87`; a local copy of VSOP87D.ear can be given as the first argument instead of the download.
// A term A cos(B + C τ) τ^α is kept when A 3^α reaches EPSILON, three thousand years being τ = 3: 209 of 2,425 terms,
// within 0.3" in longitude of the whole series from -1000 to 3000 and the Sun within 0.6" of JPL's from 1900 to 2100.

import { readFileSync, writeFileSync } from "node:fs";

const URL_ = "https://ftp.imcce.fr/pub/ephem/planets/vsop87/VSOP87D.ear";
const EPSILON = 2e-7;
const TAU_MAX = 3;

const text = process.argv[2] ? readFileSync(process.argv[2], "utf8") : await (await fetch(URL_)).text();

// Header records name the coordinate (1 L, 2 B, 3 R) and the power α; each term record ends in A, B, C.
const series = [[], [], []];
let current;
for (const line of text.split("\n")) {
    const header = line.match(/VSOP87 VERSION D4\s+EARTH\s+VARIABLE (\d) \(LBR\)\s+\*T\*\*(\d)/);
    if (header) {
        current = [];
        series[+header[1] - 1][+header[2]] = current;
    } else if (line.trim()) {
        const fields = line.trim().split(/\s+/);
        current.push(fields.slice(-3).map(Number));
    }
}
if (series.some((s) => s.length === 0)) throw new Error("not VSOP87D's Earth");

const kept = series.map((powers) => powers.map((terms, a) => terms.filter(([A]) => A * TAU_MAX ** a >= EPSILON)));
// Trailing empty powers go, so the evaluation loops no further than needed.
for (const powers of kept) while (powers.length && powers.at(-1).length === 0) powers.pop();

const format = (powers) =>
    powers
        .map(
            (terms) =>
                `            [\n${terms.map((t) => `                [${t.join(", ")}]`).join(",\n")}\n            ]`,
        )
        .join(",\n");
const SOURCE = `VSOP87D, Earth, Bretagnon & Francou 1988 (A&A 202, 309), ${URL_}`;
const json = `{
    "source": ${JSON.stringify(SOURCE)},
    "truncation": "the terms whose A · 3^α reaches ${EPSILON}",
    "frame": "heliocentric, mean dynamical ecliptic and equinox of the date",
    "time": "τ in thousands of Julian years of TT from J2000",
    "unit": "A in radians (L, B) or au (R) per τ^α, B in radians, C in radians per thousand Julian years",
    "columns": ["A", "B", "C"],
    "series": {
        "L": [
${format(kept[0])}
        ],
        "B": [
${format(kept[1])}
        ],
        "R": [
${format(kept[2])}
        ]
    }
}
`;
writeFileSync(new URL("../src/data/vsop87.json", import.meta.url), json);
const counts = kept.map((powers) => powers.map((t) => t.length).join("/"));
console.log(`VSOP87D Earth: L ${counts[0]}, B ${counts[1]}, R ${counts[2]} terms`);
