import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";

// Meeus, "Astronomical Algorithms", example 47.a (1992-04-12.0 TD, JDE 2448724.5).
const JDE = 2448724.5;

test("moon.meanLongitude matches Meeus' worked example 47.a", () => {
    expect(precise.moon.meanLongitude(JDE)).toBeCloseTo(134.290182, 6);
});

test("moon.meanElongation matches Meeus' worked example 47.a", () => {
    expect(precise.moon.meanElongation(JDE)).toBeCloseTo(113.842304, 6);
});

test("moon.meanAnomaly matches Meeus' worked example 47.a", () => {
    expect(precise.moon.meanAnomaly(JDE)).toBeCloseTo(5.150833, 6);
});

test("moon.meanArgumentOfLatitude matches Meeus' worked example 47.a", () => {
    expect(precise.moon.meanArgumentOfLatitude(JDE)).toBeCloseTo(219.889721, 6);
});

// Meeus' λ = 133.162655° is referred to the mean equinox, like eclipticalPosition; apparentPosition adds Δψ = 0.004610°.
test("moon.eclipticalPosition matches Meeus' worked example 47.a", () => {
    const ecl = precise.moon.eclipticalPosition(JDE);
    expect(ecl.longitude).toBeCloseTo(133.162655, 6);
    expect(ecl.latitude).toBeCloseTo(-3.229126, 6);
});

test("moon.distance matches Meeus' worked example 47.a", () => {
    expect(precise.moon.distance(JDE)).toBeCloseTo(368409.7, 1);
});

test("moon.equatorialHorizontalParallax matches Meeus' worked example 47.a", () => {
    expect(precise.moon.equatorialHorizontalParallax(JDE)).toBeCloseTo(0.99199, 5);
});

// Meeus, example 53.a (the same instant): l' = -1.206°, b' = 4.194°, l'' = -0.025°, b'' = 0.006°, P = 15.08°.
test("moon librations and positionAngleOfAxis match Meeus' worked example 53.a", () => {
    const optical = precise.moon.opticalLibrations(JDE);
    expect(optical.longitude).toBeCloseTo(-1.206, 3);
    expect(optical.latitude).toBeCloseTo(4.194, 3);
    const total = precise.moon.librations(JDE);
    expect(total.longitude - optical.longitude).toBeCloseTo(-0.025, 3);
    expect(total.latitude - optical.latitude).toBeCloseTo(0.006, 3);
    expect(precise.moon.positionAngleOfAxis(JDE)).toBeCloseTo(15.08, 2);
});

// The diurnal libration checked against the geometry itself: the Moon turned in space as from Earth's center, by l, b
// and P, then the face turned to the observer read off it.
test("moon.topocentricLibrations and topocentricPositionAngleOfAxis agree with the Moon's frame seen from the observer", () => {
    const D = Math.PI / 180;
    const unit = (a: number, d: number) => [
        Math.cos(d * D) * Math.cos(a * D),
        Math.cos(d * D) * Math.sin(a * D),
        Math.sin(d * D),
    ];
    const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * (b[i] ?? 0), 0);
    const cross = ([a0 = 0, a1 = 0, a2 = 0]: number[], [b0 = 0, b1 = 0, b2 = 0]: number[]) => [
        a1 * b2 - a2 * b1,
        a2 * b0 - a0 * b2,
        a0 * b1 - a1 * b0,
    ];
    const norm = (v: number[]) => v.map((x) => x / Math.hypot(...v));
    const sky = (d: number[]) => {
        const east = norm(cross([0, 0, 1], d));
        return { east, north: cross(d, east) };
    };
    let largest = 0;
    for (const [date, latitude, longitude] of [
        ["2012-10-21T18:27:24Z", 47.64, 6.87],
        ["2024-05-15T01:17:13Z", 32.85, -97.38],
        ["2010-10-23T04:21:13Z", 34.7, -86.75],
        ["2026-03-03T22:00:00Z", -33.9, 151.2],
        ["2026-11-12T06:00:00Z", 64.1, -21.9],
    ] as const) {
        const time = precise.fromDate(new Date(date));
        const obs = { latitude, longitude };
        const jde = precise.julianEphemerisDay(time);
        const { longitude: l, latitude: b } = precise.moon.librations(jde);
        const P = precise.moon.positionAngleOfAxis(jde);
        const geo = precise.moon.apparentPosition(jde);
        const g = unit(geo.rightAscension, geo.declination);
        const { east, north } = sky(g);
        const pole = g.map(
            (v, i) =>
                -Math.sin(b * D) * v +
                Math.cos(b * D) * (Math.cos(P * D) * (north[i] ?? 0) + Math.sin(P * D) * (east[i] ?? 0)),
        );
        const h = norm(g.map((v, i) => -v - Math.sin(b * D) * (pole[i] ?? 0)));
        const e = cross(pole, h);
        const X = h.map((v, i) => Math.cos(l * D) * v - Math.sin(l * D) * (e[i] ?? 0));
        const Y = h.map((v, i) => Math.sin(l * D) * v + Math.cos(l * D) * (e[i] ?? 0));
        const topo = precise.moon.topocentricPosition(time, obs);
        const s = unit(topo.rightAscension, topo.declination).map((v) => -v);
        const seen = sky(s.map((v) => -v));
        const expected = {
            longitude: Math.atan2(dot(s, Y), dot(s, X)) / D,
            latitude: Math.asin(dot(s, pole)) / D,
            P: Math.atan2(dot(pole, seen.east), dot(pole, seen.north)) / D,
        };
        const ours = precise.moon.topocentricLibrations(time, obs);
        const oursP = precise.moon.topocentricPositionAngleOfAxis(time, obs);
        expect(Math.abs(ours.longitude - expected.longitude)).toBeLessThan(0.005);
        expect(Math.abs(ours.latitude - expected.latitude)).toBeLessThan(0.005);
        expect(Math.abs(oursP - expected.P)).toBeLessThan(0.005);
        largest = Math.max(largest, Math.hypot(ours.longitude - l, ours.latitude - b));
    }
    // The diurnal libration itself is there, up to the parallax.
    expect(largest).toBeGreaterThan(0.5);
    expect(largest).toBeLessThan(1.0);
});

test("approx.moon.eclipticalPosition roughly agrees with the precise result", () => {
    const preciseEcl = precise.moon.eclipticalPosition(JDE);
    const approxEcl = approx.moon.eclipticalPosition(JDE);

    expect(approxEcl.longitude).toBeCloseTo(preciseEcl.longitude, 0);
    expect(approxEcl.latitude).toBeCloseTo(preciseEcl.latitude, 0);
});

test("approx.moon.apparentEclipticalPosition roughly agrees with the precise result", () => {
    const preciseEcl = precise.moon.apparentEclipticalPosition(JDE);
    const approxEcl = approx.moon.apparentEclipticalPosition(JDE);

    expect(approxEcl.longitude).toBeCloseTo(preciseEcl.longitude, 0);
    expect(approxEcl.latitude).toBeCloseTo(preciseEcl.latitude, 0);
});

// The apparent ecliptical position is the step apparentPosition builds on: tilted by the obliquity, it is that position.
test("moon.apparentPosition is the apparent ecliptical position at the true obliquity", () => {
    const equatorial = precise.eclipticalToEquatorial(
        precise.moon.apparentEclipticalPosition(JDE),
        precise.earth.trueObliquity(JDE),
    );
    expect(precise.moon.apparentPosition(JDE)).toEqual(equatorial);
});

test("approx.moon.distance roughly agrees with the precise result", () => {
    const preciseDistance = precise.moon.distance(JDE);
    const approxDistance = approx.moon.distance(JDE);

    expect(Math.abs(approxDistance - preciseDistance)).toBeLessThan(2000);
});

// Meeus, "Astronomical Algorithms", example 48.a (1992-04-12.0 TD, the same instant as 47.a).
test("moon.phaseAngle and illuminatedFraction match Meeus' worked example 48.a", () => {
    expect(precise.moon.phaseAngle(JDE)).toBeCloseTo(69.0756, 1);
    expect(precise.moon.illuminatedFraction(JDE)).toBeCloseTo(0.6786, 3);
});

test("approx.moon.phaseAngle and illuminatedFraction match Meeus' 48.4 result for example 48.a", () => {
    expect(approx.moon.phaseAngle(JDE)).toBeCloseTo(68.88, 0);
    expect(approx.moon.illuminatedFraction(JDE)).toBeCloseTo(0.6802, 2);
});

// A step no month divides, so the samples fall on every phase, through a saros and more either side of J2000.
const sweep: number[] = [];
for (let t = precise.J2000 - 7000; t < precise.J2000 + 7000; t += 3.7) sweep.push(t);

test("approx.moon stays within a quarter of a degree of the precise Moon, and 700 km of its distance", () => {
    for (const t of sweep) {
        const [p, a] = [precise.moon.eclipticalPosition(t), approx.moon.eclipticalPosition(t)];
        expect(precise.angularSeparation(p.longitude, p.latitude, a.longitude, a.latitude)).toBeLessThan(0.25);
        expect(Math.abs(precise.moon.distance(t) - approx.moon.distance(t))).toBeLessThan(700);
    }
});

// Near new and full moon the Moon's latitude keeps the precise angle a few degrees from 180 and 0, which 48.4 ignores.
test("approx.moon.phaseAngle stays in 0-180, within 5° of the precise one, and its illuminated fraction within 0.005", () => {
    for (const t of sweep) {
        const a = approx.moon.phaseAngle(t);
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThanOrEqual(180);
        expect(Math.abs(a - precise.moon.phaseAngle(t))).toBeLessThan(5);
        expect(Math.abs(approx.moon.illuminatedFraction(t) - precise.moon.illuminatedFraction(t))).toBeLessThan(0.005);
    }
});

test("moon.earthshineRatio peaks near new moon at some 7e-5 and vanishes at full moon; approx within 4e-7", () => {
    // 2026-08-12 (new moon, the solar eclipse) and 2026-08-28 (full moon).
    const newMoon = 2461265.27;
    const fullMoon = 2461280.66;
    expect(precise.moon.earthshineRatio(newMoon)).toBeGreaterThan(6.1e-5);
    expect(precise.moon.earthshineRatio(newMoon)).toBeLessThan(7.8e-5);
    expect(precise.moon.earthshineRatio(fullMoon)).toBeLessThan(1e-7);
    for (let jd = newMoon; jd < newMoon + 29.5; jd += 0.25) {
        expect(Math.abs(approx.moon.earthshineRatio(jd) - precise.moon.earthshineRatio(jd))).toBeLessThan(4e-7);
    }
});

// nachtgestirn's illuminance, read only: the same Lambert sphere, from the Moon's phase angle, whose supplement is the
// elongation to within the Sun's parallax at the Moon, under 0.15°.
test("moon.earthshineRatio is nachtgestirn's earthshine over its sunlight, by the same default albedo", async () => {
    // Imported by a computed path, so that the declaration build does not take nachtgestirn's source in.
    const path = "../../nachtgestirn/src/orientation.js";
    const { EARTH_COLOR, EARTH_GEOMETRIC_ALBEDO, earthshineIlluminance } = (await import(path)) as {
        EARTH_COLOR: readonly [number, number, number];
        EARTH_GEOMETRIC_ALBEDO: number;
        earthshineIlluminance: (
            phaseAngle: number,
            distanceKm: number,
            sunIlluminance: number[],
        ) => [number, number, number];
    };
    expect(precise.earth.GEOMETRIC_ALBEDO).toBe(EARTH_GEOMETRIC_ALBEDO);
    for (let jd = 2461265.27; jd < 2461265.27 + 29.5; jd += 0.25) {
        // Theirs comes per channel and tinted: under a sunlight of 1 the green channel over Earth's green is the share.
        const lit = earthshineIlluminance(precise.moon.phaseAngle(jd), precise.moon.distance(jd), [1, 1, 1]);
        const theirs = lit[1] / EARTH_COLOR[1];
        const ours = precise.moon.earthshineRatio(jd);
        expect(Math.abs(ours - theirs)).toBeLessThan(2e-7);
        expect(
            precise.moon.earthshineRatioOf(
                180 - precise.moon.phaseAngle(jd),
                precise.moon.distance(jd),
                EARTH_GEOMETRIC_ALBEDO,
            ),
        ).toBeCloseTo(theirs, 12);
    }
});

test("moon.sunDirection is a unit vector within a fraction of a degree of the Sun's own direction", () => {
    const time = precise.fromJulianDay(JDE);
    for (const ns of [precise, approx]) {
        const d = ns.moon.sunDirection(time, { latitude: 52.4, longitude: 13.1 });
        const s = ns.horizontalToDirection(ns.sun.horizontalPosition(time, { latitude: 52.4, longitude: 13.1 }));
        expect(Math.hypot(...d)).toBeCloseTo(1, 9);
        const angle = Math.acos(Math.min(1, d[0] * s[0] + d[1] * s[1] + d[2] * s[2])) * precise.RAD_TO_DEG;
        expect(angle).toBeLessThan(0.2);
    }
});

test("stepping by moon.MEAN_SYNODIC_MONTH from MEAN_NEW_MOON stays within a day of every new and full moon", () => {
    const { MEAN_NEW_MOON, MEAN_SYNODIC_MONTH } = precise.moon;
    // Two hundred lunations, about sixteen years, from the epoch.
    for (let k = 0; k < 200; k++) {
        for (const [offset, wanted] of [
            [0, 0],
            [0.5, 1],
        ] as const) {
            const mean = MEAN_NEW_MOON + (k + offset) * MEAN_SYNODIC_MONTH;
            let closest = Number.POSITIVE_INFINITY;
            for (let jd = mean - 1; jd <= mean + 1; jd += 1 / 48) {
                closest = Math.min(closest, Math.abs(precise.moon.illuminatedFraction(jd) - wanted));
            }
            // A true new or full moon lies inside the window, to a fraction of a percent of the disc.
            expect(closest).toBeLessThan(0.002);
        }
    }
});

// The bright limb faces the Sun: in the observer's view of the Moon, counterclockwise from up, which is to the left,
// the sky's east. Checked against the same direction built from the ENU vectors alone.
test("moon.brightLimbAngle points the bright limb at the Sun in the observer's view", () => {
    const observer = { latitude: 52.4, longitude: 13.1 };
    type V = [number, number, number];
    const dot = ([a0, a1, a2]: V, [b0, b1, b2]: V) => a0 * b0 + a1 * b1 + a2 * b2;
    const cross = ([a0, a1, a2]: V, [b0, b1, b2]: V): V => [a1 * b2 - a2 * b1, a2 * b0 - a0 * b2, a0 * b1 - a1 * b0];
    for (let jd = 2461000; jd < 2461060; jd += 1.37) {
        const time = precise.fromJulianDay(jd);
        const v = [...precise.moon.direction(time, observer)] as V;
        const zenithAcross = cross(cross(v, [0, 0, 1]), v);
        const up = zenithAcross.map((c) => c / Math.hypot(...zenithAcross)) as V;
        const right = cross(v, up);
        const s = [...precise.moon.sunDirection(time, observer)] as V;
        const expected = ((Math.atan2(-dot(s, right), dot(s, up)) * 180) / Math.PI + 360) % 360;
        const angle = precise.moon.brightLimbAngle(time, observer);
        expect(Math.abs(((angle - expected + 540) % 360) - 180)).toBeLessThan(0.5);
        expect(Math.abs(((approx.moon.brightLimbAngle(time, observer) - angle + 540) % 360) - 180)).toBeLessThan(1);
    }
});

// Meeus, example 47.a: the apparent longitude 133.167265°, the latitude -3.229126°, on 1992-04-12.0 TD.
test("moon.apparentEclipticalPosition matches Meeus' worked example 47.a", () => {
    const { longitude, latitude } = precise.moon.apparentEclipticalPosition(2448724.5);
    expect(longitude).toBeCloseTo(133.167265, 4);
    expect(latitude).toBeCloseTo(-3.229126, 4);
});

// Meeus, examples 49.a and 49.b: the new moon of 1977 February 18 at JDE 2443192.65118 and the last quarter of 2044
// January at JDE 2467636.49186. His phase series and the full Moon of ch. 47 agree to some 20".
test("moon.elongationInLongitude is 0 at Meeus' new moon 49.a and 270 at his last quarter 49.b", () => {
    const off = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
    expect(off(precise.moon.elongationInLongitude(2443192.65118), 0)).toBeLessThan(0.01);
    expect(off(precise.moon.elongationInLongitude(2467636.49186), 270)).toBeLessThan(0.01);
    expect(off(approx.moon.elongationInLongitude(2443192.65118), 0)).toBeLessThan(0.5);
    expect(off(approx.moon.elongationInLongitude(2467636.49186), 270)).toBeLessThan(0.5);
});

test("moon.elongationInLongitude tells waxing from waning, as the illuminated fraction grows or shrinks", () => {
    for (let jde = 2461000.5; jde < 2461000.5 + 60; jde += 0.7) {
        const inLongitude = precise.moon.elongationInLongitude(jde);
        if (Math.abs(inLongitude - 180) < 3 || inLongitude < 3 || inLongitude > 357) continue;
        const growing = precise.moon.illuminatedFraction(jde + 0.1) > precise.moon.illuminatedFraction(jde);
        expect(inLongitude < 180).toBe(growing);
    }
});

// Meeus 48.a gives ψ = 110.7929° from his rounded places; the approximate chain within its stated 0.11°.
test("moon.elongation is ψ of Meeus' worked example 48.a", () => {
    expect(Math.abs(precise.moon.elongation(JDE) - 110.7929)).toBeLessThan(0.0001);
    expect(Math.abs(approx.moon.elongation(JDE) - 110.7929)).toBeLessThan(0.11);
});

// cos ψ = cos β cos Δλ (Meeus 48.2): 90° at a quarter whatever the Moon's latitude β, else between Δλ and 90°, at
// most |β| from Δλ. The Sun's latitude, under 1.3", is left to the tolerance.
test("moon.elongation is 90 at first quarter, and between the longitudes' difference and 90", () => {
    for (let jd = 2451545; jd < 2451545 + 3650; jd += 29.5) {
        const time = precise.moon.nextPhase(precise.fromJulianDay(jd), "firstQuarter").time;
        const jde = precise.julianEphemerisDay(time);
        expect(Math.abs(precise.moon.elongation(jde) - 90)).toBeLessThan(0.0001);
        expect(Math.abs(approx.moon.elongation(jde) - 90)).toBeLessThan(0.11);
    }
    for (let jde = 2451545; jde < 2451545 + 400; jde += 0.37) {
        const e = precise.moon.elongation(jde);
        const inLongitude = precise.moon.elongationInLongitude(jde);
        const apart = Math.min(inLongitude, 360 - inLongitude);
        expect(Math.abs(e - 90)).toBeLessThanOrEqual(Math.abs(apart - 90) + 0.001);
        expect(Math.abs(e - apart)).toBeLessThan(5.3);
    }
});

test("moon.geocentricDirection is the apparent geocentric Moon, a parallax off the observer's", () => {
    const time = precise.fromJulianDay(2461265.0);
    const observer = { latitude: 52.5, longitude: 13.4 };
    for (const ns of [precise, approx]) {
        const jde = ns.julianEphemerisDay(time);
        const expected = ns.horizontalToDirection(
            ns.equatorialToHorizontal(ns.moon.apparentPosition(jde), ns.apparentSiderealTime(time), observer),
        );
        const direction = ns.moon.geocentricDirection(time, observer);
        for (let i = 0; i < 3; i++) expect(direction[i]).toBeCloseTo(expected[i] ?? 0, 12);
        const [a, b] = [direction, ns.moon.direction(time, observer)];
        const shift = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) * ns.RAD_TO_DEG;
        expect(shift).toBeGreaterThan(0.1);
        expect(shift).toBeLessThan(ns.moon.equatorialHorizontalParallax(jde));
    }
});

// Every 1.37 days from 1900 to 2100: what the docstrings state as ranges and bounds.
const century: number[] = [];
for (let t = 2415020.5; t < 2488069.5; t += 1.37) century.push(t);

test("approx.moon.phaseAngle keeps the bounds its docstring states, band by band", () => {
    const bands = [
        [30, 0.71],
        [15, 1.1],
        [6, 2.9],
        [0, 5.1],
    ] as const;
    const worst = bands.map(() => 0);
    for (const t of century) {
        const p = precise.moon.phaseAngle(t);
        const band = bands.findIndex(([edge]) => Math.min(p, 180 - p) >= edge);
        worst[band] = Math.max(worst[band] ?? 0, Math.abs(approx.moon.phaseAngle(t) - p));
    }
    for (const [i, [edge, bound]] of bands.entries()) expect(worst[i], `from ${edge}°`).toBeLessThan(bound);
});

test("the Moon's and the Sun's sizes, librations and axis stay in their stated ranges from 1900 to 2100", () => {
    const range = (f: (t: number) => number) => {
        let [low, high] = [Infinity, -Infinity];
        for (const t of century) [low, high] = [Math.min(low, f(t)), Math.max(high, f(t))];
        return [low, high];
    };
    const within = ([low, high]: number[], from: number, to: number) => {
        expect(low).toBeGreaterThan(from);
        expect(high).toBeLessThan(to);
    };
    within(range(precise.moon.angularDiameter), 0.489, 0.56);
    within(range(precise.sun.angularDiameter), 0.524, 0.5421);
    within(
        range((t) => precise.moon.librations(t).longitude),
        -8.2,
        8.2,
    );
    within(
        range((t) => precise.moon.librations(t).latitude),
        -6.9,
        6.9,
    );
    within(range(precise.moon.positionAngleOfAxis), -25.01, 25.01);
    // The physical libration, which the approximate entry leaves out.
    const physical = (t: number) => {
        const [total, optical] = [precise.moon.librations(t), precise.moon.opticalLibrations(t)];
        return Math.max(Math.abs(total.longitude - optical.longitude), Math.abs(total.latitude - optical.latitude));
    };
    within(range(physical), -1, 0.062);
    expect(approx.moon.librations(precise.J2000)).toEqual(approx.moon.opticalLibrations(precise.J2000));
});

test("the Moon seen from the observer is up to 1.8 % larger at sea level and 1.9 % from 408 km", () => {
    for (const [heightM, bound] of [
        [0, 1.018],
        [408_000, 1.019],
    ] as const) {
        let largest = 0;
        for (let jd = 2461000; jd < 2461400; jd += 1 / 24) {
            const time = precise.dateFromJulianDay(jd);
            const ratio =
                precise.moon.topocentricAngularDiameter(time, { latitude: 0, longitude: 0, heightM }) /
                precise.moon.angularDiameter(precise.julianEphemerisDay(time));
            largest = Math.max(largest, ratio);
        }
        // 2026 has no perigee as close as the closest, 356,400 km: the bound is the geometry's.
        const closest = 1 / (1 - (precise.earth.EQUATORIAL_RADIUS_KM + heightM / 1000) / 356_400);
        expect(largest).toBeLessThan(closest);
        expect(closest).toBeLessThan(bound + 0.0005);
        expect(largest).toBeGreaterThan(bound - 0.002);
    }
});

test("moon.sunDirection turns from the Sun's own direction by up to 0.16°", () => {
    const observer = { latitude: 45, longitude: 0 };
    let largest = 0;
    for (let jd = 2461000; jd < 2461060; jd += 0.11) {
        const time = precise.dateFromJulianDay(jd);
        const [d, s] = [precise.moon.sunDirection(time, observer), precise.sun.direction(time, observer)];
        largest = Math.max(
            largest,
            Math.acos(Math.min(1, d[0] * s[0] + d[1] * s[1] + d[2] * s[2])) * precise.RAD_TO_DEG,
        );
    }
    expect(largest).toBeLessThan(0.16);
    expect(largest).toBeGreaterThan(0.15);
});
