// What each idea costs a frame: the passes' GPU times, interleaved run by run in one process, at the medium quality's
// half scale of 2560 x 1440, and the memory a pass holds. `node timing.mjs [idea ...]`.
import { gpu, studio, time } from "./lib.mjs";
import { IDEAS, PASS, SHOTS } from "./shots.mjs";

const [WIDTH, HEIGHT] = [2560, 1440];
const device = await gpu();
const s = await studio(device);
const names = process.argv.length > 2 ? process.argv.slice(2) : ["today", "bend", "drop", "twice", "both"];
const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING;
const target = device.createTexture({ size: [WIDTH, HEIGHT], format: "rgba16float", usage });
for (const view of process.env.VIEWS?.split(",") ?? Object.keys(SHOTS)) {
    const background = await s.skyBehind(SHOTS[view], WIDTH, HEIGHT);
    const cases = [];
    for (const name of names) {
        const idea = IDEAS[name];
        const base = SHOTS[view];
        const shot = {
            ...base,
            label: idea.label,
            cloudscape: { ...base.cloudscape, ...idea.cloudscape?.(base.cloudscape) },
        };
        const { pass, params } = await s.built(
            { ...PASS, scale: 0.5, ...idea.pass, study: idea.study },
            shot,
            WIDTH,
            HEIGHT,
        );
        cases.push({
            name,
            memory: pass.memoryBytes,
            record: (encoder) => {
                pass.update(params, encoder);
                pass.encode(encoder, target, { background });
            },
        });
    }
    const times = await time(device, cases);
    const base = times[names[0]]["gewoelk:clouds"];
    for (const c of cases) {
        const t = times[c.name];
        console.log(
            view,
            c.name.padEnd(10),
            "march",
            t["gewoelk:clouds"].toFixed(3),
            "ms",
            `(${(t["gewoelk:clouds"] / base).toFixed(2)}x)`,
            "frame",
            t.total.toFixed(3),
            "ms",
            "memory",
            (c.memory / 2 ** 20).toFixed(1),
            "MiB",
        );
    }
    background.destroy();
}
process.exit(0);
