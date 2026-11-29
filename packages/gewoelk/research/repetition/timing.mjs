// What the cloudscape costs a frame before and after: another build of the package (`MAIN_DIST`) against this one, at
// the qualities low, medium and high, every case interleaved run by run in one process. Each quality's own steps,
// volume and readings, at a scale of 1, so the target's size is the rays'. `node timing.mjs [width height]`.
import { gpu, gw, main, studio, time } from "./lib.mjs";
import { SHOTS } from "./shots.mjs";

if (!main) throw new Error("MAIN_DIST names the build to hold this one against");
const [WIDTH, HEIGHT] = process.argv.length > 3 ? process.argv.slice(2).map(Number) : [1280, 720];
const device = await gpu();
const sides = [
    { name: "main", clouds: main, s: await studio(device, main) },
    { name: "built", clouds: gw, s: await studio(device, gw) },
];
const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING;
const target = device.createTexture({ size: [WIDTH, HEIGHT], format: "rgba16float", usage });
for (const view of ["horizon", "above", "overcast", "sunset"]) {
    const background = await sides[0].s.skyBehind(SHOTS[view], WIDTH, HEIGHT);
    const cases = [];
    for (const level of ["low", "medium", "high"])
        for (const { name, clouds, s } of sides) {
            const q = clouds.cloudQuality(level);
            const shot = { ...SHOTS[view], cloudscape: { ...SHOTS[view].cloudscape, ...q.clearing } };
            const { pass, params } = await s.built({ ...q.voxel, keyframes: false, scale: 1 }, shot, WIDTH, HEIGHT);
            cases.push({
                name: `${level} ${name}`,
                memory: pass.memoryBytes,
                record: (encoder) => {
                    pass.update(params, encoder);
                    pass.encode(encoder, target, { background });
                },
            });
        }
    const times = await time(device, cases);
    for (let i = 0; i < cases.length; i += 2) {
        const [before, after] = [times[cases[i].name].total, times[cases[i + 1].name].total];
        const memory = (c) => `${(c.memory / 2 ** 20).toFixed(1)} MiB`;
        console.log(
            `${WIDTH}x${HEIGHT} ${view.padEnd(8)} ${cases[i].name.split(" ")[0].padEnd(6)} main ${before.toFixed(3)} ms, built ${after.toFixed(3)} ms (${(after / before).toFixed(2)}x), memory ${memory(cases[i])} and ${memory(cases[i + 1])}`,
        );
    }
    background.destroy();
}
process.exit(0);
