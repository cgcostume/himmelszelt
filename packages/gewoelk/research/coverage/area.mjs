// The share of the ground under cloud by the threshold each model shapes its noise with, at every twentieth of it: the
// tables in src/coverage.ts, by which a kind's coverage, an area, turns into that threshold. Read back from the maps the
// passes bake, the mean of several seeds: the voxel map's stretched field (blue), the layered maps baked at threshold 1
// with no sharpness or lumps, so their red gives the field back, and the high sheet's broad field (blue), thinned to
// patches and flakes as highsheet.comp.wgsl does; the towers by a probe of `gwTowers`, as the deep map calls it.
// `pnpm area` from packages/gewoelk.
import { gpu, gw, readBytes } from "../repetition/lib.mjs";

const wgsl = await import("../../dist/wgsl.js");
const device = await gpu();
const SEEDS = [7, 19, 23, 101, 977, 4242, 31337, 65521];
const STEPS = 20;
const thresholds = Array.from({ length: STEPS + 1 }, (_, k) => k / STEPS);

const half = (h) => {
    const e = (h >> 10) & 0x1f;
    const m = h & 0x3ff;
    return (e === 0 ? m * 2 ** -24 : (1 + m / 1024) * 2 ** (e - 15)) * (h & 0x8000 ? -1 : 1);
};
const halves = (bytes) => new Uint16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
const print = (name, table) => console.log(`${name.padEnd(22)} [${table.map((v) => v.toFixed(4)).join(", ")}]`);

/** The share of `values` above 1 - t for every threshold t: what a map that keeps a field above 1 - t covers. */
function above(values) {
    const sorted = Float64Array.from(values).sort();
    return thresholds.map((t) => {
        let [lo, hi] = [0, sorted.length];
        while (lo < hi) {
            const mid = (lo + hi) >> 1;
            if (sorted[mid] <= 1 - t) lo = mid + 1;
            else hi = mid;
        }
        return t <= 0 ? 0 : (sorted.length - lo) / sorted.length;
    });
}

// The voxel map: blue holds the octaves' sum stretched by tanh, which the map keeps above 1 - coverage.
const voxel = [];
const cloudPass = await gw.createCloudPass(device, { format: "rgba16float", toneMap: "neutral" });
for (const seed of SEEDS) {
    cloudPass.update({
        ...gw.DEFAULT_CLOUD_PARAMS,
        cloudscape: { ...gw.DEFAULT_CLOUD_PARAMS.cloudscape, coverage: 0.5, seed },
    });
    const map = halves(await readBytes(device, cloudPass.mapTexture, 8));
    for (let i = 2; i < map.length; i += 4) voxel.push(half(map[i]));
}
cloudPass.destroy();

// The layered maps at threshold 1, sharpness 0 and lumps 0: red is 1 - (1 - spread)², so spread = 1 - √(1 - red).
const layered = await gw.createLayeredCloudPass(device, { format: "rgba16float" });
const raw = { coverage: 1, sharpness: 0, lumps: 0 };
const sky = {
    low: { ...gw.DEFAULT_LOW_LAYER, ...raw },
    deep: { ...gw.DEFAULT_DEEP_LAYER, coverage: 0 },
    middle: { ...gw.DEFAULT_MIDDLE_LAYER, ...raw },
    high: { ...gw.DEFAULT_HIGH_SHEET, coverage: 0.5 },
};
const spreads = { low: [], middle: [] };
const broads = [];
for (const seed of SEEDS) {
    const encoder = device.createCommandEncoder();
    layered.update({ weather: sky, seed }, encoder);
    device.queue.submit([encoder.finish()]);
    const maps = halves(await readBytes(device, layered.layers.maps, 8));
    const n = maps.length / 4 / 3;
    for (const [layer, place] of [
        [0, "low"],
        [2, "middle"],
    ])
        for (let i = 0; i < n; i++)
            spreads[place].push(1 - Math.sqrt(Math.max(1 - half(maps[(layer * n + i) * 4]), 0)));
    const { width } = layered.high.map;
    const bytes = await readBytes(device, layered.high.map);
    const b = new Float32Array(width * width);
    for (let i = 0; i < b.length; i++) b[i] = bytes[i * 4 + 2] / 255;
    broads.push({ b, width });
}
layered.destroy();

// The high sheet over the ground: its broad field read as highsheet.comp.wgsl's gwHighDensity reads it, linear and
// repeating, thinned to patches by the coverage and to flakes; under cloud where what stays is at least half.
const smoothstep = (a, b, x) => {
    const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
    return t * t * (3 - 2 * t);
};
function bilinear({ b, width }, u, v) {
    const x = (u - Math.floor(u)) * width - 0.5;
    const y = (v - Math.floor(v)) * width - 0.5;
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const at = (i, j) => b[(((j % width) + width) % width) * width + (((i % width) + width) % width)];
    const [fx, fy] = [x - x0, y - y0];
    const top = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
    const bottom = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
    return top * (1 - fy) + bottom * fy;
}
function highTable(kind) {
    const s = { ...gw.DEFAULT_HIGH_SHEET, ...kind };
    const [c, sn] = [Math.cos((s.bandAngle * Math.PI) / 180), Math.sin((s.bandAngle * Math.PI) / 180)];
    const soft = 0.02 + 0.3 * s.edge;
    const counts = { patches: thresholds.map(() => 0), flakes: thresholds.map(() => 0) };
    const N = 400;
    const span = 4 * s.patchKm * s.bandStretch * 6;
    let total = 0;
    for (const field of broads)
        for (let j = 0; j < N; j++)
            for (let i = 0; i < N; i++) {
                const [x, y] = [((i + 0.5) / N) * span, ((j + 0.5) / N) * span];
                const bu = (c * x + sn * y) / s.bandStretch / (4 * s.patchKm);
                const bv = (-sn * x + c * y) / (4 * s.patchKm);
                const broad = Math.min(Math.max((bilinear(field, bu, bv) - 0.28) / 0.44, 0), 1);
                const fu = (0.454 * x - 0.891 * y) / (4 * s.flakeKm) + 0.37;
                const fv = (0.891 * x + 0.454 * y) / (4 * s.flakeKm) + 0.37;
                const flaked = s.flakes > 0 ? 1 + (smoothstep(0.3, 0.7, bilinear(field, fu, fv)) - 1) * s.flakes : 1;
                thresholds.forEach((t, k) => {
                    const patched = smoothstep(1 - t - soft, 1 - t + soft, broad) * smoothstep(0, 0.05, t);
                    if (patched >= 0.5) counts.patches[k]++;
                    if (patched * flaked >= 0.5) counts.flakes[k]++;
                });
                total++;
            }
    return { patches: counts.patches.map((v) => v / total), flakes: counts.flakes.map((v) => v / total) };
}

// Towers: a probe of `gwTowers` over a lattice, the deep map's call, its cells pulled as there, for every share at once.
const CELLS = 16;
const SIZE = 1024;
const probe = device.createShaderModule({
    code: `${wgsl.noise}
@group(0) @binding(0) var<uniform> gwSeed: u32;
@group(0) @binding(1) var<storage, read_write> gwCounts: array<atomic<u32>, ${STEPS + 1}>;
@compute @workgroup_size(8, 8, 1)
fn gwProbe(@builtin(global_invocation_id) id: vec3u) {
    let cells = ${CELLS};
    let p = (vec2f(id.xy) + 0.5) / ${SIZE}.0 * f32(cells);
    let twice = vec3i(2 * cells, 2 * cells, 8);
    let pull = vec2f(gwFbm(vec3f(p * 2.0, 0.0), twice, 3u, gwSeed + 31u), gwFbm(vec3f(p * 2.0, 0.0), twice, 3u, gwSeed + 37u)) - 0.5;
    let q = p + pull * 0.35;
    for (var k = 1u; k <= ${STEPS}u; k = k + 1u) {
        if (gwTowers(q, vec2i(cells), f32(k) / ${STEPS}.0, vec2f(0.0), -1, gwSeed + 9u).x > 0.0) {
            atomicAdd(&gwCounts[k], 1u);
        }
    }
}`,
});
const pipeline = device.createComputePipeline({ layout: "auto", compute: { module: probe, entryPoint: "gwProbe" } });
const towers = thresholds.map(() => 0);
for (const seed of SEEDS) {
    const uniform = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    // The deep layer's seed, as layerpass.ts gives it: the sky's, 17 on.
    device.queue.writeBuffer(uniform, 0, new Uint32Array([seed + 17, 0, 0, 0]));
    const size = (STEPS + 1) * 4;
    const counts = device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const read = device.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const group = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
            { binding: 0, resource: { buffer: uniform } },
            { binding: 1, resource: { buffer: counts } },
        ],
    });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(SIZE / 8, SIZE / 8);
    pass.end();
    encoder.copyBufferToBuffer(counts, 0, read, 0, size);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    new Uint32Array(read.getMappedRange()).forEach((v, k) => {
        towers[k] += v / (SIZE * SIZE) / SEEDS.length;
    });
    read.unmap();
}

console.log("Share of the ground under cloud at thresholds 0, 0.05, ..., 1:");
print("voxel map", above(voxel));
print("layered low", above(spreads.low));
print("layered middle", above(spreads.middle));
print("towers", towers);
print(
    "towers / share",
    towers.map((v, k) => (k ? v / thresholds[k] : 0)),
);
for (const [name, kind] of Object.entries(gw.CLOUD_TYPES.high)) {
    const { patches, flakes } = highTable(kind);
    print(`high ${name}`, flakes);
    print(`high ${name} patches`, patches);
}
process.exit(0);
