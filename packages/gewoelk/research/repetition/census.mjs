// How many clouds a cloudscape has by its coverage, and how much of it is one cloud that reaches around the volume and
// so cannot be left out of a copy: `node census.mjs`.

import { labelClouds } from "./labels.mjs";
import { gpu, gw, studio } from "./lib.mjs";
import { PASS, SHOTS } from "./shots.mjs";

const device = await gpu();
const s = await studio(device);
for (const [kind, type] of Object.entries(gw.CLOUDSCAPE_TYPES))
    for (const scale of [0.6, 0.8, 1, 1.25, 1.5]) {
        const coverage = Math.min(type.shape.coverage * scale, 0.98);
        const shot = { ...SHOTS.horizon, cloudscape: { ...type.shape, coverage } };
        const { pass } = await s.built(PASS, shot, 64, 64);
        const c = await labelClouds(device, pass);
        console.log(
            kind,
            "coverage",
            coverage.toFixed(2),
            "clouds",
            c.clouds,
            "columns covered",
            c.covered.toFixed(2),
            "largest",
            c.largest.toFixed(2),
            "around",
            c.around.toFixed(2),
        );
    }
process.exit(0);
