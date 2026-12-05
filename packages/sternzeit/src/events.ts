// Terms used here are explained in the himmelszelt site's glossary (site/src/data/glossary.json).
// Moments: rising, setting, transit and twilight; the Moon's phases; eclipses of the Moon, and of the Sun for one place.
// Each searches forward (or back) from the moment given and returns a `Date`, or null when there is none in reach.
import { checkObserver, checkWindow } from "./checks.js";
import type { Observer } from "./coords.js";
import * as earth from "./earth.js";
import * as eclipse from "./eclipse.js";
import { normalizeDegrees } from "./math.js";
import * as moon from "./moon.js";
import { apparentSiderealTime, apparentSiderealTimeApprox } from "./siderealTime.js";
import * as sun from "./sun.js";
import {
    type AstronomicalTime,
    dateFromJulianDay,
    deltaT,
    fromJulianDay,
    type JulianDay,
    type JulianEphemerisDay,
    julianDay,
    julianEphemerisDay,
    toDate,
} from "./time.js";

/** The Sun's center at -6°: civil twilight begins or ends, as the almanacs define it, without refraction. */
export const CIVIL_TWILIGHT = -6;
/** The Sun's center at -12°: nautical twilight begins or ends. */
export const NAUTICAL_TWILIGHT = -12;
/** The Sun's center at -18°: astronomical twilight begins or ends, and the sky is as dark as it gets. */
export const ASTRONOMICAL_TWILIGHT = -18;

/** How rising and setting are found. The air defaults to Meeus' 10 °C and 1010 hPa at sea level. */
export interface RiseSetOptions {
    /** Which point of the disc touches the visible horizon: the upper limb, as almanacs count, or the center. */
    limb?: "upper" | "center";
    /** The air's temperature at sea level, in degrees Celsius, as `earth.RefractionConditions` takes it. */
    temperatureC?: number;
    /** The air's pressure at sea level, in hectopascals. */
    pressureHPa?: number;
    /** How far ahead (or back) to look, in days: 366 for the Sun, which finds the one sunrise of a polar year, 30 for
     *  the Moon. */
    withinDays?: number;
}

/** Which way an altitude is crossed. */
export type CrossingDirection = "rising" | "setting";

/** One body as the searches see it: its true topocentric altitude and its semidiameter at a moment in UT. */
export interface Body {
    altitude(jd: JulianDay, observer: Observer): number;
    semidiameter(jd: JulianDay, observer: Observer): number;
    hourAngle(jd: JulianDay, observer: Observer): number;
    /** A bound on how fast the altitude changes besides Earth's turn, in degrees per hour. */
    drift: number;
    withinDays: number;
}

const at = (jd: JulianDay) => fromJulianDay(jd);
const hourAngle = (siderealTime: number, observer: Observer, rightAscension: number) =>
    normalizeDegrees(siderealTime + observer.longitude - rightAscension + 180) - 180;

type Horizontal = (time: AstronomicalTime | Date, observer: Observer) => { altitude: number };
type Topocentric = (time: AstronomicalTime | Date, observer: Observer) => { rightAscension: number };
type Sidereal = (time: AstronomicalTime | Date) => number;

export function body(
    horizontal: Horizontal,
    topocentric: Topocentric,
    sidereal: Sidereal,
    semidiameter: Body["semidiameter"],
    drift: number,
    withinDays: number,
): Body {
    return {
        altitude: (jd, o) => horizontal(at(jd), o).altitude,
        semidiameter,
        hourAngle: (jd, o) => hourAngle(sidereal(at(jd)), o, topocentric(at(jd), o).rightAscension),
        drift,
        withinDays,
    };
}

// Each entry's chain on its own, so that a bundle of one carries none of the other.
const sunBody = () =>
    body(
        sun.horizontalPosition,
        sun.topocentricPosition,
        apparentSiderealTime,
        (jd) => sun.angularDiameter(julianEphemerisDay(jd)) / 2,
        0.1,
        366,
    );
const sunBodyApprox = () =>
    body(
        sun.horizontalPositionApprox,
        sun.topocentricPositionApprox,
        apparentSiderealTimeApprox,
        (jd) => sun.angularDiameterApprox(julianEphemerisDay(jd)) / 2,
        0.1,
        366,
    );
const moonBody = () =>
    body(
        moon.horizontalPosition,
        moon.topocentricPosition,
        apparentSiderealTime,
        (jd, o) => moon.topocentricAngularDiameter(at(jd), o) / 2,
        1,
        30,
    );
const moonBodyApprox = () =>
    body(
        moon.horizontalPositionApprox,
        moon.topocentricPositionApprox,
        apparentSiderealTimeApprox,
        (jd, o) => moon.topocentricAngularDiameterApprox(at(jd), o) / 2,
        1,
        30,
    );

/** Halves [a, b] until it is 1e-7 days (9 ms) wide, `f` below 0 at `a` and at or above it at `b`. */
function bisect(f: (jd: JulianDay) => number, a: JulianDay, b: JulianDay): JulianDay {
    for (let i = 0; i < 60 && b - a > 1e-7; i++) {
        const middle = (a + b) / 2;
        if (f(middle) < 0) a = middle;
        else b = middle;
    }
    return (a + b) / 2;
}

/**
 * The first moment within `days` after `start` at which `f` (degrees) crosses 0 upwards (`rising`) or downwards, in
 * UT. `rate` bounds how fast `f` changes, in degrees per hour: each step is as long as `f` cannot reach 0 in, so no
 * crossing, however brief, is stepped over.
 */
function crossing(
    f: (jd: JulianDay) => number,
    start: JulianDay,
    days: number,
    direction: CrossingDirection,
    rate: number,
): JulianDay | null {
    const sign = direction === "rising" ? 1 : -1;
    const g = (jd: JulianDay) => sign * f(jd);
    const step = (value: number) => Math.min(Math.max(Math.abs(value) / rate / 24, 30 / 86_400), 2);
    let [t, value] = [start, g(start)];
    while (t - start < days) {
        const next = t + step(value);
        const nextValue = g(next);
        if (value < 0 && nextValue >= 0) return bisect(g, t, next);
        [t, value] = [next, nextValue];
    }
    return null;
}

/** Earth's turn, in degrees of altitude per hour at most at the observer's latitude, plus the body's own drift. */
const altitudeRate = (body: Body, observer: Observer) =>
    15.05 * Math.cos((observer.latitude * Math.PI) / 180) + body.drift;

/** `jd` as a `Date`, or null when there is none or it rounds to a millisecond not after `after`. */
function dateAfter(jd: JulianDay | null, after: Date): Date | null {
    if (jd === null) return null;
    const date = dateFromJulianDay(jd);
    return date.getTime() > after.getTime() ? date : null;
}

const asDate = (time: AstronomicalTime | Date) => (time instanceof Date ? time : toDate(time));

export function riseOrSet(
    fn: string,
    body: Body,
    after: AstronomicalTime | Date,
    observer: Observer,
    direction: CrossingDirection,
    options: RiseSetOptions,
): Date | null {
    const { limb = "upper", withinDays = body.withinDays } = options;
    checkObserver(fn, observer);
    checkWindow(fn, "withinDays", withinDays);
    const horizon = earth.visibleHorizonTrueAltitude({ ...options, heightM: observer.heightM ?? 0 });
    const f =
        limb === "upper"
            ? (jd: JulianDay) => body.altitude(jd, observer) + body.semidiameter(jd, observer) - horizon
            : (jd: JulianDay) => body.altitude(jd, observer) - horizon;
    const start = asDate(after);
    // A millisecond on, so that a moment found before is not found again.
    const from = julianDay(start) + 1 / 86_400_000;
    return dateAfter(crossing(f, from, withinDays, direction, altitudeRate(body, observer)), start);
}

export function altitudeCrossingOf(
    fn: string,
    body: Body,
    after: AstronomicalTime | Date,
    observer: Observer,
    altitude: number,
    direction: CrossingDirection,
    withinDays = body.withinDays,
): Date | null {
    checkObserver(fn, observer);
    checkWindow(fn, "withinDays", withinDays);
    const start = asDate(after);
    const f = (jd: JulianDay) => body.altitude(jd, observer) - altitude;
    const from = julianDay(start) + 1 / 86_400_000;
    return dateAfter(crossing(f, from, withinDays, direction, altitudeRate(body, observer)), start);
}

export function transitOf(fn: string, body: Body, after: AstronomicalTime | Date, observer: Observer): Date {
    checkObserver(fn, observer);
    const start = asDate(after);
    const f = (jd: JulianDay) => body.hourAngle(jd, observer);
    let t = julianDay(start) + 1 / 86_400_000;
    let value = f(t);
    // The hour angle grows by some 15° an hour and wraps at 180°: a step of an hour sees it pass 0 from below, within
    // a day and a bit for the Moon. Not a number in, an invalid `Date` out.
    for (let i = 0; i < 30; i++) {
        const next = t + 1 / 24;
        const nextValue = f(next);
        if (value < 0 && nextValue >= 0 && nextValue - value < 90) return dateFromJulianDay(bisect(f, t, next));
        [t, value] = [next, nextValue];
    }
    return new Date(Number.NaN);
}

/**
 * The next sunrise after `after`, as a `Date`: when the Sun's upper limb comes up over the observer's visible horizon,
 * that is, when its true topocentric altitude reaches -(refracted dip + refraction on the horizon + semidiameter),
 * which at sea level is -50.2' to -50.7' with the day's semidiameter, the almanacs' -50'. At any height, by
 * `earth.visibleHorizonTrueAltitude`. Null with none within `options.withinDays`. Found to a second; real refraction on
 * the horizon strays by several arc minutes, so no rising is meaningful to better than about a minute, more near the
 * poles.
 */
export function sunRising(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet("sun.rising", sunBody(), after, observer, "rising", options);
}

/** Approximation of {@link sunRising}, from the approximate chain. */
export function sunRisingApprox(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet("sun.rising", sunBodyApprox(), after, observer, "rising", options);
}

/** The next sunset after `after`, as a `Date`: the Sun's upper limb going down under the visible horizon, as
 *  {@link sunRising} defines it. */
export function sunSetting(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet("sun.setting", sunBody(), after, observer, "setting", options);
}

/** Approximation of {@link sunSetting}, from the approximate chain. */
export function sunSettingApprox(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet("sun.setting", sunBodyApprox(), after, observer, "setting", options);
}

/** The Sun's next upper transit after `after`, as a `Date`: when it crosses the observer's meridian, its topocentric
 *  local hour angle 0, as almanacs give it. Within seconds of its greatest altitude. */
export function sunTransit(after: AstronomicalTime | Date, observer: Observer): Date {
    return transitOf("sun.transit", sunBody(), after, observer);
}

/** Approximation of {@link sunTransit}, from the approximate chain. */
export function sunTransitApprox(after: AstronomicalTime | Date, observer: Observer): Date {
    return transitOf("sun.transit", sunBodyApprox(), after, observer);
}

/**
 * The next moment after `after` at which the Sun's center crosses the true altitude `altitude`, in degrees, upwards or
 * downwards, as a `Date`: no refraction, no dip, no semidiameter, as almanacs define the twilights at
 * {@link CIVIL_TWILIGHT}, {@link NAUTICAL_TWILIGHT} and {@link ASTRONOMICAL_TWILIGHT}. Null with none within
 * `withinDays`, 366 by default.
 */
export function sunAltitudeCrossing(
    after: AstronomicalTime | Date,
    observer: Observer,
    altitude: number,
    direction: CrossingDirection,
    withinDays?: number,
): Date | null {
    return altitudeCrossingOf("sun.altitudeCrossing", sunBody(), after, observer, altitude, direction, withinDays);
}

/** Approximation of {@link sunAltitudeCrossing}, from the approximate chain. */
export function sunAltitudeCrossingApprox(
    after: AstronomicalTime | Date,
    observer: Observer,
    altitude: number,
    direction: CrossingDirection,
    withinDays?: number,
): Date | null {
    return altitudeCrossingOf(
        "sun.altitudeCrossing",
        sunBodyApprox(),
        after,
        observer,
        altitude,
        direction,
        withinDays,
    );
}

/** The next moonrise after `after`, as a `Date`: the Moon's upper limb over the visible horizon, parallax in its
 *  topocentric altitude, as {@link sunRising} defines it. Null with none within `options.withinDays`, 30 by default. */
export function moonRising(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet("moon.rising", moonBody(), after, observer, "rising", options);
}

/** Approximation of {@link moonRising}, from the approximate chain. */
export function moonRisingApprox(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet("moon.rising", moonBodyApprox(), after, observer, "rising", options);
}

/** The next moonset after `after`, as a `Date`, as {@link moonRising} defines it. */
export function moonSetting(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet("moon.setting", moonBody(), after, observer, "setting", options);
}

/** Approximation of {@link moonSetting}, from the approximate chain. */
export function moonSettingApprox(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: RiseSetOptions = {},
): Date | null {
    return riseOrSet("moon.setting", moonBodyApprox(), after, observer, "setting", options);
}

/** The Moon's next upper transit after `after`, as a `Date`: its topocentric local hour angle 0. */
export function moonTransit(after: AstronomicalTime | Date, observer: Observer): Date {
    return transitOf("moon.transit", moonBody(), after, observer);
}

/** Approximation of {@link moonTransit}, from the approximate chain. */
export function moonTransitApprox(after: AstronomicalTime | Date, observer: Observer): Date {
    return transitOf("moon.transit", moonBodyApprox(), after, observer);
}

/** The next moment the Moon's center crosses the true topocentric altitude `altitude`, as {@link sunAltitudeCrossing}
 *  for the Sun; within 30 days by default. */
export function moonAltitudeCrossing(
    after: AstronomicalTime | Date,
    observer: Observer,
    altitude: number,
    direction: CrossingDirection,
    withinDays?: number,
): Date | null {
    return altitudeCrossingOf("moon.altitudeCrossing", moonBody(), after, observer, altitude, direction, withinDays);
}

/** Approximation of {@link moonAltitudeCrossing}, from the approximate chain. */
export function moonAltitudeCrossingApprox(
    after: AstronomicalTime | Date,
    observer: Observer,
    altitude: number,
    direction: CrossingDirection,
    withinDays?: number,
): Date | null {
    return altitudeCrossingOf(
        "moon.altitudeCrossing",
        moonBodyApprox(),
        after,
        observer,
        altitude,
        direction,
        withinDays,
    );
}

// Phases.

/** A principal phase of the Moon. */
export type MoonPhase = "new" | "firstQuarter" | "full" | "lastQuarter";
const PHASES: readonly MoonPhase[] = ["new", "firstQuarter", "full", "lastQuarter"];

/** The Julian Day in UT of a Julian Ephemeris Day: ΔT taken at the UT moment, which two rounds find to a microsecond. */
function universal(jde: JulianEphemerisDay): JulianDay {
    let jd = jde - deltaT(jde) / 86_400;
    jd = jde - deltaT(jd) / 86_400;
    return jde - deltaT(jd) / 86_400;
}

/** The moment near `guess` (TT) at which the elongation in longitude reaches `target` degrees, by Newton's method. */
function phaseNear(
    elongationInLongitude: (jde: JulianEphemerisDay) => number,
    guess: JulianEphemerisDay,
    target: number,
) {
    let jde = guess;
    for (let i = 0; i < 30; i++) {
        const step =
            ((normalizeDegrees(elongationInLongitude(jde) - target + 180) - 180) / 360) * moon.MEAN_SYNODIC_MONTH;
        jde -= step;
        if (Math.abs(step) < 1e-8) break;
    }
    return jde;
}

/** Phase `q` (0 new to 3 last quarter) of lunation `k` counted from `moon.MEAN_NEW_MOON`, in UT. */
function phaseOf(elongationInLongitude: (jde: JulianEphemerisDay) => number, k: number, q: number): JulianDay {
    return universal(
        phaseNear(elongationInLongitude, moon.MEAN_NEW_MOON + (k + q / 4) * moon.MEAN_SYNODIC_MONTH, q * 90),
    );
}

/** The lunation whose mean new moon is the last before `jd` (UT). */
const lunationBefore = (jd: JulianDay) => Math.floor((jd - moon.MEAN_NEW_MOON) / moon.MEAN_SYNODIC_MONTH);

function nextPhaseOf(
    elongationInLongitude: (jde: JulianEphemerisDay) => number,
    after: AstronomicalTime | Date,
    phase?: MoonPhase,
): { phase: MoonPhase; time: Date } {
    const start = asDate(after);
    const quarters = phase === undefined ? [0, 1, 2, 3] : [PHASES.indexOf(phase)];
    // The true phase strays from the mean one by up to some 14 hours, so the search starts a lunation early.
    const k0 = lunationBefore(julianDay(start)) - 1;
    for (let k = k0; k < k0 + 3; k++) {
        for (const q of quarters) {
            const date = dateAfter(phaseOf(elongationInLongitude, k, q), start);
            if (date) return { phase: PHASES[q] as MoonPhase, time: date };
        }
    }
    return { phase: phase ?? "new", time: new Date(Number.NaN) };
}

/**
 * The Moon's next principal phase after `after`, or the next of `phase`, as a `Date` with its name: the moments the
 * Moon's geocentric apparent longitude runs 0°, 90°, 180° and 270° ahead of the Sun's (`moon.elongationInLongitude`),
 * as Meeus ch. 49 and the almanacs define new moon, first quarter, full moon and last quarter. Found on the library's
 * own elongation in longitude, to a second: within 40 s of Meeus ch. 49's series from 1900 to 2100, and within 50 s of
 * NASA's tables of 2001 to 2030, which give the minute.
 */
export function nextPhase(after: AstronomicalTime | Date, phase?: MoonPhase): { phase: MoonPhase; time: Date } {
    return nextPhaseOf(moon.elongationInLongitude, after, phase);
}

/** Approximation of {@link nextPhase}, from the approximate chain: within 10 minutes from 1900 to 2100. */
export function nextPhaseApprox(after: AstronomicalTime | Date, phase?: MoonPhase): { phase: MoonPhase; time: Date } {
    return nextPhaseOf(moon.elongationInLongitudeApprox, after, phase);
}

/** The principal phases of one lunation, new moon to new moon, as `Date`s. */
export interface Lunation {
    newMoon: Date;
    firstQuarter: Date;
    fullMoon: Date;
    lastQuarter: Date;
    nextNewMoon: Date;
}

function lunationOf(
    elongationInLongitude: (jde: JulianEphemerisDay) => number,
    time: AstronomicalTime | Date,
): Lunation {
    const jd = julianDay(asDate(time));
    let k = lunationBefore(jd) + 1;
    while (phaseOf(elongationInLongitude, k, 0) > jd) k--;
    const date = (kk: number, q: number) => dateFromJulianDay(phaseOf(elongationInLongitude, kk, q));
    return {
        newMoon: date(k, 0),
        firstQuarter: date(k, 1),
        fullMoon: date(k, 2),
        lastQuarter: date(k, 3),
        nextNewMoon: date(k + 1, 0),
    };
}

/** The lunation `time` falls in: its new moon at or before `time`, its quarters and full moon, and the next new moon, as
 *  {@link nextPhase} defines them. */
export function lunation(time: AstronomicalTime | Date): Lunation {
    return lunationOf(moon.elongationInLongitude, time);
}

/** Approximation of {@link lunation}, from the approximate chain. */
export function lunationApprox(time: AstronomicalTime | Date): Lunation {
    return lunationOf(moon.elongationInLongitudeApprox, time);
}

// Eclipses.

/** How far an eclipse of the Moon reaches into Earth's shadow. */
export type LunarEclipseKind = "penumbral" | "partial" | "total";
const LUNAR_KINDS: readonly LunarEclipseKind[] = ["penumbral", "partial", "total"];

/** An eclipse of the Moon, as NASA's catalog gives it, the shadow enlarged after Danjon (see `eclipse.lunar`). */
export interface LunarEclipse {
    kind: LunarEclipseKind;
    /** Greatest eclipse: the Moon's center closest to the shadow's axis. */
    greatest: Date;
    /** The umbral magnitude at greatest eclipse: 1 or more total, above 0 partial, below 0 penumbral. */
    umbralMagnitude: number;
    /** The penumbral magnitude at greatest eclipse. */
    penumbralMagnitude: number;
    /** The contacts with the penumbra (p1, p4) and the umbra (u1 to u4): where the magnitudes cross 0 and 1. The umbra's
     *  are null where the eclipse does not reach them. */
    contacts: { p1: Date; u1: Date | null; u2: Date | null; u3: Date | null; u4: Date | null; p4: Date };
}

/** Which eclipses to look for: the least kind that counts, "partial" by default, and how many years ahead (or back),
 *  100 by default. */
export interface EclipseSearchOptions {
    least?: LunarEclipseKind;
    withinYears?: number;
}

/** The Moon's mean argument of latitude at a mean syzygy: with |sin F| above this, the Moon passes too far from the
 *  node for any eclipse. Every eclipse of NASA's catalogs, 2001 to 2100, is within 0.347; this leaves room for an
 *  observer's larger parallax at height. */
const ECLIPSE_LIMIT = 0.4;

/** The least of `f` on [a, b] by golden section, to 1e-7 days, `f` having one minimum there. */
function minimum(f: (jd: number) => number, a: number, b: number): number {
    const g = (Math.sqrt(5) - 1) / 2;
    let c = b - g * (b - a);
    let d = a + g * (b - a);
    let [fc, fd] = [f(c), f(d)];
    while (b - a > 1e-7) {
        if (fc < fd) {
            [b, d, fd] = [d, c, fc];
            c = b - g * (b - a);
            fc = f(c);
        } else {
            [a, c, fc] = [c, d, fd];
            d = a + g * (b - a);
            fd = f(d);
        }
    }
    return (a + b) / 2;
}

/** The root of `f` between `a` and `b`, either way round, where it changes sign, or null without a change. */
function root(f: (jd: number) => number, a: number, b: number): JulianDay | null {
    if (b < a) [a, b] = [b, a];
    const [fa, fb] = [f(a), f(b)];
    if (fa === 0) return a;
    if (Math.sign(fa) === Math.sign(fb)) return null;
    return fa < 0 ? bisect(f, a, b) : bisect((t) => -f(t), a, b);
}

type LunarState = (jde: JulianEphemerisDay) => eclipse.LunarEclipseState;

/** The lunar eclipse of lunation `k`'s full moon, if any, in UT. */
function lunarEclipseOf(
    lunar: LunarState,
    elongationInLongitude: (jde: JulianEphemerisDay) => number,
    k: number,
): LunarEclipse | null {
    const mean = moon.MEAN_NEW_MOON + (k + 0.5) * moon.MEAN_SYNODIC_MONTH;
    if (Math.abs(Math.sin((moon.meanArgumentOfLatitude(mean) * Math.PI) / 180)) > ECLIPSE_LIMIT) return null;
    const full = phaseNear(elongationInLongitude, mean, 180);
    const greatestTT = minimum((t) => lunar(t).axisOffsetKm, full - 0.25, full + 0.25);
    const state = lunar(greatestTT);
    if (state.penumbralMagnitude <= 0) return null;
    const kind = state.umbralMagnitude >= 1 ? "total" : state.umbralMagnitude > 0 ? "partial" : "penumbral";
    // A contact where a magnitude crosses its level, on the way in (before greatest) or out.
    const contact = (level: number, magnitude: (s: eclipse.LunarEclipseState) => number, out: boolean) => {
        const f = (t: JulianEphemerisDay) => magnitude(lunar(t)) - level;
        const tt = out ? root(f, greatestTT + 0.3, greatestTT) : root(f, greatestTT - 0.3, greatestTT);
        return tt === null ? null : dateFromJulianDay(universal(tt));
    };
    const umbral = (s: eclipse.LunarEclipseState) => s.umbralMagnitude;
    const penumbral = (s: eclipse.LunarEclipseState) => s.penumbralMagnitude;
    const p1 = contact(0, penumbral, false) as Date;
    const p4 = contact(0, penumbral, true) as Date;
    return {
        kind,
        greatest: dateFromJulianDay(universal(greatestTT)),
        umbralMagnitude: state.umbralMagnitude,
        penumbralMagnitude: state.penumbralMagnitude,
        contacts: {
            p1,
            u1: kind === "penumbral" ? null : contact(0, umbral, false),
            u2: kind === "total" ? contact(1, umbral, false) : null,
            u3: kind === "total" ? contact(1, umbral, true) : null,
            u4: kind === "penumbral" ? null : contact(0, umbral, true),
            p4,
        },
    };
}

function searchLunar(
    fn: string,
    lunar: LunarState,
    elongationInLongitude: (jde: JulianEphemerisDay) => number,
    from: AstronomicalTime | Date,
    { least = "partial", withinYears = 100 }: EclipseSearchOptions,
    backwards: boolean,
): LunarEclipse | null {
    checkWindow(fn, "withinYears", withinYears);
    const start = asDate(from);
    const k0 = lunationBefore(julianDay(start));
    if (!Number.isFinite(k0)) return null;
    const lunations = Math.ceil((withinYears * 365.25) / moon.MEAN_SYNODIC_MONTH) + 2;
    for (let i = 0; i <= lunations; i++) {
        const k = backwards ? k0 + 1 - i : k0 - 1 + i;
        const found = lunarEclipseOf(lunar, elongationInLongitude, k);
        if (!found || LUNAR_KINDS.indexOf(found.kind) < LUNAR_KINDS.indexOf(least)) continue;
        const t = found.greatest.getTime() - start.getTime();
        if (Math.abs(t) > withinYears * 365.25 * 86_400_000) return null;
        if (backwards ? t < 0 : t > 0) return found;
    }
    return null;
}

/**
 * The next eclipse of the Moon after `after`, of at least the kind `options.least` ("partial" by default), or null with
 * none within `options.withinYears` (100). By `eclipse.lunar`, the shadow enlarged after Danjon as NASA's catalog takes
 * it: all 228 eclipses of 2001 to 2100 of the catalog's kind, the magnitudes within 0.003, greatest eclipse within 20 s.
 * Whether it is seen from a place is whether the Moon is up then.
 */
export function nextLunar(after: AstronomicalTime | Date, options: EclipseSearchOptions = {}): LunarEclipse | null {
    return searchLunar(
        "eclipse.nextLunar",
        eclipse.lunarEclipseState,
        moon.elongationInLongitude,
        after,
        options,
        false,
    );
}

/** Approximation of {@link nextLunar}, from the approximate chain: greatest eclipse within some 6 minutes, and a
 *  shallow eclipse may come out of another kind. */
export function nextLunarApprox(
    after: AstronomicalTime | Date,
    options: EclipseSearchOptions = {},
): LunarEclipse | null {
    return searchLunar(
        "eclipse.nextLunar",
        eclipse.lunarEclipseStateApprox,
        moon.elongationInLongitudeApprox,
        after,
        options,
        false,
    );
}

/** The last eclipse of the Moon before `before`, as {@link nextLunar} finds them. */
export function previousLunar(
    before: AstronomicalTime | Date,
    options: EclipseSearchOptions = {},
): LunarEclipse | null {
    return searchLunar(
        "eclipse.previousLunar",
        eclipse.lunarEclipseState,
        moon.elongationInLongitude,
        before,
        options,
        true,
    );
}

/** Approximation of {@link previousLunar}, from the approximate chain. */
export function previousLunarApprox(
    before: AstronomicalTime | Date,
    options: EclipseSearchOptions = {},
): LunarEclipse | null {
    return searchLunar(
        "eclipse.previousLunar",
        eclipse.lunarEclipseStateApprox,
        moon.elongationInLongitudeApprox,
        before,
        options,
        true,
    );
}

/** How the Moon covers the Sun at the maximum, for one place. */
export type SolarEclipseKind = "partial" | "annular" | "total";

/** An eclipse of the Sun as seen from one place. */
export interface SolarEclipse {
    kind: SolarEclipseKind;
    /** The maximum: the least topocentric separation of the two centers while the Sun's upper limb is above the visible
     *  horizon. */
    maximum: Date;
    /** The magnitude at the maximum, as `eclipse.solar` gives it: the fraction of the Sun's diameter covered. */
    magnitude: number;
    /** When the discs touch from outside (c1, c4) and from inside (c2, c3, null for a partial eclipse), the Sun up or
     *  not: an eclipse may begin before sunrise or end after sunset. */
    contacts: { c1: Date; c2: Date | null; c3: Date | null; c4: Date };
    /** The Sun's true altitude at the maximum, in degrees. */
    sunAltitudeAtMaximum: number;
}

interface SolarChain {
    state: typeof eclipse.solarEclipseState;
    sun: Body;
    elongationInLongitude: (jde: JulianEphemerisDay) => number;
    sunRadius: (jde: JulianEphemerisDay) => number;
    moonRadius: (time: AstronomicalTime | Date, observer: Observer) => number;
}

const solarChain = (): SolarChain => ({
    state: eclipse.solarEclipseState,
    sun: sunBody(),
    elongationInLongitude: moon.elongationInLongitude,
    sunRadius: (jde) => sun.angularDiameter(jde) / 2,
    moonRadius: (t, o) => moon.topocentricAngularDiameter(t, o) / 2,
});

const solarChainApprox = (): SolarChain => ({
    state: eclipse.solarEclipseStateApprox,
    sun: sunBodyApprox(),
    elongationInLongitude: moon.elongationInLongitudeApprox,
    sunRadius: (jde) => sun.angularDiameterApprox(jde) / 2,
    moonRadius: (t, o) => moon.topocentricAngularDiameterApprox(t, o) / 2,
});

/** The solar eclipse of lunation `k`'s new moon at the place, if any part of it is seen there. */
function solarEclipseOf(chain: SolarChain, k: number, observer: Observer): SolarEclipse | null {
    const mean = moon.MEAN_NEW_MOON + k * moon.MEAN_SYNODIC_MONTH;
    if (Math.abs(Math.sin((moon.meanArgumentOfLatitude(mean) * Math.PI) / 180)) > ECLIPSE_LIMIT) return null;
    const conjunction = universal(phaseNear(chain.elongationInLongitude, mean, 0));
    const radii = (jd: JulianDay) => {
        const time = at(jd);
        return { s: chain.sunRadius(julianEphemerisDay(jd)), m: chain.moonRadius(time, observer), time };
    };
    // Outside the discs' touching, positive; the parallax moves the place's conjunction by hours from Earth's center's.
    const outer = (jd: JulianDay) => {
        const { s, m, time } = radii(jd);
        return chain.state(time, observer).separation - (s + m);
    };
    let best = conjunction;
    let bestValue = Number.POSITIVE_INFINITY;
    for (let jd = conjunction - 0.3; jd <= conjunction + 0.3; jd += 1 / 144) {
        const value = outer(jd);
        if (value < bestValue) [best, bestValue] = [jd, value];
    }
    if (bestValue > 0.05) return null;
    const closest = minimum(outer, best - 1 / 144, best + 1 / 144);
    if (outer(closest) >= 0) return null;
    const c1 = root(outer, closest - 0.3, closest) as JulianDay;
    const c4 = root(outer, closest + 0.3, closest) as JulianDay;

    // The Sun's upper limb against the visible horizon, positive while it is up.
    const horizon = earth.visibleHorizonTrueAltitude({ heightM: observer.heightM ?? 0 });
    const up = (jd: JulianDay) => chain.sun.altitude(jd, observer) + chain.sun.semidiameter(jd, observer) - horizon;
    let maximum: JulianDay | null = up(closest) > 0 ? closest : null;
    if (maximum === null) {
        // Seen only in part: the deepest moment seen is a sunrise or sunset within the eclipse.
        const edges: JulianDay[] = [];
        for (let jd = c1; jd < c4; jd += 1 / 288) {
            const next = Math.min(jd + 1 / 288, c4);
            const edge = root(up, jd, next);
            if (edge !== null) edges.push(edge);
        }
        if (up(c1) > 0) edges.push(c1);
        if (up(c4) > 0) edges.push(c4);
        if (edges.length === 0) return null;
        maximum = edges.reduce((a, b) => (outer(a) <= outer(b) ? a : b));
    }
    const { s, m, time } = radii(maximum);
    const state = chain.state(time, observer);
    const kind = state.separation <= m - s ? "total" : state.separation <= s - m ? "annular" : "partial";
    // Inside the discs' touching from within, negative.
    const inner = (jd: JulianDay) => {
        const r = radii(jd);
        return chain.state(r.time, observer).separation - Math.abs(r.s - r.m);
    };
    const central = inner(closest) < 0;
    const c2 = central ? root(inner, c1, closest) : null;
    const c3 = central ? root(inner, c4, closest) : null;
    return {
        kind,
        maximum: dateFromJulianDay(maximum),
        magnitude: state.magnitude,
        contacts: {
            c1: dateFromJulianDay(c1),
            c2: c2 === null ? null : dateFromJulianDay(c2),
            c3: c3 === null ? null : dateFromJulianDay(c3),
            c4: dateFromJulianDay(c4),
        },
        sunAltitudeAtMaximum: chain.sun.altitude(maximum, observer),
    };
}

function searchSolar(
    fn: string,
    chain: SolarChain,
    from: AstronomicalTime | Date,
    observer: Observer,
    { withinYears = 100 }: { withinYears?: number },
    backwards: boolean,
): SolarEclipse | null {
    checkObserver(fn, observer);
    checkWindow(fn, "withinYears", withinYears);
    const start = asDate(from);
    const k0 = lunationBefore(julianDay(start));
    if (!Number.isFinite(k0)) return null;
    const lunations = Math.ceil((withinYears * 365.25) / moon.MEAN_SYNODIC_MONTH) + 2;
    for (let i = 0; i <= lunations; i++) {
        const k = backwards ? k0 + 1 - i : k0 - 1 + i;
        const found = solarEclipseOf(chain, k, observer);
        if (!found) continue;
        const t = found.maximum.getTime() - start.getTime();
        if (Math.abs(t) > withinYears * 365.25 * 86_400_000) return null;
        if (backwards ? t < 0 : t > 0) return found;
    }
    return null;
}

/**
 * The next eclipse of the Sun seen from `observer` after `after`, or null with none within `options.withinYears` (100):
 * any part of it while the Sun's upper limb is above the visible horizon, at any height. The kind and magnitude are the
 * maximum's, the least separation seen; contacts as `SolarEclipse` has them. By `eclipse.solar` on the topocentric
 * Sun and Moon. An eclipse anywhere on Earth, with its path, needs Besselian elements and is not this.
 */
export function nextSolar(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: { withinYears?: number } = {},
): SolarEclipse | null {
    return searchSolar("eclipse.nextSolar", solarChain(), after, observer, options, false);
}

/** Approximation of {@link nextSolar}, from the approximate chain. */
export function nextSolarApprox(
    after: AstronomicalTime | Date,
    observer: Observer,
    options: { withinYears?: number } = {},
): SolarEclipse | null {
    return searchSolar("eclipse.nextSolar", solarChainApprox(), after, observer, options, false);
}

/** The last eclipse of the Sun seen from `observer` before `before`, as {@link nextSolar} finds them. */
export function previousSolar(
    before: AstronomicalTime | Date,
    observer: Observer,
    options: { withinYears?: number } = {},
): SolarEclipse | null {
    return searchSolar("eclipse.previousSolar", solarChain(), before, observer, options, true);
}

/** Approximation of {@link previousSolar}, from the approximate chain. */
export function previousSolarApprox(
    before: AstronomicalTime | Date,
    observer: Observer,
    options: { withinYears?: number } = {},
): SolarEclipse | null {
    return searchSolar("eclipse.previousSolar", solarChainApprox(), before, observer, options, true);
}
