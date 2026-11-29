import { expect, test } from "@playwright/test";
import * as approx from "../src/approx.js";
import * as precise from "../src/index.js";

// The approximate entry stands in for the precise one: every member assignable to its precise twin, ...
approx satisfies typeof precise;
approx.earth satisfies typeof precise.earth;
approx.sun satisfies typeof precise.sun;
approx.moon satisfies typeof precise.moon;
approx.eclipse satisfies typeof precise.eclipse;
approx.stars satisfies typeof precise.stars;
approx.planets satisfies typeof precise.planets;

// ... and of the very same type, which `satisfies` alone does not see: a parameter type the approximate twin narrows
// passes it, since a narrower options type still accepts the wider one's objects.
type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Mismatches<A, P> = {
    [K in keyof P]: K extends keyof A ? (Same<A[K], P[K]> extends true ? never : K) : K;
}[keyof P];
type Namespace = "earth" | "sun" | "moon" | "eclipse" | "stars" | "planets";
type Planets = typeof precise.planets;
type PlanetMismatches = { [K in keyof Planets]: Mismatches<(typeof approx.planets)[K], Planets[K]> }[keyof Planets];
type None<T> = [T] extends [never] ? true : false;
const parity: {
    top: None<Mismatches<Omit<typeof approx, Namespace>, Omit<typeof precise, Namespace>>>;
    earth: None<Mismatches<typeof approx.earth, typeof precise.earth>>;
    sun: None<Mismatches<typeof approx.sun, typeof precise.sun>>;
    moon: None<Mismatches<typeof approx.moon, typeof precise.moon>>;
    eclipse: None<Mismatches<typeof approx.eclipse, typeof precise.eclipse>>;
    stars: None<Mismatches<typeof approx.stars, typeof precise.stars>>;
    planets: None<Mismatches<typeof approx.planets, typeof precise.planets>>;
    eachPlanet: None<PlanetMismatches>;
} = { top: true, earth: true, sun: true, moon: true, eclipse: true, stars: true, planets: true, eachPlanet: true };

test("approximate members have the precise ones' types", () => {
    expect(Object.values(parity).every(Boolean)).toBe(true);
});

test("approximate members take as many arguments as the precise ones", () => {
    const arity = (entry: Record<string, unknown>, prefix = ""): [string, number][] =>
        Object.entries(entry).flatMap(([name, value]): [string, number][] =>
            typeof value === "function"
                ? [[`${prefix}${name}`, value.length]]
                : typeof value === "object" && value && !ArrayBuffer.isView(value)
                  ? arity(value as Record<string, unknown>, `${prefix}${name}.`)
                  : [],
        );
    expect(arity(approx)).toEqual(arity(precise));
});
