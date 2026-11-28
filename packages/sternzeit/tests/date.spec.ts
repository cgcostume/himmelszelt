import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";

const DATE = new Date("2026-09-21T20:00:00+02:00");
const OBSERVER = { latitude: 52.39, longitude: 13.09, heightM: 30 };

// Every function of a moment and a place, and the sidereal times, take a JavaScript Date as they take its moment.
for (const [name, entry] of [
    [".", precise],
    ["./approx", approx],
] as const) {
    test(`the ${name} entry takes a Date wherever it takes a moment`, () => {
        const time = entry.fromDate(DATE);
        const calls: [string, (t: precise.AstronomicalTime | Date) => unknown][] = [
            ["julianDay", (t) => entry.julianDay(t)],
            ["julianEphemerisDay", (t) => entry.julianEphemerisDay(t)],
            ["siderealTime", (t) => entry.siderealTime(t)],
            ["apparentSiderealTime", (t) => entry.apparentSiderealTime(t)],
            ["stars.horizontalMatrix", (t) => Array.from(entry.stars.horizontalMatrix(t, OBSERVER))],
            [
                "stars.horizontalPosition",
                (t) =>
                    entry.stars.horizontalPosition(
                        {
                            rightAscension: 101.3,
                            declination: -16.7,
                            properMotionRightAscension: 0,
                            properMotionDeclination: 0,
                        },
                        t,
                        OBSERVER,
                    ),
            ],
        ];
        for (const ns of ["sun", "moon", "eclipse"] as const) {
            for (const [member, f] of Object.entries(entry[ns])) {
                if (typeof f === "function" && f.length === 2) {
                    calls.push([`${ns}.${member}`, (t) => (f as (t: unknown, o: unknown) => unknown)(t, OBSERVER)]);
                }
            }
        }
        expect(calls.length).toBeGreaterThan(18);
        for (const [, call] of calls) expect(call(DATE)).toEqual(call(time));
    });
}
