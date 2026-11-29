import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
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
    toUT,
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

test("toUT moves the clock back by the offset and leaves UT alone", () => {
    const berlin = { ...utc(2000, 1, 1, 1, 30), utcOffsetSeconds: 7200 };
    expect(toUT(berlin)).toEqual(utc(1999, 12, 31, 23, 30));
    const greenwich = utc(2000, 1, 1, 1, 30);
    expect(toUT(greenwich)).toBe(greenwich);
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
    expect(julianDay(berlin)).toBe(julianDay(toUT(berlin)));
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
    for (const start of [julianDay(utc(1899, 12, 1)), julianDay(utc(1999, 12, 1)), julianDay(utc(2099, 12, 1))]) {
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
