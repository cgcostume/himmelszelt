import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";
import { SURFACE, surfaceOf } from "./surface.js";

for (const [name, entry] of [
    [".", precise],
    ["./approx", approx],
] as const) {
    test(`the ${name} entry exports exactly the 1.0 surface`, () => {
        expect(surfaceOf(entry)).toEqual(SURFACE);
    });
}

test("the namespaces cannot be reassigned by an importer", () => {
    expect(() => {
        (precise.sun as Record<string, unknown>).direction = () => [0, 0, 1];
    }).toThrow();
});
