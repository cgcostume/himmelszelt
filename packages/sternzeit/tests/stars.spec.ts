import { expect, test } from "@playwright/test";
import * as A from "astronomia";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";

// Meeus, "Astronomical Algorithms", example 21.b: θ Persei on 2028 November 13.19 TD.
const THETA_PERSEI: precise.CatalogStar = {
    rightAscension: (2 + 44 / 60 + 11.986 / 3600) * 15,
    declination: 49 + 13 / 60 + 42.48 / 3600,
    // 0.03425 s of right ascension a year, on the sky times cos δ.
    properMotionRightAscension: 0.03425 * 15 * Math.cos((49.2285 * Math.PI) / 180),
    properMotionDeclination: -0.0895,
};
const JDE = 2462088.69;

test("stars.properMotion matches Meeus' worked example 21.b", () => {
    const moved = precise.stars.properMotion(THETA_PERSEI, JDE);
    expect(moved.rightAscension).toBeCloseTo(41.054063, 4);
    expect(moved.declination).toBeCloseTo(49.22775, 4);
});

test("stars.meanPosition matches Meeus' worked example 21.b", () => {
    const position = precise.stars.meanPosition(THETA_PERSEI, JDE);
    expect(position.rightAscension).toBeCloseTo(41.547214, 4);
    expect(position.declination).toBeCloseTo(49.348483, 4);
});

test("stars.precessionAngles match Meeus' worked example 21.b", () => {
    const { zeta, z, theta } = precise.stars.precessionAngles(JDE);
    expect(zeta).toBeCloseTo(0.1849341, 6);
    expect(z).toBeCloseTo(0.1849524, 6);
    expect(theta).toBeCloseTo(0.160708, 6);
});

const SKY: precise.CatalogStar[] = [];
for (let ra = 0; ra < 360; ra += 15) {
    for (let de = -88; de <= 88; de += 8) {
        SKY.push({ rightAscension: ra, declination: de, properMotionRightAscension: 0, properMotionDeclination: 0 });
    }
}

test('the approximate precession stays within 1.1" of Meeus\' at 1900 and 2.1" at 2100, over the whole sky', () => {
    for (const [jde, bound] of [
        [2415020.5, 1.1],
        [2451545, 0.001],
        [2488069.5, 2.1],
    ] as const) {
        let worst = 0;
        for (const star of SKY) {
            const separation = precise.angularSeparation(
                precise.stars.meanPosition(star, jde),
                approx.stars.meanPosition(star, jde),
            );
            worst = Math.max(worst, separation * 3600);
        }
        expect(worst).toBeLessThan(bound);
    }
});

// Meeus 21.4, rigorous, as astronomia computes it from the angles: the matrix holds it to double precision, which a
// chain of single precision rotations would not (0.2").
test("stars.meanPosition is astronomia's rigorous precession from -1000 to 3000, over the whole sky", () => {
    for (const jde of [1355807.5, 2415020.5, 2462088.69, 2816787.5]) {
        for (const star of SKY) {
            const from = new A.coord.Equatorial(
                star.rightAscension * (Math.PI / 180),
                star.declination * (Math.PI / 180),
            );
            const theirs = A.precess.position(from, 2000, 2000 + (jde - precise.J2000) / 365.25, 0, 0);
            const ours = precise.stars.meanPosition(star, jde);
            const at = { rightAscension: (theirs.ra * 180) / Math.PI, declination: (theirs.dec * 180) / Math.PI };
            expect(precise.angularSeparation(ours, at) * 3600).toBeLessThan(1e-4);
        }
    }
});

test("stars.precessionMatrix and horizontalMatrix are rotations, to single precision", () => {
    const time = precise.fromJulianDay(2461305.25);
    for (const m of [
        precise.stars.precessionMatrix(2816787.5),
        precise.stars.horizontalMatrix(time, { latitude: -45, longitude: 170 }),
    ]) {
        expect(m).toBeInstanceOf(Float32Array);
        for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) {
                const dot =
                    (m[i * 3] ?? 0) * (m[j * 3] ?? 0) +
                    (m[i * 3 + 1] ?? 0) * (m[j * 3 + 1] ?? 0) +
                    (m[i * 3 + 2] ?? 0) * (m[j * 3 + 2] ?? 0);
                expect(Math.abs(dot - (i === j ? 1 : 0))).toBeLessThan(2e-7);
            }
        }
    }
});

test("equatorialToHorizontalMatrix agrees with equatorialToHorizontal", () => {
    const observer = { latitude: 52.52, longitude: 13.405 };
    const siderealTime = 123.456;
    const m = precise.equatorialToHorizontalMatrix(siderealTime, observer);
    for (const equ of [
        { rightAscension: 10, declination: 20 },
        { rightAscension: 200, declination: -40 },
        { rightAscension: 350, declination: 89 },
    ]) {
        const direction = precise.stars.applyMatrix3(m, precise.equatorialToVector(equ));
        const expected = precise.horizontalToDirection(precise.equatorialToHorizontal(equ, siderealTime, observer));
        for (let i = 0; i < 3; i++) expect(direction[i]).toBeCloseTo(expected[i] ?? 0, 6);
    }
});

test("stars.horizontalMatrix and stars.aberration put a star where stars.horizontalPosition does", () => {
    const time = precise.fromDate(new Date(Date.UTC(2026, 10, 4, 22)));
    const observer = { latitude: 52.52, longitude: 13.405 };
    const sirius: precise.CatalogStar = {
        rightAscension: 6.752472 * 15,
        declination: -16.71611,
        properMotionRightAscension: -0.553,
        properMotionDeclination: -1.205,
    };
    const m = precise.stars.horizontalMatrix(time, observer);
    const t = precise.julianEphemerisDay(time);
    const moved = precise.stars.properMotion(sirius, t);
    const [x, y, z] = precise.stars.applyMatrix3(m, precise.equatorialToVector(moved));
    const [ax, ay, az] = precise.stars.aberration(time, observer);
    const length = Math.hypot(x + ax, y + ay, z + az);
    const direction = [(x + ax) / length, (y + ay) / length, (z + az) / length];
    const expected = precise.horizontalToDirection(precise.stars.horizontalPosition(sirius, time, observer));
    // Within half an arc second: the diurnal aberration is in the vector, not in the horizontal position.
    for (let i = 0; i < 3; i++) expect(Math.abs((direction[i] ?? 0) - (expected[i] ?? 0))).toBeLessThan(2.5e-6);
    // Without it the star is off by the annual aberration, here some 20".
    const off =
        Math.hypot(x - (expected[0] ?? 0), y - (expected[1] ?? 0), z - (expected[2] ?? 0)) * (180 / Math.PI) * 3600;
    expect(off).toBeGreaterThan(10);
    expect(off).toBeLessThan(20.9);
    // Sirius rises in the east-southeast in the late evening of November in Berlin.
    const horizontal = precise.stars.horizontalPosition(sirius, time, observer);
    expect(horizontal.azimuth).toBeGreaterThan(100);
    expect(horizontal.azimuth).toBeLessThan(130);
});

// Meeus, example 23.a: θ Persei at the same date, Δψ = +14.861", Δε = +2.705"; the nutation moves it by
// Δα = +15.843" and Δδ = +6.218" (23.1), from the mean place of date of 21.b to the true one.
test("stars.horizontalMatrix includes the nutation of Meeus' worked example 23.a", () => {
    expect(precise.earth.longitudeNutation(JDE) * 3600).toBeCloseTo(14.861, 2);
    expect(precise.earth.obliquityNutation(JDE) * 3600).toBeCloseTo(2.705, 2);
    const time = precise.fromJulianDay(JDE - precise.deltaT(JDE) / 86400);
    const observer = { latitude: 52.52, longitude: 13.405 };
    const sky = precise.stars.horizontalMatrix(time, observer);
    const turn = precise.equatorialToHorizontalMatrix(precise.apparentSiderealTime(time), observer);
    // The turn is a rotation, so its transpose undoes it and leaves the precession and nutation.
    const [e, n, u] = precise.stars.applyMatrix3(
        sky,
        precise.equatorialToVector(precise.stars.properMotion(THETA_PERSEI, JDE)),
    );
    const at = (i: number) => turn[i] ?? 0;
    const ofDate = precise.vectorToEquatorial([
        at(0) * e + at(1) * n + at(2) * u,
        at(3) * e + at(4) * n + at(5) * u,
        at(6) * e + at(7) * n + at(8) * u,
    ]);
    const mean = precise.stars.meanPosition(THETA_PERSEI, JDE);
    expect((ofDate.rightAscension - mean.rightAscension) * 3600).toBeCloseTo(15.843, 0);
    expect((ofDate.declination - mean.declination) * 3600).toBeCloseTo(6.218, 0);
});

test("approx.stars.horizontalMatrix stays within a few arcseconds of the precise one", () => {
    const observer = { latitude: -33.9, longitude: 18.4 };
    for (const jd of [2451545, 2460000, 2470000]) {
        const time = precise.fromJulianDay(jd);
        const [p, a] = [precise.stars.horizontalMatrix(time, observer), approx.stars.horizontalMatrix(time, observer)];
        for (let i = 0; i < 9; i++) expect(Math.abs((p[i] ?? 0) - (a[i] ?? 0))).toBeLessThan(1e-4);
    }
});

// The aberration of Meeus ch. 23 by Ron and Vondrák's series, which astronomia applies in the J2000 frame before the
// precession; sternzeit's is Earth's velocity from VSOP87 over the speed of light, the same to 0.06".
test("stars.apparentPosition adds the nutation and the aberration of Meeus' chapter 23", () => {
    const [D, R] = [Math.PI / 180, 180 / Math.PI];
    for (let jde = 2415020.5; jde < 2488070; jde += 1461.3) {
        for (let ra = 0; ra < 360; ra += 45) {
            for (let de = -75; de <= 75; de += 25) {
                const [da, dd] = A.apparent.aberrationRonVondrak(ra * D, de * D, jde);
                const still = { properMotionRightAscension: 0, properMotionDeclination: 0 };
                const moved = { ...still, rightAscension: ra + da * R, declination: de + dd * R };
                const mean = precise.stars.meanPosition(moved, jde);
                const [na, nd] = A.apparent.nutation(mean.rightAscension * D, mean.declination * D, jde);
                const theirs = { rightAscension: mean.rightAscension + na * R, declination: mean.declination + nd * R };
                const ours = precise.stars.apparentPosition({ ...still, rightAscension: ra, declination: de }, jde);
                expect(precise.angularSeparation(ours, theirs) * 3600).toBeLessThan(0.06);
                const approximate = approx.stars.apparentPosition(
                    { ...still, rightAscension: ra, declination: de },
                    jde,
                );
                expect(precise.angularSeparation(approximate, theirs) * 3600).toBeLessThan(3);
            }
        }
    }
});

test("stars.aberration is the observer's velocity over the light's, about 1e-4, diurnal part included", () => {
    for (const jd of [2451545, 2461000.3, 2470000.7]) {
        const time = precise.fromJulianDay(jd);
        const equator = precise.stars.aberration(time, { latitude: 0, longitude: 0 });
        const pole = precise.stars.aberration(time, { latitude: 90, longitude: 0 });
        expect(Math.hypot(...equator)).toBeGreaterThan(0.97e-4);
        expect(Math.hypot(...equator)).toBeLessThan(1.02e-4);
        // At the pole nothing turns with Earth: the annual part alone; on the equator 0.465 km/s east on top.
        expect(Math.hypot(...pole)).toBeGreaterThan(0.97e-4);
        expect(Math.abs(approx.stars.aberration(time, { latitude: 0, longitude: 0 })[0] - equator[0])).toBeLessThan(
            3e-7,
        );
    }
});
