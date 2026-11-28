import { expect, test } from "@playwright/test";
import { createIrradiancePass } from "../dist/index.js";
import { filledCube, gpuDevice, readCube } from "./gpu.js";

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
