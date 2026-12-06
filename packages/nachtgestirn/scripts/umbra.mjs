// The pass' default umbra: what Earth's air bends into its shadow, `refractedSunlight` over dunstkreis' default air at
// the Moon's mean distance, into `src/umbratable.ts`. Rerunnable, `pnpm data:umbra`, after a change to dunstkreis'
// default air, to `refractedSunlight` or to `UMBRA_CLOUDS_KM`; it reads both packages' built `dist`.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { airTransmittance, DEFAULT_ATMOSPHERE_MODEL, refractionAngle } from "@himmelszelt/dunstkreis";
import { refractedSunlight } from "../dist/index.js";

// The Moon's mean distance, and the shadow's radii there as `eclipse.lunar` of sternzeit gives them: the Moon's
// parallax enlarged after Danjon, less and plus the Sun's semidiameter of 959.63", plus its parallax of 8.794".
const DISTANCE_KM = 384_400;
const ARCSECOND = Math.PI / 648_000;
const moonParallax = Math.asin(6378.14 / DISTANCE_KM) * (1 + 1 / 85 - 1 / 594);
const [umbraKm, penumbraKm] = [-1, 1].map(
    (sign) => (moonParallax + sign * 959.63 * ARCSECOND + 8.794 * ARCSECOND) * DISTANCE_KM,
);

const model = DEFAULT_ATMOSPHERE_MODEL;
/** The default umbra's table, as this script writes it into `src/umbratable.ts`. */
export const umbraTable = () =>
    refractedSunlight({
        // A ray grazing the ground `heightKm` up, in and out again: twice the horizon's bend there, through twice the air.
        deflection: (heightKm) => 2 * (refractionAngle(model, heightKm * 1000, 0) ?? 0),
        transmittance: (heightKm) => airTransmittance(model, heightKm * 1000, 0, 2) ?? [1, 1, 1],
        umbraKm,
        penumbraKm,
        distanceKm: DISTANCE_KM,
    });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const table = umbraTable();

    const rows = [];
    for (let i = 0; i < table.length; i += 4)
        rows.push(`    ${[...table.subarray(i, i + 4)].map((v) => Number(v.toPrecision(6))).join(", ")},`);
    const source = `// The umbra's light over dunstkreis' default air, made by \`pnpm data:umbra\` (scripts/umbra.mjs): not edited by hand.

/**
 * The sunlight Earth's air bends into its shadow, as a share of the sunlight above the air per channel of linear sRGB,
 * four numbers an entry, at 64 distances from the shadow's axis to the penumbra's edge: for the Moon at ${DISTANCE_KM.toLocaleString("en-US")} km, an
 * umbra of ${Math.round(umbraKm).toLocaleString("en-US")} km and a penumbra of ${Math.round(penumbraKm).toLocaleString("en-US")} km.
 */
// biome-ignore format: a table, an entry to a line
export const DEFAULT_UMBRA: readonly number[] = [
${rows.join("\n")}
];
`;
    writeFileSync(fileURLToPath(new URL("../src/umbratable.ts", import.meta.url)), source);
    console.log(
        `umbra ${umbraKm.toFixed(1)} km, penumbra ${penumbraKm.toFixed(1)} km; the axis ${[...table.subarray(0, 3)].map((v) => v.toExponential(2)).join(", ")}`,
    );
}
