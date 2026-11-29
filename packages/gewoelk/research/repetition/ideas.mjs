// The ideas side by side: every shot by today's pass and by each idea's, their pictures, and for each idea its march
// against one without the distance field and its light grid against the light summed along the ray.
// `node ideas.mjs [idea ...]`, all without names; `VIEWS=above,sunset` for some of the views, `PICTURES=1` for the
// pictures alone.

import { difference, differenceRgb, gpu, png, studio } from "./lib.mjs";
import { IDEAS, OUT, PASS, SHOTS } from "./shots.mjs";

const device = await gpu();
const s = await studio(device);
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(IDEAS);
const views = process.env.VIEWS?.split(",") ?? Object.keys(SHOTS);
for (const name of names) {
    const idea = IDEAS[name];
    for (const view of views) {
        const base = SHOTS[view];
        const shot = {
            ...base,
            label: idea.label,
            cloudscape: { ...base.cloudscape, ...idea.cloudscape?.(base.cloudscape) },
        };
        const options = { ...PASS, ...idea.pass, study: idea.study };
        const marched = await s.render(options, shot);
        png(`${OUT}${view}-${name}.png`, 1200, 675, marched);
        if (process.env.PICTURES) continue;
        const brute = await s.render(
            { ...options, maxSteps: 16384, study: { ...idea.study, GW_STUDY_BRUTE: 1 } },
            shot,
        );
        const direct = await s.render({ ...options, study: { ...idea.study, GW_STUDY_DIRECT_LIGHT: 1 } }, shot);
        png(`${OUT}${view}-${name}-march-error.png`, 1200, 675, differenceRgb(brute, marched, 4));
        png(`${OUT}${view}-${name}-direct.png`, 1200, 675, direct);
        png(`${OUT}${view}-${name}-light-error.png`, 1200, 675, differenceRgb(direct, marched, 4));
        const [m, l] = [difference(brute, marched), difference(direct, marched)];
        const steps = await s.steps(options, shot);
        const line = (d) => `mean ${d.mean.toFixed(3)} max ${d.max} off ${(100 * d.share).toFixed(2)} %`;
        console.log(
            `${name} ${view}: march ${line(m)} | light ${line(l)} | steps ${steps.mean.toFixed(1)}, out ${(100 * steps.exhausted).toFixed(2)} %`,
        );
    }
}
process.exit(0);
