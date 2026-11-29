// The constellations' lines, by the places of the stars each joins, for the pass to draw between the stars it holds
// there, and the 88 constellations' names to choose among them by.
import { type StarCatalog, starAt } from "./catalog.js";

/** The 88 constellations, their IAU abbreviations and Latin names, in the order the lines' data numbers them. */
export const CONSTELLATIONS: readonly (readonly [abbreviation: string, name: string])[] = [
    ["And", "Andromeda"],
    ["Ant", "Antlia"],
    ["Aps", "Apus"],
    ["Aql", "Aquila"],
    ["Aqr", "Aquarius"],
    ["Ara", "Ara"],
    ["Ari", "Aries"],
    ["Aur", "Auriga"],
    ["Boo", "Boötes"],
    ["CMa", "Canis Major"],
    ["CMi", "Canis Minor"],
    ["CVn", "Canes Venatici"],
    ["Cae", "Caelum"],
    ["Cam", "Camelopardalis"],
    ["Cap", "Capricornus"],
    ["Car", "Carina"],
    ["Cas", "Cassiopeia"],
    ["Cen", "Centaurus"],
    ["Cep", "Cepheus"],
    ["Cet", "Cetus"],
    ["Cha", "Chamaeleon"],
    ["Cir", "Circinus"],
    ["Cnc", "Cancer"],
    ["Col", "Columba"],
    ["Com", "Coma Berenices"],
    ["CrA", "Corona Austrina"],
    ["CrB", "Corona Borealis"],
    ["Crt", "Crater"],
    ["Cru", "Crux"],
    ["Crv", "Corvus"],
    ["Cyg", "Cygnus"],
    ["Del", "Delphinus"],
    ["Dor", "Dorado"],
    ["Dra", "Draco"],
    ["Equ", "Equuleus"],
    ["Eri", "Eridanus"],
    ["For", "Fornax"],
    ["Gem", "Gemini"],
    ["Gru", "Grus"],
    ["Her", "Hercules"],
    ["Hor", "Horologium"],
    ["Hya", "Hydra"],
    ["Hyi", "Hydrus"],
    ["Ind", "Indus"],
    ["LMi", "Leo Minor"],
    ["Lac", "Lacerta"],
    ["Leo", "Leo"],
    ["Lep", "Lepus"],
    ["Lib", "Libra"],
    ["Lup", "Lupus"],
    ["Lyn", "Lynx"],
    ["Lyr", "Lyra"],
    ["Men", "Mensa"],
    ["Mic", "Microscopium"],
    ["Mon", "Monoceros"],
    ["Mus", "Musca"],
    ["Nor", "Norma"],
    ["Oct", "Octans"],
    ["Oph", "Ophiuchus"],
    ["Ori", "Orion"],
    ["Pav", "Pavo"],
    ["Peg", "Pegasus"],
    ["Per", "Perseus"],
    ["Phe", "Phoenix"],
    ["Pic", "Pictor"],
    ["PsA", "Piscis Austrinus"],
    ["Psc", "Pisces"],
    ["Pup", "Puppis"],
    ["Pyx", "Pyxis"],
    ["Ret", "Reticulum"],
    ["Scl", "Sculptor"],
    ["Sco", "Scorpius"],
    ["Sct", "Scutum"],
    ["Ser", "Serpens"],
    ["Sex", "Sextans"],
    ["Sge", "Sagitta"],
    ["Sgr", "Sagittarius"],
    ["Tau", "Taurus"],
    ["Tel", "Telescopium"],
    ["TrA", "Triangulum Australe"],
    ["Tri", "Triangulum"],
    ["Tuc", "Tucana"],
    ["UMa", "Ursa Major"],
    ["UMi", "Ursa Minor"],
    ["Vel", "Vela"],
    ["Vir", "Virgo"],
    ["Vol", "Volans"],
    ["Vul", "Vulpecula"],
];

/** The twelve constellations of the zodiac, and Ophiuchus, which the ecliptic crosses too. */
export const ZODIAC: readonly string[] = [
    "Ari",
    "Tau",
    "Gem",
    "Cnc",
    "Leo",
    "Vir",
    "Lib",
    "Sco",
    "Oph",
    "Sgr",
    "Cap",
    "Aqr",
    "Psc",
];

/** The constellations' lines by place: per line the constellation's index in `CONSTELLATIONS`, and its two ends, each
 *  the J2000 right ascension and declination in degrees of the star it ends on, four numbers a line. The pass moves
 *  every end onto the star it holds there. */
export interface ConstellationLines {
    readonly count: number;
    readonly constellations: Uint8Array;
    readonly ends: Float32Array;
}

const LINES_MAGIC = 0x4c434853;

/** Lines from the bytes of a `.bin` as `scripts/constellations.mjs` writes them. */
export function constellationsFromBuffer(buffer: ArrayBuffer): ConstellationLines {
    const head = buffer.byteLength >= 12 ? new Uint32Array(buffer, 0, 3) : [];
    const count = head[2] ?? 0;
    const start = 12 + Math.ceil(count / 4) * 4;
    if (head[0] !== LINES_MAGIC || head[1] !== 1 || buffer.byteLength !== start + count * 16)
        throw new Error("sternenheer: not a set of constellation lines");
    return {
        count,
        constellations: new Uint8Array(buffer, 12, count),
        ends: new Float32Array(buffer, start, count * 4),
    };
}

/**
 * The shipped lines' file: 743 lines of the 88 constellations, 13 KB, the figures of d3-celestial (Olaf Frohn, BSD
 * 3-Clause). Resolved next to the package's own files, which bundlers that know `new URL(..., import.meta.url)` copy
 * along.
 */
export const CONSTELLATION_LINES: URL = /* @__PURE__ */ new URL("../data/constellations.bin", import.meta.url);

/** Fetches a set of lines, the shipped one by default. They fit any stars that hold the stars they end on: Tycho-2's
 *  first tier, the Yale catalog. */
export async function loadConstellations(
    from: string | URL | ArrayBuffer = CONSTELLATION_LINES,
): Promise<ConstellationLines> {
    if (from instanceof ArrayBuffer) return constellationsFromBuffer(from);
    const response = await fetch(from);
    if (!response.ok) throw new Error(`sternenheer: ${response.status} fetching ${from}; a set of constellation lines`);
    return constellationsFromBuffer(await response.arrayBuffer());
}

/** Which constellations to draw as the bits the pass takes, 128 of them: all for null, else the abbreviations given. */
export function constellationMask(chosen: readonly string[] | null): Uint32Array {
    const mask = new Uint32Array(4);
    if (chosen === null) return mask.fill(0xffffffff);
    for (const abbreviation of chosen) {
        const i = CONSTELLATIONS.findIndex(([a]) => a === abbreviation);
        if (i < 0) throw new Error(`sternenheer: constellation "${abbreviation}"; an abbreviation of CONSTELLATIONS`);
        mask[i >> 5] = (mask[i >> 5] ?? 0) | (1 << (i & 31));
    }
    return mask;
}

/**
 * The lines as the pass reads them, between stars of `catalog`: per line the constellation's index, its two stars'
 * indices and a zero. Each end moves onto the nearest star within an arcminute of its place, at J2000.0, among those no
 * more than a magnitude fainter than the brightest there, so a close pair keeps the star the line was drawn to and a
 * variable listed faint is still found. A line with an end where the catalog holds no star is left out.
 */
export function matchConstellations(
    lines: ConstellationLines,
    catalog: StarCatalog,
): { count: number; data: Uint32Array } {
    const reach = 1 / 60;
    const grid = new Map<number, number[]>();
    const key = (row: number, column: number) => row * 21600 + (((column % 21600) + 21600) % 21600);
    for (let i = 0; i < catalog.count; i++) {
        const { rightAscension, declination } = starAt(catalog, i);
        const k = key(Math.floor(declination * 60), Math.floor(rightAscension * 60));
        const cell = grid.get(k);
        if (cell) cell.push(i);
        else grid.set(k, [i]);
    }
    const matched = new Map<string, number>();
    const match = (ra: number, de: number) => {
        const known = matched.get(`${ra} ${de}`);
        if (known !== undefined) return known;
        const cos = Math.max(Math.cos((de * Math.PI) / 180), 1e-3);
        const [row, column, columns] = [Math.floor(de * 60), Math.floor(ra * 60), Math.ceil(1 / cos)];
        const near: { index: number; apart: number; magnitude: number }[] = [];
        for (let d = row - 1; d <= row + 1; d++)
            for (let c = column - columns; c <= column + columns; c++)
                for (const index of grid.get(key(d, c)) ?? []) {
                    const star = starAt(catalog, index);
                    const apart = Math.hypot(
                        (((star.rightAscension - ra + 540) % 360) - 180) * cos,
                        star.declination - de,
                    );
                    if (apart <= reach) near.push({ index, apart, magnitude: star.magnitude });
                }
        const brightest = near.reduce((m, star) => Math.min(m, star.magnitude), Number.POSITIVE_INFINITY);
        const chosen = near
            .filter((star) => star.magnitude <= brightest + 1)
            .reduce((best, star) => (star.apart < best.apart ? star : best), {
                index: -1,
                apart: Number.POSITIVE_INFINITY,
            });
        matched.set(`${ra} ${de}`, chosen.index);
        return chosen.index;
    };
    const data = new Uint32Array(lines.count * 4);
    let count = 0;
    for (let i = 0; i < lines.count; i++) {
        const at = (k: number) => lines.ends[i * 4 + k] ?? 0;
        const [a, b] = [match(at(0), at(1)), match(at(2), at(3))];
        if (a < 0 || b < 0) continue;
        data.set([lines.constellations[i] ?? 0, a, b, 0], count++ * 4);
    }
    return { count, data: data.subarray(0, count * 4) };
}
