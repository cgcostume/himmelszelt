// The light grid against the density summed along the ray to the sun at every step: `node light.mjs`.
import { difference, differenceRgb, gpu, png, studio } from "./lib.mjs";
import { OUT, PASS, SHOTS } from "./shots.mjs";

const device = await gpu();
const s = await studio(device);
for (const name of ["sunset", "above"]) {
    const baked = await s.render(PASS, SHOTS[name]);
    const direct = await s.render({ ...PASS, study: { GW_STUDY_DIRECT_LIGHT: 1 } }, SHOTS[name]);
    png(`${OUT}light-${name}-baked.png`, 1200, 675, baked);
    png(`${OUT}light-${name}-direct.png`, 1200, 675, direct);
    png(`${OUT}light-${name}-diff.png`, 1200, 675, differenceRgb(direct, baked, 4));
    const d = difference(direct, baked);
    console.log(name, "max", d.max, "mean", d.mean.toFixed(3), "off by > 2:", (100 * d.share).toFixed(2), "%");
}
process.exit(0);
