// The share of the sky's columns a cloudscape's volume covers by its coverage, now itself that share, which
// `research/coverage/area.mjs` measures the threshold for, and with `CHECK=1` what one reading and two cover at the same
// coverage. `node covered.mjs`.
import { gpu, gw, readBytes, studio } from "./lib.mjs";

const device = await gpu();
const s = await studio(device);
const GRID = { size: 256, layers: 32 };
const SEEDS = [7, 19, 101, 4242];
const shot = (cloudscape) => ({
    camera: { azimuth: 0, altitude: 10, fov: 60, heightM: 20 },
    sun: [180, 40],
    ev100: 14,
    cloudscape,
});

/** Which columns of a pass' volume hold cloud. */
async function columns(pass) {
    const { width: n, depthOrArrayLayers: layers } = pass.modelingTexture;
    const modeling = await readBytes(device, pass.modelingTexture);
    const cloud = new Uint8Array(n * n);
    for (let z = 0; z < layers; z++)
        for (let i = 0; i < n * n; i++) if (modeling[(z * n * n + i) * 4] > 0) cloud[i] = 1;
    return cloud;
}
const share = (cloud) => cloud.reduce((a, b) => a + b, 0) / cloud.length;

/** The share two readings of `cloud` cover together, over 40 tiles each way. */
function shareTwice(cloud) {
    const n = Math.sqrt(cloud.length);
    const at = (u, v) => cloud[Math.floor((v - Math.floor(v)) * n) * n + Math.floor((u - Math.floor(u)) * n)];
    let [covered, count] = [0, 0];
    for (let y = 0.0137; y < 40; y += 0.0311)
        for (let x = 0.0071; x < 40; x += 0.0311) {
            if (at(x, y) || at(x / 1.37 + 0.37, y / 1.37 + 0.61)) covered++;
            count++;
        }
    return covered / count;
}

if (process.env.CHECK) {
    for (const [kind, type] of Object.entries(gw.CLOUDSCAPE_TYPES)) {
        let [once, twice] = [0, 0];
        for (const seed of SEEDS) {
            const one = await s.built({ grid: GRID }, shot({ ...type.shape, seed }), 64, 64);
            once += share(await columns(one.pass)) / SEEDS.length;
            const two = await s.built({ grid: GRID, readTwice: true }, shot({ ...type.shape, seed }), 64, 64);
            twice += shareTwice(await columns(two.pass)) / SEEDS.length;
        }
        console.log(
            kind.padEnd(14),
            "coverage",
            type.shape.coverage,
            "covered once",
            once.toFixed(3),
            "twice",
            twice.toFixed(3),
        );
    }
} else {
    const table = [];
    for (let k = 0; k <= 20; k++) {
        let covered = 0;
        for (const seed of SEEDS) {
            const { pass } = await s.built({ grid: GRID }, shot({ coverage: k / 20, seed }), 64, 64);
            covered += share(await columns(pass)) / SEEDS.length;
        }
        table.push(covered.toFixed(3));
    }
    console.log(table.join(", "));
}
process.exit(0);
