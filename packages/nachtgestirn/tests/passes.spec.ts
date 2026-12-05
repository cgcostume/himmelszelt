import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { DEFAULT_ATMOSPHERE_MODEL, lightThroughAir } from "@himmelszelt/dunstkreis";
import { MOON_WHITE, SUN_WHITE, whiteBalance } from "@himmelszelt/helldunkel";
import { expect, test } from "@playwright/test";
import { reisszeugSource } from "../../../reisszeug/source.js";
import { MOON_COLOR, MOON_GEOMETRIC_ALBEDO } from "../dist/index.js";
import {
    EARTH_COLOR,
    moonOrientation,
    phaseLaw,
    type RefractionTable,
    refractionTable,
    SUN_COLOR,
    SUN_ILLUMINANCE,
    sunlight,
} from "../src/orientation.js";
import { moonOutput } from "../src/wgsl/output.js";
import { compileWgsl, gpuDevice } from "./gpu.js";

/** A shader by name, this package's or one of the fragments it bundles from the packages that own them. */
function wgslSource(name: string): string {
    // Fragments composed with reisszeug's chunks, as `wgsl` composes them.
    const shared = { noise: ["hash", "noise"] }[name];
    if (shared)
        return [
            ...shared.map((chunk) => reisszeugSource(chunk, "ng")),
            readFileSync(new URL(`../src/wgsl/${name}.comp.wgsl`, import.meta.url), "utf8"),
        ].join("\n");
    if (name === "hz") return readFileSync(new URL("../../../reisszeug/hz.wgsl", import.meta.url), "utf8");
    const helldunkel = "../../helldunkel/src/wgsl";
    const owner =
        {
            air: "../../dunstkreis/src/wgsl",
            tonemap: helldunkel,
            vision: helldunkel,
            whitebalance: helldunkel,
        }[name] ?? "../src/wgsl";
    const read = (file: string) => readFileSync(new URL(`${owner}/${file}`, import.meta.url), "utf8");
    try {
        return read(`${name}.wgsl`);
    } catch {
        return read(`${name}.comp.wgsl`);
    }
}

// Each pass with exactly the fragments its header names, so none grows a dependency it does not declare.
// The Moon pass takes any law that defines `ngReflectance`: Hapke's of 2012, or of 1963.
const MOON = ["params", "surface", "reflectance", "hz", "air", "whitebalance", "tonemap", "vision", "moon"];
const PASSES: Record<string, readonly string[]> = {
    moon: MOON,
    "moon with Hapke's law of 1963": MOON.map((name) => (name === "reflectance" ? "hapke1963" : name)),
    mips: ["surface", "mips"],
    bc1: ["bc1"],
    noise: ["noise"],
    relief: ["surface", "relief"],
    shadow: [...MOON, "shadow"],
};

for (const [name, fragments] of Object.entries(PASSES)) {
    test(`the ${name} pass compiles from its declared fragments`, async () => {
        const device = await gpuDevice();
        test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
        if (!device) return;
        const errors = await compileWgsl(device, [moonOutput("rgba8unorm"), ...fragments.map(wgslSource)].join("\n"));
        expect(errors, `${name}:\n${errors.join("\n")}`).toEqual([]);
    });
}

/** The pass from its source, for its uniform packers, its shaders imported as the strings the build inlines them as. */
function moonSource(): Promise<typeof import("../src/moon.js")> {
    registerHooks({
        load(url, context, nextLoad) {
            if (!url.endsWith(".wgsl")) return nextLoad(url, context);
            const source = `export default ${JSON.stringify(readFileSync(new URL(url), "utf8"))};`;
            return { format: "module", shortCircuit: true, source };
        },
    });
    return import("../src/moon.js");
}

test("the params and tables pack to the uniforms' sizes with the flags where the shader reads them", async () => {
    const { PARAMS_SIZE, paramsData, TABLES_SIZE, tablesData } = await moonSource();
    const params = {
        camera: { inverseViewProjection: new Float32Array(16), size: [64, 64] as const },
        direction: [0, 1, 0],
        angularDiameter: 0.5,
        sunDirectionFromMoon: [1, 0, 0],
        sunIlluminance: sunlight(),
        whiteBalance: whiteBalance(MOON_WHITE),
        exposureCompensation: 1,
        earthshine: [10, 10, 10],
        orientation: moonOrientation({
            direction: [0, 1, 0],
            libration: { longitude: 0, latitude: 0 },
            positionAngleOfAxis: 0,
            parallacticAngle: 0,
        }),
        air: null,
        albedoMap: true,
        relief: true,
        shadows: true,
        roughnessMap: null,
        earthDirection: null,
        // The Moon in the middle of Earth's shadow.
        eclipse: { axis: [0, 0, 1], moonCenterKm: [0, 0, 384_400], umbraKm: 4600, penumbraKm: 8200 },
        sunAngularDiameter: 0.533,
        refraction: refractionTable([0, 1, 0], 0.5, () => 0.5),
        distanceKm: 384_400,
    } satisfies Parameters<typeof import("../src/moon.js").paramsData>[0];
    const slot = { box: [3, 4, 30, 40], origin: [3, 4], background: true, behind: false, boxOnly: false } as const;
    const data = paramsData(params, null, null, slot);
    expect(data.byteLength).toBe(PARAMS_SIZE);
    const u = new Uint32Array(data);
    const f = new Float32Array(data);
    // No maps: neither map flag; earthshine, the refraction table, the eclipse and a background; the penumbra's radius
    // where the shader reads it, the box and where the dispatch starts.
    expect(u[44]).toBe(16 | 32 | 64 | 512);
    expect(f[67]).toBe(8200);
    expect([...u.subarray(84, 90)]).toEqual([3, 4, 30, 40, 3, 4]);
    expect(f[27]).toBe(2);
    // Earth's center from the Moon due north on the horizon: south, a degree below.
    expect(f[25]).toBeCloseTo(-1, 3);
    expect(f[26]).toBeCloseTo(-6371 / 384_400, 3);
    // The Sun's light per channel, and the white balance a column to a row.
    expect([...f.subarray(20, 23)]).toEqual([...new Float32Array(sunlight())]);
    const balance = whiteBalance(MOON_WHITE);
    for (let col = 0; col < 3; col++)
        for (let row = 0; row < 3; row++) expect(f[72 + col * 4 + row]).toBeCloseTo(balance[col * 3 + row] ?? 0, 6);
    // Earth and the Sun as the shadow's radii give them: the Sun's last light ends 4,600 km from the axis and is
    // whole from 8,200 km on, to a meter.
    const [earthKm, sunRadius] = [f[68] as number, f[69] as number];
    const edge = (sign: number, km: number) =>
        Math.asin(earthKm / Math.hypot(384_400, km)) - Math.atan(km / 384_400) - sign * sunRadius;
    expect(Math.abs(edge(1, 4600)) * 384_400).toBeLessThan(0.05);
    expect(Math.abs(edge(-1, 8200)) * 384_400).toBeLessThan(0.05);
    // Away from Earth's shadow the eclipse is left out; the box alone, and "auto" earthshine from the phase.
    const moved = { ...params, eclipse: { ...params.eclipse, moonCenterKm: [30_000, 0, 384_400] } } as const;
    const away = paramsData({ ...moved, earthshine: "auto" }, null, null, {
        ...slot,
        background: false,
        boxOnly: true,
    });
    expect(new Uint32Array(away)[44]).toBe(16 | 32 | 2048);
    // A quarter Moon sees a quarter Earth: a full Earth's 8.5 lux over pi.
    expect(new Float32Array(away)[29]).toBeCloseTo((8.49 / Math.PI) * SUN_COLOR[1] * EARTH_COLOR[1], 1);
    // The refraction table: its bends first, in radians.
    const tables = tablesData(params);
    expect(tables.byteLength).toBe(TABLES_SIZE);
    expect(new Float32Array(tables)[0]).toBeCloseTo(0.5 * (Math.PI / 180), 6);
});

test("the Sun's color is dunstkreis' and helldunkel's, and the Moon's white the Sun's as the Moon reflects it", () => {
    const luminance = ([r, g, b]: readonly number[]) => 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
    expect(luminance(SUN_COLOR)).toBeCloseTo(1, 3);
    expect([...SUN_COLOR]).toEqual([...SUN_WHITE]);
    // Above the air, where dunstkreis' Sun is what its spectrum makes it.
    const above = lightThroughAir(DEFAULT_ATMOSPHERE_MODEL, 200_000, [0, 0, 1]);
    for (const [i, c] of above.entries()) expect(c / SUN_ILLUMINANCE).toBeCloseTo(SUN_COLOR[i] ?? 0, 3);
    const moon = SUN_COLOR.map((c, i) => c * (MOON_COLOR[i] ?? 1));
    for (const [i, c] of moon.entries()) expect(c / luminance(moon)).toBeCloseTo(MOON_WHITE[i] ?? 0, 3);
});

/**
 * Renders a full Moon and a new Moon into a small target, linear, without a background, and reads it back: the full
 * Moon's disc is as bright at its limb as at its center, the mean over the disc the geometric albedo's share of the
 * Sun's light over pi, and the new Moon's disc is dark but for the earthshine.
 */
test("a full Moon is flat and as bright as its albedo says, a new Moon dark but for earthshine", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { createMoonPass } = await import("../dist/index.js");
    const { createMoonPassWith } = await import("../dist-internal/internal.js");
    const hapke1963 = wgslSource("hapke1963");
    const size = 64;
    // The frame's layer in cd/m²: the Moon alone, linear, premultiplied, the camera's exposure at 1.
    const pass = await createMoonPass(device, { output: "scene", format: "rgba32float" });
    // And display output into a float target, to read what the white balance makes of it.
    const shown = await createMoonPassWith(
        device,
        { display: { toneMap: "clip", dither: false } },
        { format: "rgba32float" },
    );
    const target = device.createTexture({
        size: [size, size],
        format: "rgba32float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    const staging = device.createBuffer({
        size: size * size * 16,
        usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    // A camera looking north with a field of view just wider than the Moon, the Moon at its center, exposed at 1.
    const angularDiameter = 0.5;
    const half = Math.tan(((angularDiameter * 1.1) / 2) * (Math.PI / 180));
    const inverseViewProjection = new Float32Array([half, 0, 0, 0, 0, 0, half, 0, 0, 0, 0, 1, 0, 1, 0, 0]);
    const render = async (
        sunDirectionFromMoon: [number, number, number],
        earthshine: number,
        refraction: RefractionTable | null = null,
        through = pass,
        balance = whiteBalance([1, 1, 1]),
    ) => {
        through.update({
            refraction,
            ...(through === shown ? { whiteBalance: balance } : {}),
            direction: [0, 1, 0],
            angularDiameter,
            sunDirectionFromMoon,
            earthshine: [0, 1, 2].map((c) => earthshine * (SUN_COLOR[c] ?? 0) * (EARTH_COLOR[c] ?? 0)) as [
                number,
                number,
                number,
            ],
            // Display output a hundredth of the light, under the clip; scene output cd/m².
            camera: { inverseViewProjection, size: [size, size], ev100: through === shown ? 14 : -Math.log2(1.2) },
        });
        const encoder = device.createCommandEncoder();
        through.encode(encoder, target);
        encoder.copyTextureToBuffer({ texture: target }, { buffer: staging, bytesPerRow: size * 16 }, [size, size]);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const pixels = new Float32Array(staging.getMappedRange()).slice();
        staging.unmap();
        return pixels;
    };
    const channel = (pixels: Float32Array, x: number, y: number, c: number) => pixels[(y * size + x) * 4 + c] ?? 0;
    const alpha = (pixels: Float32Array, x: number, y: number) => channel(pixels, x, y, 3);
    const luminance = (pixels: Float32Array, x: number, y: number) =>
        0.2126 * channel(pixels, x, y, 0) + 0.7152 * channel(pixels, x, y, 1) + 0.0722 * channel(pixels, x, y, 2);
    const at = luminance;

    // The Sun from behind the viewer, the Moon full: a Lambert disc of the geometric albedo in 128,000 lux.
    const full = await render([0, -1, 0], 0);
    const expected = (MOON_GEOMETRIC_ALBEDO * 128_000) / Math.PI;
    const center = at(full, 32, 32);
    expect(center).toBeGreaterThan(expected * 0.95);
    expect(center).toBeLessThan(expected * 1.05);
    // Near the limb, 90 % of the radius out, still as bright: Lommel-Seeliger, not Lambert.
    const limb = at(full, 32 + Math.round(29 * 0.9), 32);
    expect(limb).toBeGreaterThan(center * 0.95);
    // In alpha, what the disc leaves of what lies behind it.
    expect(alpha(full, 32, 32)).toBe(0);
    expect(alpha(full, 1, 1)).toBe(1);
    // Without maps a rock of the Moon's color in the Sun's; balanced on the Sun the Moon's own color, on the Moon gray,
    // both within a percent, as Bradford's adaptation is not a division per channel.
    const lum = (v: readonly number[]) => 0.2126 * (v[0] ?? 0) + 0.7152 * (v[1] ?? 0) + 0.0722 * (v[2] ?? 0);
    const tint = MOON_COLOR.map((c) => c / lum(MOON_COLOR));
    const lit = tint.map((t, c) => t * (SUN_COLOR[c] ?? 0));
    for (const c of [0, 1, 2]) expect(channel(full, 32, 32, c) / center).toBeCloseTo((lit[c] ?? 0) / lum(lit), 3);
    // Display output, sRGB encoded, decoded again.
    const decoded = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    const balanced = async (white: readonly [number, number, number]) => {
        const pixels = await render([0, -1, 0], 0, null, shown, whiteBalance(white));
        expect(alpha(pixels, 32, 32)).toBe(1);
        expect(alpha(pixels, 1, 1)).toBe(1);
        const rgb = [0, 1, 2].map((c) => decoded(channel(pixels, 32, 32, c)));
        return rgb.map((c) => c / lum(rgb));
    };
    for (const [c, value] of (await balanced(SUN_WHITE)).entries()) expect(value).toBeCloseTo(tint[c] ?? 0, 1);
    for (const value of await balanced(MOON_WHITE)) expect(value).toBeCloseTo(1, 1);

    // The Sun behind the Moon: its disc dark but for a full Earth's 13 lux, bluer than sunlight, as bright.
    const dark = await render([0, 1, 0], 13);
    const night = luminance(dark, 32, 32);
    const blueOverRed = (pixels: Float32Array) => channel(pixels, 32, 32, 2) / channel(pixels, 32, 32, 0);
    expect(blueOverRed(dark)).toBeGreaterThan(blueOverRed(full));
    expect(night).toBeGreaterThan(0);
    expect(night).toBeLessThan(expected * 2e-4);
    // Earth's center stands a degree off the line of sight: the surge a tenth under its peak.
    expect(night / ((MOON_GEOMETRIC_ALBEDO * 13) / Math.PI)).toBeGreaterThan(0.85);
    expect(night / ((MOON_GEOMETRIC_ALBEDO * 13) / Math.PI)).toBeLessThan(1.01);

    // Squeezed by a refraction that bends rays a quarter of their altitude up: 0.8 of its height, as wide as before.
    const squeezed = await render(
        [0, -1, 0],
        0,
        refractionTable([0, 1, 0], angularDiameter, (a) => -0.25 * a),
    );
    const extent = (pixels: Float32Array, along: (i: number) => [number, number]) =>
        Array.from({ length: size }, (_, i) => 1 - alpha(pixels, ...along(i))).reduce((sum, a) => sum + a, 0);
    const wide = extent(squeezed, (i) => [i, 32]);
    expect(wide).toBeCloseTo(
        extent(full, (i) => [i, 32]),
        0,
    );
    expect(extent(squeezed, (i) => [32, i]) / wide).toBeCloseTo(0.8, 1);

    // With transmittances, each ray dimmed by its own: half at the lower limb, all at the upper, as the table says.
    const graded = await render(
        [0, -1, 0],
        0,
        refractionTable(
            [0, 1, 0],
            angularDiameter,
            () => 0,
            (a) => {
                const t = Math.min(Math.max(0.75 + a / angularDiameter, 0.5), 1);
                return [t, t, t];
            },
        ),
    );
    const rows = [5, 32, 58].map((y) => at(graded, 32, y) / at(full, 32, y));
    expect(rows[0]).toBeGreaterThan(0.9);
    expect(rows[1]).toBeCloseTo(0.75, 1);
    expect(rows[2]).toBeLessThan(0.6);

    // At the quarters the disc averages close to what the meter's phase law says, a tenth of the full Moon: 0.84 of
    // it under Hapke's law of 1963 after Jensen et al., falling a quarter of a stop faster than Allen's, a law that
    // takes the default's place as a snippet of its own.
    const mean = (pixels: Float32Array) => {
        let [sum, covered] = [0, 0];
        for (let i = 0; i < size * size; i++) {
            sum += pixels[i * 4 + 1] ?? 0;
            covered += 1 - (pixels[i * 4 + 3] ?? 1);
        }
        return sum / covered;
    };
    const pass1963 = await createMoonPassWith(
        device,
        { output: "scene", format: "rgba32float" },
        { reflectance: hapke1963 },
    );
    const full1963 = await render([0, -1, 0], 0, null, pass1963);
    const quarter = mean(await render([1, 0, 0], 0, null, pass1963)) / mean(full1963);
    pass1963.destroy();
    expect(quarter / phaseLaw(90)).toBeGreaterThan(0.8);
    expect(quarter / phaseLaw(90)).toBeLessThan(0.9);

    // Hapke's 2012 model, the default: its full Moon as bright at the center as the albedo says, and its quarter a
    // third of a stop under Allen's, as the script sums the law over the disc (0.0737 of the full Moon for 0.0912).
    const full2012 = full;
    expect(at(full2012, 32, 32) / expected).toBeCloseTo(1, 1);
    const quarter2012 = mean(await render([1, 0, 0], 0)) / mean(full2012);
    expect(quarter2012 / phaseLaw(90)).toBeGreaterThan(0.76);
    expect(quarter2012 / phaseLaw(90)).toBeLessThan(0.86);

    for (const resource of [target, staging]) resource.destroy();
    pass.destroy();
    shown.destroy();
});

test("the pass compiles with each model of night vision, in display output", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { createMoonPass } = await import("../dist/index.js");
    for (const nightVision of [true, "kirk-obrien", "jensen", { model: "jensen", strength: 0.5 }] as const) {
        device.pushErrorScope("validation");
        const pass = await createMoonPass(device, { display: { nightVision } });
        expect(await device.popErrorScope()).toBeNull();
        pass.destroy();
    }
});

test("a config part with null for never survives JSON and draws as Infinity does", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const { createMoonPass } = await import("../dist/index.js");
    const { mapsOf } = await import("./reference.js");
    const maps = await mapsOf(device, "512");
    const never = { shadowsFrom: Infinity, displacementFrom: Infinity, softShadowsFrom: Infinity };
    const part = JSON.parse(JSON.stringify({ quality: "ultra", ...never }));
    expect(part).toEqual({ quality: "ultra", shadowsFrom: null, displacementFrom: null, softShadowsFrom: null });
    const size = 256;
    const target = device.createTexture({
        size: [size, size],
        format: "rgba32float",
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
    });
    // The Moon at first quarter filling the view, "ultra"'s shadows and displacement at any size unless switched off.
    const half = Math.tan(0.3 * (Math.PI / 180));
    const inverseViewProjection = new Float32Array([half, 0, 0, 0, 0, 0, half, 0, 0, 0, 0, 1, 0, 1, 0, 0]);
    const draw = async (options: object) => {
        const pass = await createMoonPass(device, { output: "scene", format: "rgba32float", maps, ...options });
        const staging = device.createBuffer({
            size: size * size * 16,
            usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
        });
        const encoder = device.createCommandEncoder();
        const camera = { inverseViewProjection, size: [size, size] as [number, number], ev100: -Math.log2(1.2) };
        pass.update({ direction: [0, 1, 0], angularDiameter: 0.5, sunDirectionFromMoon: [1, 0, 0], camera }, encoder);
        pass.encode(encoder, target);
        encoder.copyTextureToBuffer({ texture: target }, { buffer: staging, bytesPerRow: size * 16 }, [size, size]);
        device.queue.submit([encoder.finish()]);
        await staging.mapAsync(GPUMapMode.READ);
        const pixels = new Float32Array(staging.getMappedRange()).slice();
        staging.destroy();
        pass.destroy();
        return pixels;
    };
    const given = await draw(part);
    expect(given).toEqual(await draw({ quality: "ultra", ...never }));
    expect(given).not.toEqual(await draw({ quality: "ultra" }));
    target.destroy();
});
