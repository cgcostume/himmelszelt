// VSOP87D (Bretagnon and Francou 1988), truncated: heliocentric positions of the ecliptic and equinox of the date, for
// Earth (whose turned around position is the Sun's) and the planets (src/data/README.md).
import type { Vector3 } from "./coords.js";
import vsop87 from "./data/vsop87.json" with { type: "json" };

/** One coordinate of VSOP87: per power of τ, the terms' A, B and C in a row. */
export type VsopSeries = readonly Float64Array[];

/** A body's longitude and latitude, in radians, and radius, in au. */
export type VsopBody = readonly [L: VsopSeries, B: VsopSeries, R: VsopSeries];

/** A table as `scripts/vsop87-*.mjs` writes it: per coordinate, per power of τ, the terms [A, B, C]. */
interface VsopTable {
    series: Record<"L" | "B" | "R", readonly (readonly (readonly number[])[])[]>;
}

/** One coordinate of a table, each power's terms flattened for fast strided loops. */
function vsopSeries(table: VsopTable, coordinate: "L" | "B" | "R"): VsopSeries {
    return table.series[coordinate].map((terms) => Float64Array.from(terms.flat()));
}

/** L, B and R of a table. */
export function vsopBody(table: VsopTable): VsopBody {
    return [vsopSeries(table, "L"), vsopSeries(table, "B"), vsopSeries(table, "R")];
}

/** Earth's heliocentric longitude, latitude (radians) and radius (au) of VSOP87D, truncated (see data/README.md). */
export const EARTH_L = /* @__PURE__ */ vsopSeries(vsop87, "L");
export const EARTH_B = /* @__PURE__ */ vsopSeries(vsop87, "B");
export const EARTH_R = /* @__PURE__ */ vsopSeries(vsop87, "R");

/** Σ τ^α Σ A cos(B + C τ), by Horner's scheme over the powers. */
export function vsopSum(series: VsopSeries, tau: number): number {
    let sum = 0;
    for (let a = series.length - 1; a >= 0; a--) {
        const terms = series[a] as Float64Array;
        let x = 0;
        for (let i = 0; i < terms.length; i += 3) {
            x += (terms[i] as number) * Math.cos((terms[i + 1] as number) + (terms[i + 2] as number) * tau);
        }
        sum = sum * tau + x;
    }
    return sum;
}

/** A body's heliocentric position in au, x towards the mean equinox of the date, z towards the ecliptic's north pole,
 *  at τ thousand Julian years of TT from J2000. */
export function vsopVector([L, B, R]: VsopBody, tau: number): Vector3 {
    const [l, b, r] = [vsopSum(L, tau), vsopSum(B, tau), vsopSum(R, tau)];
    return [r * Math.cos(b) * Math.cos(l), r * Math.cos(b) * Math.sin(l), r * Math.sin(b)];
}

/** A body's series cut to the terms of an amplitude of `floor` and up, in radians and au: a rough place at a fraction
 *  of the cost. */
export function vsopCut(body: VsopBody, floor: number): VsopBody {
    const cut = (series: VsopSeries) =>
        series.map((terms) => terms.filter((_, i) => Math.abs(terms[i - (i % 3)] as number) >= floor));
    return [cut(body[0]), cut(body[1]), cut(body[2])];
}
