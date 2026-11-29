import { expect, test } from "@playwright/test";
import { createCubeMipPass, createIrradiancePass, type IrradiancePass } from "../dist/index.js";
import * as wgsl from "../dist/wgsl.js";
import { filledCube, gpuDevice, readCube, readLevel } from "./gpu.js";

/** The twin of `rbCubeDirection`. */
function cubeDirection(face: number, x: number, y: number, size: number): [number, number, number] {
    const s = ((x + 0.5) / size) * 2 - 1;
    const t = ((y + 0.5) / size) * 2 - 1;
    const points: [number, number, number][] = [
        [1, -t, -s],
        [-1, -t, s],
        [s, 1, t],
        [s, -1, -t],
        [s, -t, 1],
        [-s, -t, -1],
    ];
    const [px, py, pz] = points[face] as [number, number, number];
    const length = Math.hypot(px, py, pz);
    return [px / length, py / length, pz / length];
}

/** The worst relative error of the irradiance cube against `expected` for every normal, over all texels. */
async function worstIrradiance(
    device: GPUDevice,
    irradiance: GPUTexture,
    expected: (n: [number, number, number]) => [number, number, number],
) {
    const texels = await readCube(device, irradiance);
    const size = irradiance.width;
    let worst = 0;
    for (let face = 0; face < 6; ++face) {
        for (let y = 0; y < size; ++y) {
            for (let x = 0; x < size; ++x) {
                const e = expected(cubeDirection(face, x, y, size));
                const at = ((face * size + y) * size + x) * 4;
                e.forEach((v, c) => {
                    worst = Math.max(worst, Math.abs((texels[at + c] as number) - v) / v);
                });
            }
        }
    }
    return worst;
}

const C0 = 0.5 / Math.sqrt(Math.PI);
const C1 = Math.sqrt(3 / (4 * Math.PI));

test("a constant environment L has the coefficient 2 sqrt(pi) L alone and the irradiance pi L", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const L = [0.5, 1, 2];
    const source = filledCube(device, 64, `vec4f(${L.join(", ")}, 1.0)`);
    const ibl = await createIrradiancePass(device);
    const encoder = device.createCommandEncoder();
    ibl.encode(encoder, source);
    device.queue.submit([encoder.finish()]);
    const sh = await ibl.readSH();
    expect(sh.length).toBe(27);
    for (let c = 0; c < 3; ++c) {
        expect(sh[c]).toBeCloseTo(2 * Math.sqrt(Math.PI) * (L[c] as number), 2);
        for (let k = 1; k < 9; ++k) expect(Math.abs(sh[k * 3 + c] as number)).toBeLessThan(0.01 * (L[c] as number));
    }
    const worst = await worstIrradiance(
        device,
        ibl.irradiance,
        () => L.map((v) => Math.PI * v) as [number, number, number],
    );
    expect(worst).toBeLessThan(0.005);
    source.destroy();
    ibl.destroy();
});

test("a linear environment c + d.w has its coefficients in bands 0 and 1 and the irradiance pi c + 2 pi / 3 d.n", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Red rises to the east, green to the north, blue to the zenith.
    const source = filledCube(device, 64, "vec4f(1.0 + 0.5 * d, 1.0)");
    const ibl = await createIrradiancePass(device);
    const encoder = device.createCommandEncoder();
    ibl.encode(encoder, source);
    device.queue.submit([encoder.finish()]);
    const sh = await ibl.readSH();
    // The order (0, 0), (1, -1) for y, (1, 0) for z, (1, 1) for x, rgb after rgb: each channel's slope in its own.
    const band1 = (C1 * 0.5 * 4 * Math.PI) / 3;
    const expected = [
        [1 / C0, 1 / C0, 1 / C0],
        [0, band1, 0],
        [0, 0, band1],
        [band1, 0, 0],
    ];
    for (let k = 0; k < 9; ++k) {
        for (let c = 0; c < 3; ++c) {
            expect(Math.abs((sh[k * 3 + c] as number) - (expected[k]?.[c] ?? 0))).toBeLessThan(0.01);
        }
    }
    const worst = await worstIrradiance(device, ibl.irradiance, (n) => [
        Math.PI + ((2 * Math.PI) / 3) * 0.5 * n[0],
        Math.PI + ((2 * Math.PI) / 3) * 0.5 * n[1],
        Math.PI + ((2 * Math.PI) / 3) * 0.5 * n[2],
    ]);
    expect(worst).toBeLessThan(0.005);
    source.destroy();
    ibl.destroy();
});

test("the coefficients can be bound as a uniform buffer", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const ibl = await createIrradiancePass(device);
    expect(ibl.sh.usage & GPUBufferUsage.UNIFORM).toBeTruthy();
    expect(ibl.sh.usage & GPUBufferUsage.STORAGE).toBeTruthy();
    ibl.destroy();
});

test("convolved, a constant environment gives pi L and a linear one pi c + 2 pi / 3 d.n, at every level", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    for (const [expression, expected] of [
        ["vec4f(0.5, 1.0, 2.0, 1.0)", () => [0.5 * Math.PI, Math.PI, 2 * Math.PI]],
        ["vec4f(1.0 + 0.5 * d, 1.0)", (n: number[]) => n.map((v) => Math.PI + ((2 * Math.PI) / 3) * 0.5 * v)],
    ] as const) {
        const source = await mippedCube(device, 64, expression);
        const ibl = await createIrradiancePass(device, { convolve: true });
        const encoder = device.createCommandEncoder();
        ibl.encode(encoder, source);
        device.queue.submit([encoder.finish()]);
        const worst = await worstIrradiance(device, ibl.irradiance, (n) => expected(n) as [number, number, number]);
        expect(worst, expression).toBeLessThan(0.005);
        // The coarsest level, the mean of all six faces' means, is the mean irradiance: pi times the mean light.
        const last = await readLevel(device, ibl.irradiance, ibl.irradiance.mipLevelCount - 1);
        expect(Math.abs((last[1] as number) / Math.PI - 1)).toBeLessThan(0.005);
        source.destroy();
        ibl.destroy();
    }
});

/** A cube map of `size` with `COPY_SRC` and all its mips, filled by `expression` of d, levels below by the mip pass. */
async function mippedCube(device: GPUDevice, size: number, expression: string) {
    const cube = filledCube(device, size, expression, GPUTextureUsage.COPY_SRC, true);
    const mips = await createCubeMipPass(device);
    const encoder = device.createCommandEncoder();
    mips.encode(encoder, cube);
    device.queue.submit([encoder.finish()]);
    return cube;
}

/** `rbCubeIrradiance` and `rbSHIrradiance` for every normal, the cube map and the coefficients bound. */
async function irradianceLookups(device: GPUDevice, ibl: IrradiancePass, normals: number[][]) {
    const module = device.createShaderModule({
        code: `${wgsl.lighting}
@group(0) @binding(0) var irradiance: texture_cube<f32>;
@group(0) @binding(1) var filtered: sampler;
@group(0) @binding(2) var<storage, read> sh: array<vec4f, 9>;
@group(0) @binding(3) var<storage, read> inputs: array<vec4f>;
@group(0) @binding(4) var<storage, read_write> outputs: array<vec4f>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= arrayLength(&inputs)) { return; }
    let n = inputs[id.x].xyz;
    outputs[2u * id.x] = vec4f(rbCubeIrradiance(irradiance, filtered, n), 0.0);
    outputs[2u * id.x + 1u] = vec4f(rbSHIrradiance(sh, n), 0.0);
}`,
    });
    const input = device.createBuffer({
        size: normals.length * 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(input, 0, new Float32Array(normals.flatMap((n) => [...n, 0])));
    const bytes = normals.length * 32;
    const output = device.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const read = device.createBuffer({ size: bytes, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
        0,
        device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
                { binding: 0, resource: ibl.irradiance.createView({ dimension: "cube" }) },
                { binding: 1, resource: device.createSampler({ magFilter: "linear", minFilter: "linear" }) },
                { binding: 2, resource: { buffer: ibl.sh } },
                { binding: 3, resource: { buffer: input } },
                { binding: 4, resource: { buffer: output } },
            ],
        }),
    );
    pass.dispatchWorkgroups(Math.ceil(normals.length / 64));
    pass.end();
    encoder.copyBufferToBuffer(output, 0, read, 0, bytes);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const values = new Float32Array(read.getMappedRange().slice(0));
    for (const buffer of [input, output, read]) buffer.destroy();
    const luminance = (at: number) =>
        0.2126 * (values[at] as number) + 0.7152 * (values[at + 1] as number) + 0.0722 * (values[at + 2] as number);
    return normals.map((_, i) => [luminance(i * 8), luminance(i * 8 + 4)] as const);
}

test("convolved irradiance stays within a percent of brute force on average where the coefficients ring around a sun", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const sky =
        "select(vec3f(0.08, 0.07, 0.06), mix(vec3f(1.0, 0.95, 0.9), vec3f(0.25, 0.45, 1.0), sqrt(max(d.z, 0.0))), d.z > 0.0)";
    // A sun about 2° across, 8000 times the sky's light, 30° up in the north-east, as in an HDRI.
    const sun = "8000.0 * exp((dot(d, normalize(vec3f(0.3, 0.75, 0.5))) - 1.0) / 0.0002)";
    const normals = Array.from({ length: 1024 }, (_, i): [number, number, number] => {
        const z = 1 - (2 * (i + 0.5)) / 1024;
        const r = Math.sqrt(1 - z * z);
        return [r * Math.cos(i * 2.399963), r * Math.sin(i * 2.399963), z];
    });
    const report: string[] = [];
    for (const [name, expression, convolvedBounds, coefficientsWorst] of [
        ["sky", `vec4f(${sky}, 1.0)`, [0.003, 0.01], 0.08],
        ["sky and sun", `vec4f(${sky} + ${sun}, 1.0)`, [0.006, 0.08], 0.25],
    ] as const) {
        const size = 64;
        const source = await mippedCube(device, size, expression);
        // Brute force: every texel of the first level, its exact solid angle, its cosine to the normal.
        const texels = await readCube(device, source);
        const area = (x: number, y: number) => Math.atan2(x * y, Math.sqrt(x * x + y * y + 1));
        const cells: [number, number, number, number][] = [];
        const edge = (v: number) => (v / size) * 2 - 1;
        for (let face = 0; face < 6; ++face) {
            for (let y = 0; y < size; ++y) {
                for (let x = 0; x < size; ++x) {
                    const solidAngle =
                        area(edge(x), edge(y)) -
                        area(edge(x), edge(y + 1)) -
                        area(edge(x + 1), edge(y)) +
                        area(edge(x + 1), edge(y + 1));
                    const [r, g, b] = texels.subarray(((face * size + y) * size + x) * 4) as unknown as [
                        number,
                        number,
                        number,
                    ];
                    cells.push([
                        ...cubeDirection(face, x, y, size),
                        (0.2126 * r + 0.7152 * g + 0.0722 * b) * solidAngle,
                    ]);
                }
            }
        }
        const expected = normals.map(([nx, ny, nz]) =>
            cells.reduce((sum, [x, y, z, w]) => sum + w * Math.max(nx * x + ny * y + nz * z, 0), 0),
        );
        const ibl = await createIrradiancePass(device, { convolve: true });
        const encoder = device.createCommandEncoder();
        ibl.encode(encoder, source);
        device.queue.submit([encoder.finish()]);
        const got = await irradianceLookups(device, ibl, normals);
        const off = (k: 0 | 1) => got.map((g, i) => Math.abs(g[k] / (expected[i] as number) - 1));
        const stats = (v: number[]) => [v.reduce((a, b) => a + b, 0) / v.length, Math.max(...v)] as const;
        const [cubeMean, cubeWorst] = stats(off(0));
        const [shMean, shWorst] = stats(off(1));
        const percent = (v: number) => `${(v * 100).toFixed(2)}%`;
        report.push(
            `${name}: cube ${percent(cubeMean)}/${percent(cubeWorst)}, coefficients ${percent(shMean)}/${percent(shWorst)}`,
        );
        expect(cubeMean, name).toBeLessThan(convolvedBounds[0]);
        expect(cubeWorst, name).toBeLessThan(convolvedBounds[1]);
        if (name === "sky") expect(shWorst, name).toBeLessThan(coefficientsWorst);
        else expect(shWorst, name).toBeGreaterThan(coefficientsWorst);
        source.destroy();
        ibl.destroy();
    }
    console.log(`irradiance off brute force, mean/worst over 1024 normals: ${report.join("; ")}`);
});

test("convolved from a cubified source or one without mip levels, a constant environment still gives pi L", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    for (const [cubified, mips] of [
        [true, true],
        [false, false],
    ] as const) {
        const source = mips ? await mippedCube(device, 128, "vec4f(2.0)") : filledCube(device, 128, "vec4f(2.0)");
        const ibl = await createIrradiancePass(device, { convolve: true, cubified });
        const encoder = device.createCommandEncoder();
        ibl.encode(encoder, source);
        device.queue.submit([encoder.finish()]);
        const worst = await worstIrradiance(device, ibl.irradiance, () => [2 * Math.PI, 2 * Math.PI, 2 * Math.PI]);
        expect(worst, `cubified ${cubified}, mips ${mips}`).toBeLessThan(0.005);
        source.destroy();
        ibl.destroy();
    }
});
