// Impossible input throws, naming the function and the value: a latitude beyond the pole, a search window that is
// infinite or negative. NaN is a missing value and gives NaN (or null) without a throw. Every function that takes an
// observer or a window is found from the export list by its parameter names, so a new one cannot be left out.
import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";
import { PLANETS } from "./surface.js";

type Fn = (...args: unknown[]) => unknown;
const time = new Date("2026-03-03T11:00:00Z");
const star: precise.CatalogStar = {
    rightAscension: 101.287,
    declination: -16.716,
    properMotionRightAscension: 0,
    properMotionDeclination: 0,
};

/** Every exported function of an entry with its parameter names, as `sun.direction`, `planets.mars.direction` or
 *  `equatorialToHorizontal`. */
function exported(ns: object, prefix = ""): [string, Fn, string[]][] {
    return Object.entries(ns).flatMap(([key, value]): [string, Fn, string[]][] => {
        if (typeof value === "object" && value !== null && !ArrayBuffer.isView(value))
            return exported(value, `${prefix}${key}.`);
        if (typeof value !== "function") return [];
        const list = (value as Fn).toString().match(/^[^(]*\(([^)]*)\)/)?.[1] ?? "";
        return [[`${prefix}${key}`, value as Fn, list.split(",").map((p) => p.trim().split(/[\s=]/)[0] ?? "")]];
    });
}

/** The arguments a function takes, by name, with `observer`, the window and the moment swapped in. */
function call(name: string, f: Fn, params: string[], given: { observer?: object; window?: number; at?: Date }) {
    const { observer = { latitude: 45, longitude: 7 }, window, at = time } = given;
    const value: Record<string, unknown> = {
        time: at,
        after: at,
        before: at,
        observer,
        star,
        equ: { rightAscension: 10, declination: 20 },
        position: { rightAscension: 10, declination: 20 },
        siderealTime: 100,
        parallax: 0.9,
        altitude: -6,
        direction: "setting",
        withinDays: window,
        options: name.startsWith("eclipse.") ? { withinYears: window } : { withinDays: window },
    };
    return f(...params.map((p) => value[p]));
}

/** `planets.<planet>.<member>` for every planet and member. */
const planetFunctions = (members: string[]) => PLANETS.flatMap((p) => members.map((m) => `planets.${p}.${m}`));

const ENTRIES = [
    ["precise", precise],
    ["approx", approx],
] as const;

for (const [entry, ns] of ENTRIES) {
    const all = exported(ns);
    const observers = all.filter(([, , params]) => params.includes("observer"));
    const windows = all.filter(([, , params]) => params.includes("withinDays") || params.includes("options"));

    test(`${entry}: every function of an observer throws on a latitude beyond the pole, and NaN passes`, () => {
        expect(observers.map(([name]) => name).sort()).toEqual(
            [
                "eclipse.nextSolar",
                "eclipse.previousSolar",
                "eclipse.solar",
                "equatorialToHorizontal",
                "equatorialToHorizontalMatrix",
                "equatorialToTopocentric",
                "moon.altitudeCrossing",
                "moon.brightLimbAngle",
                "moon.direction",
                "moon.geocentricDirection",
                "moon.horizontalPosition",
                "moon.parallacticAngle",
                "moon.rising",
                "moon.setting",
                "moon.sunDirection",
                "moon.topocentricAngularDiameter",
                "moon.topocentricLibrations",
                "moon.topocentricPosition",
                "moon.topocentricPositionAngleOfAxis",
                "moon.transit",
                ...planetFunctions(["altitudeCrossing", "direction", "horizontalPosition", "rising", "setting"]),
                ...planetFunctions(["topocentricPosition", "transit"]),
                "stars.aberration",
                "stars.horizontalMatrix",
                "stars.horizontalPosition",
                "sun.altitudeCrossing",
                "sun.direction",
                "sun.horizontalPosition",
                "sun.rising",
                "sun.setting",
                "sun.topocentricPosition",
                "sun.transit",
            ].sort(),
        );
        for (const [name, f, params] of observers) {
            for (const latitude of [95, -90.001, Number.POSITIVE_INFINITY]) {
                const observer = { latitude, longitude: 0 };
                expect(() => call(name, f, params, { observer, window: 1 }), name).toThrow(
                    new RangeError(
                        `sternzeit: a latitude of ${latitude}° is beyond the pole (${name} takes -90° to 90°)`,
                    ),
                );
            }
            for (const observer of [
                { latitude: 90, longitude: 0 },
                { latitude: -90, longitude: 0, heightM: 408_000 },
                { latitude: 45, longitude: 7_200_007 },
                { latitude: Number.NaN, longitude: 0 },
            ]) {
                expect(
                    () => call(name, f, params, { observer, window: 1 }),
                    `${name} ${observer.latitude}`,
                ).not.toThrow();
            }
        }
    });

    test(`${entry}: every search throws on an infinite or negative window, and an empty or NaN one finds nothing`, () => {
        expect(windows.map(([name]) => name).sort()).toEqual(
            [
                "eclipse.nextLunar",
                "eclipse.nextSolar",
                "eclipse.previousLunar",
                "eclipse.previousSolar",
                "moon.altitudeCrossing",
                "moon.rising",
                "moon.setting",
                "sun.altitudeCrossing",
                "sun.rising",
                "sun.setting",
                ...planetFunctions(["altitudeCrossing", "rising", "setting"]),
            ].sort(),
        );
        for (const [name, f, params] of windows) {
            const unit = name.startsWith("eclipse") ? "withinYears" : "withinDays";
            for (const window of [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1]) {
                expect(() => call(name, f, params, { window }), name).toThrow(
                    new RangeError(
                        `sternzeit: a ${unit} of ${window} is no window to search (${name} takes a finite one from 0 on)`,
                    ),
                );
            }
            for (const window of [0, Number.NaN])
                expect(call(name, f, params, { window }), `${name} ${window}`).toBeNull();
        }
    });

    test(`${entry}: a moment that is not one finds no eclipse at once, rather than walking the window`, () => {
        const searches = all.filter(([name]) => /^eclipse\.(next|previous)/.test(name));
        expect(searches.length).toBe(4);
        for (const [name, f, params] of searches) {
            const start = Date.now();
            expect(call(name, f, params, { at: new Date(Number.NaN) }), name).toBeNull();
            expect(Date.now() - start, name).toBeLessThan(20);
        }
    });
}
