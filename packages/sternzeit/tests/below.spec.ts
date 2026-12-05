import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";

// Below sea level the air follows the U.S. Standard Atmosphere 1976 down to -5 km and holds there, the horizon's dip is
// 0, and the parallax takes the height as given.

/** USSA76's first layer in closed form, independently of the library: T = T0 + L H at the geopotential height H, and
 *  ρ/ρ0 = (T/T0)^(-g0 M / (R* L) - 1). */
function troposphereDensity(heightM: number): number {
    const H = (6_356_766 * heightM) / (6_356_766 + heightM);
    const [T0, L] = [288.15, -0.0065];
    return ((T0 + L * H) / T0) ** ((-9.80665 * 0.0289644) / (8.31432 * L) - 1);
}

const DEAD_SEA = { latitude: 31.5, longitude: 35.5, heightM: -430 };

for (const [name, entry] of [
    ["precise", precise],
    ["approx", approx],
] as const) {
    test(`${name}: the Dead Sea's air is 4 % denser and bends 4 % more, by the standard atmosphere`, () => {
        const density = entry.earth.airDensityRatio(-430);
        expect(density).toBeCloseTo(troposphereDensity(-430), 12);
        expect(density).toBeGreaterThan(1.04);
        expect(density).toBeLessThan(1.045);
        for (const altitude of [-2, -0.5, 0, 0.5, 5, 30, 89]) {
            const [deep, sea] = [{ heightM: -430 }, { heightM: 0 }];
            const fromApparent = entry.earth.atmosphericRefractionFromApparent(altitude, deep);
            expect(fromApparent / entry.earth.atmosphericRefractionFromApparent(altitude, sea)).toBeCloseTo(
                density,
                12,
            );
            const fromTrue = entry.earth.atmosphericRefraction(altitude, deep);
            expect(fromTrue / entry.earth.atmosphericRefraction(altitude, sea)).toBeCloseTo(density, 12);
        }
        // On the horizon: 34.5' at sea level, 1.5' more at the Dead Sea.
        const onHorizon = entry.earth.atmosphericRefractionFromApparent(0, { heightM: -430 }) * 60;
        expect(onHorizon - entry.earth.atmosphericRefractionFromApparent(0) * 60).toBeCloseTo(1.47, 1);
    });

    test(`${name}: the air holds at -5 km below that, where the standard atmosphere ends`, () => {
        const lowest = entry.earth.airDensityRatio(-5000);
        expect(lowest).toBeCloseTo(troposphereDensity(-5000), 12);
        for (const heightM of [-5000.001, -6000, -11_000, -1e6]) {
            expect(entry.earth.airDensityRatio(heightM)).toBe(lowest);
            expect(entry.earth.atmosphericRefractionFromApparent(1, { heightM })).toBe(
                entry.earth.atmosphericRefractionFromApparent(1, { heightM: -5000 }),
            );
            expect(entry.earth.atmosphericRefraction(1, { heightM })).toBe(
                entry.earth.atmosphericRefraction(1, { heightM: -5000 }),
            );
        }
    });

    test(`${name}: below sea level the dip is 0 and the visible horizon is the horizontal`, () => {
        for (const heightM of [-1, -430, -5000, -20_000]) {
            expect(entry.earth.horizonDip(heightM)).toBe(0);
            expect(entry.earth.refractedHorizonDip({ heightM })).toBe(0);
            const horizon = entry.earth.visibleHorizonTrueAltitude({ heightM });
            expect(horizon).toBe(-entry.earth.atmosphericRefractionFromApparent(0, { heightM }));
            expect(entry.earth.altitudeAboveVisibleHorizon(10, { heightM })).toBe(
                entry.earth.apparentAltitude(10, { heightM }),
            );
        }
    });

    test(`${name}: the Sun rises a few seconds earlier at the Dead Sea than at sea level, by the denser air alone`, () => {
        const after = new Date("2026-03-20T00:00:00Z");
        const deep = entry.sun.rising(after, DEAD_SEA) as Date;
        const sea = entry.sun.rising(after, { ...DEAD_SEA, heightM: 0 }) as Date;
        // 1.5' of altitude at 31.5° N near the equinox: some 7 s.
        const earlier = (sea.getTime() - deep.getTime()) / 1000;
        expect(earlier).toBeGreaterThan(5);
        expect(earlier).toBeLessThan(10);
    });

    test(`${name}: the parallax takes a height below sea level as given`, () => {
        const time = new Date("2026-09-21T18:00:00Z");
        const [deep, sea] = [DEAD_SEA, { ...DEAD_SEA, heightM: 0 }];
        const at = entry.moon.topocentricPosition(time, deep);
        const atSea = entry.moon.topocentricPosition(time, sea);
        expect(at).not.toEqual(atSea);
        // 430 m lower: farther from the Moon by 430 m times the sine of its altitude, so its disc is smaller by as much.
        const altitude = entry.moon.horizontalPosition(time, sea).altitude;
        expect(altitude).toBeGreaterThan(10);
        const ratio =
            entry.moon.topocentricAngularDiameter(time, deep) / entry.moon.topocentricAngularDiameter(time, sea);
        const distanceKm = entry.moon.distance(entry.julianEphemerisDay(time));
        const expected = (-0.43 * Math.sin((altitude * Math.PI) / 180)) / distanceKm;
        // Within 2 %: the observer's own distance and the ellipsoid's normal against the geocentric altitude.
        expect(Math.abs((ratio - 1 - expected) / expected)).toBeLessThan(0.02);
    });
}
