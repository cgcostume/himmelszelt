// The stars in one layout for every catalog: Tycho-2's tiers as `scripts/stars.mjs` writes them, which add up, and the
// Yale catalog or a list of one's own read into the same terms. `starSet` hands them to the stars pass.

import {
    COMPACT_BLOCK_WORDS,
    catalogFromStars,
    cellDepthsOf,
    cellDirection,
    type DeepStars,
    type PackedStars,
    type Star,
    type StarCatalog,
} from "./catalog.js";
import { colorFromColorIndex } from "./color.js";
import { cutoffMagnitude, illuminanceFromMagnitude, type StarView } from "./light.js";
import { CELL_FROM, CELL_LEVELS, CELL_STEP, CELL_TO, equalAreaCell, mapShare, CELLS as SKY_CELLS } from "./milkyway.js";
import { type QualityLevel, STARS_QUALITY, type StarTier } from "./quality.js";
import { atUsualBrightness, parseYale } from "./yale.js";

export type { StarTier };

/** Stars as the pass takes them: tiers that add up, or a catalog read into the same terms. */
export interface Stars {
    readonly source: "tycho2" | "yale" | "custom";
    /** The tiers held, in order; empty for a catalog read whole. */
    readonly tiers: readonly StarTier[];
    /** The magnitude the first tier runs from, -Infinity for the brightest, and the one all stars are held to: the
     *  pass draws no fainter one, so the depth is the same all over the sky. A catalog read whole: half a magnitude
     *  past its faintest, over which the pass fades the stars out, so the last of them is drawn whole. */
    readonly from: number;
    readonly completeTo: number;
    /** How many stars are held, those past `completeTo` in a tier's last blocks too. */
    readonly count: number;
    /** A copy with the next tier appended. Throws if `next` does not continue these stars. */
    with(next: Stars): Stars;
}

const GRID = 8;
const CELLS = 6 * GRID * GRID;
const BLOCK = 64;
const MAGIC = 0x54534853;
/** The faintest star the compact catalog layout holds, its magnitude in 10 bits of hundredths from -2. */
const CATALOG_FAINTEST = 8.23;

/** One tier as read: per cell its blocks and those with side records, the blocks as the GPU reads them, and per side
 *  record the proper motions in mas a year, V and B-V in hundredths. */
interface Part {
    tier: StarTier;
    from: number;
    completeTo: number;
    cellBlocks: Uint16Array;
    sideBlocks: Uint16Array;
    data: Uint32Array;
    side: Int16Array;
}

interface Inside {
    parts: Part[];
    catalog: StarCatalog | null;
    depth: StarDepth | null;
}

/**
 * How deep the stars the pass holds go: the magnitude they are complete to, which none drawn passes; per magnitude
 * code, sixteenths from -2, how many of them the sky holds; and per cell of the sky, as the Milky Way's cells lie, what
 * the Milky Way's map gives up to a frame drawing to each of the table's limiting magnitudes, in cd/m²: the light of
 * the stars fainter than V 6.5 it takes, the last half magnitude faded, of a star past 11.5 the share the map holds.
 */
export interface StarDepth {
    readonly completeTo: number;
    readonly counts: Float64Array;
    readonly cells: Float32Array;
}

const CODES = 256;
const CELL_SOLID_ANGLE = (4 * Math.PI) / (SKY_CELLS * SKY_CELLS);
const FADE = 0.5;
const CODE_LIGHT = Float64Array.from(
    { length: CODES },
    (_, code) => illuminanceFromMagnitude(code * 0.0625 - 2) / CELL_SOLID_ANGLE,
);
const smoothstep = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** An empty tally of `StarDepth`, a star of magnitude code `code`, its magnitude and unit vector added to it, and the
 *  tally finished: each star adds its light, faded, to the levels within half a magnitude past it, and in full from
 *  there on, as a step summed up at the end; `share` of it where the map holds only that much of the star. */
function tally(completeTo: number) {
    const counts = new Float64Array(CODES);
    const cells = new Float32Array(SKY_CELLS * SKY_CELLS * CELL_LEVELS);
    const steps = new Float32Array(SKY_CELLS * SKY_CELLS * CELL_LEVELS);
    const add = (code: number, magnitude: number, x: number, y: number, z: number, share = 1) => {
        counts[code] = (counts[code] ?? 0) + 1;
        if (magnitude <= CELL_FROM) return;
        const base = equalAreaCell(SKY_CELLS, x, y, z) * CELL_LEVELS;
        const light =
            share *
            (magnitude === code * 0.0625 - 2
                ? (CODE_LIGHT[code] ?? 0)
                : illuminanceFromMagnitude(magnitude) / CELL_SOLID_ANGLE);
        const first = Math.max(0, Math.floor((magnitude - CELL_FROM) / CELL_STEP) + 1);
        for (let level = first; level < CELL_LEVELS; level++) {
            const t = (CELL_FROM + level * CELL_STEP - magnitude) / FADE;
            if (t >= 1) {
                steps[base + level] = (steps[base + level] ?? 0) + light;
                break;
            }
            cells[base + level] = (cells[base + level] ?? 0) + light * smoothstep(t);
        }
    };
    const finish = (): StarDepth => {
        for (let cell = 0; cell < SKY_CELLS * SKY_CELLS; cell++) {
            let sum = 0;
            for (let level = 0; level < CELL_LEVELS; level++) {
                const at = cell * CELL_LEVELS + level;
                sum += steps[at] ?? 0;
                cells[at] = (cells[at] ?? 0) + sum;
            }
        }
        return { completeTo, counts, cells };
    };
    return { add, finish };
}
const inside = new WeakMap<Stars, Inside>();

function make(fields: Omit<Stars, "with">, held: Inside): Stars {
    const stars: Stars = {
        ...fields,
        with(next) {
            const a = inside.get(stars);
            const b = inside.get(next);
            const last = stars.tiers.at(-1);
            if (!a || !b || stars.source !== "tycho2" || next.source !== "tycho2" || last === undefined)
                throw new Error("sternenheer: only Tycho-2's tiers add up");
            if (next.tiers[0] !== last + 1 || next.from !== stars.completeTo)
                throw new Error(`sternenheer: tier ${next.tiers[0]} does not continue tier ${last}`);
            return make(
                {
                    ...fields,
                    tiers: [...stars.tiers, ...next.tiers],
                    completeTo: next.completeTo,
                    count: stars.count + next.count,
                },
                { parts: [...a.parts, ...b.parts], catalog: null, depth: null },
            );
        },
    };
    inside.set(stars, held);
    return stars;
}

/** A tier from its bytes as `scripts/stars.mjs` writes them, unpacked from gzip. */
export function starsFromBuffer(buffer: ArrayBuffer): Stars {
    const view = new DataView(buffer);
    const word = (k: number) => view.getUint32(k * 4, true);
    if (buffer.byteLength < 64 + CELLS * 4 || word(0) !== MAGIC || word(1) !== 1)
        throw new Error("sternenheer: not a star tier");
    const tier = word(2) as StarTier;
    if (![1, 2, 3, 4].includes(tier) || word(3) !== GRID || word(4) !== BLOCK || word(5) !== CELLS)
        throw new Error("sternenheer: not a star tier of this layout");
    const [count, blocks, sides] = [word(6), word(7), word(11)];
    const from = tier === 1 ? Number.NEGATIVE_INFINITY : Math.round(view.getFloat32(32, true) * 1000) / 1000;
    const completeTo = Math.round(view.getFloat32(36, true) * 1000) / 1000;
    const slots = blocks * BLOCK;
    const start = 64 + CELLS * 4;
    if (buffer.byteLength !== start + slots * 6 + sides * 8) throw new Error("sternenheer: a star tier cut short");
    const bytes = new Uint8Array(buffer);
    const cellBlocks = new Uint16Array(CELLS);
    const sideBlocks = new Uint16Array(CELLS);
    for (let cell = 0; cell < CELLS; cell++) {
        cellBlocks[cell] = view.getUint16(64 + cell * 4, true);
        sideBlocks[cell] = view.getUint16(64 + cell * 4 + 2, true);
    }
    // Byte planes back to records, and the records into blocks as the GPU reads them.
    const byte = (at: number, records: number, k: number, r: number) => bytes[at + k * records + r] ?? 0;
    const data = new Uint32Array(blocks * COMPACT_BLOCK_WORDS);
    let block = 0;
    for (let cell = 0; cell < CELLS; cell++)
        for (let b = 0; b < (cellBlocks[cell] ?? 0); b++, block++) {
            const base = block * COMPACT_BLOCK_WORDS;
            data[base] = cell;
            for (let k = 0; k < BLOCK; k++) {
                const r = block * BLOCK + k;
                const at = (i: number) => byte(start, slots, i, r);
                data[base + 1 + k] = (at(0) | (at(1) << 8) | (at(2) << 16) | (at(3) << 24)) >>> 0;
                data[base + 65 + (k >> 1)] =
                    ((data[base + 65 + (k >> 1)] ?? 0) | ((at(4) | (at(5) << 8)) << ((k & 1) * 16))) >>> 0;
            }
        }
    const side = new Int16Array(sides * 4);
    const sideStart = start + slots * 6;
    for (let r = 0; r < sides; r++)
        for (let f = 0; f < 4; f++) {
            const lo = byte(sideStart, sides, f * 2, r);
            const hi = byte(sideStart, sides, f * 2 + 1, r);
            side[r * 4 + f] = (((hi << 8) | lo) << 16) >> 16;
        }
    return make(
        { source: "tycho2", tiers: [tier], from, completeTo, count },
        { parts: [{ tier, from, completeTo, cellBlocks, sideBlocks, data, side }], catalog: null, depth: null },
    );
}

/** Stars of one's own, or a catalog read whole, as the pass takes them: drawn all, each with its proper motion, B-V
 *  held to -0.5 to 4.61, the compact layout's range (Yale's HR 1607 lists 5.74). */
export function starsFromList(list: readonly Star[], source: "yale" | "custom" = "custom"): Stars {
    const stars = list.map((star) => ({
        ...star,
        colorIndex: Math.min(Math.max(star.colorIndex ?? 0.65, -0.5), 4.61),
    }));
    const faintest = stars.reduce((m, s) => Math.max(m, s.magnitude), Number.NEGATIVE_INFINITY);
    if (faintest > CATALOG_FAINTEST)
        throw new Error(`sternenheer: a list of stars reaches to ${CATALOG_FAINTEST} at most`);
    const { add, finish } = tally(faintest + FADE);
    for (const star of stars) {
        const [ra, de] = [(star.rightAscension * Math.PI) / 180, (star.declination * Math.PI) / 180];
        add(
            Math.min(Math.max(Math.round((star.magnitude + 2) / 0.0625), 0), CODES - 1),
            star.magnitude,
            Math.cos(de) * Math.cos(ra),
            Math.cos(de) * Math.sin(ra),
            Math.sin(de),
        );
    }
    return make(
        { source, tiers: [], from: Number.NEGATIVE_INFINITY, completeTo: faintest + FADE, count: stars.length },
        { parts: [], catalog: catalogFromStars(stars, "compact"), depth: finish() },
    );
}

/** The Yale Bright Star Catalogue from its unaltered `catalog` file, gzip compressed or not, in the catalog's order: its
 *  9,082 stars, 13 large-amplitude variables listed near a maximum set to their usual brightness, 14 fainter left out. */
export async function starsFromYale(bytes: ArrayBuffer | Uint8Array): Promise<Stars> {
    const raw = new Uint8Array(await unzipped(bytes));
    return starsFromList(atUsualBrightness(parseYale(new TextDecoder("latin1").decode(raw))), "yale");
}

async function unzipped(bytes: ArrayBuffer | Uint8Array): Promise<ArrayBuffer> {
    const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (view[0] !== 0x1f || view[1] !== 0x8b) return view.slice().buffer;
    const stream = new Blob([view.slice()]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).arrayBuffer();
}

/**
 * The files `loadStars` fetches by default, resolved next to the package's own files. The tiers are not shipped, ESA's,
 * CC BY-NC 3.0 IGO, made or fetched by `npx @himmelszelt/sternenheer data stars`; the Yale catalog ships, the unaltered
 * file of CDS V/50, fetched anew by `npx @himmelszelt/sternenheer data yale`. An application serves them from where it
 * likes and passes `from`.
 */
export const STAR_FILES = {
    1: /* @__PURE__ */ new URL("../data/stars-1.bin.gz", import.meta.url),
    2: /* @__PURE__ */ new URL("../data/stars-2.bin.gz", import.meta.url),
    3: /* @__PURE__ */ new URL("../data/stars-3.bin.gz", import.meta.url),
    4: /* @__PURE__ */ new URL("../data/stars-4.bin.gz", import.meta.url),
    yale: /* @__PURE__ */ new URL("../data/yale/catalog.gz", import.meta.url),
} as const;

/** Fetches stars: a tier of Tycho-2's, 1 by default, that tier alone, which `with` appends to the ones before; or the
 *  Yale catalog, read whole from its unaltered file, for who may not use ESA's data. It returns data and uploads
 *  nothing: a tier is appended to the stars a running pass holds, `setStars`. */
export async function loadStars(
    options: { tier?: StarTier; catalog?: "tycho2" | "yale"; from?: string | URL | ArrayBuffer | Response } = {},
): Promise<Stars> {
    const { tier = 1, catalog = "tycho2", from } = options;
    const source = from ?? (catalog === "yale" ? STAR_FILES.yale : STAR_FILES[tier]);
    let bytes: ArrayBuffer;
    if (source instanceof ArrayBuffer) bytes = source;
    else {
        const response = source instanceof Response ? source : await fetch(source);
        if (!response.ok)
            throw new Error(
                `sternenheer: ${response.status} fetching ${response.url || String(source)}; a file of stars`,
            );
        bytes = await response.arrayBuffer();
    }
    if (catalog === "yale") return starsFromYale(bytes);
    const stars = starsFromBuffer(await unzipped(bytes));
    if (from === undefined && stars.tiers[0] !== tier)
        throw new Error(`sternenheer: the file of tier ${tier} holds another`);
    return stars;
}

/**
 * How many stars of the sky a frame drawing the stars of `depth` to magnitude `drawn` takes, the last `fade`
 * magnitudes fading out by a smoothstep as the pass does: every star it draws at all.
 */
export function depthDrawn(depth: StarDepth, drawn: number, fade = 0.5): { stars: number } {
    let stars = 0;
    for (let code = 0; code < depth.counts.length; code++) {
        if (code * 0.0625 - 2 > drawn || (fade > 0 && code * 0.0625 - 2 >= drawn)) break;
        stars += depth.counts[code] ?? 0;
    }
    return { stars };
}

/** The magnitudes the tiers are cut at: tier 2 runs from the first, tier 3 from the second, tier 4 from the third. */
const TIER_CUTS = [7, 9.5, 11.5] as const;

/**
 * The deepest tier a frame needs: its limiting magnitude, as the pass reports it (`report().counts.cutoffMagnitude`) or
 * `cutoffMagnitude` gives it for a `StarView`, against each tier's cut, `margin` magnitudes early, so the next tier
 * is fetched before its first star would show. Never deeper than the `quality` level's: 2 by default, "medium"; 3 for
 * "high", where Tycho-2 is complete; 4 only for "ultra", since past 11.5 the catalog thins out and NASA's Milky Way
 * map holds most of those stars too.
 */
export function starTierFor(
    view: number | StarView,
    options: { margin?: number; quality?: QualityLevel } = {},
): StarTier {
    const { margin = 0, quality = "medium" } = options;
    const faintest = (typeof view === "number" ? view : cutoffMagnitude(view)) + margin;
    const needed = faintest <= TIER_CUTS[0] ? 1 : faintest <= TIER_CUTS[1] ? 2 : faintest <= TIER_CUTS[2] ? 3 : 4;
    return Math.min(needed, STARS_QUALITY[quality].deepestTier) as StarTier;
}

/** The faintest magnitude the tiles draw: tier 1's stars, and those to it of a tier that starts brighter. */
const FAINT_TO = 8;

/** The unit vector of a cell's middle and the angle to its farthest corner, in radians: the same for every tier. */
function cellCones(): Float32Array {
    const cones = new Float32Array(CELLS * 4);
    for (let cell = 0; cell < CELLS; cell++) {
        const center = cellDirection(cell, 0.5, 0.5);
        let radius = 0;
        for (const [u, v] of [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
        ] as const) {
            const c = cellDirection(cell, u, v);
            radius = Math.max(radius, Math.acos(Math.min(1, c[0] * center[0] + c[1] * center[1] + c[2] * center[2])));
        }
        cones.set([...center, radius], cell * 4);
    }
    return cones;
}

/** Deep stars from per cell a list of [place, code] pairs, brightest first. */
function deepFrom(cells: number[][]): DeepStars | null {
    const counts = Uint32Array.from(cells, (list) => list.length / 2);
    const cellBlocks = new Uint32Array(CELLS + 1);
    for (let cell = 0; cell < CELLS; cell++)
        cellBlocks[cell + 1] = (cellBlocks[cell] ?? 0) + Math.ceil((counts[cell] ?? 0) / BLOCK);
    const blocks = cellBlocks[CELLS] ?? 0;
    const count = counts.reduce((a, b) => a + b, 0);
    if (count === 0) return null;
    const data = new Uint32Array(blocks * COMPACT_BLOCK_WORDS);
    cells.forEach((list, cell) => {
        const first = cellBlocks[cell] ?? 0;
        for (let b = first; b < (cellBlocks[cell + 1] ?? 0); b++) {
            const base = b * COMPACT_BLOCK_WORDS;
            data[base] = cell;
            for (let k = 0; k < BLOCK; k++) {
                const i = ((b - first) * BLOCK + k) * 2;
                const [place, code] = i < list.length ? [list[i] ?? 0, list[i + 1] ?? 0] : [0xffffffff, 0xffff];
                data[base + 1 + k] = place;
                data[base + 65 + (k >> 1)] = ((data[base + 65 + (k >> 1)] ?? 0) | (code << ((k & 1) * 16))) >>> 0;
            }
        }
    });
    const cones = cellCones();
    const codeOf = (slot: number) =>
        ((data[Math.floor(slot / 64) * COMPACT_BLOCK_WORDS + 65 + ((slot % 64) >> 1)] ?? 0) >>> ((slot & 1) * 16)) &
        0xff;
    return {
        count,
        data,
        compact: true,
        blockSize: BLOCK,
        blocks,
        cellBlocks,
        cellCones: cones,
        ...cellDepthsOf(cellBlocks, cones, counts, codeOf),
    };
}

/** The stars as the pass holds them: the catalog and the faint stars drawn through the tiles, the deep ones summed
 *  into the pixels, and how deep they go, with which the pass draws to the camera's limit; null, to all of them. */
export interface StarSet {
    catalog: StarCatalog | null;
    faint: PackedStars | null;
    deep: DeepStars | null;
    depth: StarDepth | null;
}

/**
 * What the stars pass holds of stars in this layout: the bright ones with their proper motions as its compact catalog,
 * the rest of tier 1 as its faint stars in cells, both drawn as images in tiles, and the later tiers as its deep stars,
 * whose light is summed into the pixels. Only the stars up to `completeTo`, to the sixteenth of a magnitude of the
 * faint stars' code: those past it in a tier's last blocks show once the next tier is appended. A catalog read whole is
 * all catalog. And their `depth`: with it the pass draws to the camera's limiting magnitude, the last half magnitude
 * faded in, and hands the Milky Way the rest. `drawn`, the tiers to take, all by default: one left out is neither drawn
 * nor counted, and the stars end where the last one taken does.
 */
export function starSet(
    stars: Stars,
    drawn: readonly StarTier[] = stars.tiers,
): StarSet & { catalog: StarCatalog; depth: StarDepth } {
    const held = inside.get(stars);
    if (!held) throw new Error("sternenheer: not stars of loadStars");
    if (held.catalog && held.depth) return { catalog: held.catalog, faint: null, deep: null, depth: held.depth };
    const parts = held.parts.filter((part) => drawn.includes(part.tier));
    const completeTo = parts.reduce((m, part) => Math.max(m, part.completeTo), Number.NEGATIVE_INFINITY);
    const top = Math.round((completeTo + 2) / 0.0625);
    const { add, finish } = tally(completeTo);
    const bright: Star[] = [];
    const faint: number[][] = Array.from({ length: CELLS }, () => []);
    const deep: number[][] = Array.from({ length: CELLS }, () => []);
    const faintTop = Math.round((FAINT_TO + 2) / 0.0625);
    for (const part of parts) {
        const tiles = part.tier === 1 || part.from < FAINT_TO;
        // A tier from where the Milky Way's cells stop counting: the map holds its stars, wholly or in part.
        const past = part.from >= CELL_TO;
        let block = 0;
        let sideAt = 0;
        for (let cell = 0; cell < CELLS; cell++)
            for (let b = 0; b < (part.cellBlocks[cell] ?? 0); b++, block++) {
                const base = block * COMPACT_BLOCK_WORDS;
                const withSide = b < (part.sideBlocks[cell] ?? 0);
                for (let k = 0; k < BLOCK; k++) {
                    const place = part.data[base + 1 + k] ?? 0;
                    const info = ((part.data[base + 65 + (k >> 1)] ?? 0) >>> ((k & 1) * 16)) & 0xffff;
                    const s = withSide ? sideAt++ * 4 : -1;
                    if (info === 0xffff || (info & 0xff) > top) continue;
                    const [x, y, z] = cellDirection(
                        cell,
                        ((place & 0xffff) + 0.5) / 65536,
                        ((place >>> 16) + 0.5) / 65536,
                    );
                    const code = info & 0xff;
                    const magnitude = withSide ? (part.side[s + 2] ?? 0) / 100 : code * 0.0625 - 2;
                    add(code, magnitude, x, y, z, past || magnitude > CELL_TO ? mapShare(magnitude) : 1);
                    if (withSide) {
                        if (magnitude <= CATALOG_FAINTEST) {
                            const colorIndex = (part.side[s + 3] ?? 0) / 100;
                            bright.push({
                                magnitude,
                                rightAscension: ((((Math.atan2(y, x) * 180) / Math.PI) % 360) + 360) % 360,
                                declination: (Math.asin(Math.max(-1, Math.min(1, z))) * 180) / Math.PI,
                                properMotionRightAscension: (part.side[s] ?? 0) / 1000,
                                properMotionDeclination: (part.side[s + 1] ?? 0) / 1000,
                                color: colorFromColorIndex(colorIndex),
                                colorIndex,
                            });
                            continue;
                        }
                    }
                    (part.tier === 1 || (tiles && (info & 0xff) <= faintTop) ? faint : deep)[cell]?.push(place, info);
                }
            }
    }
    return {
        catalog: catalogFromStars(bright, "compact"),
        faint: deepFrom(faint),
        deep: deepFrom(deep),
        depth: finish(),
    };
}
