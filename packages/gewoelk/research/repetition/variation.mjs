// What `variation` does to the march: today's march against one that ignores the distance field, with and without
// it, the difference of the two, and the steps the rays take. `node variation.mjs`.
import { difference, differenceRgb, gpu, png, studio } from "./lib.mjs";
import { OUT, PASS, SHOTS } from "./shots.mjs";

const device = await gpu();
const s = await studio(device);
const BRUTE = { ...PASS, maxSteps: 16384, study: { GW_STUDY_BRUTE: 1 } };
for (const name of ["horizon", "above"]) {
    for (const variation of [0, 0.8]) {
        const shot = { ...SHOTS[name], cloudscape: { ...SHOTS[name].cloudscape, variation, variationKm: 40 } };
        const marched = await s.render(PASS, shot);
        const brute = await s.render(BRUTE, shot);
        const tag = `${OUT}variation-${name}-${variation}`;
        png(`${tag}-march.png`, 1200, 675, marched);
        png(`${tag}-brute.png`, 1200, 675, brute);
        png(`${tag}-diff.png`, 1200, 675, differenceRgb(brute, marched, 4));
        const steps = await s.steps(PASS, shot);
        const d = difference(brute, marched);
        console.log(
            name,
            "variation",
            variation,
            "max",
            d.max,
            "mean",
            d.mean.toFixed(3),
            "off by > 2:",
            (100 * d.share).toFixed(2),
            "%",
            "steps mean",
            steps.mean.toFixed(1),
            "out of steps",
            (100 * steps.exhausted).toFixed(2),
            "%",
        );
    }
}
process.exit(0);
