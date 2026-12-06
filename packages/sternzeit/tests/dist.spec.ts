import { expect, test } from "@playwright/test";
import * as source from "../src/index.js";
import { SURFACE, surfaceOf } from "./surface.js";

// The package by its own name, as an npm consumer imports it: Node resolves it through the `exports` map to `dist`,
// which `pnpm build` makes first.
const entries = { ".": "@himmelszelt/sternzeit", "./approx": "@himmelszelt/sternzeit/approx" };

for (const [subpath, specifier] of Object.entries(entries)) {
    test(`the built ${subpath} entry exports the 1.0 surface and computes what the source does`, async () => {
        const entry = (await import(specifier)) as typeof source;
        expect(surfaceOf(entry)).toEqual(SURFACE);
        const time = entry.fromDate(new Date("2026-09-21T20:00:00+02:00"));
        const observer = { latitude: 52.39, longitude: 13.09 };
        const ours = subpath === "." ? source : await import("../src/approx.js");
        expect(entry.sun.direction(time, observer)).toEqual(ours.sun.direction(time, observer));
        expect(entry.moon.brightLimbAngle(time, observer)).toBe(ours.moon.brightLimbAngle(time, observer));
        const elsewhere = { latitude: 45, longitude: 7 };
        expect(entry.planets.saturn.direction(time, elsewhere)).toEqual(ours.planets.saturn.direction(time, elsewhere));
        expect(entry.planets.mars.apparentMagnitude(2461305)).toBe(ours.planets.mars.apparentMagnitude(2461305));
        expect(Array.from(entry.stars.horizontalMatrix(time, observer))).toEqual(
            Array.from(ours.stars.horizontalMatrix(time, observer)),
        );
        expect(() => {
            (entry.sun as Record<string, unknown>).direction = () => [0, 0, 1];
        }).toThrow();
    });
}

// Each namespace on a subpath of its own, for bundlers that keep a namespace whole once an entry re-exports it.
test("every namespace subpath is the very namespace its entry exports", async () => {
    const { exports } = (await import("../package.json", { with: { type: "json" } })).default;
    const namespaces = Object.keys(exports).filter((subpath) => subpath !== "." && subpath !== "./approx");
    expect(namespaces).toHaveLength(26);
    for (const subpath of namespaces) {
        const [entry, ...path] = subpath.startsWith("./approx/")
            ? ["./approx", ...subpath.slice(9).split("/")]
            : [".", ...subpath.slice(2).split("/")];
        let expected = await import(entry === "." ? "@himmelszelt/sternzeit" : "@himmelszelt/sternzeit/approx");
        for (const name of path) expected = expected[name];
        expect(await import(`@himmelszelt/sternzeit${subpath.slice(1)}`), subpath).toBe(expected);
    }
});
