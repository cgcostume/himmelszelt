// The Yale Bright Star Catalogue, 5th revised edition (Hoffleit & Warren 1991, CDS V/50), read from its unaltered
// `catalog` file at load: nothing derived from it is shipped or written.

import type { Star } from "./catalog.js";
import { colorFromColorIndex } from "./color.js";

/** One record of the catalog as `parseYale` reads it, the star's number in the catalog beside what the pass takes. */
export interface YaleStar extends Star {
    /** The star's number in the catalog, HR. */
    hr: number;
    /** Whether the catalog lists the color index, or it is the typical one of the star's spectral type. */
    measuredColor: boolean;
}

// The typical B-V of a spectral type, by class and subclass on a scale of O0 = 0 to M9 = 69: dwarfs, and giants from
// G4 on, as the 310 stars of the catalog without B-V have been filled since osgHimmel; between them, interpolated.
const DWARFS: readonly [number, number][] = [
    [10, -0.3],
    [12, -0.25],
    [13, -0.22],
    [15, -0.17],
    [17, -0.11],
    [18, -0.08],
    [19, -0.05],
    [19.5, -0.04],
    [20, -0.02],
    [21, 0.01],
    [22, 0.05],
    [23, 0.08],
    [24, 0.12],
    [25, 0.15],
    [27, 0.21],
    [28, 0.24],
    [29, 0.27],
    [30, 0.3],
    [31, 0.33],
    [32, 0.36],
    [33, 0.38],
    [34, 0.41],
    [35, 0.44],
    [36, 0.47],
    [37, 0.5],
    [38, 0.52],
    [40, 0.58],
    [41, 0.6],
    [42, 0.62],
    [43, 0.64],
    [45, 0.68],
    [46, 0.71],
    [48, 0.76],
    [49, 0.78],
    [50, 0.81],
    [51, 0.88],
    [52, 0.95],
    [53, 1.01],
    [55, 1.15],
    [61, 1.45],
    [67, 1.77],
];
const GIANTS: readonly [number, number][] = [
    [44, 0.82],
    [45, 0.86],
    [47, 0.92],
    [48, 0.94],
    [49, 0.97],
    [50, 1.0],
    [51, 1.1],
    [52, 1.2],
    [53, 1.3],
    [54, 1.4],
    [55, 1.5],
    [61, 1.57],
    [64, 1.62],
    [66, 1.7],
    [67, 1.76],
];

function interpolate(table: readonly [number, number][], at: number): number {
    const first = table[0] as [number, number];
    const last = table[table.length - 1] as [number, number];
    if (at <= first[0]) return first[1];
    if (at >= last[0]) return last[1];
    const i = table.findIndex(([x]) => x >= at);
    const [x1, y1] = table[i] as [number, number];
    const [x0, y0] = table[i - 1] as [number, number];
    return Math.round((y0 + ((y1 - y0) * (at - x0)) / (x1 - x0)) * 100) / 100;
}

/** The typical color index B-V of a star of spectral type `type` as the catalog writes it, "K2III" say; 0.65 for none.
 *  A giant is one marked "g" or of luminance class I to III with no class V anywhere in the type, a composite too. */
export function typicalColorIndex(type: string): number {
    const match = /([OBAFGKM])(\d+(?:\.\d+)?)/.exec(type);
    if (!match) return 0.65;
    const at = "OBAFGKM".indexOf(match[1] as string) * 10 + Number(match[2]);
    const giant = /^\s*g/.test(type) || (type.includes("I") && !type.includes("V"));
    return giant && at >= (GIANTS[0] as [number, number])[0] ? interpolate(GIANTS, at) : interpolate(DWARFS, at);
}

/**
 * The catalog's large-amplitude variables listed at or near a maximum ("The tabulated magnitude and colors refer to a
 * time near maximum", its note on Mira; "V and B-V for 1946 maximum", on T CrB), by HR, at their usual brightness: the
 * Hipparcos Catalogue's V (ESA 1997, field H5, as the star tiers take it), Tycho-2's for W Cet, which Hipparcos lacks.
 * Those Hipparcos finds periodic with a range over a magnitude and fainter than this catalog by over half a one, and T
 * CrB. A star whose usual V lies past 7.96, the faintest of the catalog's other stars, is left out.
 */
export const YALE_VARIABLES: ReadonlyMap<number, number> = /* @__PURE__ */ new Map([
    [90, 10.71], // R And
    [423, 6.57], // R Scl
    [663, 8.6], // W And
    [681, 6.47], // Mira
    [758, 6.78], // R Tri
    [868, 7.22], // R Hor
    [1707, 9.96], // R Aur
    [2063, 10.62], // U Ori
    [3816, 7.43], // R Car
    [3882, 10.35], // R Leo
    [3999, 6.94], // S Car
    [4800, 8.83], // T UMa
    [4808, 7.77], // R Vir
    [5080, 6.4], // R Hya
    [5101, 10.61], // S Vir
    [5147, 6.58], // T Cen
    [5199, 9.02], // R CVn
    [5326, 7.18], // R Cen
    [5894, 9.7], // R Ser
    [5958, 10.08], // T CrB
    [6119, 8.31], // U Her
    [7002, 7.41], // X Oph
    [7243, 7.61], // R Aql
    [7564, 7.91], // chi Cyg
    [8992, 8.69], // R Aqr
    [9066, 9.97], // R Cas
    [9090, 10.75], // W Cet
]);
const YALE_FAINTEST = 7.96;

/** The catalog's stars with its variables of `YALE_VARIABLES` at their usual brightness, those past 7.96 left out. */
export function atUsualBrightness(stars: readonly YaleStar[]): YaleStar[] {
    return stars.flatMap((star) => {
        const magnitude = YALE_VARIABLES.get(star.hr) ?? star.magnitude;
        return magnitude > YALE_FAINTEST ? [] : [{ ...star, magnitude }];
    });
}

/**
 * The stars of the catalog's `catalog` file, as the CDS distributes it, in the catalog's order: the 9,096 records of
 * the 9,110 with a place, the 14 removed entries left out. Places and proper motions at J2000.0 as listed, the one in
 * right ascension on the sky (times cos δ) as the ReadMe says. 1-based byte columns of the ReadMe; trailing blanks may
 * be cut, so a record needs reach byte 160 only.
 */
export function parseYale(text: string): YaleStar[] {
    const stars: YaleStar[] = [];
    for (const line of text.split("\n")) {
        const field = (from: number, to: number) => line.slice(from - 1, to).trim();
        if (line.length < 160 || field(76, 77) === "" || field(103, 107) === "") continue;
        const rightAscension = (Number(field(76, 77)) + Number(field(78, 79)) / 60 + Number(field(80, 83)) / 3600) * 15;
        const sign = field(84, 84) === "-" ? -1 : 1;
        const declination = sign * (Number(field(85, 86)) + Number(field(87, 88)) / 60 + Number(field(89, 90)) / 3600);
        const measuredColor = field(110, 114) !== "";
        const colorIndex = measuredColor ? Number(field(110, 114)) : typicalColorIndex(field(128, 147));
        const star = {
            hr: Number(field(1, 4)),
            magnitude: Number(field(103, 107)),
            rightAscension,
            declination,
            properMotionRightAscension: Number(field(149, 154) || 0),
            properMotionDeclination: Number(field(155, 160) || 0),
            color: colorFromColorIndex(colorIndex),
            colorIndex,
            measuredColor,
        };
        if (![star.magnitude, rightAscension, declination, colorIndex].every(Number.isFinite))
            throw new Error(`sternenheer: HR ${star.hr} of the Yale catalog did not parse`);
        stars.push(star);
    }
    if (stars.length === 0) throw new Error("sternenheer: no stars in the Yale catalog");
    return stars;
}
