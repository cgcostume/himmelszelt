import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import { observerGeocentric } from "../src/coords.js";
import * as precise from "../src/index.js";

// 2050 January 1, 12:00 TT.
const J2050 = 2469807.5;

test("earth.meanObliquity matches the standard J2000.0 value (23°26'21.448\")", () => {
    expect(precise.earth.meanObliquity(precise.J2000)).toBeCloseTo(23 + 26 / 60 + 21.448 / 3600, 9);
});

// Meeus, "Astronomical Algorithms", example 22.a (1987-04-10.0 TD).
test("earth nutation matches Meeus' worked example 22.a", () => {
    const t = 2446895.5;
    expect(precise.earth.longitudeNutation(t) * 3600).toBeCloseTo(-3.788, 3);
    expect(precise.earth.obliquityNutation(t) * 3600).toBeCloseTo(9.443, 2);
});

test('approx nutation stays within Meeus\' stated 0.5" and 0.1" over a century', () => {
    for (let t = precise.J2000; t < J2050 + 18262; t += 17.3) {
        expect(Math.abs(approx.earth.longitudeNutation(t) - precise.earth.longitudeNutation(t)) * 3600).toBeLessThan(
            0.5,
        );
        expect(Math.abs(approx.earth.obliquityNutation(t) - precise.earth.obliquityNutation(t)) * 3600).toBeLessThan(
            0.1,
        );
    }
});

test("approx namespaces have exactly the precise ones' names", () => {
    const pairs = [
        [precise.earth, approx.earth, []],
        [precise.sun, approx.sun, []],
        [precise.moon, approx.moon, []],
        [precise.eclipse, approx.eclipse, []],
    ] as const;
    for (const [p, a, preciseOnly] of pairs) {
        expect(Object.keys(p).filter((key) => !(key in a))).toEqual(preciseOnly);
        expect(Object.keys(a).filter((key) => !(key in p))).toEqual([]);
    }
});

test("earth.orbitEccentricityApprox is the constant from the approximate model", () => {
    expect(approx.earth.orbitEccentricity(precise.J2000)).toBeCloseTo(0.01671022, 8);
});

test("earth.atmosphericRefraction reproduces the textbook sea-level values", () => {
    // Meeus 16.4 (Sæmundsson) takes the TRUE altitude and returns the lift to apparent, so the value at 0 is
    // ~29', not the ~34' quoted for an apparent altitude of 0 (16.3, Bennett proper, which is the inverse
    // relation). The two are not interchangeable; anything warping an already-apparent view ray wants 16.3.
    expect(precise.earth.atmosphericRefraction(0) * 60).toBeCloseTo(28.98, 2);
    expect(precise.earth.atmosphericRefraction(90) * 60).toBeCloseTo(0.0, 6);
    // Monotonically decreasing with altitude, over the range Sæmundsson's fit is meant for.
    for (let a = 0; a < 90; ++a) {
        expect(precise.earth.atmosphericRefraction(a + 1)).toBeLessThan(precise.earth.atmosphericRefraction(a));
    }
});

test("earth.atmosphericRefraction defaults leave Bennett's formula untouched", () => {
    // The conditions argument must be a pure multiplier, 1 at its own reference conditions.
    for (const a of [0, 1, 5, 15, 45, 90]) {
        expect(precise.earth.atmosphericRefraction(a, { heightM: 0, temperatureC: 10 })).toBeCloseTo(
            precise.earth.atmosphericRefraction(a),
            12,
        );
    }
});

// The U.S. Standard Atmosphere 1976's densities at geometric heights, in kg/m³, over its 1.225 at sea level.
test("earth.airDensityRatio is the standard atmosphere's", () => {
    expect(precise.earth.airDensityRatio(0)).toBe(1);
    for (const [heightM, density] of [
        [1000, 1.112],
        [10_000, 0.4135],
        [30_000, 0.01841],
        [50_000, 0.001027],
        [80_000, 0.00001846],
    ] as const) {
        expect(Math.abs((precise.earth.airDensityRatio(heightM) * 1.225) / density - 1)).toBeLessThan(5e-4);
    }
});

test("refraction of rays going up scales with the air's density at the observer", () => {
    for (const heightM of [1000, 10_000, 30_000]) {
        for (const a of [0, 5, 30]) {
            expect(precise.earth.atmosphericRefractionFromApparent(a, { heightM })).toBeCloseTo(
                precise.earth.airDensityRatio(heightM) * precise.earth.atmosphericRefractionFromApparent(a),
                12,
            );
        }
    }
});

test("earth.atmosphericRefraction increases in colder, denser air", () => {
    expect(precise.earth.atmosphericRefraction(0, { temperatureC: -20 })).toBeGreaterThan(
        precise.earth.atmosphericRefraction(0, { temperatureC: 30 }),
    );
});

test("earth.atmosphericRefractionFromApparent reproduces the textbook horizon value", () => {
    // Meeus 16.3, the apparent-altitude fit: ~34.5', which exceeds the Sun's own ~32' apparent diameter, so a Sun
    // that looks like it is touching the horizon has geometrically already set. Distinctly not 16.4's ~29'.
    expect(precise.earth.atmosphericRefractionFromApparent(0) * 60).toBeCloseTo(34.48, 2);
    expect(precise.earth.atmosphericRefractionFromApparent(90) * 60).toBeCloseTo(0.0, 6);
    expect(precise.earth.atmosphericRefractionFromApparent(0)).toBeGreaterThan(precise.earth.atmosphericRefraction(0));
});

test("earth's two refraction fits are inverses of each other", () => {
    // The pairing the renderer depends on: sternzeit lifts a true altitude to apparent, dunstkreis' WGSL twin
    // of the 16.3 fit takes an apparent view ray back to true. Round-tripping must land where it started.
    // The two are independent empirical fits, so they agree to a few arcseconds rather than exactly.
    for (const trueAltitude of [0, 0.5, 1, 2, 5, 10, 20, 45, 80, 90]) {
        const apparent = trueAltitude + precise.earth.atmosphericRefraction(trueAltitude);
        const back = apparent - precise.earth.atmosphericRefractionFromApparent(apparent);

        expect(Math.abs(back - trueAltitude) * 3600).toBeLessThan(5); // arcseconds
    }
});

test("earth.atmosphericRefractionFromApparent holds the horizon's value below the horizontal at sea level", () => {
    // Rays below it end on the ground; the fit would turn back down below -1.7°.
    for (const a of [-0.5, -1, -4.4, -10, -90]) {
        expect(precise.earth.atmosphericRefractionFromApparent(a)).toBe(
            precise.earth.atmosphericRefractionFromApparent(0),
        );
    }
});

test("at sea level both refraction fits take the same conditions scaling", () => {
    const conditions = { temperatureC: -5, pressureHPa: 980 };
    const factor = precise.earth.atmosphericRefraction(10, conditions) / precise.earth.atmosphericRefraction(10);
    expect(factor).toBeCloseTo((980 / 1010) * (283 / 268), 12);
    expect(
        precise.earth.atmosphericRefractionFromApparent(10, conditions) /
            precise.earth.atmosphericRefractionFromApparent(10),
    ).toBeCloseTo(factor, 12);
});

// A ray traced through the standard atmosphere, ground at 10 °C and 1010 hPa (Auer and Standish's integral of
// Bouguer's invariant, the correctness audit of 2026-11-28): the refracted dip, and the refraction on the visible
// horizon, where the ray passes the low air twice. The closed form holds them to a few arc minutes.
const TRACED: readonly [heightM: number, dip: number, onHorizon: number][] = [
    [100, 0.292, 37.3],
    [1000, 0.926, 45.1],
    [10_000, 3.009, 62.6],
    [30_000, 5.383, 67.3],
    [408_000, 19.935, 67.5],
];

test("earth.refractedHorizonDip and the refraction on the visible horizon are the traced ray's", () => {
    expect(precise.earth.refractedHorizonDip()).toBe(0);
    for (const [heightM, dip, onHorizon] of TRACED) {
        expect(Math.abs(precise.earth.refractedHorizonDip({ heightM }) - dip)).toBeLessThan(0.005);
        expect(precise.earth.refractedHorizonDip({ heightM })).toBeLessThan(precise.earth.horizonDip(heightM));
        const refraction = precise.earth.atmosphericRefractionFromApparent(-dip, { heightM }) * 60;
        expect(Math.abs(refraction - onHorizon)).toBeLessThan(2);
        const ours = precise.earth.refractedHorizonDip({ heightM });
        const onOurs = precise.earth.atmosphericRefractionFromApparent(-ours, { heightM });
        expect(precise.earth.visibleHorizonTrueAltitude({ heightM })).toBeCloseTo(-ours - onOurs, 12);
    }
});

test("with height, earth.atmosphericRefraction is the exact inverse of the apparent one", () => {
    for (const heightM of [1, 1000, 10_000, 408_000]) {
        const conditions = { heightM };
        const horizon = -precise.earth.refractedHorizonDip(conditions);
        for (const up of [0.001, 0.1, 0.5, 2, 10, 45, 90]) {
            const a = Math.min(horizon + up, 90);
            const trueAltitude = a - precise.earth.atmosphericRefractionFromApparent(a, conditions);
            expect(Math.abs(precise.earth.apparentAltitude(trueAltitude, conditions) - a) * 3600).toBeLessThan(0.01);
        }
        // Below the visible horizon, the refraction on it.
        const low = precise.earth.visibleHorizonTrueAltitude(conditions) - 1;
        expect(precise.earth.atmosphericRefraction(low, conditions)).toBeCloseTo(
            precise.earth.atmosphericRefractionFromApparent(horizon, conditions),
            9,
        );
    }
});

test("earth.horizonDip is zero at sea level and about a degree from a 1000 m mountain", () => {
    expect(precise.earth.horizonDip(0)).toBe(0);
    expect(precise.earth.horizonDip(1000)).toBeCloseTo(1.015, 2);
    expect(approx.earth.horizonDip(1000)).toBeCloseTo(precise.earth.horizonDip(1000), 3);
    // The small-angle form drifts with height: 2.6 % at 408 km.
    const drift = approx.earth.horizonDip(408_000) / precise.earth.horizonDip(408_000) - 1;
    expect(drift).toBeGreaterThan(0.025);
    expect(drift).toBeLessThan(0.027);
});

test("earth.apparentAltitude lifts by refraction alone; altitudeAboveVisibleHorizon adds the refracted dip", () => {
    expect(precise.earth.apparentAltitude(30)).toBeCloseTo(30 + precise.earth.atmosphericRefraction(30), 12);
    const conditions = { heightM: 1000 };
    const expected = precise.earth.apparentAltitude(0, conditions) + precise.earth.refractedHorizonDip(conditions);
    expect(precise.earth.altitudeAboveVisibleHorizon(0, conditions)).toBeCloseTo(expected, 12);
    expect(precise.earth.altitudeAboveVisibleHorizon(0)).toBe(precise.earth.apparentAltitude(0));
    // At sea level, below -1° the fit's value there is kept, so the result keeps falling with the true altitude.
    const floor = precise.earth.atmosphericRefraction(-1);
    expect(precise.earth.apparentAltitude(-5)).toBeCloseTo(-5 + floor, 12);
    // On the visible horizon, at any height, a body is at 0 above it; at sea level to the 4" between the two fits.
    for (const [heightM, within] of [
        [0, 4],
        [1000, 0.01],
        [408_000, 0.01],
    ] as const) {
        const t = precise.earth.visibleHorizonTrueAltitude({ heightM });
        expect(Math.abs(precise.earth.altitudeAboveVisibleHorizon(t + 1e-9, { heightM })) * 3600).toBeLessThan(within);
    }
    expect(approx.earth.altitudeAboveVisibleHorizon(0, conditions)).toBe(
        precise.earth.altitudeAboveVisibleHorizon(0, conditions),
    );
});

test("observerGeocentric places an observer on the ellipsoid and above it", () => {
    const { rhoSinPhi, rhoCosPhi } = observerGeocentric(33 + 21 / 60 + 22 / 3600, 1706);
    expect(rhoSinPhi).toBeCloseTo(0.546861, 6);
    expect(rhoCosPhi).toBeCloseTo(0.836339, 6);
});

test("moon.topocentricPosition shifts with the observer's height", () => {
    const time = precise.fromJulianDay(2461265.0);
    const low = precise.moon.topocentricPosition(time, { latitude: 43, longitude: 0 });
    const high = precise.moon.topocentricPosition(time, { latitude: 43, longitude: 0, heightM: 1000 });
    const shift = Math.abs(high.declination - low.declination) + Math.abs(high.rightAscension - low.rightAscension);
    expect(shift * 3600).toBeGreaterThan(0.05);
    expect(shift * 3600).toBeLessThan(2);
});

// Meeus, example 40.a: Mars from Palomar Observatory, 2003-08-28 3h17m UT.
// The ENU contract every package shares: x east, y north, z up, azimuth from north through east.
test("horizontalToDirection points east, north and up as ENU says", () => {
    const at = (azimuth: number, altitude: number) => precise.horizontalToDirection({ azimuth, altitude });
    expect(at(90, 0).map((c) => Math.round(c * 1e12) / 1e12)).toEqual([1, 0, 0]);
    expect(at(0, 0).map((c) => Math.round(c * 1e12) / 1e12)).toEqual([0, 1, 0]);
    expect(at(0, 90).map((c) => Math.round(c * 1e12) / 1e12)).toEqual([0, 0, 1]);
    expect(at(225, -30)[0]).toBeLessThan(0);
    expect(at(225, -30)[1]).toBeLessThan(0);
    expect(at(225, -30)[2]).toBeCloseTo(-0.5, 12);
});

// Meeus, example 13.b: Venus from the U.S. Naval Observatory, 1987-04-10 19:21 UT, with θ0 = 128.7378734°.
test("equatorialToHorizontal matches Meeus' worked example 13.b, as a compass azimuth", () => {
    const venus = { rightAscension: 347.3193375, declination: -6.719891667 };
    const observer = { latitude: 38.92138889, longitude: -77.06555556 };
    const { azimuth, altitude } = precise.equatorialToHorizontal(venus, 128.7378734, observer);
    // Meeus' A = 68.0337° from the south through west is 248.0337° from the north through east.
    expect(azimuth).toBeCloseTo(248.0337, 2);
    expect(altitude).toBeCloseTo(15.1249, 2);
});

test("equatorialToTopocentric matches Meeus' worked example 40.a", () => {
    const geocentric = { rightAscension: 339.530208, declination: -15.771083 };
    const siderealTime = 15 * (1 + 40 / 60 + 45 / 3600);
    const observer = {
        latitude: 33 + 21 / 60 + 22 / 3600,
        longitude: -(15 * (7 + 47 / 60 + 27 / 3600)),
        heightM: 1706,
    };
    const topocentric = precise.equatorialToTopocentric(geocentric, 23.592 / 3600, siderealTime, observer);
    expect(topocentric.rightAscension).toBeCloseTo(15 * (22 + 38 / 60 + 8.54 / 3600), 4);
    expect(topocentric.declination).toBeCloseTo(-(15 + 46 / 60 + 30.0 / 3600), 4);
});

test('the nutation stays within its stated 19.0" in longitude and 9.96" in obliquity from 1900 to 2100', () => {
    let [psi, eps] = [0, 0];
    for (let t = 2415020.5; t < 2488069.5; t += 0.9) {
        psi = Math.max(psi, Math.abs(precise.earth.longitudeNutation(t)) * 3600);
        eps = Math.max(eps, Math.abs(precise.earth.obliquityNutation(t)) * 3600);
    }
    expect(psi).toBeLessThan(19.0);
    expect(psi).toBeGreaterThan(18.9);
    expect(eps).toBeLessThan(9.96);
    expect(eps).toBeGreaterThan(9.9);
});

test("the small-angle dip keeps its stated bounds, and the refracted dip its share of the geometric one", () => {
    for (const [heightM, bound] of [
        [1000, 0.0001],
        [10_000, 0.0007],
        [100_000, 0.007],
        [408_000, 0.027],
    ] as const) {
        expect(approx.earth.horizonDip(heightM) / precise.earth.horizonDip(heightM) - 1).toBeLessThan(bound);
    }
    // About a tenth near the ground, 0.2 % from orbit.
    const share = (heightM: number) =>
        1 - precise.earth.refractedHorizonDip({ heightM }) / precise.earth.horizonDip(heightM);
    expect(share(100)).toBeCloseTo(0.09, 2);
    expect(share(408_000)).toBeCloseTo(0.002, 3);
    expect(precise.earth.airDensityRatio(86_000)).toBeCloseTo(5.7e-6, 7);
});

// What the directions' docstrings promise a renderer: on the visible horizon a body appears this much higher.
test("refraction on the visible horizon is 0.57° at sea level, 1.07° from 10 km and 1.15° from 408 km", () => {
    for (const [heightM, degrees] of [
        [0, 0.574],
        [10_000, 1.069],
        [408_000, 1.149],
    ] as const) {
        const horizon = precise.earth.visibleHorizonTrueAltitude({ heightM });
        expect(precise.earth.atmosphericRefraction(horizon, { heightM })).toBeCloseTo(degrees, 3);
    }
});

test("the constants are their sources' values", () => {
    expect(precise.ASTRONOMICAL_UNIT_KM).toBe(149_597_870.7);
    expect(precise.earth.MEAN_RADIUS_KM).toBe(6371);
    expect(precise.earth.EQUATORIAL_RADIUS_KM).toBe(6378.14);
    expect(precise.sun.MEAN_RADIUS_KM).toBe(695_700);
    expect(precise.moon.MEAN_RADIUS_KM).toBe(1737.4);
    // biome-ignore lint/suspicious/noApproximativeNumericConstant: the fact sheet's albedo, not log10(e)
    expect(precise.earth.GEOMETRIC_ALBEDO).toBe(0.434);
    expect(precise.moon.MEAN_SYNODIC_MONTH).toBe(29.530588861);
    expect(precise.moon.MEAN_NEW_MOON).toBe(2451550.09766);
    expect(precise.J2000).toBe(2451545);
    expect([precise.sun.CIVIL_TWILIGHT, precise.sun.NAUTICAL_TWILIGHT, precise.sun.ASTRONOMICAL_TWILIGHT]).toEqual([
        -6, -12, -18,
    ]);
    expect(precise.DEG_TO_RAD * precise.RAD_TO_DEG).toBeCloseTo(1, 15);
});
