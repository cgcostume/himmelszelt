import { expect, test } from "@playwright/test";
// From the built package: the passes import their `.wgsl` files, which only the bundler inlines; `pnpm test` builds first.
import {
    type AtmosphereModel,
    createSkyPass,
    DEFAULT_ATMOSPHERE_MODEL,
    precomputeAtmosphere,
    readTexture,
    spectrumToRgb,
} from "../dist/index.js";
import { cameraAt, gpuDevice } from "./gpu.js";

// The energy the tables and the lights hold, against what does not come from them: closed forms, a published
// correlation and the same integrals done again on the CPU in double precision.

const DEG = Math.PI / 180;
const toward = (altitude: number): [number, number, number] => [Math.cos(altitude * DEG), 0, Math.sin(altitude * DEG)];
const luma = (c: readonly number[]) => 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
const STRAIGHT: AtmosphereModel = { ...DEFAULT_ATMOSPHERE_MODEL, refractivity: 0 };

/** The optical depth at the four wavelengths from altitude h along a straight ray of cosine mu to the top, in doubles. */
function opticalDepth(model: AtmosphereModel, h: number, mu: number, steps = 20_000): number[] {
    const { groundRadiusKm: rg, thicknessKm } = model.planet;
    const rt = rg + thicknessKm;
    const r = rg + h;
    const length = -r * mu + Math.sqrt(Math.max(r * r * (mu * mu - 1) + rt * rt, 0));
    const depth = [0, 0, 0, 0];
    for (let i = 0; i < steps; i++) {
        const t = ((i + 0.5) / steps) * length;
        const z = Math.sqrt(r * r + t * t + 2 * r * t * mu) - rg;
        const air = Math.exp(-z / model.rayleigh.scaleHeightKm);
        const haze = Math.exp(-z / model.mie.scaleHeightKm);
        const ozone = Math.max(0, 1 - Math.abs(z - model.ozone.centerAltitudeKm) / (model.ozone.widthKm / 2));
        for (let k = 0; k < 4; k++) {
            const extinction =
                (model.rayleigh.beta[k] as number) * air +
                (model.mie.betaExtinction[k] as number) * haze +
                (model.ozone.betaAbsorption[k] as number) * ozone;
            depth[k] = (depth[k] as number) + (extinction * length) / steps;
        }
    }
    return depth;
}

/** The same straight up, in closed form: each exponential layer's column βH(e^(-h/H) - e^(-top/H)), the ozone's tent. */
function zenithDepth(model: AtmosphereModel, h: number): number[] {
    const top = model.planet.thicknessKm;
    const column = (scale: number) => scale * (Math.exp(-h / scale) - Math.exp(-top / scale));
    const { centerAltitudeKm: c, widthKm } = model.ozone;
    const w = widthKm / 2;
    // ∫ max(0, 1 - |z - c| / w) dz from h to the top.
    const tent = (z: number) =>
        z <= c - w ? 0 : z >= c + w ? w : z <= c ? (z - c + w) ** 2 / (2 * w) : w - (c + w - z) ** 2 / (2 * w);
    const ozone = tent(top) - tent(h);
    return [0, 1, 2, 3].map(
        (k) =>
            (model.rayleigh.beta[k] as number) * column(model.rayleigh.scaleHeightKm) +
            (model.mie.betaExtinction[k] as number) * column(model.mie.scaleHeightKm) +
            (model.ozone.betaAbsorption[k] as number) * ozone,
    );
}

test("the transmittance table is the exponential atmosphere's: its zenith column in closed form, every texel by integration", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // The straight march, whose rays the closed form and the integral follow; the bent one is traceSeen's, refraction.spec.
    const luts = await precomputeAtmosphere(device, { model: STRAIGHT });
    const table = await readTexture(device, luts.transmittance);
    const { width, height } = table;
    const { groundRadiusKm: rg, thicknessKm } = STRAIGHT.planet;
    const rt = rg + thicknessKm;
    const H = Math.sqrt(rt * rt - rg * rg);
    // dkTransmittanceRMu for a texel center, in doubles, without refraction's margin.
    const at = (x: number, y: number) => {
        const rho = (H * y) / (height - 1);
        const r = Math.sqrt(rho * rho + rg * rg);
        const h = (rho * rho) / (r + rg);
        const [dMin, dMax] = [rt - r, rho + H];
        const d = dMin + (x / (width - 1)) * (dMax - dMin);
        return { h, mu: d > 0 ? Math.min((H * H - rho * rho - d * d) / (2 * r * d), 1) : 1 };
    };
    let zenithWorst = 0;
    let worst = 0;
    for (let y = 0; y < height; y += 3) {
        const { h } = at(0, y);
        const closed = zenithDepth(STRAIGHT, h).map((d) => Math.exp(-d));
        for (let k = 0; k < 4; k++)
            zenithWorst = Math.max(
                zenithWorst,
                Math.abs((table.data[y * width * 4 + k] as number) / (closed[k] as number) - 1),
            );
        for (let x = 0; x < width; x += 5) {
            const { h: hx, mu } = at(x, y);
            // The table's last column is the horizon itself, where the shader's cut, a millionth above it, hides the Sun.
            if (mu < -Math.sqrt(hx * (2 * rg + hx)) / (rg + hx) + 1e-5) continue;
            const expected = opticalDepth(STRAIGHT, hx, mu, 4000).map((d) => Math.exp(-d));
            for (let k = 0; k < 4; k++) {
                const value = table.data[(y * width + x) * 4 + k] as number;
                const e = expected[k] as number;
                // Relative where the light is worth a half float's steps, absolute beyond.
                const off = e > 1e-3 ? Math.abs(value / e - 1) : Math.abs(value - e) * 1000;
                worst = Math.max(worst, off);
            }
        }
    }
    // Straight up the march's midpoint rule over the haze's first kilometer and the half float's 2^-11 part them.
    expect(zenithWorst).toBeLessThan(2.5e-3);
    // Every other texel to within a percent, through the grazing rays of 40 airmasses and more.
    expect(worst).toBeLessThan(0.01);
    luts.destroy();
});

test("the Sun's light on the ground follows the zenith's by Kasten and Young's air mass, and the planet hides it", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const luts = await precomputeAtmosphere(device);
    const sky = await createSkyPass(device, {
        luts,
        output: "scene",
        rebuildTolerance: { degrees: 0, heightRatio: 0 },
    });
    const sunAt = async (altitude: number, heightM = 1) => {
        sky.update({ sunDirection: toward(altitude), camera: cameraAt(heightM) });
        return (await sky.readLights()).sunIlluminance;
    };
    const above = await sunAt(30, 408_000);
    expect(luma(above)).toBeCloseTo(DEFAULT_ATMOSPHERE_MODEL.solarIlluminance, -2);
    const zenith = await sunAt(90);
    // Kasten and Young 1989: the air mass relative to the zenith's, for the true altitude in degrees.
    const airmass = (a: number) => 1 / (Math.sin(a * DEG) + 0.50572 * (a + 6.07995) ** -1.6364);
    // Within a percent from 30° up; lower the three layers part, the ozone 25 km up crossing less air than the air's
    // own air mass says, so red and green come through brighter than one air mass for all of them would let them.
    for (const [altitude, tolerance] of [
        [60, 0.002],
        [30, 0.005],
        [10, 0.04],
        [5, 0.15],
    ] as const) {
        const seen = await sunAt(altitude);
        for (let c = 0; c < 3; c++) {
            const predicted =
                (above[c] as number) * ((zenith[c] as number) / (above[c] as number)) ** airmass(altitude);
            expect(Math.abs((seen[c] as number) / predicted - 1), `${altitude}°, channel ${c}`).toBeLessThan(tolerance);
        }
    }
    // Down to the bent horizon the Sun still shines; well below it, nothing.
    expect(luma(await sunAt(-0.3))).toBeGreaterThan(0);
    expect(luma(await sunAt(-2))).toBe(0);
    sky.destroy();
    luts.destroy();
});

/** Erbs, Klein and Duffie 1982: the share of the light on the ground that comes from the sky, by the clearness index. */
const erbs = (kt: number) =>
    kt <= 0.22
        ? 1 - 0.09 * kt
        : kt <= 0.8
          ? 0.9511 - 0.1604 * kt + 4.388 * kt ** 2 - 16.638 * kt ** 3 + 12.336 * kt ** 4
          : 0.165;

test("the sky's light on the ground: a clear sky's share of it, and never more than came in", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    const exact = { rebuildTolerance: { degrees: 0, heightRatio: 0 } };
    const shares = async (model: AtmosphereModel, altitudes: number[]) => {
        const luts = await precomputeAtmosphere(device, { model });
        const sky = await createSkyPass(device, { luts, output: "scene", ...exact });
        sky.update({ sunDirection: toward(30), camera: cameraAt(408_000) });
        const above = (await sky.readLights()).sunIlluminance;
        const result = [];
        for (const altitude of altitudes) {
            sky.update({ sunDirection: toward(altitude), camera: cameraAt(1) });
            const { sunIlluminance, skyIrradiance } = await sky.readLights();
            const s = Math.sin(altitude * DEG);
            const incoming = above.map((e) => e * s);
            const global = sunIlluminance.map((e, c) => e * s + (skyIrradiance[c] as number));
            result.push({ altitude, incoming, global, sky: skyIrradiance, direct: sunIlluminance.map((e) => e * s) });
        }
        sky.destroy();
        luts.destroy();
        return result;
    };
    // Erbs' correlation of measured hours puts the sky's share at 0.165 for a clearness index above 0.8: air with the
    // haze of a clear day, an aerosol optical depth of 0.1, gives that by a high Sun. The default haze is half of it.
    const hazy: AtmosphereModel = {
        ...DEFAULT_ATMOSPHERE_MODEL,
        mie: {
            ...DEFAULT_ATMOSPHERE_MODEL.mie,
            betaScattering: [0.075, 0.075, 0.075, 0.075],
            betaExtinction: [0.083, 0.083, 0.083, 0.083],
        },
    };
    const share = (r: { incoming: number[]; global: number[]; sky: Readonly<number[]> }) => ({
        kt: luma(r.global) / luma(r.incoming),
        kd: luma(r.sky) / luma(r.global),
    });
    const [high, ...low] = (await shares(hazy, [60, 30, 15])).map(share);
    if (!high) return;
    expect(high.kt).toBeGreaterThan(0.8);
    expect(Math.abs(high.kd - erbs(high.kt))).toBeLessThan(0.02);
    // Lower down the sky's share grows, and the default air, thinner, sends less of it from the sky.
    expect(low.every((l, i) => l.kd > (i === 0 ? high.kd : (low[i - 1]?.kd ?? 0)))).toBe(true);
    const clearest = (await shares(DEFAULT_ATMOSPHERE_MODEL, [60])).map(share)[0];
    expect(clearest?.kd).toBeLessThan(high.kd);
    expect(clearest?.kt).toBeGreaterThan(high.kt);
    // Air that only scatters, over a black ground: what reaches the ground, the Sun's and the sky's, is what came in
    // less what the air sends back to space, never more. The two-stream estimate of that share for a phase function as
    // strong forward as back, τ / (τ + 2 μ0) for the optical depth τ overhead, holds it to two and a half percent: the
    // haze scatters forward, so a little more than the estimate comes down, 2.1% with the Sun overhead in blue.
    const clear: AtmosphereModel = {
        ...DEFAULT_ATMOSPHERE_MODEL,
        groundAlbedo: [0, 0, 0],
        mie: { ...DEFAULT_ATMOSPHERE_MODEL.mie, betaExtinction: DEFAULT_ATMOSPHERE_MODEL.mie.betaScattering },
        ozone: { ...DEFAULT_ATMOSPHERE_MODEL.ozone, betaAbsorption: [0, 0, 0, 0] },
    };
    const [zenith, ...slant] = await shares(clear, [90, 45, 20]);
    if (!zenith) return;
    for (const { altitude, incoming, global, direct } of [zenith, ...slant]) {
        const mu = Math.sin(altitude * DEG);
        for (let c = 0; c < 3; c++) {
            const kept = (global[c] as number) / (incoming[c] as number);
            const tau = -Math.log((zenith.direct[c] as number) / (zenith.incoming[c] as number));
            expect(kept, `${altitude}°, channel ${c}`).toBeLessThanOrEqual(1);
            expect(Math.abs(kept - (1 - tau / (tau + 2 * mu))), `${altitude}°, channel ${c}`).toBeLessThan(0.025);
            expect((global[c] as number) > (direct[c] as number)).toBe(true);
        }
    }
});

test("the lights' sky irradiance and whole-sky mean are the sky-view table's, integrated again on the CPU", async () => {
    const device = await gpuDevice();
    test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
    if (!device) return;
    // Straight rays, so the table's horizon is the geometric one, which the CPU's mapping below takes.
    const luts = await precomputeAtmosphere(device, { model: STRAIGHT });
    const sky = await createSkyPass(device, { luts, output: "scene" });
    const toRgb = spectrumToRgb(STRAIGHT);
    const { groundRadiusKm: rg } = STRAIGHT.planet;
    for (const [altitude, heightM] of [
        [40, 1],
        [3, 1],
        [-4, 1],
        [20, 5000],
    ] as const) {
        sky.update({ sunDirection: toward(altitude), camera: cameraAt(heightM) });
        const lights = await sky.readLights();
        const table = await readTexture(device, sky.debug.skyView);
        const { width, height, data } = table;
        const scale = sky.environmentScale;
        const h = heightM / 1000;
        const horizonMu = -Math.sqrt(h * (2 * rg + h)) / (rg + h);
        const zenithHorizon = Math.acos(horizonMu);
        // dkSkyViewUvAt, then the sampler's bilinear filter held to the table's upper half, in doubles.
        const look = (mu: number, cosAzimuth: number, ground = false) => {
            const below = Math.acos(Math.max(-1, Math.min(1, mu))) - zenithHorizon;
            const y =
                below < 0
                    ? (1 - Math.sqrt(-below / zenithHorizon)) * 0.5
                    : Math.sqrt(below / (Math.PI - zenithHorizon)) * 0.5 + 0.5;
            const x = Math.sqrt(Math.min(Math.max(0.5 - cosAzimuth * 0.5, 0), 1));
            const u = (0.5 / width + x * (1 - 1 / width)) * width - 0.5;
            const row = (0.5 / height + y * (1 - 1 / height)) * height;
            const v = (ground ? Math.max(row, height / 2 + 0.5) : Math.min(row, height / 2 - 0.5)) - 0.5;
            const [x0, y0] = [Math.floor(u), Math.floor(v)];
            const texel = (i: number, j: number, k: number) =>
                data[
                    (Math.min(Math.max(j, 0), height - 1) * width + Math.min(Math.max(i, 0), width - 1)) * 4 + k
                ] as number;
            return [0, 1, 2, 3].map((k) => {
                const [fu, fv] = [u - x0, v - y0];
                const top = texel(x0, y0, k) * (1 - fu) + texel(x0 + 1, y0, k) * fu;
                const bottom = texel(x0, y0 + 1, k) * (1 - fu) + texel(x0 + 1, y0 + 1, k) * fu;
                return (top * (1 - fv) + bottom * fv) / scale;
            });
        };
        const rgb = (spectral: number[]) => toRgb.map((row) => row.reduce((s, m, j) => s + m * (spectral[j] ?? 0), 0));
        // ∫ L μ dω over the sky above the horizontal, the sun's meridian's two sides alike: midpoints in μ and φ.
        const [nMu, nPhi] = [600, 240];
        const sum = [0, 0, 0, 0];
        for (let i = 0; i < nMu; i++) {
            const mu = (i + 0.5) / nMu;
            for (let j = 0; j < nPhi; j++) {
                const value = look(mu, Math.cos(((j + 0.5) / nPhi) * Math.PI));
                for (let k = 0; k < 4; k++)
                    sum[k] = (sum[k] as number) + ((value[k] as number) * mu * 2 * Math.PI) / (nMu * nPhi);
            }
        }
        const irradiance = rgb(sum);
        for (let c = 0; c < 3; c++)
            expect(
                Math.abs((lights.skyIrradiance[c] as number) / (irradiance[c] as number) - 1),
                `${altitude}° from ${heightM} m, channel ${c}`,
            ).toBeLessThan(1e-3);
        // The meter's geometric means over the caps above and below the horizon, as dkMeterSample spreads them, each
        // sample held within 10 stops of its cap's brightest, and the brighter of the two.
        const N = 4096;
        const cap = (ground: boolean) => {
            const logs: number[] = [];
            for (let j = 0; j < N; j++) {
                const k = (j + 0.5) / N;
                const mu = ground ? -1 + (1 + horizonMu) * k : 1 - (1 - horizonMu) * k;
                const azimuth = ((j * 0.3819660112501051) % 1) * 2 * Math.PI - Math.PI;
                logs.push(Math.log2(Math.max(luma(rgb(look(mu, Math.cos(azimuth), ground))), 1e-10)));
            }
            const brightest = Math.max(...logs);
            return logs.reduce((s, l) => s + Math.max(l, brightest - 10), 0) / N;
        };
        const mean = Math.max(cap(false), cap(true));
        expect(Math.abs(Math.log2(lights.meteredLuminance) - mean), `${altitude}° from ${heightM} m`).toBeLessThan(
            1e-3,
        );
    }
    sky.destroy();
    luts.destroy();
});
