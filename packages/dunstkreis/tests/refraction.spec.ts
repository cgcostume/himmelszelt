import { earth } from "@himmelszelt/sternzeit";
import { expect, test } from "@playwright/test";
import { DEFAULT_ATMOSPHERE_MODEL, RGB_ATMOSPHERE_MODEL } from "../src/model.js";
import {
    airRefractivity,
    airTransmittance,
    apparentDirection,
    apparentHorizon,
    lightThroughAir,
    refractionAngle,
} from "../src/refraction.js";

const model = DEFAULT_ATMOSPHERE_MODEL;
const GROUND_M = 0.001;
const standard = { temperatureC: 15 };
const bennett = (altitude: number) => earth.atmosphericRefractionFromApparent(altitude, standard);
const traced = (altitude: number, heightM = GROUND_M) => refractionAngle(model, heightM, altitude) as number;

test("air's refractivity is Edlén's at the standard atmosphere and follows its density", () => {
    expect(airRefractivity()).toBeCloseTo(2.778e-4, 7);
    expect(airRefractivity(-20)).toBeGreaterThan(airRefractivity(30));
    expect(airRefractivity(15, 500)).toBeCloseTo(airRefractivity() / 2.0265, 7);
});

test("traced through the model's air, refraction lands near Bennett's fit", () => {
    // Above a few degrees only the refractivity on the ground matters, and the two agree to a few percent.
    for (const altitude of [5, 10, 20, 45, 80])
        expect(Math.abs(traced(altitude) / bennett(altitude) - 1)).toBeLessThan(0.03);
    // At the horizon the ray crosses the lowest air, where the model's one scale height makes it denser than the real
    // one, whose temperature falls with height: some 10% more.
    expect(traced(0) / bennett(0)).toBeGreaterThan(1);
    expect(traced(0) / bennett(0)).toBeLessThan(1.12);
    expect(traced(90)).toBeCloseTo(0, 6);
});

test("without refractivity, nothing bends", () => {
    const straight = { ...model, refractivity: 0 };
    expect(refractionAngle(straight, GROUND_M, 0)).toBeCloseTo(0, 9);
    expect(apparentDirection(straight, GROUND_M, [0.6, 0.8, 0])).toEqual([0.6, 0.8, 0]);
});

test("the horizon rises above its geometric dip, and the ray there bends out and back in", () => {
    const heightM = 10_000;
    const dip = (-Math.acos(6360 / 6370) * 180) / Math.PI;
    let [low, high] = [dip - 1, dip + 1];
    for (let i = 0; i < 50; ++i) {
        const middle = (low + high) / 2;
        if (refractionAngle(model, heightM, middle) === null) low = middle;
        else high = middle;
    }
    // Terrestrial refraction, from the same air: some 7% of the dip, as surveyors' k = 0.13 gives.
    expect(high - dip).toBeGreaterThan(0.05 * -dip);
    expect(high - dip).toBeLessThan(0.1 * -dip);
    // Grazing the ground from up there, the ray crosses the lowest air twice.
    expect(traced(high + 1e-6, heightM)).toBeGreaterThan(1.5 * traced(0));
});

test("from space, a ray grazing the ground bends twice the horizon's, and one through thin air hardly at all", () => {
    const heightM = 400_000;
    const limb = (-Math.acos(6360 / 6760) * 180) / Math.PI;
    expect(traced(limb + 0.05, heightM) / traced(0)).toBeGreaterThan(1.5);
    expect(traced(limb + 2, heightM)).toBeLessThan(1e-3);
    expect(traced(10, heightM)).toBe(0);
});

test("apparentDirection is the inverse of the tracing, and steady looking down from high up", () => {
    for (const heightM of [GROUND_M, 1000, 20_000, 400_000]) {
        for (let altitude = -20; altitude < 60; altitude += 0.37) {
            const a = (altitude * Math.PI) / 180;
            const apparent = apparentDirection(model, heightM, [0.6 * Math.cos(a), 0.8 * Math.cos(a), Math.sin(a)]);
            const apparentAltitude = (Math.asin(apparent[2]) * 180) / Math.PI;
            const bend = refractionAngle(model, heightM, apparentAltitude);
            if (bend === null) continue;
            // Lifted, never by more than the grazing ray from space, and lowered back exactly. Unless the planet hides
            // it: then it keeps the lowest ray's lift, below that ray, which the ray ending on the ground skips above.
            expect(apparentAltitude).toBeGreaterThanOrEqual(altitude);
            expect(apparentAltitude - altitude).toBeLessThan(1.5);
            const error = (apparentAltitude - bend - altitude) * 3600;
            expect(error).toBeGreaterThan(-0.1);
            if (error > 0.1) expect(refractionAngle(model, heightM, apparentAltitude - 0.001)).toBeNull();
        }
    }
});

test("a setting body sinks on steadily behind the ground, by the lift of the lowest ray, never flickering", () => {
    const altitudeOf = (altitude: number, heightM: number) => {
        const a = (altitude * Math.PI) / 180;
        const shown = apparentDirection(model, heightM, [0.6 * Math.cos(a), 0.8 * Math.cos(a), Math.sin(a)]);
        return (Math.asin(shown[2]) * 180) / Math.PI;
    };
    for (const heightM of [GROUND_M, 300, 8000, 400_000]) {
        // Across where the center drops below the lowest ray, in steps of a few seconds of a sunset: no step much longer
        // than the body's own, where the bisection's end once fell on either side of that ray. Within the air never one
        // back; from orbit the rays just over the limb bend less than the grazing one, some 20 arcseconds back once.
        const horizon = apparentHorizon(model, heightM);
        const lift = traced(horizon + 1e-6, heightM);
        const from = horizon - 2 * lift - 1;
        let before = altitudeOf(from, heightM);
        for (let altitude = from + 0.005; altitude < horizon + 1; altitude += 0.005) {
            const shown = altitudeOf(altitude, heightM);
            expect(shown - before).toBeGreaterThanOrEqual(heightM > 100_000 ? -0.005 : 0);
            expect(shown - before).toBeLessThan(0.0075);
            before = shown;
        }
        // Far below, the lowest ray's lift: 30° under the horizon it shows as high above its true place as it set.
        expect(Math.abs(altitudeOf(horizon - 30, heightM) - (horizon - 30) - lift)).toBeLessThan(1e-3);
    }
});

test("two passes double the optical depth before the color, which squaring the color does not", () => {
    // Sunlight grazing the ground 10 km up, in and out again, as into Earth's shadow.
    const once = (m = model) => airTransmittance(m, 10_000, 0) as number[];
    const twice = (m = model) => airTransmittance(m, 10_000, 0, 2) as number[];
    // With the three sampled wavelengths taken as R, G and B, a channel is one wavelength, and the two agree.
    once(RGB_ATMOSPHERE_MODEL).forEach((t, c) => {
        expect(Math.abs((twice(RGB_ATMOSPHERE_MODEL)[c] ?? 0) / (t * t) - 1)).toBeLessThan(1e-9);
    });
    // Fitted from four wavelengths, a channel spans many, and the squared color comes out greener than the spectrum's.
    const [r1, g1] = once();
    const [r2, g2] = twice();
    expect(((g1 ?? 0) / (r1 ?? 1)) ** 2 / ((g2 ?? 0) / (r2 ?? 1))).toBeGreaterThan(1.03);
    expect(airTransmittance(model, 100, 30, 1)).toEqual(airTransmittance(model, 100, 30));
});

test("lightThroughAir gives the meter's sunlight on the CPU: 3° up from 10 m, and from space", () => {
    const near = (a: readonly number[], b: readonly number[], tolerance: number) =>
        a.forEach((v, i) => {
            expect(Math.abs(v / (b[i] as number) - 1)).toBeLessThan(tolerance);
        });
    const low: [number, number, number] = [Math.cos((3 * Math.PI) / 180), 0, Math.sin((3 * Math.PI) / 180)];
    // The golden values of tables.spec.ts, which the GPU meter reads from the transmittance table.
    near(lightThroughAir(model, 10, low), [21305, 7962.1, 492.28], 0.01);
    near(lightThroughAir(model, 300_000, low), [139650, 125070, 122740], 0.001);
    near(lightThroughAir(model, 10, low, model.solarIlluminance / 400), [53.263, 19.905, 1.2307], 0.01);
    expect(lightThroughAir(model, 10, [Math.cos(0.05), 0, -Math.sin(0.05)])).toEqual([0, 0, 0]);
});

test("every function of the height holds from 0 m to 408 km, the ground taken as 1 m and anything higher as 408 km", () => {
    const low: [number, number, number] = [Math.cos((3 * Math.PI) / 180), 0, Math.sin((3 * Math.PI) / 180)];
    for (const [given, held] of [
        [0, 1],
        [-5, 1],
        [1, 1],
        [408_000, 408_000],
        [1e7, 408_000],
    ] as const) {
        expect(refractionAngle(model, given, 3)).toBe(refractionAngle(model, held, 3));
        expect(airTransmittance(model, given, 3)).toEqual(airTransmittance(model, held, 3));
        expect(apparentDirection(model, given, low)).toEqual(apparentDirection(model, held, low));
        expect(lightThroughAir(model, given, low)).toEqual(lightThroughAir(model, held, low));
        expect(apparentHorizon(model, given)).toBe(apparentHorizon(model, held));
    }
    // On the ground the low Sun is dimmed and reddened; from the station's orbit 3° up there is no air in the way.
    const [r, g, b] = lightThroughAir(model, 1, low);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(400);
    const above = lightThroughAir(model, 408_000, low);
    const bare = lightThroughAir(model, 408_000, [0, 0, 1]);
    above.forEach((c, i) => {
        expect(c / (bare[i] as number)).toBeCloseTo(1, 6);
    });
    expect(refractionAngle(model, 408_000, 3)).toBe(0);
    expect(apparentHorizon(model, 408_000)).toBeCloseTo(-19.95, 1);
    // Below the limb from orbit the ground hides the light.
    expect(lightThroughAir(model, 408_000, [Math.cos(0.5), 0, -Math.sin(0.5)])).toEqual([0, 0, 0]);
});
