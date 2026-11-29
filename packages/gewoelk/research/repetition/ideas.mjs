// The ideas side by side: every shot by today's pass and by each idea's, their pictures, and for each idea its march
// against one without the distance field and its light grid against the light summed along the ray.
// `node ideas.mjs [idea ...]`, all without names.

import { labelClouds } from "./labels.mjs";
import { difference, differenceRgb, gpu, png, studio } from "./lib.mjs";
import { OUT, PASS, SHOTS } from "./shots.mjs";

/** Each idea: the overrides its pass is made with, and what it changes of a shot's cloudscape. */
export const IDEAS = {
    today: { study: {} },
    bend: { study: { GW_STUDY_BEND: 1.6, GW_STUDY_BEND_ACROSS: 60 } },
    // Four clouds in ten left out of every copy, the rest up to a quarter smaller; more of them built, so as many stay.
    drop: {
        study: { GW_STUDY_DROP: 0.4, GW_STUDY_SHRINK: 0.25 },
        label: labelClouds,
        cloudscape: (c) => ({ coverage: Math.min(c.coverage * 1.1, 0.95) }),
    },
};

const device = await gpu();
const s = await studio(device);
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(IDEAS);
for (const name of names) {
    const idea = IDEAS[name];
    for (const [view, base] of Object.entries(SHOTS)) {
        const shot = {
            ...base,
            label: idea.label,
            cloudscape: { ...base.cloudscape, ...idea.cloudscape?.(base.cloudscape) },
        };
        const options = { ...PASS, ...idea.pass, study: idea.study };
        const marched = await s.render(options, shot);
        png(`${OUT}${view}-${name}.png`, 1200, 675, marched);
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
