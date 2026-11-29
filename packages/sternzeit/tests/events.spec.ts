// Rising, setting, transit and twilight against IMCCE's Miriade; the phases against NASA's tables; eclipses against
// NASA's Five Millennium Catalogs (see tests/data, each file naming its source).
import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";
import riseSet from "./data/imcce-rise-set-2026.json" with { type: "json" };
import lunarEclipses from "./data/nasa-lunar-eclipses-2001-2100.json" with { type: "json" };
import phases from "./data/nasa-moon-phases-2001-2030.json" with { type: "json" };
import solarEclipses from "./data/nasa-solar-eclipses-2001-2100.json" with { type: "json" };

const rows = (table: { rows: string[] }) => table.rows.map((row) => row.split(" "));

const PLACES: Record<string, precise.Observer> = {
    greenwich: { latitude: 51.4779, longitude: 0 },
    n45: { latitude: 45, longitude: 0 },
    equator: { latitude: 0, longitude: 0 },
    pole: { latitude: 90, longitude: 0 },
};
const HOURS = 3600e3;
const DAYS = 86400e3;
const seconds = (a: Date | null, b: Date) => ((a?.getTime() ?? Number.NaN) - b.getTime()) / 1000;
/** The day count of a catalog's moment in its own time, TT or UT1, whichever side of 20 May 2027 it falls on. */
const dayCount = (at: Date) => 2440587.5 + at.getTime() / DAYS;

// Miriade times the disc's center on a horizon with 36.6' of refraction, Bennett's 34.48' scaled up by the pressure.
const MIRIADE = { limb: "center", pressureHPa: (1010 * 36.6) / 34.48 } as const;
const TWILIGHTS: Record<string, [number, precise.CrossingDirection]> = {
    "dawn-civil": [precise.sun.CIVIL_TWILIGHT, "rising"],
    "dusk-civil": [precise.sun.CIVIL_TWILIGHT, "setting"],
    "dawn-nautical": [precise.sun.NAUTICAL_TWILIGHT, "rising"],
    "dusk-nautical": [precise.sun.NAUTICAL_TWILIGHT, "setting"],
    "dawn-astronomical": [precise.sun.ASTRONOMICAL_TWILIGHT, "rising"],
    "dusk-astronomical": [precise.sun.ASTRONOMICAL_TWILIGHT, "setting"],
};

test("rising, setting, transit and twilight agree with IMCCE's Miriade to seconds", () => {
    for (const [ns, within, pole] of [
        [precise, 3, 20],
        [approx, 30, 700],
    ] as const) {
        for (const [place, body, kind, at] of rows(riseSet)) {
            const [observer, ref] = [PLACES[place as string] as precise.Observer, new Date(at as string)];
            const from = new Date(ref.getTime() - 3 * HOURS);
            const b = body === "sun" ? ns.sun : ns.moon;
            const got =
                kind === "rising" || kind === "setting"
                    ? b[kind](from, observer, MIRIADE)
                    : kind === "transit-sup"
                      ? b.transit(from, observer)
                      : b.altitudeCrossing(from, observer, ...(TWILIGHTS[kind as string] as [number, "rising"]));
            const limit = place === "pole" && kind !== "transit-sup" ? pole : within;
            expect(Math.abs(seconds(got, ref)), `${place} ${body} ${kind} ${at}`).toBeLessThan(limit);
        }
    }
});

test("by default the upper limb touches the visible horizon, at sea level the almanacs' -50'", () => {
    const observer = PLACES.greenwich as precise.Observer;
    const rise = precise.sun.rising(new Date("2026-03-20T00:00:00Z"), observer) as Date;
    const s = precise.sun.angularDiameter(precise.julianEphemerisDay(rise)) / 2;
    const altitude = precise.sun.horizontalPosition(rise, observer).altitude;
    expect(Math.abs((altitude + s) * 60 + 34.48)).toBeLessThan(0.01);
    expect(Math.abs(altitude * 60 + 50.5)).toBeLessThan(0.3);
    // The upper limb comes up earlier than the center does.
    const center = precise.sun.rising(new Date("2026-03-20T00:00:00Z"), observer, { limb: "center" }) as Date;
    expect(seconds(center, rise)).toBeGreaterThan(60);
});

test("at the pole the Sun rises and sets once a year, and the searches skip the polar day and night", () => {
    const pole = PLACES.pole as precise.Observer;
    // Miriade's sunset of 2026 at the North Pole, 2026-09-24 13:33:25, found from midsummer.
    const set = precise.sun.setting(new Date("2026-06-21T00:00:00Z"), pole, MIRIADE);
    expect(Math.abs(seconds(set, new Date("2026-09-24T13:33:25Z")))).toBeLessThan(20);
    expect(precise.sun.setting(new Date("2026-06-21T00:00:00Z"), pole, { withinDays: 30 })).toBeNull();
    // From midwinter the next sunrise is the one of March, some 88 days on; from midsummer, the next year's.
    const rise = precise.sun.rising(new Date("2026-12-21T00:00:00Z"), pole) as Date;
    expect(rise.getTime()).toBeGreaterThan(new Date("2027-03-15T00:00:00Z").getTime());
    expect(rise.getTime()).toBeLessThan(new Date("2027-03-21T00:00:00Z").getTime());
    expect(precise.sun.rising(new Date("2026-06-21T00:00:00Z"), pole)?.getUTCFullYear()).toBe(2027);
    // Twilight at Greenwich never ends on a midsummer night: the next astronomical dusk is weeks away.
    const dusk = precise.sun.altitudeCrossing(
        new Date("2026-06-21T12:00:00Z"),
        PLACES.greenwich as precise.Observer,
        -18,
        "setting",
    );
    expect(seconds(dusk, new Date("2026-06-21T12:00:00Z")) / 86400).toBeGreaterThan(20);
});

// A ray traced through the standard atmosphere (the correctness audit of 2026-11-28) puts the upper limb's sunset at
// 45° N 0° E on 2026-03-20 at these moments, on the library's own Sun.
test("sunset holds at any height, within seconds of the traced ray", () => {
    for (const [heightM, traced] of [
        [1, "18:12:27"],
        [10_000, "18:32:03"],
        [408_000, "20:11:33"],
    ] as const) {
        const set = precise.sun.setting(new Date("2026-03-20T12:00:00Z"), { latitude: 45, longitude: 0, heightM });
        expect(Math.abs(seconds(set, new Date(`2026-03-20T${traced}Z`)))).toBeLessThan(15);
    }
});

test("rising and setting alternate, and none is found twice", () => {
    const observer = { latitude: 52.5, longitude: 13.4 };
    for (const body of [precise.sun, precise.moon]) {
        let t = new Date("2026-01-01T00:00:00Z");
        for (let i = 0; i < 40; i++) {
            const rise = body.rising(t, observer) as Date;
            const set = body.setting(t, observer) as Date;
            expect(rise.getTime()).toBeGreaterThan(t.getTime());
            t = rise < set ? rise : set;
            const next = rise < set ? body.setting(t, observer) : body.rising(t, observer);
            expect((next as Date).getTime()).toBeGreaterThan(t.getTime());
        }
    }
});

// NASA's times are UT to the minute; the library's Moon is Meeus' series, some 30 s.
test("the phases agree with NASA's tables, and a lunation holds them in order", () => {
    for (const [ns, within] of [
        [precise, 50],
        [approx, 540],
    ] as const) {
        for (const [at, phase] of rows(phases)) {
            const ref = new Date(at as string);
            const got = ns.moon.nextPhase(new Date(ref.getTime() - 3 * DAYS), phase as precise.MoonPhase);
            expect(Math.abs(seconds(got.time, ref)), `${phase} ${at}`).toBeLessThan(within);
        }
    }
    const lunation = precise.moon.lunation(new Date("2026-11-29T00:00:00Z"));
    const order = [
        lunation.newMoon,
        lunation.firstQuarter,
        lunation.fullMoon,
        lunation.lastQuarter,
        lunation.nextNewMoon,
    ];
    for (let i = 1; i < order.length; i++) expect((order[i] as Date) > (order[i - 1] as Date)).toBe(true);
    expect(lunation.newMoon <= new Date("2026-11-29T00:00:00Z")).toBe(true);
    expect(lunation.nextNewMoon > new Date("2026-11-29T00:00:00Z")).toBe(true);
    expect(precise.moon.nextPhase(lunation.newMoon)).toEqual({ phase: "firstQuarter", time: lunation.firstQuarter });
});

const KINDS: Record<string, precise.LunarEclipseKind> = { N: "penumbral", P: "partial", T: "total" };

test("every lunar eclipse of 2001 to 2100 is NASA's: kind, magnitudes, greatest eclipse and durations", () => {
    for (const [at, dt, type, pen, um, penumbral, partial, total] of rows(lunarEclipses)) {
        const tt = new Date(`${at}Z`);
        const got = precise.eclipse.nextLunar(new Date(tt.getTime() - 2 * DAYS), { least: "penumbral" });
        if (!got) throw new Error(`none near ${at}`);
        const label = `${at} (ΔT ${dt} s)`;
        expect(got.kind, label).toBe(KINDS[type as string]);
        expect(Math.abs(got.umbralMagnitude - Number(um)), label).toBeLessThan(0.003);
        expect(Math.abs(got.penumbralMagnitude - Number(pen)), label).toBeLessThan(0.003);
        // In TT, as the catalog gives it, so that the two ΔT after today do not enter.
        const greatest = (precise.julianEphemerisDay(got.greatest) - dayCount(tt)) * 86400;
        expect(Math.abs(greatest), label).toBeLessThan(20);
        const minutes = (a: Date | null, b: Date | null) => ((b as Date).getTime() - (a as Date).getTime()) / 60e3;
        const c = got.contacts;
        expect(Math.abs(minutes(c.p1, c.p4) - Number(penumbral)), label).toBeLessThan(3);
        if (partial !== "-") expect(Math.abs(minutes(c.u1, c.u4) - Number(partial)), label).toBeLessThan(1);
        else expect(c.u1).toBeNull();
        if (total !== "-") expect(Math.abs(minutes(c.u2, c.u3) - Number(total)), label).toBeLessThan(1);
        else expect(c.u2).toBeNull();
    }
});

test("the lunar search goes forward and back, and skips what is less than asked for", () => {
    const after = new Date("2026-01-01T00:00:00Z");
    const next = precise.eclipse.nextLunar(after) as precise.LunarEclipse;
    // 2026-03-03, total (NASA: 11:34:52 TD).
    expect(next.kind).toBe("total");
    expect(next.greatest.toISOString().slice(0, 10)).toBe("2026-03-03");
    expect((precise.eclipse.previousLunar(next.greatest) as precise.LunarEclipse).greatest < next.greatest).toBe(true);
    expect(precise.eclipse.nextLunar(next.greatest, { least: "total" })?.kind).toBe("total");
    expect(precise.eclipse.nextLunar(after, { withinYears: 0.1 })).toBeNull();
    // The approximate entry finds the same eclipses but for a few of the shallowest.
    let same = 0;
    for (const [at, , type] of rows(lunarEclipses)) {
        const tt = new Date(`${at}Z`);
        const got = approx.eclipse.nextLunar(new Date(tt.getTime() - 2 * DAYS), { least: "penumbral" });
        if (got && got.kind === KINDS[type as string] && Math.abs(seconds(got.greatest, tt)) < 900) same++;
    }
    expect(same).toBeGreaterThanOrEqual(218);
});

test("from the catalog's point of greatest eclipse, every solar eclipse of 2001 to 2100 is seen as NASA has it", () => {
    for (const [at, dt, type, , lat, lon, alt, width, duration] of rows(solarEclipses)) {
        const ut = new Date(new Date(`${at}Z`).getTime() - Number(dt) * 1000);
        // The catalog gives the place to a degree only, up to 80 km off the point of greatest eclipse.
        const observer = { latitude: Number(lat), longitude: Number(lon) };
        const got = precise.eclipse.nextSolar(new Date(ut.getTime() - 2 * DAYS), observer, { withinYears: 0.1 });
        const label = `${at} at ${lat}, ${lon}`;
        if (!got) throw new Error(`none for ${label}`);
        // In UT1, as the catalog's TD less its ΔT is: from 20 May 2027 the `Date` found is UTC.
        expect(Math.abs(precise.julianDayFromDate(got.maximum) - dayCount(ut)) * 86400, label).toBeLessThan(180);
        expect(Math.abs(got.sunAltitudeAtMaximum - Number(alt)), label).toBeLessThan(1.1);
        expect(got.contacts.c1 < got.maximum && got.maximum < got.contacts.c4, label).toBe(true);
        // Central where the path is wide enough for the degree's offset: the kind and the central duration.
        if (width !== "-" && Number(width) >= 200 && (type?.[0] === "T" || type?.[0] === "A")) {
            expect(got.kind, label).toBe(type?.[0] === "T" ? "total" : "annular");
            const [m, s] = (duration as string).split(/[ms]/).map(Number);
            const central = seconds(got.contacts.c3, got.contacts.c2 as Date);
            expect(Math.abs(central - ((m as number) * 60 + (s as number))), label).toBeLessThan(60);
        }
    }
});

test("a solar eclipse partly below the horizon has its maximum at sunrise or sunset", () => {
    // 2026-08-12, total over Spain at sunset: at Greenwich the Sun sets while the Moon still covers part of it.
    const greenwich = PLACES.greenwich as precise.Observer;
    const got = precise.eclipse.nextSolar(new Date("2026-08-01T00:00:00Z"), greenwich) as precise.SolarEclipse;
    expect(got.maximum.toISOString().slice(0, 10)).toBe("2026-08-12");
    expect(got.kind).toBe("partial");
    expect(got.contacts.c2).toBeNull();
    const set = precise.sun.setting(new Date("2026-08-12T12:00:00Z"), greenwich) as Date;
    if (got.contacts.c4 > set) expect(Math.abs(seconds(got.maximum, set))).toBeLessThan(2);
    expect((precise.eclipse.previousSolar(got.maximum, greenwich) as precise.SolarEclipse).maximum < got.maximum).toBe(
        true,
    );
});

test("a moment that is none gives null or an invalid Date, and every search ends", () => {
    const nothing = Number.NaN as unknown as Date;
    const observer = PLACES.n45 as precise.Observer;
    expect(precise.sun.rising(nothing, observer)).toBeNull();
    expect(Number.isNaN(precise.moon.transit(nothing, observer).getTime())).toBe(true);
    expect(Number.isNaN(precise.moon.nextPhase(nothing).time.getTime())).toBe(true);
    expect(precise.eclipse.nextLunar(nothing)).toBeNull();
});
