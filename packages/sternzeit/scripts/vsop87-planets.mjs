#!/usr/bin/env node
// Dev script: writes src/data/vsop87-<planet>.json, the heliocentric longitude, latitude and radius of VSOP87D for
// Mercury to Neptune, truncated. Run via `pnpm data:planets`; a directory holding local copies of the VSOP87D files can
// be given as the first argument instead of the download.
// A term A cos(B + C τ) τ^α is kept when A 3^α reaches the planet's EPSILON (radians; in R, au times the planet's mean
// distance), three thousand years being τ = 3, as for Earth (vsop87-earth.mjs). Each kept number is then rounded to
// the digits that move its term by under a thirtieth of EPSILON over those three thousand years, A, B and C alike.
// EPSILON is about the largest that keeps the planet within 1.8" of JPL's ephemeris from 1900 to 2100, half a pixel of a
// telescope's view at 3.6", or, where the whole series is further off (Uranus, Neptune), within 0.5" of it; measured
// against JPL's Horizons every 3 days, more than 2° from the Sun (src/data/README.md has the outcome).

import { readFileSync, writeFileSync } from "node:fs";

const URL_ = "https://ftp.imcce.fr/pub/ephem/planets/vsop87/VSOP87D.";
const TAU_MAX = 3;
const PLANETS = {
    mercury: { file: "mer", epsilon: 1.6e-6, distance: 0.387 },
    venus: { file: "ven", epsilon: 1.6e-7, distance: 0.723 },
    mars: { file: "mar", epsilon: 1.25e-7, distance: 1.524 },
    jupiter: { file: "jup", epsilon: 5e-7, distance: 5.203 },
    saturn: { file: "sat", epsilon: 6.3e-7, distance: 9.537 },
    uranus: { file: "ura", epsilon: 4e-7, distance: 19.19 },
    neptune: { file: "nep", epsilon: 6.3e-7, distance: 30.07 },
};

/** The number to the fewest decimals that keep it within `within`. */
const rounded = (x, within) => Number(x.toFixed(Math.min(Math.max(Math.ceil(-Math.log10(2 * within)), 0), 14)));

for (const [planet, { file, epsilon, distance }] of Object.entries(PLANETS)) {
    const text = process.argv[2]
        ? readFileSync(`${process.argv[2]}/VSOP87D.${file}`, "utf8")
        : await (await fetch(URL_ + file)).text();
    // Header records name the coordinate (1 L, 2 B, 3 R) and the power α; each term record ends in A, B, C.
    const series = [[], [], []];
    let current;
    for (const line of text.split("\n")) {
        const header = line.match(/VSOP87 VERSION D4\s+(\w+)\s+VARIABLE (\d) \(LBR\)\s+\*T\*\*(\d)/);
        if (header) {
            if (header[1].toLowerCase() !== planet) throw new Error(`VSOP87D.${file} is not ${planet}'s`);
            current = [];
            series[+header[2] - 1][+header[3]] = current;
        } else if (line.trim()) {
            current.push(line.trim().split(/\s+/).slice(-3).map(Number));
        }
    }
    if (series.some((s) => s.length === 0)) throw new Error(`VSOP87D.${file} lacks a coordinate`);

    const kept = series.map((powers, coordinate) => {
        const bound = epsilon * (coordinate === 2 ? distance : 1);
        const terms = powers.map((terms, a) => {
            const weight = TAU_MAX ** a;
            const within = bound / 30 / weight;
            return terms
                .filter(([A]) => A * weight >= bound)
                .map(([A, B, C]) => [rounded(A, within), rounded(B, within / A), rounded(C, within / A / TAU_MAX)]);
        });
        // Trailing empty powers go, so the evaluation loops no further than needed.
        while (terms.length && terms.at(-1).length === 0) terms.pop();
        return terms;
    });

    const format = (powers) =>
        powers
            .map(
                (terms) =>
                    `            [\n${terms.map((t) => `                [${t.join(", ")}]`).join(",\n")}\n            ]`,
            )
            .join(",\n");
    const name = planet[0].toUpperCase() + planet.slice(1);
    const SOURCE = `VSOP87D, ${name}, Bretagnon & Francou 1988 (A&A 202, 309), ${URL_}${file}`;
    const json = `{
    "source": ${JSON.stringify(SOURCE)},
    "truncation": "the terms whose A · 3^α reaches ${epsilon} (R: ${epsilon} · ${distance} au), each number to the digits that move its term by under a thirtieth of that",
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
    writeFileSync(new URL(`../src/data/vsop87-${planet}.json`, import.meta.url), json);
    const counts = kept.map((powers) => powers.map((t) => t.length).join("/"));
    const total = kept.flat(2).length;
    console.log(`VSOP87D ${name}: ${total} terms, L ${counts[0]}, B ${counts[1]}, R ${counts[2]}`);
}
