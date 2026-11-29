// The planets against JPL's Horizons (DE441), as tests/data/jpl-horizons.json holds them under `planets`, Meeus'
// worked examples, and the test cases Mallama and Hilton publish with their magnitude laws. The bounds are the ones the
// docstrings state, set from 3-day tables from 1900 to 2100, of which the file holds every 79th row.
import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import vsop87Saturn from "../src/data/vsop87-saturn.json" with { type: "json" };
import vsop87Venus from "../src/data/vsop87-venus.json" with { type: "json" };
import * as precise from "../src/index.js";
import {
    jupiterLaw,
    marsLaw,
    mercuryLaw,
    neptuneLaw,
    precisePlanet,
    saturnLaw,
    saturnMagnitude,
    saturnRingTilts,
    uranusLaw,
    venusLaw,
    venusMagnitude,
} from "../src/planets.js";
import { vsopBody } from "../src/vsop87.js";
import horizons from "./data/jpl-horizons.json" with { type: "json" };
import { PLANETS } from "./surface.js";

const numbers = (row: string) => row.split(" ").map(Number) as number[];
const arcsec = (a: precise.EquatorialCoords, b: precise.EquatorialCoords) => precise.angularSeparation(a, b) * 3600;
const AU = precise.ASTRONOMICAL_UNIT_KM;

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

// What each planet's docstrings state: the apparent place in arc seconds from 1900 to 2100 and from -1000 to 3000, the
// distance in kilometers, the magnitude, and the phase angle in degrees, from 1900 to 2100.
// biome-ignore format: one planet to a line
const STATED = {
    precise: {
        mercury: { place: 1.7, far: 2.6, km: 850, magnitude: 0.003, phase: 0.007 },
        venus: { place: 1.7, far: 3.7, km: 400, magnitude: 0.002, phase: 0.004 },
        mars: { place: 1.5, far: 11, km: 600, magnitude: 0.004, phase: 0.011 },
        jupiter: { place: 1.7, far: 11, km: 3500, magnitude: 0.001, phase: 0.009 },
        saturn: { place: 1.7, far: 31, km: 9600, magnitude: 0.007, phase: 0.008 },
        uranus: { place: 2.6, far: 54, km: 20_000, magnitude: 0.002, phase: 0.008 },
        neptune: { place: 3.7, far: 56, km: 18_500, magnitude: 0.017, phase: 0.007 },
    },
    approx: {
        mercury: { place: 75, far: 75, km: 16_000, magnitude: 0.004, phase: 0.02 },
        venus: { place: 175, far: 200, km: 31_000, magnitude: 0.003, phase: 0.05 },
        mars: { place: 440, far: 440, km: 140_000, magnitude: 0.008, phase: 0.09 },
        jupiter: { place: 810, far: 920, km: 1_160_000, magnitude: 0.008, phase: 0.04 },
        saturn: { place: 1420, far: 1420, km: 4_600_000, magnitude: 0.02, phase: 0.05 },
        uranus: { place: 715, far: 1420, km: 6_100_000, magnitude: 0.01, phase: 0.02 },
        neptune: { place: 360, far: 600, km: 3_600_000, magnitude: 0.02, phase: 0.009 },
    },
} as const;

for (const [name, ns] of ENTRIES) {
    for (const planet of PLANETS) {
        const body = ns.planets[planet];
        const stated = STATED[name][planet];
        test(`${name} ${planet}: place, distance, magnitude, phase from 1900 to 2100 are JPL's as stated`, () => {
            const rows = horizons.planets.geocentric[planet];
            expect(rows.length).toBeGreaterThan(300);
            const place = largest(rows, ([jde = 0, ra = 0, dec = 0]) =>
                arcsec(body.apparentPosition(jde), { rightAscension: ra, declination: dec }),
            );
            expect(place[0], place[1]).toBeLessThan(stated.place);
            const range = largest(rows, ([jde = 0, , , au = 0]) => Math.abs(body.distance(jde) - au * AU));
            expect(range[0], range[1]).toBeLessThan(stated.km);
            const magnitude = largest(rows, ([jde = 0, , , , v = 0]) => Math.abs(body.apparentMagnitude(jde) - v));
            expect(magnitude[0], magnitude[1]).toBeLessThan(stated.magnitude);
            const phase = largest(rows, ([jde = 0, , , , , i = 0]) => Math.abs(body.phaseAngle(jde) - i));
            expect(phase[0], phase[1]).toBeLessThan(stated.phase);
            // The illuminated fraction and the diameter follow from these, as Meeus 41.1 and 2 asin(r / Δ) have them.
            const fraction = largest(rows, ([jde = 0, , , , , i = 0]) =>
                Math.abs(body.illuminatedFraction(jde) - (1 + Math.cos((i * Math.PI) / 180)) / 2),
            );
            expect(fraction[0], fraction[1]).toBeLessThan(stated.phase / 50);
            // Off by the distance's share, the diameter's relative error over the distance's bound stays under 1.
            const size = largest(rows, ([jde = 0, , , au = 0]) => {
                const theirs = 2 * Math.asin(body.EQUATORIAL_RADIUS_KM / (au * AU)) * precise.RAD_TO_DEG;
                return Math.abs(body.angularDiameter(jde) / theirs - 1) / (stated.km / (au * AU));
            });
            expect(size[0], size[1]).toBeLessThan(1);
        });

        test(`${name} ${planet}: the apparent place from -1000 to 3000 is JPL's within the stated bound`, () => {
            const rows = horizons.planets.far[planet];
            expect(rows.length).toBeGreaterThan(160);
            const [worst, at] = largest(rows, ([jde = 0, ra = 0, dec = 0]) =>
                arcsec(body.apparentPosition(jde), { rightAscension: ra, declination: dec }),
            );
            expect(worst, at).toBeLessThan(stated.far);
        });
    }
}

// The observer's sky through 2026 from the four places, 408 km included, from UTC moments through the library's own ΔT:
// the topocentric place and the true azimuth and altitude, in arc seconds.
// biome-ignore format: one planet to a line
const TOPOCENTRIC = {
    precise: {
        mercury: [1, 2.7], venus: [1, 2.7], mars: [0.6, 2.7], jupiter: [1.3, 2.7], saturn: [0.9, 2.6],
        uranus: [2.2, 3.2], neptune: [2.3, 4.2],
    },
    approx: {
        mercury: [55, 57], venus: [65, 65], mars: [81, 81], jupiter: [17, 18], saturn: [350, 350], uranus: [332, 334],
        neptune: [134, 134],
    },
} as const;

for (const [name, ns] of ENTRIES) {
    test(`${name}: the planets are where JPL sees them from the ground and from 408 km`, () => {
        for (const [site, places] of Object.entries(horizons.planets.topocentric)) {
            const observer = places.site;
            for (const planet of PLANETS) {
                const [onSky, inHorizon] = TOPOCENTRIC[name][planet];
                const at = (jd: number) => precise.dateFromJulianDay(jd);
                const rows = places[planet];
                const place = largest(rows, ([jd = 0, ra = 0, dec = 0]) =>
                    arcsec(ns.planets[planet].topocentricPosition(at(jd), observer), {
                        rightAscension: ra,
                        declination: dec,
                    }),
                );
                expect(place[0], `${site} ${planet} ${place[1]}`).toBeLessThan(onSky);
                const horizontal = largest(
                    rows,
                    ([jd = 0, , , azimuth = 0, altitude = 0]) =>
                        precise.angularSeparation(ns.planets[planet].horizontalPosition(at(jd), observer), {
                            azimuth,
                            altitude,
                        }) * 3600,
                );
                expect(horizontal[0], `${site} ${planet} ${horizontal[1]}`).toBeLessThan(inHorizon);
            }
        }
    });
}

test("the approximate planets are the precise ones within the approximate entry's stated bounds", () => {
    for (const planet of PLANETS) {
        const [p, a] = [precise.planets[planet], approx.planets[planet]];
        let [place, km] = [0, 0];
        for (let jde = 2415020.5; jde < 2488070.5; jde += 9.7) {
            place = Math.max(place, arcsec(a.apparentPosition(jde), p.apparentPosition(jde)));
            km = Math.max(km, Math.abs(a.distance(jde) - p.distance(jde)));
        }
        expect(place, planet).toBeLessThan(STATED.approx[planet].place + STATED.precise[planet].place);
        expect(km, planet).toBeLessThan(STATED.approx[planet].km + STATED.precise[planet].km);
    }
});

// Meeus, example 33.a: Venus on 1992 December 20 at 0h TD, by the whole VSOP87: α 21h04m41.454s, δ -18°53'16.84".
test("Venus' apparent place is Meeus' 33.a, and its distances and phase his 41.a", () => {
    const jde = 2448976.5;
    const place = precise.planets.venus.apparentPosition(jde);
    const meeus = { rightAscension: (21 + 4 / 60 + 41.454 / 3600) * 15, declination: -(18 + 53 / 60 + 16.84 / 3600) };
    expect(arcsec(place, meeus)).toBeLessThan(0.2);
    expect(arcsec(approx.planets.venus.apparentPosition(jde), meeus)).toBeLessThan(STATED.approx.venus.place);
    // 41.a: r 0.724604, Δ 0.910947 au, cos i 0.29312, k 0.647.
    expect(precise.planets.venus.distance(jde) / AU).toBeCloseTo(0.910947, 5);
    const geometry = precisePlanet("venus", vsopBody(vsop87Venus), 6051.8, venusMagnitude).geometry(jde);
    expect(Math.hypot(...geometry.heliocentric)).toBeCloseTo(0.724604, 5);
    expect(Math.cos((precise.planets.venus.phaseAngle(jde) * Math.PI) / 180)).toBeCloseTo(0.29312, 4);
    expect(precise.planets.venus.illuminatedFraction(jde)).toBeCloseTo(0.647, 3);
});

// Meeus, example 45.a: Saturn's rings on 1992 December 16 at 0h UT (JDE 2448972.50068): B 16.442°, B' 14.679°. Meeus
// moves the Sun seen from Saturn by its aberration, 0.0007° here, which the magnitude does not need.
test("the tilts of Saturn's rings are Meeus' 45.a", () => {
    const saturn = precisePlanet("saturn", vsopBody(vsop87Saturn), 60268, saturnMagnitude);
    const [B, sunB] = saturnRingTilts(saturn.geometry(2448972.50068));
    expect(B).toBeCloseTo(16.442, 3);
    expect(sunB).toBeCloseTo(14.679, 2);
});

// Mallama and Hilton's own test cases (Ap_Mag_Input_V3.txt and Ap_Mag_Output_V3.txt at sourceforge.net/projects/
// planetary-magnitudes) within the phase angles Earth sees: r and Δ in au, i in degrees, the sub-points as they give
// them, and the magnitude their program computes.
test("each magnitude law gives Mallama and Hilton's test values", () => {
    const close = (ours: number, theirs: number, what: string) =>
        expect(Math.abs(ours - theirs), `${what}: ${ours}`).toBeLessThan(0.001);
    close(mercuryLaw(0.310295423552, 1.32182643625754, 1.1677), -2.477, "Mercury 2006-05-19");
    close(mercuryLaw(0.413629222334, 0.92644808718613, 90.1662), 0.181, "Mercury 2006-06-15");
    close(mercuryLaw(0.448947624811, 0.56004973217883, 178.7284), 7.167, "Mercury 2003-05-07");
    close(venusLaw(0.722722540169, 1.71607489554051, 1.3232), -3.917, "Venus 2006-10-28");
    close(venusLaw(0.721480714554, 0.37762511206278, 124.1348), -4.916, "Venus 2005-12-14, greatest brilliancy");
    close(venusLaw(0.726166592736, 0.28889582420642, 179.1845), -3.09, "Venus 2004-06-08, eq. 4");
    close(marsLaw(1.381191244505, 0.37274381097911, 4.8948, 329.27, 330.76, 334.4996), -2.862, "Mars 2003-08-28");
    close(marsLaw(1.664150453905, 2.5899516451846, 11.5877, 76.84, 64.66, 147.3485), 1.788, "Mars 2004-07-19");
    close(jupiterLaw(5.446231815414, 6.44985867459088, 0.2446), -1.667, "Jupiter 2004-09-21");
    close(jupiterLaw(4.957681473205, 3.95393078136013, 0.3431), -2.934, "Jupiter 2010-09-21");
    // Their Saturn takes planetodetic sub-latitudes and makes them planetocentric by (b/a)², 0.8137.
    const centric = (d: number) => (Math.atan(0.8137 * Math.tan((d * Math.PI) / 180)) * 180) / Math.PI;
    close(saturnLaw(9.014989659493, 8.03160470546889, 0.1055, centric(-31.19), centric(-31.31)), -0.552, "Saturn");
    close(uranusLaw(18.321003215845, 17.3229728525108, 0.041, -20.28, -20.29), 5.381, "Uranus 1970-03-28");
    close(uranusLaw(20.096361095266, 21.0888470145276, 0.0568, 0.97, 1.02), 6.025, "Uranus 2008-03-08");
    // Their year is the calendar's, month and day as fractions.
    const year = (y: number, month: number, day: number) => y + (month - 1) / 12 + day / 365;
    close(neptuneLaw(30.322109867761, 31.3091610098214, 0.0549, year(1970, 11, 23)), 7.997, "Neptune 1970");
    close(neptuneLaw(30.207767693725, 29.817237085753, 1.7741, year(1990, 4, 27)), 7.827, "Neptune 1990");
    close(neptuneLaw(30.028181709541, 29.0158521665744, 0.0381, year(2009, 8, 17)), 7.701, "Neptune 2009");
});

test("rising, transit and setting are JPL's to the minute it gives them, from 45° N", () => {
    const { site, ...events } = horizons.planets.events;
    for (const [planet, rows] of Object.entries(events) as [keyof typeof events, string[]][]) {
        for (const row of rows) {
            const [jd = 0] = numbers(row);
            const kind = row.split(" ")[1];
            const from = precise.dateFromJulianDay(jd - 0.1);
            const body = precise.planets[planet];
            const ours =
                kind === "r"
                    ? body.rising(from, site, { limb: "center" })
                    : kind === "s"
                      ? body.setting(from, site, { limb: "center" })
                      : body.transit(from, site);
            expect(Math.abs(precise.julianDayFromDate(ours as Date) - jd) * 86_400, `${planet} ${row}`).toBeLessThan(
                75,
            );
        }
    }
});

test("at a rising the upper limb is on the visible horizon, at the ground and from 408 km, in both entries", () => {
    for (const ns of [precise, approx]) {
        for (const heightM of [0, 408_000]) {
            const observer = { latitude: -33.9, longitude: 151.2, heightM };
            const after = new Date("2031-05-04T00:00:00Z");
            for (const planet of PLANETS) {
                const body = ns.planets[planet];
                const horizon = ns.earth.visibleHorizonTrueAltitude({ heightM });
                for (const event of [body.rising(after, observer), body.setting(after, observer)]) {
                    expect(event, planet).not.toBeNull();
                    const time = event as Date;
                    const r = body.angularDiameter(ns.julianEphemerisDay(time)) / 2;
                    const altitude = body.horizontalPosition(time, observer).altitude + r;
                    expect(Math.abs(altitude - horizon) * 3600, `${planet} ${heightM}`).toBeLessThan(1);
                }
                const transit = body.transit(after, observer);
                const altitude = (t: Date) => body.horizontalPosition(t, observer).altitude;
                const minute = (k: number) => new Date(transit.getTime() + k * 60_000);
                expect(altitude(transit), planet).toBeGreaterThan(altitude(minute(-10)));
                expect(altitude(transit), planet).toBeGreaterThan(altitude(minute(10)));
            }
        }
    }
});

test("the elongation is the separation on the sky, and the elongation in longitude is east of the Sun below 180", () => {
    for (const [name, ns] of ENTRIES) {
        for (let jde = 2451545; jde < 2451545 + 3 * 365.25; jde += 5.3) {
            for (const planet of PLANETS) {
                const body = ns.planets[planet];
                const [at, sun] = [body.apparentPosition(jde), ns.sun.apparentPosition(jde)];
                const separation = ns.angularSeparation(at, sun);
                expect(Math.abs(body.elongation(jde) - separation), `${name} ${planet} ${jde}`).toBeLessThan(1e-8);
                const inLongitude = body.elongationInLongitude(jde);
                const apart = Math.min(inLongitude, 360 - inLongitude);
                // The planet's latitude keeps the separation from the longitudes' difference, by up to 9° near the Sun.
                expect(Math.abs(separation - apart), `${name} ${planet} ${jde}`).toBeLessThan(9);
                // East of the Sun, its right ascension is larger.
                if (apart > 10 && apart < 170) {
                    const east = (at.rightAscension - sun.rightAscension + 360) % 360 < 180;
                    expect(inLongitude < 180, `${name} ${planet} ${jde}`).toBe(east);
                }
            }
        }
    }
});

// Against Horizons' apparent places and the chain's own Sun, which is within 1" of JPL's: the planet's stated place.
for (const [name, ns] of ENTRIES) {
    test(`${name}: the planets' elongation is the separation of Horizons' place from the Sun within the stated place`, () => {
        for (const planet of PLANETS) {
            const body = ns.planets[planet];
            const [worst, at] = largest(horizons.planets.geocentric[planet], ([jde = 0, ra = 0, dec = 0]) => {
                const theirs = precise.angularSeparation(
                    { rightAscension: ra, declination: dec },
                    ns.sun.apparentPosition(jde),
                );
                return Math.abs(body.elongation(jde) - theirs) * 3600;
            });
            expect(worst, `${planet} ${at}`).toBeLessThan(STATED[name][planet].place);
        }
    });
}

// Fred Espenak's geocentric ephemerides of 2020 from JPL's DE405 (astropixels.com/ephemeris/planets/venus2020.html,
// mercury2020.html), whose "Solar Elong" is the planet's angular position from the Sun, E or W, at 0h UTC, to 0.1°:
// the greatest elongations of Venus (March 24, 46.1° E; August 13, 45.8° W) and Mercury (February 10, 18.2° E;
// March 24, 27.8° W). Within 0.05°, the table's rounding, plus the chain's stated place.
test("the planets' greatest elongations of 2020 are Espenak's", () => {
    const facts = [
        ["venus", "2020-03-24", 46.1, true],
        ["venus", "2020-08-13", 45.8, false],
        ["mercury", "2020-02-10", 18.2, true],
        ["mercury", "2020-03-24", 27.8, false],
    ] as const;
    for (const [name, ns] of ENTRIES) {
        for (const [planet, day, degrees, east] of facts) {
            const jde = ns.julianEphemerisDay(new Date(`${day}T00:00:00Z`));
            const body = ns.planets[planet];
            const tolerance = 0.05 + STATED[name][planet].place / 3600;
            expect(Math.abs(body.elongation(jde) - degrees), `${name} ${planet} ${day}`).toBeLessThan(tolerance);
            expect(body.elongationInLongitude(jde) < 180, `${name} ${planet} ${day}`).toBe(east);
        }
    }
});
