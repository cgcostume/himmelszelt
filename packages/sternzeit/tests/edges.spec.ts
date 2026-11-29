import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";

const year = (y: number) => precise.J2000 + (y - 2000) * 365.25;
const unit = (v: readonly number[]) => Math.hypot(...v);
const wrapped = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180;

test("at the poles the altitude is the declination, and every direction stays a finite unit vector", () => {
    const time = precise.fromJulianDay(2461305.25);
    for (const ns of [precise, approx]) {
        for (const latitude of [90, -90]) {
            const observer = { latitude, longitude: 13.4 };
            for (const body of [ns.sun, ns.moon, ...Object.values(ns.planets)]) {
                const sign = Math.sign(latitude);
                const { azimuth, altitude } = body.horizontalPosition(time, observer);
                expect(altitude).toBeCloseTo(sign * body.topocentricPosition(time, observer).declination, 9);
                expect(azimuth).toBeGreaterThanOrEqual(0);
                expect(azimuth).toBeLessThan(360);
                expect(unit(body.direction(time, observer))).toBeCloseTo(1, 12);
            }
            expect(Number.isFinite(ns.moon.parallacticAngle(time, observer))).toBe(true);
            expect(Number.isFinite(ns.moon.brightLimbAngle(time, observer))).toBe(true);
            expect(unit(ns.moon.sunDirection(time, observer))).toBeCloseTo(1, 12);
            // The celestial pole stands at the zenith.
            const m = ns.equatorialToHorizontalMatrix(123.4, observer);
            const pole = ns.stars.applyMatrix3(m, [0, 0, Math.sign(latitude)]);
            expect(pole[2]).toBeCloseTo(1, 6);
        }
    }
});

test("far dates, before -500 and after 2150, give finite positions without a jump", () => {
    for (const ns of [precise, approx]) {
        for (const y of [-2000, -501, -499, 2149, 2151, 3000]) {
            const time = precise.fromJulianDay(year(y));
            const observer = { latitude: 40, longitude: -3.7 };
            for (const body of [ns.sun, ns.moon, ...Object.values(ns.planets)]) {
                expect(unit(body.direction(time, observer))).toBeCloseTo(1, 12);
                const { rightAscension, declination } = body.apparentPosition(ns.julianEphemerisDay(time));
                expect(Number.isFinite(rightAscension + declination)).toBe(true);
            }
            expect(Number.isFinite(ns.eclipse.lunar(ns.julianEphemerisDay(time)).phase)).toBe(true);
            expect(Number.isFinite(ns.moon.illuminatedFraction(ns.julianEphemerisDay(time)))).toBe(true);
        }
    }
    // An hour on across -500 and 2150, where ΔT changes its formula, the Sun moves on by its hourly 0.04°, not more.
    for (const y of [-500, 2150]) {
        const [a, b] = [year(y) - 1 / 48, year(y) + 1 / 48];
        const step = (jd: number) => precise.sun.apparentLongitude(precise.julianEphemerisDay(jd));
        expect(Math.abs(wrapped(step(b) - step(a)) - 360 / 365.25 / 24)).toBeLessThan(0.002);
    }
});

// Espenak & Meeus' polynomials meet with jumps of up to 0.25 s (at 1600); the observations since 1962 join them and
// continue into the extrapolation without one.
test("deltaT holds together at every join of its polynomials and observations", () => {
    const jump = (y: number) => Math.abs(precise.deltaT(year(y)) - precise.deltaT(year(y) - 1e-6));
    for (const y of [-500, 500, 1600, 1700, 1800, 1860, 1900, 1920, 1941, 1961]) expect(jump(y)).toBeLessThan(0.26);
    expect(jump(1962)).toBeLessThan(0.02);
    for (const y of [2026, 2050, 2150]) expect(jump(y)).toBeLessThan(0.001);
});

// The parallactic angle is the position angle of the zenith from the Moon: the zenith is at right ascension the local
// sidereal time and declination the latitude.
test("moon.parallacticAngle is the position angle of the zenith, -180 to 180, both hemispheres", () => {
    for (const observer of [
        { latitude: 52.5, longitude: 13.4 },
        { latitude: -33.9, longitude: 18.4 },
        { latitude: 0.1, longitude: -78.5 },
        { latitude: 78.2, longitude: 15.6 },
    ]) {
        for (let jd = 2461305; jd < 2461305 + 2; jd += 0.09) {
            const time = precise.fromJulianDay(jd);
            const q = precise.moon.parallacticAngle(time, observer);
            const moon = precise.moon.topocentricPosition(time, observer);
            const zenith = {
                rightAscension: precise.apparentSiderealTime(time) + observer.longitude,
                declination: observer.latitude,
            };
            expect(q).toBeGreaterThanOrEqual(-180);
            expect(q).toBeLessThanOrEqual(180);
            expect(Math.abs(wrapped(q - precise.positionAngle(moon, zenith)))).toBeLessThan(1e-9);
        }
    }
});

test("vectorToEquatorial at the poles gives ±90 and a finite right ascension, even a hair past a unit vector", () => {
    expect(precise.vectorToEquatorial([0, 0, 1])).toEqual({ rightAscension: 0, declination: 90 });
    expect(precise.vectorToEquatorial([0, 0, -1])).toEqual({ rightAscension: 0, declination: -90 });
    const past = precise.vectorToEquatorial([1e-17, 0, 1 + 1e-12]);
    expect(past.declination).toBe(90);
    expect(Number.isFinite(past.rightAscension)).toBe(true);
    const round = precise.vectorToEquatorial(
        precise.equatorialToVector({ rightAscension: 123.4, declination: -89.999 }),
    );
    expect(round.rightAscension).toBeCloseTo(123.4, 6);
    expect(round.declination).toBeCloseTo(-89.999, 9);
});

test("angularSeparation and positionAngle take two coordinate objects as they take four numbers", () => {
    const [a, b] = [
        { rightAscension: 10, declination: 20 },
        { rightAscension: 30, declination: -5 },
    ];
    expect(precise.angularSeparation(a, b)).toBe(precise.angularSeparation(10, 20, 30, -5));
    expect(precise.positionAngle(a, b)).toBe(precise.positionAngle(10, 20, 30, -5));
    const [h1, h2] = [
        { azimuth: 100, altitude: 10 },
        { azimuth: 110, altitude: 12 },
    ];
    expect(precise.angularSeparation(h1, h2)).toBe(precise.angularSeparation(100, 10, 110, 12));
    // @ts-expect-error two kinds of coordinates do not share an origin
    precise.angularSeparation(a, h1);
    expect(approx.positionAngle({ longitude: 1, latitude: 2 }, { longitude: 3, latitude: 4 })).toBe(
        precise.positionAngle(1, 2, 3, 4),
    );
});

// Meeus, example 17.a: Arcturus and Spica 32.7930° apart.
test("angularSeparation is Meeus' 17.a, exact for equal, close and opposite points, never NaN", () => {
    expect(precise.angularSeparation(213.9154, 19.1825, 201.2983, -11.1614)).toBeCloseTo(32.793, 4);
    for (let i = 0; i < 2000; i++) {
        const [l, b] = [(i * 137.508) % 360, ((i * 61.8) % 180) - 90];
        expect(precise.angularSeparation(l, b, l, b)).toBe(0);
        // A thousandth of an arc second off along the meridian, and the point opposite.
        const near = Math.min(b + 1e-3 / 3600, 90);
        expect(Math.abs(precise.angularSeparation(l, b, l, near) - (near - b)) * 3600).toBeLessThan(1e-9);
        expect(precise.angularSeparation(l, b, l + 180, -b)).toBeCloseTo(180, 9);
    }
});

// Meeus, example 13.a: Pollux, λ 113.215630°, β 6.684170° at ε 23.4392911°: α 116.328942°, δ 28.026183°.
test("eclipticalToEquatorial matches Meeus' worked example 13.a", () => {
    const { rightAscension, declination } = precise.eclipticalToEquatorial(
        { longitude: 113.21563, latitude: 6.68417 },
        23.4392911,
    );
    expect(rightAscension).toBeCloseTo(116.328942, 5);
    expect(declination).toBeCloseTo(28.026183, 5);
});

test("normalizeDegrees maps every angle into [0, 360)", () => {
    expect(precise.normalizeDegrees(0)).toBe(0);
    expect(precise.normalizeDegrees(360)).toBe(0);
    expect(precise.normalizeDegrees(-90)).toBe(270);
    expect(precise.normalizeDegrees(725)).toBe(5);
    expect(precise.normalizeDegrees(-1e-12)).toBeLessThan(360);
    expect(precise.normalizeDegrees(Number.NaN)).toBeNaN();
});

// Each function of a moment and a place, in both entries.
const observerFunctions = (ns: typeof precise) =>
    [
        ...(["sun", "moon", "eclipse", "stars"] as const).map((name) => [name, ns[name]] as const),
        ...Object.entries(ns.planets).map(([name, planet]) => [`planets.${name}`, planet] as const),
    ].flatMap(([name, members]) =>
        Object.entries(members)
            .filter(
                ([member, f]) =>
                    typeof f === "function" &&
                    f.length === 2 &&
                    !/^(next|previous)|Of$|^(properMotion|meanPosition|apparentPosition|applyMatrix3)$|^nextPhase$/.test(
                        member,
                    ),
            )
            .map(([member, f]) => [`${name}.${member}`, f as (t: Date, o: precise.Observer) => unknown] as const),
    );
const numbers = (v: unknown): number[] =>
    typeof v === "number"
        ? [v]
        : Array.isArray(v) || ArrayBuffer.isView(v)
          ? Array.from(v as ArrayLike<unknown>).flatMap(numbers)
          : v && typeof v === "object"
            ? Object.values(v).flatMap(numbers)
            : [];

test("east and west of the date line are one place, and a place that is not a number gives NaN, not a number", () => {
    const time = new Date("2026-03-03T11:00:00Z");
    for (const ns of [precise, approx]) {
        const calls = observerFunctions(ns as typeof precise);
        expect(calls.length).toBeGreaterThan(20);
        for (const [name, f] of calls) {
            const east = numbers(f(time, { latitude: -33.9, longitude: 180, heightM: 0 }));
            const west = numbers(f(time, { latitude: -33.9, longitude: -180, heightM: 0 }));
            const wrap = (d: number) => Math.abs(((d + 540) % 360) - 180);
            for (let i = 0; i < east.length; i++) {
                const d = Math.abs((east[i] ?? 0) - (west[i] ?? 0));
                expect(Math.min(d, wrap(d)), name).toBeLessThan(1e-9);
            }
            const lost = numbers(f(time, { latitude: Number.NaN, longitude: 0 }));
            if (name !== "stars.horizontalMatrix") expect(lost.some(Number.isFinite), name).toBe(false);
            const high = numbers(f(time, { latitude: 90, longitude: 0, heightM: 408_000 }));
            expect(high.every(Number.isFinite), name).toBe(true);
        }
    }
});

// The parallax rebuilt from vectors alone: the Moon's geocentric position less the observer's, on an ellipsoid of
// flattening 1/298.257 and at the height along its normal.
test("moon.topocentricPosition and its size are the vector difference to the observer, from the ground to 408 km", () => {
    const D = Math.PI / 180;
    const a = precise.earth.EQUATORIAL_RADIUS_KM;
    const e2 = 1 - (1 - 1 / 298.257) ** 2;
    for (const [latitude, longitude] of [
        [0, 0],
        [45, -120],
        [-89.9, 30],
        [64, 179.9],
    ] as const) {
        for (const heightM of [0, 1, 408_000]) {
            for (let jd = 2461000; jd < 2461030; jd += 1.37) {
                const time = precise.dateFromJulianDay(jd);
                const jde = precise.julianEphemerisDay(time);
                const geo = precise.moon.apparentPosition(jde);
                const r = precise.moon.distance(jde);
                const moon = precise.equatorialToVector(geo).map((c) => c * r);
                const N = a / Math.sqrt(1 - e2 * Math.sin(latitude * D) ** 2);
                const h = heightM / 1000;
                const theta = (precise.apparentSiderealTime(time) + longitude) * D;
                const rxy = (N + h) * Math.cos(latitude * D);
                const place = [
                    rxy * Math.cos(theta),
                    rxy * Math.sin(theta),
                    (N * (1 - e2) + h) * Math.sin(latitude * D),
                ];
                const seen = moon.map((c, i) => c - (place[i] ?? 0));
                const range = Math.hypot(...seen);
                const expected = precise.vectorToEquatorial(
                    [seen[0] ?? 0, seen[1] ?? 0, seen[2] ?? 0].map((c) => c / range) as [number, number, number],
                );
                const observer = { latitude, longitude, heightM };
                const ours = precise.moon.topocentricPosition(time, observer);
                expect(precise.angularSeparation(ours, expected) * 3600).toBeLessThan(0.01);
                const diameter = 2 * Math.asin(precise.moon.MEAN_RADIUS_KM / range) * precise.RAD_TO_DEG;
                expect(
                    Math.abs(precise.moon.topocentricAngularDiameter(time, observer) - diameter) * 3600,
                ).toBeLessThan(0.01);
            }
        }
    }
});
