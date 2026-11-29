// Today's clouds in the study's views: `node today.mjs`.
import { gpu, png, studio } from "./lib.mjs";
import { OUT, PASS, SHOTS } from "./shots.mjs";

const device = await gpu();
const s = await studio(device);
for (const [name, shot] of Object.entries(SHOTS)) {
    png(`${OUT}${name}-today.png`, 1200, 675, await s.render(PASS, shot));
    console.log(name);
}
process.exit(0);
