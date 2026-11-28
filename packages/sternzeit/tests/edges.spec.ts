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
            for (const body of [ns.sun, ns.moon]) {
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
            for (const body of [ns.sun, ns.moon]) {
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
