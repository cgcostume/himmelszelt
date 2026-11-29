// The accuracy the README and the docstrings state, against JPL's Horizons (DE441), as tests/data/jpl-horizons.json
// names it: geocentric from 1900 to 2100, far dates from -1000 to 3000, and the sky of four generic places through
// 2026, at sea level, at 408 km, on the date line and near the south pole.
import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";
import horizons from "./data/jpl-horizons.json" with { type: "json" };

const numbers = (row: string) => row.split(" ").map(Number) as number[];
const arcsec = (a: precise.EquatorialCoords, b: precise.EquatorialCoords) => precise.angularSeparation(a, b) * 3600;
const year = (jde: number) => 2000 + (jde - precise.J2000) / 365.25;

/** The largest of `f` over the rows, with the row it was found at for the message. */
function largest(rows: readonly string[], f: (row: number[]) => number): [number, string] {
    let [worst, at] = [0, ""];
    for (const row of rows) {
        const value = f(numbers(row));
        if (!(value <= worst)) [worst, at] = [value, row];
    }
    return [worst, at];
}

const ENTRIES = [
    ["precise", precise],
    ["approx", approx],
] as const;

// What each entry states, from 1900 to 2100: arc seconds of position, kilometers of distance.
const GEOCENTRIC = {
    precise: { sun: [0.6, 310], moon: [18, 15] },
    approx: { sun: [37, 12_000], moon: [7.2 * 60, 700] },
} as const;

for (const [name, ns] of ENTRIES) {
    for (const body of ["sun", "moon"] as const) {
        test(`${name} ${body}: the apparent place and the distance from 1900 to 2100 are JPL's within the stated bounds`, () => {
            const [position, distance] = GEOCENTRIC[name][body];
            const rows = horizons.geocentric[body];
            const place = largest(rows, ([jde = 0, ra = 0, dec = 0]) =>
                arcsec(ns[body].apparentPosition(jde), { rightAscension: ra, declination: dec }),
            );
            expect(place[0], place[1]).toBeLessThan(position);
            const range = largest(rows, ([jde = 0, , , km = 0]) => Math.abs(ns[body].distance(jde) - km));
            expect(range[0], range[1]).toBeLessThan(distance);
        });
    }
}

// The precise entry from -1000 to 3000; the approximate one from 1400 to 2200, and its drift at -1000.
test("far from 2000 the precise entry holds the Sun within 2.1\" and the Moon within 2.6', the approximate one drifts", () => {
    const bounds: [typeof precise, "sun" | "moon", number, number, number][] = [
        [precise, "sun", -1000, 3001, 2.1],
        [precise, "moon", -1000, 3001, 2.6 * 60],
        [approx, "sun", 1400, 2200, 75],
        [approx, "moon", 1400, 2200, 9.1 * 60],
        [approx, "sun", -1000, 3001, 0.3 * 3600],
        [approx, "moon", -1000, 3001, 2.5 * 3600],
    ];
    for (const [ns, body, from, to, bound] of bounds) {
        const rows = horizons.far[body].filter((row) => {
            const y = year(numbers(row)[0] ?? 0);
            return y >= from && y < to;
        });
        expect(rows.length).toBeGreaterThan(10);
        const [worst, at] = largest(rows, ([jde = 0, ra = 0, dec = 0]) =>
            arcsec(ns[body].apparentPosition(jde), { rightAscension: ra, declination: dec }),
        );
        expect(worst, `${body} ${from} to ${to}: ${at}`).toBeLessThan(bound);
    }
});

// The observer's sky: the topocentric place, the true azimuth and altitude, and the Moon's size, at sea level and at
// 408 km alike, from moments in UTC through the library's own ΔT.
const TOPOCENTRIC = {
    precise: { sun: [1, 4], moon: [9, 9], diameter: 0.25 },
    approx: { sun: [36, 38], moon: [5.4 * 60, 5.4 * 60], diameter: 2.2 },
} as const;

for (const [name, ns] of ENTRIES) {
    test(`${name}: the Sun and the Moon are where JPL sees them from the ground and from 408 km`, () => {
        for (const [site, { site: observer, sun, moon }] of Object.entries(horizons.topocentric)) {
            for (const [body, rows] of [
                ["sun", sun],
                ["moon", moon],
            ] as const) {
                const [onSky, inHorizon] = TOPOCENTRIC[name][body];
                const at = (jd: number) => precise.dateFromJulianDay(jd);
                const place = largest(rows, ([jd = 0, ra = 0, dec = 0]) =>
                    arcsec(ns[body].topocentricPosition(at(jd), observer), { rightAscension: ra, declination: dec }),
                );
                expect(place[0], `${site} ${body} ${place[1]}`).toBeLessThan(onSky);
                const horizontal = largest(
                    rows,
                    ([jd = 0, , , azimuth = 0, altitude = 0]) =>
                        precise.angularSeparation(ns[body].horizontalPosition(at(jd), observer), {
                            azimuth,
                            altitude,
                        }) * 3600,
                );
                expect(horizontal[0], `${site} ${body} ${horizontal[1]}`).toBeLessThan(inHorizon);
            }
            const size = largest(moon, ([jd = 0, , , , , km = 0]) => {
                const theirs = 2 * Math.asin(precise.moon.MEAN_RADIUS_KM / km) * precise.RAD_TO_DEG;
                return (
                    Math.abs(ns.moon.topocentricAngularDiameter(precise.dateFromJulianDay(jd), observer) - theirs) *
                    3600
                );
            });
            expect(size[0], `${site} ${size[1]}`).toBeLessThan(TOPOCENTRIC[name].diameter);
        }
    });
}

// The point on the Moon the observer looks at from 408 km, JPL's sub-observer point and pole angle: in all, and the
// diurnal part alone, from there less from Earth's center, which takes out how Meeus' axis differs from JPL's.
const LIBRATIONS = {
    precise: { all: [0.012, 0.03, 0.01], diurnal: [0.0003, 0.0003, 0.001] },
    approx: { all: [0.1, 0.09, 0.06], diurnal: [0.002, 0.002, 0.001] },
} as const;

for (const [name, ns] of ENTRIES) {
    test(`${name}: the topocentric librations and the axis' angle from 408 km are JPL's sub-observer point`, () => {
        const { geocentric, ...sites } = horizons.librations;
        const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
        for (const [site, { site: observer, moon }] of Object.entries(sites)) {
            expect(moon.length).toBe(geocentric.length);
            const worst = [0, 0, 0, 0, 0, 0];
            moon.forEach((row, i) => {
                const [jd = 0, l = 0, b = 0, p = 0] = numbers(row);
                const [, gl = 0, gb = 0, gp = 0] = numbers(geocentric[i] ?? "");
                const time = precise.dateFromJulianDay(jd);
                const jde = precise.julianEphemerisDay(time);
                const ours = ns.moon.topocentricLibrations(time, observer);
                const axis = ns.moon.topocentricPositionAngleOfAxis(time, observer);
                const center = ns.moon.librations(jde);
                const centerAxis = ns.moon.positionAngleOfAxis(jde);
                const off = [
                    wrap(ours.longitude - l),
                    ours.latitude - b,
                    wrap(axis - p),
                    wrap(ours.longitude - center.longitude - (l - gl)),
                    ours.latitude - center.latitude - (b - gb),
                    wrap(axis - centerAxis - (p - gp)),
                ];
                off.forEach((d, k) => {
                    worst[k] = Math.max(worst[k] ?? 0, Math.abs(d));
                });
            });
            const bounds = [...LIBRATIONS[name].all, ...LIBRATIONS[name].diurnal];
            worst.forEach((d, k) => {
                expect(d, `${site}: ${["l", "b", "P", "diurnal l", "diurnal b", "diurnal P"][k]}`).toBeLessThan(
                    bounds[k] ?? 0,
                );
            });
        }
    });
}
