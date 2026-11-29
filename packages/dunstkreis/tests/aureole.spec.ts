import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
// From the built package: the passes import their `.wgsl` files, which only the bundler inlines; `pnpm test` builds first.
import {
    type AtmosphereLUTs,
    type AtmosphereModel,
    apparentDirection,
    DEFAULT_ATMOSPHERE_MODEL,
    precomputeAtmosphere,
    readTexture,
    type SkyPass,
    type SkyPassOptions,
    skyCamera,
} from "../dist/index.js";
import { gpuDevice } from "./gpu.js";
import { skyPassWith } from "./internals.js";
import { png } from "./reference.js";

// The aureole's table against its march, the reference: every case drawn by both, in display output as a figure shows
// the sky and in linear light. DUNSTKREIS_AUREOLE=<dir> writes every case's numbers and pictures there, and
// DUNSTKREIS_AUREOLE_SIZE=1280x720 draws them at another size.

test.describe.configure({ mode: "serial" });

const DEG = Math.PI / 180;
type Vec3 = [number, number, number];
const OUT = process.env.DUNSTKREIS_AUREOLE;
const [W, H] = (process.env.DUNSTKREIS_AUREOLE_SIZE ?? "640x360").split("x").map(Number) as [number, number];
/** The Sun in the west, setting, at a true altitude. */
const at = (altitude: number, azimuth = 250): Vec3 => [
    Math.cos(altitude * DEG) * Math.sin(azimuth * DEG),
    Math.cos(altitude * DEG) * Math.cos(azimuth * DEG),
    Math.sin(altitude * DEG),
];
const turned = ([x, y, z]: Vec3, degrees: number): Vec3 => {
    const a = -degrees * DEG;
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
};
/** The site's photographic ramp of the exposure by the Sun's altitude, setting, in EV. */
const RAMP: [number, number][] = [
    [-18, -2],
    [-8, -1.5],
    [-5, -0.8],
    [-2, -0.9],
    [-1, -0.7],
    [0, 0.2],
    [6, 0.3],
    [60, 0],
];
function compensation(altitude: number): number {
    const i = RAMP.findIndex(([a]) => a > altitude);
    if (i <= 0) return (i === 0 ? RAMP[0] : RAMP[RAMP.length - 1])?.[1] ?? 0;
    const [[a0, c0], [a1, c1]] = [RAMP[i - 1], RAMP[i]] as [[number, number], [number, number]];
    return c0 + ((c1 - c0) * (altitude - a0)) / (a1 - a0);
}
/** Twenty times the default aerosols, an optical depth of 0.08: a very hazy day. */
const { mie } = DEFAULT_ATMOSPHERE_MODEL;
const twenty = ([a, b, c, d]: typeof mie.betaScattering): typeof mie.betaScattering => [20 * a, 20 * b, 20 * c, 20 * d];
const HAZY: AtmosphereModel = {
    ...DEFAULT_ATMOSPHERE_MODEL,
    mie: { ...mie, betaScattering: twenty(mie.betaScattering), betaExtinction: twenty(mie.betaExtinction) },
};

interface Case {
    group: string;
    alt: number;
    fov: number;
    haze?: "clear" | "hazy";
    heightM?: number;
    disc?: boolean;
    /** Where the Sun stands in the frame: centered, at the right edge, or the camera fixed 2° up towards it. */
    kind?: "center" | "edge" | "fixed";
    /** The Moon as the light, at this altitude, the Sun 30° down. */
    moon?: boolean;
    /** At most this many display steps apart anywhere, and this share of a pixel's light; 1 and 1 % by default. */
    steps?: number;
    share?: number;
}
const CASES: Case[] = [];
const add = (c: Case) => CASES.push(c);
for (const fov of [120, 90, 45, 10, 2]) for (const alt of [90, 60, 20, 5, 0, -2, -6]) add({ group: "A", alt, fov });
for (const alt of [60, 20, 5, 0, -2]) add({ group: "B", alt, fov: 60, kind: "edge" });
for (const fov of [90, 45, 10, 2])
    for (const alt of [60, 20, 5, 0, -2, -6]) add({ group: "C", alt, fov, haze: "hazy" });
for (const heightM of [0, 1, 10_000, 100_000, 408_000])
    for (const alt of [20, 5, 0, -2]) add({ group: "D", alt, fov: 45, heightM });
for (const heightM of [10_000, 100_000]) add({ group: "D", alt: 0, fov: 45, heightM, haze: "hazy" });
for (const fov of [45, 10]) for (const alt of [60, 20, 5, 0, -2]) add({ group: "E", alt, fov, disc: false });
for (let k = 0; k <= 12; k++) add({ group: "F", alt: 4 - 0.5 * k, fov: 45, kind: "fixed" });
for (const haze of ["clear", "hazy"] as const)
    for (const fov of [45, 10]) for (const alt of [40, 5, 0]) add({ group: "M", alt, fov, haze, moon: true });

const name = (c: Case) =>
    [
        c.group,
        c.haze ?? "clear",
        `h${(c.heightM ?? 1) / 1000}km`,
        c.disc === false ? "nodisc" : "disc",
        c.kind ?? "center",
        `fov${c.fov}`,
        `alt${c.alt}`,
        c.moon ? "moon" : "",
    ]
        .filter(Boolean)
        .join("-");

const luminance = (d: Float32Array, i: number) =>
    0.2126 * (d[i * 4] ?? 0) + 0.7152 * (d[i * 4 + 1] ?? 0) + 0.0722 * (d[i * 4 + 2] ?? 0);

interface Result {
    case: string;
    maxSteps: number;
    /** Pixels 2 or more steps apart. */
    pixels2: number;
    /** The largest difference as a share of the pixel's light, and where the aureole is at least 1 % of its peak, as a
     *  share of the aureole's. */
    maxShare: number;
    maxShareOfAureole: number;
    /** The aureole's light in the frame by the table over the march's, by solid angle, and the march's share of the
     *  frame's light. The aureole's light is the pass' less one with `aureole: false`, whose broad lobe takes the
     *  narrow one's share back: a fair measure only where the aureole is a good part of the frame. */
    kept: number;
    aureoleShare: number;
    /** Rows of the worst pixel and the horizon's through the frame's middle column. */
    worstRow: number;
}

test("the aureole's table draws what its march does, within a display step and 1 % of a pixel's light", async () => {
    test.setTimeout(30 * 60_000);
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const createSkyPassWith = await skyPassWith();
    const models = { clear: DEFAULT_ATMOSPHERE_MODEL, hazy: HAZY };
    const luts: Record<string, AtmosphereLUTs> = {};
    const passes = new Map<string, SkyPass>();
    const passFor = async (haze: "clear" | "hazy", kind: string, march: boolean, moonlight: boolean) => {
        const key = [haze, kind, march, moonlight].join();
        const held = passes.get(key);
        if (held) return held;
        luts[haze] ??= await precomputeAtmosphere(device, { model: models[haze] });
        const base = { luts: luts[haze], moonlight, rebuildTolerance: { degrees: 0, heightRatio: 0 } } as const;
        const options: SkyPassOptions =
            kind === "linear" || kind === "off"
                ? {
                      ...base,
                      output: "scene",
                      format: "rgba32float",
                      sunDisc: false,
                      ...(kind === "off" && { aureole: false }),
                  }
                : {
                      ...base,
                      format: "rgba16float",
                      autoExposure: true,
                      display: { dither: false },
                      sunDisc: kind === "disc",
                  };
        const pass = await createSkyPassWith(device, options, { aureoleMarch: march });
        passes.set(key, pass);
        return pass;
    };
    const target = (format: GPUTextureFormat) =>
        device.createTexture({
            size: [W, H],
            format,
            usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
        });
    const display = target("rgba16float");
    const linear = target("rgba32float");
    const results: Result[] = [];
    if (OUT) mkdirSync(OUT, { recursive: true });

    for (const c of CASES) {
        const haze = c.haze ?? "clear";
        const heightM = c.heightM ?? 1;
        const sun = c.moon ? at(-30, 70) : at(c.alt);
        const light = c.moon ? at(c.alt) : sun;
        const apparent = apparentDirection(models[haze], heightM, light);
        const fixed: Vec3 = at(2);
        const half = Math.atan(Math.tan((c.fov * DEG) / 2) * (W / H)) / DEG;
        const forward = c.kind === "fixed" ? fixed : c.kind === "edge" ? turned(apparent, -half * 0.95) : apparent;
        const up: Vec3 = Math.abs(forward[2]) > 0.999 ? at(0) : [0, 0, 1];
        const { inverseViewProjection } = skyCamera({ forward, up, fovY: c.fov, aspect: W / H });
        const camera = { inverseViewProjection, size: [W, H] as const, originKm: [0, 0, heightM / 1000] as Vec3 };
        const params = {
            sunDirection: sun,
            exposureCompensation: c.moon ? 0 : compensation(c.alt),
            autoExposureRange: [-8, 20] as const,
            ...(c.moon && { moonDirection: light, moonIlluminance: 0.3, moonAngularDiameter: 0.52 }),
        };
        const draw = async (kind: string, march: boolean) => {
            const pass = await passFor(haze, kind, march, Boolean(c.moon));
            const linearKind = kind === "linear" || kind === "off";
            pass.update({ ...params, camera: { ...camera, ev100: linearKind ? -Math.log2(1.2) : 14 } });
            const into = linearKind ? linear : display;
            const encoder = device.createCommandEncoder();
            pass.encode(encoder, into);
            device.queue.submit([encoder.finish()]);
            return (await readTexture(device, into)).data;
        };
        const discKind = c.disc === false ? "bare" : "disc";
        const [dm, dt, lm, lt, lo] = [
            await draw(discKind, true),
            await draw(discKind, false),
            await draw("linear", true),
            await draw("linear", false),
            await draw("off", false),
        ] as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array];
        const code = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
        let [maxSteps, pixels2, maxShare, maxShareOfAureole, worstRow] = [0, 0, 0, 0, -1];
        let [peak, march, table, all] = [0, 0, 0, 0];
        for (let i = 0; i < W * H; i++) peak = Math.max(peak, luminance(lm, i) - luminance(lo, i));
        const steps = new Uint8Array(W * H * 3);
        const shares = new Uint8Array(W * H * 3);
        const [tx, ty] = [Math.tan((c.fov * DEG) / 2) * (W / H), Math.tan((c.fov * DEG) / 2)];
        for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
                const i = y * W + x;
                let step = 0;
                for (let k = 0; k < 3; k++)
                    step = Math.max(step, Math.abs(code(dm[i * 4 + k] ?? 0) - code(dt[i * 4 + k] ?? 0)));
                if (step > maxSteps) [maxSteps, worstRow] = [step, y];
                if (step >= 2) pixels2++;
                const [ym, yt, yo] = [luminance(lm, i), luminance(lt, i), luminance(lo, i)];
                const share = ym > 0 ? Math.abs(ym - yt) / ym : 0;
                maxShare = Math.max(maxShare, share);
                if (ym - yo > 0.01 * peak && peak > 0)
                    maxShareOfAureole = Math.max(maxShareOfAureole, Math.abs(ym - yt) / (ym - yo));
                // A pixel's solid angle in a rectilinear view.
                const [a, b] = [(((x + 0.5) / W) * 2 - 1) * tx, (1 - ((y + 0.5) / H) * 2) * ty];
                const omega = 1 / (1 + a * a + b * b) ** 1.5;
                march += (ym - yo) * omega;
                all += ym * omega;
                table += (yt - yo) * omega;
                steps.fill(Math.min(255, step * 32), i * 3, i * 3 + 3);
                shares.fill(Math.min(255, Math.round(share * 25500)), i * 3, i * 3 + 3);
            }
        const result = {
            case: name(c),
            maxSteps,
            pixels2,
            maxShare,
            maxShareOfAureole,
            kept: march > 0 ? table / march : 1,
            aureoleShare: all > 0 ? march / all : 0,
            worstRow,
        };
        results.push(result);
        if (OUT) {
            const rgb = (d: Float32Array) => {
                const out = new Uint8Array(W * H * 3);
                for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = code(d[i * 4 + k] ?? 0);
                return out;
            };
            const base = `${OUT}/${name(c)}`;
            writeFileSync(`${base}-march.png`, png(rgb(dm), [W, H]));
            writeFileSync(`${base}-table.png`, png(rgb(dt), [W, H]));
            writeFileSync(`${base}-steps-x32.png`, png(steps, [W, H]));
            writeFileSync(`${base}-share-1pc-white.png`, png(shares, [W, H]));
        }
        expect.soft(maxSteps, `${name(c)}: display steps apart`).toBeLessThanOrEqual(c.steps ?? 1);
        expect.soft(maxShare, `${name(c)}: share of a pixel's light apart`).toBeLessThanOrEqual(c.share ?? 0.01);
        if (result.aureoleShare > 0.02)
            expect.soft(Math.abs(result.kept - 1), `${name(c)}: the aureole's light kept`).toBeLessThan(0.01);
    }
    if (OUT) writeFileSync(`${OUT}/results.json`, `${JSON.stringify(results, null, 1)}\n`);
    for (const pass of passes.values()) pass.destroy();
    for (const l of Object.values(luts)) l.destroy();
    display.destroy();
    linear.destroy();
});

/** A pass of each kind over the same tables, the table's and the march's, made by `make`. */
async function pair(device: GPUDevice, options: SkyPassOptions) {
    const createSkyPassWith = await skyPassWith();
    return Promise.all([
        createSkyPassWith(device, options),
        createSkyPassWith(device, options, { aureoleMarch: true }),
    ]);
}

test("a cube map's aureole from the table is its march's, within 1 % of a texel's light", async () => {
    test.setTimeout(10 * 60_000);
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const size = 128;
    const cube = device.createTexture({
        size: [size, size, 6],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const worst: Record<string, number> = {};
    for (const [haze, model] of [
        ["clear", DEFAULT_ATMOSPHERE_MODEL],
        ["hazy", HAZY],
    ] as const) {
        const luts = await precomputeAtmosphere(device, { model });
        const passes = await pair(device, { luts, output: "scene", rebuildTolerance: { degrees: 0, heightRatio: 0 } });
        const cubes = await Promise.all(passes.map((p) => p.createCubePass({ samples: 4 })));
        for (const alt of [60, 5, 0, -2]) {
            const faces: Float32Array[][] = [];
            for (const [i, pass] of passes.entries()) {
                pass.update({ sunDirection: at(alt) });
                const encoder = device.createCommandEncoder();
                cubes[i]?.encode(encoder, cube);
                device.queue.submit([encoder.finish()]);
                const read: Float32Array[] = [];
                for (let face = 0; face < 6; face++) read.push((await readTexture(device, cube, face)).data);
                faces.push(read);
            }
            let max = 0;
            for (let face = 0; face < 6; face++) {
                const [t, m] = [faces[0]?.[face], faces[1]?.[face]] as [Float32Array, Float32Array];
                for (let i = 0; i < size * size; i++) {
                    const [lm, lt] = [luminance(m, i), luminance(t, i)];
                    if (lm > 0) max = Math.max(max, Math.abs(lt - lm) / lm);
                }
            }
            worst[`${haze} ${alt}°`] = max;
            expect.soft(max, `${haze}, the Sun at ${alt}°: share of a texel's light apart`).toBeLessThan(0.01);
        }
        for (const c of cubes) c.destroy();
        for (const p of passes) p.destroy();
        luts.destroy();
    }
    if (OUT) writeFileSync(`${OUT}/cube.json`, `${JSON.stringify(worst, null, 1)}\n`);
    cube.destroy();
});

test("in a solar eclipse the aureole is marched, and the switch to it at the first contact does not show", async () => {
    test.setTimeout(10 * 60_000);
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device, { model: HAZY });
    const options: SkyPassOptions = {
        luts,
        format: "rgba16float",
        display: { dither: false },
        rebuildTolerance: { degrees: 0, heightRatio: 0 },
    };
    const [table, march] = await pair(device, options);
    const target = device.createTexture({
        size: [W, H],
        format: "rgba16float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const sun = at(20);
    const apparent = apparentDirection(HAZY, 1, sun);
    const { inverseViewProjection } = skyCamera({ forward: apparent, fovY: 10, aspect: W / H });
    const camera = { inverseViewProjection, size: [W, H] as const, ev100: 15 };
    const [sunDiameter, moonDiameter] = [0.533, 0.55];
    const contact = (sunDiameter + moonDiameter) / 2;
    const code = (x: number) => Math.max(0, Math.min(255, Math.round(x * 255)));
    const steps: Record<string, number> = {};
    // The Moon coming in from the west along the Sun's almucantar, from 1° out to 0.2° past the first contact.
    for (const apart of [1, contact + 0.2, contact + 0.101, contact + 0.099, contact + 0.05, contact, contact - 0.2]) {
        const moon = at(20, 250 + apart / Math.cos(20 * DEG));
        const params = {
            sunDirection: sun,
            sunAngularDiameter: sunDiameter,
            moonDirection: moon,
            moonAngularDiameter: moonDiameter,
        };
        const drawn: Uint8Array[] = [];
        for (const pass of [table, march] as SkyPass[]) {
            pass.update({ ...params, camera });
            const encoder = device.createCommandEncoder();
            pass.encode(encoder, target);
            device.queue.submit([encoder.finish()]);
            const { data } = await readTexture(device, target);
            const rgb = new Uint8Array(W * H * 3);
            for (let i = 0; i < W * H; i++) for (let k = 0; k < 3; k++) rgb[i * 3 + k] = code(data[i * 4 + k] ?? 0);
            drawn.push(rgb);
        }
        const [t, m] = drawn as [Uint8Array, Uint8Array];
        let max = 0;
        for (let i = 0; i < t.length; i++) max = Math.max(max, Math.abs((t[i] as number) - (m[i] as number)));
        const label = `${(apart - contact).toFixed(3)}° from contact`;
        steps[label] = max;
        if (OUT) writeFileSync(`${OUT}/eclipse-${(apart - contact).toFixed(3)}.png`, png(t, [W, H]));
        if (apart - contact < 0.1) expect(max, `${label}: marched`).toBe(0);
        else expect.soft(max, `${label}: the table within a display step of the march`).toBeLessThanOrEqual(1);
    }
    if (OUT) writeFileSync(`${OUT}/eclipse.json`, `${JSON.stringify(steps, null, 1)}\n`);
    table?.destroy();
    march?.destroy();
    luts.destroy();
    target.destroy();
});
