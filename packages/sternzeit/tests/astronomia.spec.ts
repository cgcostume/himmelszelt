// Cross-check of sternzeit (S) against astronomia (A, https://github.com/commenthol/astronomia), an independent
// JavaScript implementation of Meeus. Compared at about 750 moments from 1900 to 2100, 97.3 days apart: a step that
// no lunar month or year divides, so the moments fall on every phase and season. Each tolerance names what, besides
// rounding, still differs.
import { expect, test } from "@playwright/test";
import * as A from "astronomia";
import vsop87Bearth from "astronomia/data/vsop87Bearth";
import vsop87Dearth from "astronomia/data/vsop87Dearth";
import vsop87Djupiter from "astronomia/data/vsop87Djupiter";
import vsop87Dmars from "astronomia/data/vsop87Dmars";
import vsop87Dmercury from "astronomia/data/vsop87Dmercury";
import vsop87Dsaturn from "astronomia/data/vsop87Dsaturn";
import vsop87Dvenus from "astronomia/data/vsop87Dvenus";
import * as X from "../src/approx.js";
import { observerGeocentric } from "../src/coords.js";
import vsop87 from "../src/data/vsop87.json" with { type: "json" };
import * as S from "../src/index.js";

const R = 180 / Math.PI;
const D = Math.PI / 180;
const ARCSEC = 1 / 3600;
const AU_KM = 149597870;

/** Signed difference of two angles in degrees, wrapped into [-180, 180). */
const angle = (a: number, b: number) => ((((a - b) % 360) + 540) % 360) - 180;

const samples: number[] = [];
for (let jd = 2415020.5; jd < 2488069.5; jd += 97.3) samples.push(jd);

test("nutation and obliquity agree (table 22.A, 22.3)", () => {
    for (const jd of samples) {
        const [dpsi, deps] = A.nutation.nutation(jd);
        expect(Math.abs(S.earth.longitudeNutation(jd) - dpsi * R)).toBeLessThan(1e-6 * ARCSEC);
        expect(Math.abs(S.earth.obliquityNutation(jd) - deps * R)).toBeLessThan(1e-6 * ARCSEC);
        expect(Math.abs(S.earth.meanObliquity(jd) - A.nutation.meanObliquityLaskar(jd) * R)).toBeLessThan(1e-9);
    }
});

test("mean and apparent sidereal time agree (12.4, 12.2)", () => {
    for (const jd of samples) {
        const time = S.fromJulianDay(jd);
        // 12.4 in degrees here, 12.2 in seconds of time there: the same expression, rounded differently.
        expect(Math.abs(angle(S.siderealTime(time), A.sidereal.mean(jd) / 240))).toBeLessThan(0.01 * ARCSEC);
        expect(Math.abs(angle(S.apparentSiderealTime(time), A.sidereal.apparent(jd) / 240))).toBeLessThan(
            0.01 * ARCSEC,
        );
    }
});

test("the Sun's low accuracy elements agree (chapter 25)", () => {
    for (const jd of samples) {
        const T = (jd - S.J2000) / 36525;
        // The mean anomaly comes from 47.3 here and from 25.3 there.
        const chain = S.normalizeDegrees(S.sun.meanLongitude(jd) + S.sun.equationOfCenter(jd));
        expect(Math.abs(angle(chain, A.solar.trueLongitude(T).lon * R))).toBeLessThan(0.001 * ARCSEC);
        expect(S.earth.orbitEccentricity(jd)).toBeCloseTo(A.solar.eccentricity(T), 12);
    }
});

test("the Sun agrees with the whole VSOP87 to the truncation (chapter 25's higher accuracy method)", () => {
    const earth = new A.planetposition.Planet(vsop87Dearth);
    for (const jd of samples) {
        const geometric = A.solar.trueVSOP87(earth, jd);
        expect(Math.abs(angle(S.sun.trueLongitude(jd), geometric.lon * R))).toBeLessThan(0.6 * ARCSEC);
        expect(Math.abs(S.sun.distance(jd) / S.ASTRONOMICAL_UNIT_KM - geometric.range)).toBeLessThan(2.1e-6);
        const lat = S.sun.apparentEclipticalPosition(jd).latitude;
        expect(Math.abs(lat - geometric.lat * R)).toBeLessThan(0.3 * ARCSEC);
        const ours = S.sun.apparentPosition(jd);
        const theirs = A.solar.apparentEquatorialVSOP87(earth, jd);
        expect(Math.abs(angle(ours.rightAscension, theirs.ra * R)) * Math.cos(ours.declination * D)).toBeLessThan(
            0.6 * ARCSEC,
        );
        expect(Math.abs(ours.declination - theirs.dec * R)).toBeLessThan(0.6 * ARCSEC);
    }
});

test("the VSOP87 terms are astronomia's, term for term", () => {
    const theirs = vsop87Dearth as unknown as Record<"L" | "B" | "R", Record<string, number[][]>>;
    for (const coordinate of ["L", "B", "R"] as const) {
        vsop87.series[coordinate].forEach((terms, power) => {
            const all = theirs[coordinate][String(power)] ?? [];
            for (const term of terms) {
                const match = all.find(([a, b, c]) => a === term[0] && b === term[1] && c === term[2]);
                expect(match, `${coordinate}${power} ${term}`).toBeDefined();
            }
        });
    }
});

test("the Moon agrees (chapter 47)", () => {
    for (const jd of samples) {
        const theirs = A.moonposition.position(jd);
        const ours = S.moon.eclipticalPosition(jd);
        expect(Math.abs(angle(ours.longitude, theirs.lon * R))).toBeLessThan(0.0001 * ARCSEC);
        expect(Math.abs(ours.latitude - theirs.lat * R)).toBeLessThan(0.0001 * ARCSEC);
        expect(Math.abs(S.moon.distance(jd) - theirs.range)).toBeLessThan(0.001);
        // Earth's equatorial radius is 6378.14 km here and 6378.137 km there.
        const parallax = A.moonposition.parallax(theirs.range) * R;
        expect(Math.abs(S.moon.equatorialHorizontalParallax(jd) - parallax)).toBeLessThan(0.01 * ARCSEC);
    }
});

test("the observer's place and the topocentric Moon agree (chapter 11, 40.2, 40.3)", () => {
    const [latitude, longitude, height] = [52.5, 13.4, 1500];
    const [rhoSinPhi, rhoCosPhi] = A.globe.Earth76.parallaxConstants(latitude * D, height);
    const ours = observerGeocentric(latitude, height);
    // Meeus prints b/a rounded to 0.99664719, astronomia derives it from the flattening: 2 cm apart.
    expect(Math.abs(ours.rhoSinPhi - rhoSinPhi)).toBeLessThan(1e-8);
    expect(Math.abs(ours.rhoCosPhi - rhoCosPhi)).toBeLessThan(1e-8);

    for (const jd of samples) {
        const time = S.fromJulianDay(jd);
        const jde = S.julianEphemerisDay(time);
        const geocentric = S.moon.apparentPosition(jde);
        const c = new A.base.Coord(
            geocentric.rightAscension * D,
            geocentric.declination * D,
            S.moon.distance(jde) / AU_KM,
        );
        // Meeus counts longitudes positive west. The parallax comes from 8.794" at 1 AU there, the radius here.
        const theirs = A.parallax.topocentric(c, rhoSinPhi, rhoCosPhi, -longitude * D, jd);
        const topocentric = S.moon.topocentricPosition(time, { latitude, longitude, heightM: height });
        expect(Math.abs(angle(topocentric.rightAscension, theirs.ra * R))).toBeLessThan(0.1 * ARCSEC);
        expect(Math.abs(topocentric.declination - theirs.dec * R)).toBeLessThan(0.1 * ARCSEC);
    }
});

test("the Moon's phase angle and parallactic angle agree (48.2, 48.3, 14.1)", () => {
    const [latitude, longitude] = [52.5, 13.4];
    for (const jd of samples) {
        const moon = S.moon.apparentPosition(jd);
        const sun = S.sun.apparentPosition(jd);
        const cMoon = new A.base.Coord(moon.rightAscension * D, moon.declination * D, S.moon.distance(jd));
        const cSun = new A.base.Coord(sun.rightAscension * D, sun.declination * D, S.sun.distance(jd));
        expect(Math.abs(S.moon.phaseAngle(jd) - A.moonillum.phaseAngleEquatorial(cMoon, cSun) * R)).toBeLessThan(1e-9);

        const time = S.fromJulianDay(jd);
        const at = S.moon.topocentricPosition(time, { latitude, longitude });
        const hourAngle = (S.apparentSiderealTime(time) + longitude - at.rightAscension) * D;
        const theirs = A.parallactic.parallacticAngle(latitude * D, at.declination * D, hourAngle) * R;
        expect(Math.abs(angle(S.moon.parallacticAngle(time, { latitude, longitude }), theirs))).toBeLessThan(1e-9);
    }
});

test("the Moon's librations and axis agree (chapter 53)", () => {
    const earth = new A.planetposition.Planet(vsop87Bearth);
    for (const jd of samples.filter((_, i) => i % 5 === 0)) {
        const [selenographic, P] = A.moon.physical(jd, earth);
        const ours = S.moon.librations(jd);
        expect(Math.abs(angle(ours.longitude, selenographic.lon * R))).toBeLessThan(0.0001);
        expect(Math.abs(ours.latitude - selenographic.lat * R)).toBeLessThan(0.0001);
        expect(Math.abs(angle(S.moon.positionAngleOfAxis(jd), P * R))).toBeLessThan(0.0001);
    }
});

test("refraction agrees, but for the constants that zero it at the zenith (16.3, 16.4)", () => {
    for (const altitude of [0, 1, 5, 15, 45, 89]) {
        const bennett = A.refraction.bennett(altitude * D) * R;
        const saemundsson = A.refraction.saemundsson(altitude * D) * R;
        expect(Math.abs(S.earth.atmosphericRefractionFromApparent(altitude) - bennett)).toBeLessThan(0.1 * ARCSEC);
        expect(Math.abs(S.earth.atmosphericRefraction(altitude) - saemundsson)).toBeLessThan(0.12 * ARCSEC);
    }
});

test("Julian Days agree in both calendars (chapter 7)", () => {
    const dates = [
        [2026, 9, 21.5],
        [1957, 10, 4.81],
        [1582, 10, 15],
        [1582, 10, 4],
        [333, 1, 27.5],
        [-1000, 7, 12.5],
    ] as const;
    for (const [year, month, d] of dates) {
        const julian = year < 1582 || (year === 1582 && d < 15);
        const theirs = julian
            ? A.julian.CalendarJulianToJD(year, month, d)
            : A.julian.CalendarGregorianToJD(year, month, d);
        const time = { year, month, day: Math.floor(d), hour: (d % 1) * 24, minute: 0, second: 0, utcOffsetSeconds: 0 };
        expect(S.julianDay(time)).toBeCloseTo(theirs, 6);
    }
});

// From 1600 on astronomia interpolates observed values and IERS predictions; both use the NASA polynomials outside.
test("deltaT agrees where both use the NASA polynomials", () => {
    for (const year of [-1000, -500, 0, 500, 1000, 1500, 2200, 2500]) {
        expect(S.deltaT(S.J2000 + (year - 2000) * 365.25)).toBeCloseTo(A.deltat.deltaT(year), 6);
    }
});

// astronomia interpolates the monthly USNO series: it matches the yearly IERS values here to a few hundredths.
test("deltaT agrees with observed values", () => {
    for (let year = 1974; year <= 2023; year++) {
        expect(Math.abs(S.deltaT(S.J2000 + (year - 2000) * 365.25) - A.deltat.deltaT(year))).toBeLessThan(0.1);
    }
});

test("the Moon's mean node agrees (47.7)", () => {
    for (const jd of samples) {
        expect(Math.abs(angle(S.moon.meanAscendingNodeLongitude(jd), A.moonposition.node(jd) * R))).toBeLessThan(1e-9);
    }
});

// ψ of 48.2 from astronomia's Moon (ch. 47) and Sun (the whole VSOP87): the truncated VSOP87 of the Sun, 0.6", apart.
// The approximate chain within its stated 0.11°.
test("the Moon's elongation and elongation in longitude agree (48.2, ch. 49)", () => {
    const earth = new A.planetposition.Planet(vsop87Dearth);
    for (const jd of samples) {
        const moon = A.moonposition.position(jd);
        const sun = A.solar.apparentVSOP87(earth, jd);
        const lon = moon.lon + A.nutation.nutation(jd)[0];
        const psi = A.angle.sep({ ra: lon, dec: moon.lat }, { ra: sun.lon, dec: sun.lat }) * R;
        expect(Math.abs(S.moon.elongation(jd) - psi)).toBeLessThan(0.6 * ARCSEC);
        expect(Math.abs(X.moon.elongation(jd) - psi)).toBeLessThan(0.11);
        expect(Math.abs(angle(S.moon.elongationInLongitude(jd), (lon - sun.lon) * R))).toBeLessThan(0.6 * ARCSEC);
    }
});

// The separation of astronomia's apparent place of ch. 33 (the whole VSOP87) from its Sun: the truncation, under 1.7".
// astronomia 4.2.0 puts Uranus and Neptune at heliocentric longitude 0; planets.spec.ts checks all seven on Horizons.
test("the planets' elongation agrees, Mercury to Saturn (ch. 33)", () => {
    const earth = new A.planetposition.Planet(vsop87Dearth);
    const bodies = {
        mercury: vsop87Dmercury,
        venus: vsop87Dvenus,
        mars: vsop87Dmars,
        jupiter: vsop87Djupiter,
        saturn: vsop87Dsaturn,
    };
    for (const [name, data] of Object.entries(bodies)) {
        const planet = new A.planetposition.Planet(data);
        for (const jd of samples) {
            const theirs =
                A.angle.sep(A.elliptic.position(planet, earth, jd), A.solar.apparentEquatorialVSOP87(earth, jd)) * R;
            const ours = S.planets[name as keyof typeof bodies].elongation(jd);
            expect(Math.abs(ours - theirs), `${name} ${jd}`).toBeLessThan(1.7 * ARCSEC);
        }
    }
});

// Meeus ch. 49's series in TT, found here on the library's own elongation in longitude instead: 40 s apart at most,
// and the approximate entry within 10 minutes.
test("the principal phases agree with Meeus ch. 49 from 1900 to 2100", async () => {
    const approx = await import("../src/approx.js");
    const series = {
        new: A.moonphase.newMoon,
        firstQuarter: A.moonphase.first,
        full: A.moonphase.full,
        lastQuarter: A.moonphase.last,
    };
    let [precise, approximate] = [0, 0];
    for (let year = 1900; year < 2100; year += 0.173) {
        for (const [phase, at] of Object.entries(series) as [S.MoonPhase, (year: number) => number][]) {
            const jde = at(year);
            const ut = S.dateFromJulianDay(jde - S.deltaT(jde) / 86_400);
            const from = new Date(ut.getTime() - 3 * 86_400_000);
            precise = Math.max(precise, Math.abs(S.moon.nextPhase(from, phase).time.getTime() - ut.getTime()) / 1000);
            approximate = Math.max(
                approximate,
                Math.abs(approx.moon.nextPhase(from, phase).time.getTime() - ut.getTime()) / 1000,
            );
        }
    }
    expect(precise).toBeLessThan(40);
    expect(approximate).toBeLessThan(600);
});
