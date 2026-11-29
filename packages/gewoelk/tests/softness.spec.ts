import { expect, test } from "@playwright/test";
import { checkSoftness, edgeScale } from "../src/softness.js";
import { gpuDevice } from "./gpu.js";
import { readHalfs } from "./reference.js";

const DEG = Math.PI / 180;

test("the dial widens either model's edge steadily from its crispest, and nothing outside 0 to 1 is taken", () => {
    for (const model of ["layered", "voxel"] as const) {
        const scales = [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1].map((s) => edgeScale(model, s));
        for (let i = 1; i < scales.length; i++) expect(scales[i] as number).toBeGreaterThan(scales[i - 1] as number);
    }
    expect([edgeScale("layered", 0), edgeScale("voxel", 0)]).toEqual([1, 1]);
    for (const softness of [-0.01, 1.01, Number.NaN])
        expect(() => checkSoftness(softness, "low layer")).toThrow(RangeError);
    for (const softness of [0, 0.5, 1]) expect(() => checkSoftness(softness, "low layer")).not.toThrow();
});

// Fair heaps from 150 m up, looking east 4° up under a vertical fov of 50°, over an even sky at EV100 14.5: what the
// dial was fitted on. The edges are measured on the luminance against clear sky, above 8° of elevation, where the
// clouds are near.
const [WIDTH, HEIGHT, FOV, PITCH] = [2560, 1440, 50, 4];
const SKY_CDM2 = 4000;

function view(): Float32Array {
    const p = PITCH * DEG;
    const f = [Math.cos(p), 0, Math.sin(p)] as const;
    const r = [0, -1, 0] as const;
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]] as const;
    const ty = Math.tan((FOV * DEG) / 2);
    const tx = (ty * WIDTH) / HEIGHT;
    return new Float32Array([...r.map((c) => c * tx), 0, ...u.map((c) => c * ty), 0, 0, 0, 0, 1, ...f, 0]);
}

const half = (h: number) => {
    const e = (h >> 10) & 0x1f;
    const m = h & 0x3ff;
    return (e === 0 ? m * 2 ** -24 : (1 + m / 1024) * 2 ** (e - 15)) * (h & 0x8000 ? -1 : 1);
};

/** The median 10 to 90 % rise of the luminance across the strongest of the clouds' edges against clear sky, in degrees. */
function edgeWidth(halfs: Uint16Array): number {
    const exposure = 1 / (1.2 * 2 ** 14.5);
    const luminance = new Float32Array(WIDTH * HEIGHT);
    const clear = new Uint8Array(WIDTH * HEIGHT);
    for (let i = 0; i < luminance.length; i++) {
        const [r, g, b, through] = [0, 1, 2, 3].map((c) => half(halfs[i * 4 + c] as number)) as number[];
        const cloud = 0.2126 * (r as number) + 0.7152 * (g as number) + 0.0722 * (b as number);
        luminance[i] = Math.min((cloud + (through as number) * SKY_CDM2) * exposure, 1);
        clear[i] = (through as number) > 0.98 ? 1 : 0;
    }
    const index = (x: number, y: number) =>
        Math.min(Math.max(Math.round(y), 0), HEIGHT - 1) * WIDTH + Math.min(Math.max(Math.round(x), 0), WIDTH - 1);
    const at = (x: number, y: number) => luminance[index(x, y)] as number;
    const near = (x: number, y: number, sky: boolean) => {
        for (let dy = -4; dy <= 4; dy++)
            for (let dx = -4; dx <= 4; dx++) if ((clear[index(x + dx, y + dy)] === 1) === sky) return true;
        return false;
    };
    const rows = Math.round(HEIGHT * 0.42);
    const edges: { x: number; y: number; g: number; nx: number; ny: number }[] = [];
    for (let y = 8; y < rows - 8; y++)
        for (let x = 8; x < WIDTH - 8; x++) {
            const gx = (at(x + 1, y) - at(x - 1, y)) / 2;
            const gy = (at(x, y + 1) - at(x, y - 1)) / 2;
            const g = Math.hypot(gx, gy);
            if (g > 0 && near(x, y, true) && near(x, y, false)) edges.push({ x, y, g, nx: gx / g, ny: gy / g });
        }
    edges.sort((a, b) => b.g - a.g);
    const sorted = Float32Array.from(luminance.subarray(0, rows * WIDTH)).sort();
    const range =
        (sorted[Math.floor(sorted.length * 0.99)] as number) - (sorted[Math.floor(sorted.length * 0.01)] as number);
    const widths: number[] = [];
    for (const { x, y, nx, ny } of edges.slice(0, Math.max(1, Math.round(edges.length * 0.005)))) {
        const t = Array.from({ length: 193 }, (_, i) => -24 + i * 0.25);
        const p = t.map((s) => at(x + s * nx, y + s * ny));
        const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
        const [lo, hi] = [mean(p.slice(0, 8)), mean(p.slice(-8))];
        if (Math.abs(hi - lo) < 0.25 * range) continue;
        const a = p.findIndex((v) => (v - lo) / (hi - lo) >= 0.1);
        const b = p.findIndex((v) => (v - lo) / (hi - lo) >= 0.9);
        if (b > a) widths.push((t[b] as number) - (t[a] as number));
    }
    widths.sort((a, b) => a - b);
    return ((widths[Math.floor(widths.length / 2)] ?? Number.NaN) * FOV) / HEIGHT;
}

test("the same softness gives edges about as wide in both models, and a softer one wider edges", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    test.setTimeout(120_000);
    const gw = await import("../dist/index.js");
    const q = gw.cloudQuality("medium");
    const linear = { format: "rgba16float" as const, toneMap: false as const, background: false };
    const target = device.createTexture({
        size: [WIDTH, HEIGHT],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    // The wind from 250° at 12 m/s, and two moments of its drift: the widths are the mean of two skies of heaps.
    const wind: [number, number] = [12 * Math.sin(70 * DEG), 12 * Math.cos(70 * DEG)];
    const drawn = async (model: "layered" | "voxel", softness: number, timeS: number) => {
        const frame = {
            inverseViewProjection: view(),
            projectionDistance: 0,
            observerHeightM: 150,
            sunDirection: [-0.539, -0.196, 0.819] as [number, number, number],
            timeS,
        };
        const encoder = device.createCommandEncoder();
        if (model === "layered") {
            const pass = await gw.createLayeredCloudPass(device, { ...linear, quality: q.layered });
            const weather = gw.layeredSky({ low: { ...gw.CLOUD_TYPES.low.fair, softness } });
            pass.update(
                { ...frame, weather, wind, highWind: wind, evolution: 0, ...q.clearing, march: q.march },
                encoder,
            );
            pass.encode(encoder, target);
            device.queue.submit([encoder.finish()]);
            pass.destroy();
        } else {
            const pass = await gw.createCloudPass(device, { ...linear, ...q.voxel, keyframes: false });
            const shape = { ...gw.CLOUDSCAPE_TYPES.humilis.shape, softness, wind, evolution: 0, ...q.clearing };
            pass.update({ ...frame, cloudscape: { ...gw.DEFAULT_CLOUD_PARAMS.cloudscape, ...shape } }, encoder);
            pass.encode(encoder, target);
            device.queue.submit([encoder.finish()]);
            pass.destroy();
        }
        return edgeWidth(await readHalfs(device, target));
    };
    const widths: Record<string, number> = {};
    for (const softness of [0.25, 0.75])
        for (const model of ["layered", "voxel"] as const)
            widths[`${model} ${softness}`] =
                ((await drawn(model, softness, 0)) + (await drawn(model, softness, 7200))) / 2;
    target.destroy();
    for (const softness of [0.25, 0.75]) {
        const [l, v] = [widths[`layered ${softness}`] as number, widths[`voxel ${softness}`] as number];
        expect(Math.abs(l / v - 1), JSON.stringify(widths)).toBeLessThan(0.25);
    }
    for (const model of ["layered", "voxel"])
        expect(widths[`${model} 0.75`] as number, JSON.stringify(widths)).toBeGreaterThan(
            1.3 * (widths[`${model} 0.25`] as number),
        );
});

test("a softness outside 0 to 1 is refused by either pass", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const gw = await import("../dist/index.js");
    const voxel = await gw.createCloudPass(device, { format: "rgba16float", grid: { size: 64, layers: 16 } });
    const cloudscape = (softness: number) => ({ cloudscape: { ...gw.DEFAULT_CLOUD_PARAMS.cloudscape, softness } });
    for (const softness of [-0.1, 1.1, Number.NaN])
        expect(() => voxel.update(cloudscape(softness))).toThrow(/cloudscape's softness is 0 to 1/);
    expect(() => voxel.update(cloudscape(1))).not.toThrow();
    voxel.destroy();
    const layered = await gw.createLayeredCloudPass(device, { format: "rgba16float" });
    const low = (softness: number) => ({ weather: { low: { softness } } });
    const encoder = device.createCommandEncoder();
    for (const softness of [-0.1, 1.1])
        expect(() => layered.update(low(softness), encoder)).toThrow(/low layer's softness is 0 to 1/);
    expect(() => layered.update(low(0), encoder)).not.toThrow();
    layered.destroy();
});
