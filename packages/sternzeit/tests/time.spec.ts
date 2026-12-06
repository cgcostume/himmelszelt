import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import observedDeltaT from "../src/data/deltat.json" with { type: "json" };
import * as precise from "../src/index.js";
import { apparentSiderealTime, meanSiderealTime } from "../src/siderealTime.js";
import {
    type AstronomicalTime,
    dateFromJulianDay,
    deltaT,
    fromDate,
    fromJulianDay,
    J2000,
    julianDay,
    julianDay0UT,
    julianDayFromDate,
    julianEphemerisDay,
    modifiedJulianDay,
    toDate,
    toUTC,
} from "../src/time.js";

function utc(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): AstronomicalTime {
    return { year, month, day, hour, minute, second, utcOffsetSeconds: 0 };
}

test("julianDay matches the J2000.0 epoch", () => {
    expect(julianDay(utc(2000, 1, 1, 12))).toBeCloseTo(J2000, 6);
});

test("julianDay matches a known reference date (1999-01-01 0h UT)", () => {
    expect(julianDay(utc(1999, 1, 1))).toBeCloseTo(2451179.5, 6);
});

test("julianDay matches Meeus' worked example (1957-10-04.81)", () => {
    // Meeus, "Astronomical Algorithms", example 7.a (Sputnik 1 launch).
    expect(julianDay(utc(1957, 10, 4, 19, 26, 24))).toBeCloseTo(2436116.31, 2);
});

test("fromJulianDay is the inverse of julianDay", () => {
    const time = utc(2000, 1, 1, 12);
    expect(fromJulianDay(julianDay(time))).toEqual(time);
});

test("fromDate keeps the instant, whatever the runtime's time zone", () => {
    const date = new Date("2026-09-21T20:00:00+02:00");
    expect(julianDay(fromDate(date))).toBeCloseTo(2461305.25, 8);
    expect(toDate(fromDate(date)).getTime()).toBe(date.getTime());
});

test("meanSiderealTime matches Meeus' worked examples (12.a/12.b)", () => {
    expect(meanSiderealTime(utc(1987, 4, 10))).toBeCloseTo(197.693195, 2);
    expect(meanSiderealTime(utc(1987, 4, 10, 19, 21, 0))).toBeCloseTo(128.7378734, 2);
});

const year = (y: number) => J2000 + (y - 2000) * 365.25;

// The IERS values since 1962, and Espenak & Meeus' polynomials around them, meeting without a jump.
test("deltaT follows the observations and the NASA polynomials", () => {
    expect(deltaT(year(2000))).toBeCloseTo(63.83, 2);
    expect(deltaT(year(2020))).toBeCloseTo(69.36, 2);
    expect(deltaT(year(2020.5))).toBeCloseTo(69.36, 2);
    expect(deltaT(year(-500))).toBeCloseTo(17203.7, -1);
    expect(Math.abs(deltaT(year(1962)) - deltaT(year(1962 - 1e-9)))).toBeLessThan(0.02);
});

// On 2026-08-26 the IERS had 69.18 s.
test("deltaT continues from the last observation and blends into the NASA extrapolation", () => {
    const last = 2026;
    expect(Math.abs(deltaT(year(last)) - deltaT(year(last - 1e-9)))).toBeLessThan(1e-6);
    expect(deltaT(year(2026.65))).toBeCloseTo(69.18, 0);
    // The forecast starts from the last observed day without a jump.
    const { last: day } = observedDeltaT;
    expect(Math.abs(deltaT(day.julianDay) - deltaT(day.julianDay - 1e-6))).toBeLessThan(1e-6);
    expect(deltaT(day.julianDay)).toBeCloseTo(day.deltaT, 9);
    const u = (2200 - 1820) / 100;
    expect(deltaT(year(2200))).toBeCloseTo(-20 + 32 * u * u, 6);
});

test("julianEphemerisDay runs ahead of UT by deltaT", () => {
    const time = { year: 2026, month: 8, day: 12, hour: 18, minute: 0, second: 0, utcOffsetSeconds: 0 };
    const seconds = (julianEphemerisDay(time) - julianDay(time)) * 86400;
    expect(seconds).toBeCloseTo(deltaT(julianDay(time)), 3);
});

// Meeus, "Astronomical Algorithms", example 7.b: before the reform, the Julian calendar.
test("julianDay counts dates before 1582 in the Julian calendar", () => {
    expect(julianDay(utc(333, 1, 27, 12))).toBe(1842713);
    // October 4 was followed by October 15; the days between are no dates.
    expect(julianDay(utc(1582, 10, 15))).toBe(julianDay(utc(1582, 10, 4)) + 1);
    expect(julianDay(utc(1582, 10, 10))).toBeNaN();
});

test("fromJulianDay shifts the clock into the requested time zone", () => {
    const time = fromJulianDay(J2000, 7200);
    expect(time).toEqual({ year: 2000, month: 1, day: 1, hour: 14, minute: 0, second: 0, utcOffsetSeconds: 7200 });
    expect(julianDay(time)).toBeCloseTo(J2000, 8);
});

test("fromJulianDay keeps fractional seconds, to the millisecond", () => {
    const time = { ...utc(2026, 9, 21, 12, 0, 30.75), utcOffsetSeconds: 3600 };
    expect(fromJulianDay(julianDay(time), 3600)).toEqual(time);
    expect(fromJulianDay(J2000 - 0.0000001)).toEqual(utc(2000, 1, 1, 11, 59, 59.991));
});

test("toUTC moves the clock back by the offset and leaves UTC alone", () => {
    const berlin = { ...utc(2000, 1, 1, 1, 30), utcOffsetSeconds: 7200 };
    expect(toUTC(berlin)).toEqual(utc(1999, 12, 31, 23, 30));
    const greenwich = utc(2000, 1, 1, 1, 30);
    expect(toUTC(greenwich)).toBe(greenwich);
});

// Meeus ch. 12 takes JD0 at 0h UT of the date, whichever clock the moment was given on.
test("julianDay0UT is 0h UT of the UT date, so it always ends in .5", () => {
    expect(julianDay0UT(utc(2000, 1, 1, 12))).toBe(J2000 - 0.5);
    expect(julianDay0UT(utc(2000, 1, 1, 23, 59))).toBe(J2000 - 0.5);
    // 01:30 in Berlin is still December 31 in UT.
    expect(julianDay0UT({ ...utc(2000, 1, 1, 1, 30), utcOffsetSeconds: 7200 })).toBe(J2000 - 1.5);
});

test("modifiedJulianDay applies the time zone offset", () => {
    const berlin = { ...utc(2000, 1, 1, 14), utcOffsetSeconds: 7200 };
    expect(modifiedJulianDay(berlin)).toBeCloseTo(51544.5, 8);
});

// Meeus, example 12.a: 13h10m46.1351s, the mean sidereal time plus Δψ cos ε = -0.2317s.
test("apparentSiderealTime matches Meeus' worked example 12.a", () => {
    expect(apparentSiderealTime(utc(1987, 4, 10))).toBeCloseTo((13 + 10 / 60 + 46.1351 / 3600) * 15, 5);
});

test("julianEphemerisDay takes a Julian Day in UT as well as a date", () => {
    const time = utc(2026, 8, 12, 18);
    expect(julianEphemerisDay(julianDay(time))).toBe(julianEphemerisDay(time));
});

test("julianDayFromDate and dateFromJulianDay convert an instant both ways, to the millisecond", () => {
    expect(julianDayFromDate(new Date("2000-01-01T12:00:00Z"))).toBe(J2000);
    const date = new Date("2026-09-21T20:00:00.123+02:00");
    expect(julianDayFromDate(date)).toBeCloseTo(julianDay(fromDate(date)), 8);
    expect(dateFromJulianDay(julianDayFromDate(date)).getTime()).toBe(date.getTime());
});

// A Date counts in the Gregorian calendar throughout; an AstronomicalTime, as Meeus does, in the Julian before 1582.
test("fromDate and toDate keep the instant across the calendar reform and in local mean time", () => {
    for (const iso of [
        "1000-01-01T00:00:00Z",
        "1582-10-10T06:30:00Z",
        "1850-06-01T12:00:00.250Z",
        "-000584-05-22T12:00:00Z",
    ]) {
        const date = new Date(iso);
        expect(julianDay(fromDate(date))).toBeCloseTo(julianDayFromDate(date), 8);
        expect(toDate(fromDate(date)).getTime()).toBe(date.getTime());
    }
    // 1582 October 4 (Julian), the last day before the reform, was October 14 in the proleptic Gregorian calendar.
    const lastJulian = toDate({ year: 1582, month: 10, day: 4, hour: 12, minute: 0, second: 0, utcOffsetSeconds: 0 });
    expect(lastJulian.toISOString()).toBe("1582-10-14T12:00:00.000Z");
});

test("julianDay applies the time zone offset", () => {
    const berlin = { ...utc(2026, 9, 21, 20), utcOffsetSeconds: 7200 };
    expect(julianDay(berlin)).toBeCloseTo(2461305.25, 8);
    expect(julianDay(berlin)).toBe(julianDay(toUTC(berlin)));
});

test("the approximate sidereal times stay within 0.12 s of the precise ones from 1900 to 2100", () => {
    const seconds = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180) * 240;
    let [mean, apparent, equinoxes] = [0, 0, 0];
    for (let jd = 2415020.5; jd < 2488069.5; jd += 7.3) {
        const time = fromJulianDay(jd);
        mean = Math.max(mean, seconds(approx.siderealTime(time), meanSiderealTime(time)));
        apparent = Math.max(apparent, seconds(approx.apparentSiderealTime(time), apparentSiderealTime(time)));
        equinoxes = Math.max(equinoxes, seconds(apparentSiderealTime(time), meanSiderealTime(time)));
    }
    expect(mean).toBeLessThan(0.12);
    expect(apparent).toBeLessThan(0.12);
    // "At most about a second of time" apart: the equation of the equinoxes, Δψ cos ε.
    expect(equinoxes).toBeLessThan(1.2);
});

// Meeus' INT read as the floor: the proleptic Julian calendar runs on before -4712 January 1, 12:00, JD 0.
test("julianDay and fromJulianDay hold for negative Julian Days", () => {
    expect(julianDay(utc(-4712, 1, 1, 12))).toBe(0);
    // -4713 is a common year of the Julian calendar, -4716 a leap year.
    expect(julianDay(utc(-4713, 1, 1, 12))).toBe(-365);
    expect(julianDay(utc(-4716, 1, 1, 12))).toBe(-4 * 365 - 1);
    expect(fromJulianDay(-10)).toEqual(utc(-4713, 12, 22, 12));
    for (let jd = -800_000.25; jd < 10; jd += 997.37) {
        const time = fromJulianDay(jd);
        expect(time.hour).toBeGreaterThanOrEqual(0);
        expect(Math.abs(julianDay(time) - jd) * 86_400_000).toBeLessThan(0.5);
    }
});

test("consecutive Julian Days are consecutive calendar days across leap and century years", () => {
    const leap = (y: number) => (y < 1583 ? y % 4 === 0 : (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0);
    const length = (y: number, m: number) => (m === 2 ? (leap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);
    // Before 20 May 2027, where a whole Julian Day is a whole day on the clock; 2100 is with the tests of the switch.
    for (const start of [julianDay(utc(1799, 12, 1)), julianDay(utc(1899, 12, 1)), julianDay(utc(1999, 12, 1))]) {
        let previous = fromJulianDay(start);
        for (let jd = start + 1; jd < start + 120; jd++) {
            const next = fromJulianDay(jd);
            const expected =
                previous.day < length(previous.year, previous.month)
                    ? { ...previous, day: previous.day + 1 }
                    : previous.month < 12
                      ? { ...previous, month: previous.month + 1, day: 1 }
                      : { ...previous, year: previous.year + 1, month: 1, day: 1 };
            expect(next).toEqual(expected);
            previous = next;
        }
    }
    // The last millisecond of a year and the first of the next are a millisecond apart.
    const last = julianDay(utc(2099, 12, 31, 23, 59, 59.999));
    expect((julianDay(utc(2100, 1, 1)) - last) * 86_400_000).toBeCloseTo(1, 1);
});

test("the Sun and the Moon move on smoothly across midnight, a year's and a century's end", () => {
    const observer = { latitude: 52.5, longitude: 13.4, heightM: 1 };
    for (const iso of [
        "2026-03-21T00:00:00Z",
        "2026-12-31T23:59:59Z",
        "2099-12-31T23:59:59Z",
        "1899-12-31T23:59:59Z",
    ]) {
        const at = new Date(iso).getTime();
        const angle = (body: typeof precise.sun | typeof precise.moon, a: number, b: number) => {
            const [u, v] = [body.direction(new Date(a), observer), body.direction(new Date(b), observer)];
            return Math.acos(Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2])) * precise.RAD_TO_DEG;
        };
        // Two seconds apart, Earth turns the sky by 0.0084°; nowhere more.
        for (const body of [precise.sun, precise.moon]) {
            expect(angle(body, at - 1000, at + 1000)).toBeLessThan(0.0085);
            expect(angle(body, at - 1000, at + 1000)).toBeGreaterThan(0.002);
        }
    }
});

// Continuous UTC, CGPM Resolution 5 (2026): from 2027 May 20 a `Date` is UTC, TT = UTC + 69.184 s, UT1 = TT - ΔT.
const SWITCH = Date.UTC(2027, 4, 20);
const dayCount = (date: Date) => 2440587.5 + date.getTime() / 86_400_000;

test("before 20 May 2027 a moment is UT1 as it stands; from it on TT is 69.184 s ahead and UT1 is TT less ΔT", () => {
    for (const iso of [
        "1600-01-01T00:00:00Z",
        "1971-12-31T23:59:59Z",
        "2026-11-29T09:00:00Z",
        "2027-05-19T23:59:59.999Z",
    ]) {
        const date = new Date(iso);
        expect(julianDay(date)).toBe(dayCount(date));
        expect(julianEphemerisDay(date)).toBe(dayCount(date) + deltaT(dayCount(date)) / 86_400);
    }
    for (const iso of [
        "2027-05-20T00:00:00Z",
        "2027-05-21T09:00:00Z",
        "2100-03-01T00:00:00Z",
        "2999-12-31T12:00:00Z",
    ]) {
        const date = new Date(iso);
        const [jd, jde] = [julianDay(date), julianEphemerisDay(date)];
        expect((jde - dayCount(date)) * 86_400).toBeCloseTo(69.184, 4);
        // The same TT by either way, and the day number's own way on to TT agrees.
        expect(Math.abs(julianEphemerisDay(fromDate(date)) - jde) * 86_400).toBeLessThan(1e-4);
        expect(Math.abs(julianEphemerisDay(jd) - jde) * 86_400).toBeLessThan(1e-4);
        expect(julianDayFromDate(date)).toBe(jd);
        expect(dateFromJulianDay(jd).getTime()).toBe(date.getTime());
        expect(toDate(fromJulianDay(jd)).getTime()).toBe(date.getTime());
        expect(toDate(fromDate(date)).getTime()).toBe(date.getTime());
    }
    // The package's UT1 - UTC over the years: nothing to see for a decade, then minutes.
    const dut1 = (iso: string) => (julianDay(new Date(iso)) - dayCount(new Date(iso))) * 86_400;
    expect(Math.abs(dut1("2030-01-01T00:00:00Z"))).toBeLessThan(0.9);
    expect(dut1("2100-01-01T00:00:00Z")).toBeLessThan(-60);
    // Calendar days stay whole days on the clock after the switch, 2100 not being a leap year.
    expect(toDate(utc(2100, 3, 1)).getTime() - toDate(utc(2100, 2, 28)).getTime()).toBe(86_400_000);
    expect(fromJulianDay(julianDay(utc(2100, 2, 28, 23, 59, 59.999)) + 1 / 86_400_000)).toEqual(utc(2100, 3, 1));
});

test("at the switch UT1 steps by the package's own UT1 - UTC, near the IERS' forecast, and only by that step", () => {
    const step = (julianDay(new Date(SWITCH)) - dayCount(new Date(SWITCH))) * 86_400;
    // IERS Bulletin A of 3 December 2026 predicts UT1 - UTC = -0.279 s for 20 May 2027; the table ends 5 November 2026.
    expect(Math.abs(step)).toBeLessThan(0.4);
    expect(Math.abs(step - -0.279)).toBeLessThan(0.08);
    // The sky turns on by that much and no more: 15.04" a second.
    const turn = apparentSiderealTime(new Date(SWITCH)) - apparentSiderealTime(new Date(SWITCH - 1));
    expect(Math.abs(turn * 3600 - 15.041 * (step + 0.001))).toBeLessThan(0.002);
    let [previousJd, previousMs] = [0, 0];
    for (let ms = -2000; ms <= 2000; ms += 7) {
        const date = new Date(SWITCH + ms);
        const jd = julianDay(date);
        // UT1 runs back at the switch by as much as UT1 - UTC is negative there, as a leap second repeats one.
        expect(jd).toBeGreaterThanOrEqual(previousJd + Math.min(step, 0) / 86_400 - 1e-9);
        previousJd = jd;
        // A day number a few milliseconds on, as a search steps: its Date never runs back, and returns to itself.
        const back = dateFromJulianDay(dayCount(date)).getTime();
        expect(back).toBeGreaterThanOrEqual(previousMs);
        previousMs = back;
        expect(Math.abs(dateFromJulianDay(jd).getTime() - date.getTime())).toBeLessThanOrEqual(
            Math.abs(step) * 1000 + 1,
        );
        expect(fromDate(date).second).toBeCloseTo((((date.getTime() % 60_000) + 60_000) % 60_000) / 1000, 6);
    }
});

test("sidereal time and the Sun at Greenwich are JPL Horizons' on both sides of the switch, which takes UTC", () => {
    // Horizons, 2026-11-29: Sun (10) from 0° E, 51.4779° N, 0 km, airless apparent; azimuth, elevation in degrees and
    // local apparent sidereal time in hours. Its UT1 - UTC is the IERS' forecast, held at -0.18 s after February 2027,
    // where sternzeit's runs on (-0.93 s in June 2030): after the switch the two are compared at Horizons' UT1.
    const greenwich = { latitude: 51.4779, longitude: 0, heightM: 0 };
    const ut1MinusUtc = (date: Date) => (julianDay(date) - dayCount(date)) * 86_400;
    const atHorizonsUt1 = (date: Date) =>
        date.getTime() < SWITCH ? date : new Date(date.getTime() + (-0.18 - ut1MinusUtc(date)) * 1000);
    for (const [iso, azimuth, altitude, siderealHours] of [
        ["2026-11-29T09:00:00Z", 140.964665322, 8.2463037, 13.5511620938],
        ["2027-05-19T09:00:00Z", 115.896923349, 43.251562346, 0.7875479733],
        ["2027-05-19T23:59:59Z", 0.862004525, -18.6335408, 15.828338613],
        ["2027-05-20T00:00:01Z", 0.870273532, -18.633457468, 15.8288956896],
        ["2027-05-21T09:00:00Z", 115.525216149, 43.571220989, 0.9189702616],
        ["2030-06-01T15:00:00Z", 247.533984739, 44.326013967, 7.6762634709],
    ] as const) {
        const date = atHorizonsUt1(new Date(iso));
        for (const ns of [precise, approx]) {
            const within = ns === precise ? 1 : 12;
            // A quarter of a second of time, 3.8" of Earth's turn: the unknown UT1 - UTC on either side.
            expect(Math.abs(ns.apparentSiderealTime(date) / 15 - siderealHours) * 3600, iso).toBeLessThan(0.25);
            const sun = ns.sun.horizontalPosition(date, greenwich);
            expect(Math.abs(sun.azimuth - azimuth) * 3600, iso).toBeLessThan(4 * within);
            expect(Math.abs(sun.altitude - altitude) * 3600, iso).toBeLessThan(3 * within);
        }
    }
});

test("a search across the switch finds the same moment as one begun after it", () => {
    const berlin = { latitude: 52.52, longitude: 13.405 };
    const [before, after] = [new Date(SWITCH - 12 * 3600e3), new Date(SWITCH + 1000)];
    for (const ns of [precise, approx]) {
        const rising = ns.sun.rising(before, berlin) as Date;
        expect(rising.getTime()).toBeGreaterThan(SWITCH);
        // To the search's own few milliseconds, well inside the step.
        expect(Math.abs(rising.getTime() - (ns.sun.rising(after, berlin) as Date).getTime())).toBeLessThan(20);
        expect(
            Math.abs(ns.sun.transit(before, berlin).getTime() - ns.sun.transit(after, berlin).getTime()),
        ).toBeLessThan(20);
        // The full moon of 2027 May 20, 10:59 UTC, some eleven hours after the switch.
        const full = ns.moon.nextPhase(new Date(SWITCH - 5 * 86400e3), "full").time;
        expect(full.toISOString().slice(0, 13)).toBe("2027-05-20T10");
        expect(full.getTime()).toBe(ns.moon.nextPhase(after, "full").time.getTime());
        // Sunrises a day apart on either side come some 84 s earlier each day, with no jump between.
        const rises = [-2, -1, 0, 1, 2].map((d) =>
            (ns.sun.rising(new Date(SWITCH + d * 86400e3), berlin) as Date).getTime(),
        );
        const steps = rises.slice(1).map((t, i) => (t - (rises[i] as number) - 86400e3) / 1000);
        for (let i = 1; i < steps.length; i++)
            expect(Math.abs((steps[i] as number) - (steps[i - 1] as number))).toBeLessThan(3);
    }
});
