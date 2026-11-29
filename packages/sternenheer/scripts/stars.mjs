#!/usr/bin/env node
// Makes the star tiers, data/stars-1.bin.gz, stars-2.bin.gz and stars-3.bin.gz, their manifest data/stars.json and
// their notice data/stars-LICENSE.txt, from the unaltered catalogues: the Tycho-2 Catalogue (Høg et al. 2000) as NASA's
// HEASARC serves it, its supplement 1 from the CDS (I/259, the stars brighter than VT 1.9 and some others), and the
// Hipparcos Catalogue (ESA 1997) as HEASARC serves it, for the photometry and the motions Tycho-2 lacks.
//
// Johnson V and B-V from Tycho's two bands, as the ReadMe of I/259 (note 7) gives them after ESA SP-1200 (1997), vol. 1,
// sect. 1.3: V = VT - 0.090 (BT - VT), B-V = 0.850 (BT - VT). Where Tycho's photometry is poor or partial, Hipparcos':
// an entry whose Hipparcos number no other entry shares takes Hipparcos' V and B-V; a supplement entry with Hp in place
// of VT takes its system's B-V and V = Hp - (Hp - V) of the system; another entry with one band and a Hipparcos number
// takes Hipparcos' B-V and V from its band; one with one band and none, B-V 0.65, the typical star's.
//
// Places at equinox and epoch J2000.0: Tycho-2's mean place where it has one; for a photocentre of a pair (flag P) and
// for an entry without a mean place (flag X) the observed place moved to 2000 by the motion, for X entries with a
// Hipparcos number Hipparcos' motion; the supplement's places, of 1991.25, moved by theirs. The Hipparcos entries in
// neither file are added from Hipparcos. Stars to V 11.5 only: fainter ones are in NASA's Milky Way map.
//
// One order for all tiers: by cell, the six faces of a cube cut 8 by 8 (`cellOf` in common.mjs), brightest first by V
// in thousandths, ties by the TYC identifier, in blocks of 64. A tier is a run of whole blocks per cell: tier 1 to the
// block that holds the cell's last star of V 8.0, tier 2 of 10.0, tier 3 of 11.5, only a cell's last block filled up
// with empty stars, so the files concatenate. The leading blocks of tier 1, level 0, those to the cell's last star of
// V 6.5, carry a side record per star: proper motions, V and B-V as Int16 in milliarcseconds a year and hundredths.
//
// A file, gzip around: a header of 16 little-endian words (the tag "SHST", version 1, the tier, the grid, the block's
// size, cells, stars, blocks, then as floats the magnitude it runs from and the one it is complete to, the epoch, then
// the side records, the level's limit as a float, three zeros), per cell its blocks and its blocks with side records
// as Uint16, the records of 6 bytes as `packCells` lays them out (the place in the cell in 16 bits across and 16 up, the
// magnitude in sixteenths from -2 and B-V in hundredths from -0.5 in a byte each, an empty one all ones) as byte
// planes, then the side records of 8 bytes as byte planes. `starsFromBuffer` in src/tiers.ts reads it.
//
// ESA's terms, CC BY-NC 3.0 IGO, keep the files out of the MIT package: built here or by
// `npx @himmelszelt/sternenheer data stars --build`, else fetched from the asset mirror. Deterministic: integer codes
// before sorting, a total order, no dates; stars.json holds the SHA-256 of the files and of their unpacked bytes.
// Rerunnable: `pnpm data:stars [--out <dir>] [--cache <dir>] [--force]`. Downloads 216 MB once into the cache.
// An experiment, `--tier4`: stars-4.bin.gz alone, every star past 11.5, from where tier 3's last star ends in each cell;
// the magnitude code clips those past 13.875. Another, `--set4 <a,b,c>`: four tiers cut at V a, b and c and the rest,
// stars-set4-1.bin.gz to stars-set4-4.bin.gz. Either leaves the other files, the manifest and the notice untouched.
// Tier 1 must hold every star a constellation's line ends on, among those with side records: the script fails if not.
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { createGunzip, gunzipSync, gzipSync } from "node:zlib";
import { cellOf, DATA, download, megabytes, options, upToDate } from "./common.mjs";
import { sha256 } from "./mirror.mjs";

const SOURCES = {
    tycho2: "https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_tycho2.tdat.gz",
    supplement: "https://vizier.cfa.harvard.edu/ftp/cats/1/259/suppl_1.dat.gz",
    hipparcos: "https://heasarc.gsfc.nasa.gov/FTP/heasarc/dbase/tdat_files/heasarc_hipparcos.tdat.gz",
};
/** The cuts: the level with side records, then the three tiers and the experimental fourth, in thousandths of a
 *  magnitude. */
const LEVEL0 = 6500;
const CUTS = [8000, 10000, 11500, 13875];
const BLOCK = 64;
const CELLS = 384;
const MAGIC = 0x54534853;
const TYPICAL_BV = 0.65;
const RAD = Math.PI / 180;
const MAGNITUDE_ZERO_LUX = 128_000 * 10 ** (0.4 * -26.74);
const BAND = [35, 45];
/** The band light is tallied per quarter magnitude from -2, as the deep stars' depths. */
const STEPS = 64;

export const STARS_NOTICE = `The star tiers stars-1.bin.gz, stars-2.bin.gz, stars-3.bin.gz and stars.json are an adaptation of
- the Tycho-2 Catalogue (Høg, E. et al. 2000, A&A 355, L27) with its supplement 1 (CDS I/259), and
- the Hipparcos Catalogue (ESA 1997, The Hipparcos and Tycho Catalogues, ESA SP-1200).
Credit: ESA.
License: CC BY-NC 3.0 IGO, https://creativecommons.org/licenses/by-nc/3.0/igo/ : non-commercial use only. For any
commercial use ask ESA first, data.licences@esa.int, as https://www.cosmos.esa.int/web/esdc/terms-and-conditions says.
Changes: a selection of stars to V 11.5 and of columns; Johnson V and B-V derived from Tycho's BT and VT by
V = VT - 0.090 (BT - VT), B-V = 0.850 (BT - VT) (ESA SP-1200, vol. 1, sect. 1.3), or taken from Hipparcos where its
number is unique to the entry or Tycho lacks a band; places moved to epoch J2000.0 by their proper motions, Hipparcos'
for Tycho-2 entries without a mean place; the Hipparcos entries in neither Tycho file added; places rounded to 0.8
arcseconds, magnitudes to a sixteenth, colors to a hundredth; sorted into cells of the sky.
The changes were made by the himmelszelt project (https://github.com/cgcostume/himmelszelt); ESA endorses none of it.
The scripts that make the files from the unaltered catalogues are MIT: packages/sternenheer/scripts/stars.mjs.
`;

const { out, cache, force, flag, option } = options();
const tier4 = flag("--tier4");
const set4 = option("--set4", null);
const cuts = set4 ? [...set4.split(",").map((v) => Math.round(Number(v) * 1000)), CUTS[3]] : CUTS;
if (
    set4 &&
    (cuts.length !== 4 || !cuts.every((c, k) => Number.isFinite(c) && c >= LEVEL0 && (k === 0 || c > cuts[k - 1])))
)
    throw new Error(`--set4 takes three rising magnitudes from ${LEVEL0 / 1000} on, not "${set4}"`);
const names = [1, 2, 3, 4].map((t) => join(out, `stars-${set4 ? "set4-" : ""}${t}.bin.gz`));
const manifestPath = join(out, "stars.json");
const noticePath = join(out, "stars-LICENSE.txt");
const script = fileURLToPath(import.meta.url);
console.log(STARS_NOTICE);
const outputs = set4 ? names : tier4 ? [names[3]] : [...names.slice(0, 3), manifestPath];
if (!set4 && outputs.every((p) => upToDate(p, [script], force))) {
    console.log(`${outputs.join(", ")} are up to date`);
    process.exit(0);
}
const files = {
    tycho2: download(SOURCES.tycho2, join(cache, "tycho2"), "heasarc_tycho2.tdat.gz", "200 MB"),
    supplement: download(SOURCES.supplement, join(cache, "tycho2"), "suppl_1.dat.gz", "0.7 MB"),
    hipparcos: download(SOURCES.hipparcos, join(cache, "hipparcos"), "heasarc_hipparcos.tdat.gz", "15 MB"),
};

const num = (text) => (text === undefined || text.trim() === "" ? Number.NaN : Number(text));

/** The rows of a HEASARC table, as functions from a column's name to its text. */
async function* heasarc(path) {
    const lines = createInterface({ input: createReadStream(path).pipe(createGunzip()), crlfDelay: Infinity });
    let index = null;
    let inData = false;
    for await (const line of lines) {
        if (!inData) {
            if (line.startsWith("line[1] = "))
                index = Object.fromEntries(
                    line
                        .slice(10)
                        .trim()
                        .split(/\s+/)
                        .map((name, i) => [name, i]),
                );
            inData = line === "<DATA>";
            continue;
        }
        if (line.startsWith("<END>")) break;
        if (!index) throw new Error(`${path}: no columns before the data`);
        const fields = line.split("|");
        yield (name) => {
            if (!(name in index)) throw new Error(`${path}: no column ${name}`);
            return fields[index[name]];
        };
    }
}

// Hipparcos: per number its place at J1991.25, V, B-V, motions and Hp.
const hipparcos = new Map();
for await (const text of heasarc(files.hipparcos))
    hipparcos.set(Number(text("hip_number")), {
        ra: num(text("ra")),
        de: num(text("dec")),
        v: num(text("vmag")),
        bv: num(text("bv_color")),
        pmRa: num(text("pm_ra")),
        pmDe: num(text("pm_dec")),
        hp: num(text("hip_mag")),
    });

// Tycho-2 and its supplement, the raw fields of every entry.
const MAX = 2_600_000;
const raw = {
    tyc: new Float64Array(MAX),
    meanRa: new Float64Array(MAX),
    meanDe: new Float64Array(MAX),
    obsRa: new Float64Array(MAX),
    obsDe: new Float64Array(MAX),
    epRa: new Float64Array(MAX),
    epDe: new Float64Array(MAX),
    pmRa: new Float64Array(MAX),
    pmDe: new Float64Array(MAX),
    bt: new Float64Array(MAX),
    vt: new Float64Array(MAX),
    hip: new Int32Array(MAX),
    // 0 main, 1 supplement; the main's position flag: 0 mean place, 1 P, 2 X; the supplement's mflag: 0 both bands, 1 B, 2 V, 3 H.
    file: new Uint8Array(MAX),
    flag: new Uint8Array(MAX),
};
let n = 0;
const tycNumber = (t1, t2, t3) => t1 * 1e6 + t2 * 10 + t3;
for await (const text of heasarc(files.tycho2)) {
    const [t1, t2, t3] = text("name").slice(4).split("-").map(Number);
    const pf = text("position_flag");
    raw.tyc[n] = tycNumber(t1, t2, t3);
    raw.meanRa[n] = num(text("mean_ra"));
    raw.meanDe[n] = num(text("mean_dec"));
    raw.obsRa[n] = num(text("observed_ra"));
    raw.obsDe[n] = num(text("observed_dec"));
    raw.epRa[n] = num(text("observed_ra_epoch"));
    raw.epDe[n] = num(text("observed_dec_epoch"));
    raw.pmRa[n] = num(text("pm_ra"));
    raw.pmDe[n] = num(text("pm_dec"));
    raw.bt[n] = num(text("bt_mag"));
    raw.vt[n] = num(text("vt_mag"));
    raw.hip[n] = text("hip_number") === "" ? 0 : Number(text("hip_number"));
    raw.file[n] = 0;
    raw.flag[n] = pf === "P" ? 1 : pf === "X" ? 2 : 0;
    n++;
}
const mainCount = n;
for (const line of gunzipSync(readFileSync(files.supplement)).toString("latin1").split("\n")) {
    if (line.trim() === "") continue;
    // 1-based byte columns, as the ReadMe of I/259 gives them for suppl_1.dat.
    const s = (a, b) => line.slice(a - 1, b);
    raw.tyc[n] = tycNumber(Number(s(1, 4)), Number(s(6, 10)), Number(s(12, 12)));
    raw.obsRa[n] = num(s(16, 27));
    raw.obsDe[n] = num(s(29, 40));
    raw.epRa[n] = raw.epDe[n] = 1991.25;
    raw.meanRa[n] = raw.meanDe[n] = Number.NaN;
    raw.pmRa[n] = num(s(42, 48));
    raw.pmDe[n] = num(s(50, 56));
    raw.bt[n] = num(s(84, 89));
    raw.vt[n] = num(s(97, 102));
    raw.hip[n] = s(116, 121).trim() === "" ? 0 : Number(s(116, 121));
    raw.file[n] = 1;
    const mflag = { " ": 0, B: 1, V: 2, H: 3 }[s(82, 82)];
    if (mflag === undefined) throw new Error(`supplement: no magnitude flag in "${line}"`);
    raw.flag[n] = mflag;
    n++;
}
const supplementCount = n - mainCount;
if (mainCount !== 2_539_913 || supplementCount !== 17_588)
    throw new Error(`Tycho-2 has ${mainCount} entries and its supplement ${supplementCount}: has a file changed?`);

const uses = new Map();
for (let i = 0; i < n; i++) if (raw.hip[i] > 0) uses.set(raw.hip[i], (uses.get(raw.hip[i]) ?? 0) + 1);

/** A place moved by a proper motion in mas a year (the one in right ascension times cos δ) over `years`. */
function moved(ra, de, pmRa, pmDe, years) {
    if (Number.isNaN(pmRa) || Number.isNaN(pmDe) || years === 0) return [ra, de];
    const d = de + (pmDe * years) / 3.6e6;
    return [(ra + (pmRa * years) / 3.6e6 / Math.max(Math.cos(de * RAD), 1e-6) + 360) % 360, d];
}

// Every star: place, V and B-V in thousandths, motions in mas a year (NaN for none), the key for ties, the source.
const stars = { ra: [], de: [], v: [], bv: [], pmRa: [], pmDe: [], key: [], source: [] };
const policy = { hipparcos: 0, hp: 0, oneBandHipparcos: 0, typical: 0, xMotion: 0, pPlaces: 0, hipparcosOnly: 0 };
function add(ra, de, v, bv, pmRa, pmDe, key, source) {
    if (![ra, de, v, bv].every(Number.isFinite)) throw new Error(`star ${key} did not parse`);
    stars.ra.push(ra);
    stars.de.push(de);
    stars.v.push(Math.round(v * 1000));
    stars.bv.push(Math.round(bv * 1000));
    stars.pmRa.push(pmRa);
    stars.pmDe.push(pmDe);
    stars.key.push(key);
    stars.source.push(source);
}
for (let i = 0; i < n; i++) {
    const supplement = raw.file[i] === 1;
    const [bt, vt] = [raw.bt[i], raw.vt[i]];
    const h = raw.hip[i] > 0 ? (hipparcos.get(raw.hip[i]) ?? null) : null;
    // The band an entry has alone: B, V, or Hp in place of VT; none where it has both.
    const band =
        !Number.isNaN(bt) && !Number.isNaN(vt)
            ? ""
            : Number.isNaN(vt)
              ? "B"
              : raw.flag[i] === 3 && supplement
                ? "H"
                : "V";
    if (Number.isNaN(bt) && Number.isNaN(vt)) throw new Error(`TYC ${raw.tyc[i]} has no magnitude`);
    const fromBand = (bvIndex) => {
        const d = bvIndex / 0.85;
        return band === "B" ? bt - d - 0.09 * d : band === "H" ? vt : vt - 0.09 * d;
    };
    let v = band === "" ? vt - 0.09 * (bt - vt) : fromBand(TYPICAL_BV);
    let bv = band === "" ? 0.85 * (bt - vt) : TYPICAL_BV;
    if (h && uses.get(raw.hip[i]) === 1 && !Number.isNaN(h.v) && !Number.isNaN(h.bv)) {
        [v, bv] = [h.v, h.bv];
        policy.hipparcos++;
    } else if (band === "H" && h && !Number.isNaN(h.bv) && !Number.isNaN(h.v)) {
        [v, bv] = [vt - (h.hp - h.v), h.bv];
        policy.hp++;
    } else if (band !== "" && h && !Number.isNaN(h.bv)) {
        bv = h.bv;
        v = fromBand(bv);
        policy.oneBandHipparcos++;
    } else if (band !== "") policy.typical++;
    let [pmRa, pmDe] = [raw.pmRa[i], raw.pmDe[i]];
    let ra = raw.meanRa[i];
    let de = raw.meanDe[i];
    if (supplement || raw.flag[i] !== 0) {
        if (!supplement && raw.flag[i] === 2 && h && !Number.isNaN(h.pmRa) && !Number.isNaN(h.pmDe)) {
            [pmRa, pmDe] = [h.pmRa, h.pmDe];
            policy.xMotion++;
        }
        if (!supplement && raw.flag[i] === 1) policy.pPlaces++;
        // Each coordinate from its own epoch.
        de = moved(0, raw.obsDe[i], 0, pmDe, 2000 - raw.epDe[i])[1];
        ra = moved(raw.obsRa[i], raw.obsDe[i], pmRa, 0, 2000 - raw.epRa[i])[0];
    }
    add(ra, de, v, bv, pmRa, pmDe, raw.tyc[i] * 2 + raw.file[i], raw.file[i]);
}
for (const [number, h] of [...hipparcos].sort((a, b) => a[0] - b[0])) {
    if (uses.has(number) || Number.isNaN(h.ra) || Number.isNaN(h.de) || Number.isNaN(h.v)) continue;
    const [ra, de] = moved(h.ra, h.de, h.pmRa, h.pmDe, 2000 - 1991.25);
    add(ra, de, h.v, Number.isNaN(h.bv) ? TYPICAL_BV : h.bv, h.pmRa, h.pmDe, 2e10 + number, 2);
    policy.hipparcosOnly++;
}
const total = stars.v.length;
console.log(
    `${mainCount.toLocaleString()} entries of Tycho-2, ${supplementCount.toLocaleString()} of its supplement, ${policy.hipparcosOnly} Hipparcos entries in neither; ` +
        `V and B-V from Hipparcos ${policy.hipparcos.toLocaleString()}, from Hp ${policy.hp.toLocaleString()}, one band with Hipparcos' B-V ${policy.oneBandHipparcos}, ` +
        `one band with B-V ${TYPICAL_BV} ${policy.typical}; Hipparcos' motion for X entries ${policy.xMotion.toLocaleString()}; observed places for pairs ${policy.pPlaces.toLocaleString()}`,
);

// The counts, as the design tabulates them: all, by source, and without proper motion.
const counts = [];
console.log("V up to       all       main  supplement  Hipparcos  without motion");
for (const to of [6500, 7000, 7500, 8000, 8500, 9000, 9500, 10000, 10500, 11000, 11500, 12000, 99000]) {
    const row = { to: to / 1000, all: 0, main: 0, supplement: 0, hipparcos: 0, withoutMotion: 0 };
    for (let i = 0; i < total; i++) {
        if (stars.v[i] > to) continue;
        row.all++;
        row[["main", "supplement", "hipparcos"][stars.source[i]]]++;
        if (Number.isNaN(stars.pmRa[i]) || Number.isNaN(stars.pmDe[i])) row.withoutMotion++;
    }
    counts.push(row);
    console.log(
        `${(to === 99000 ? "all" : row.to.toFixed(1)).padStart(7)} ${[row.all, row.main, row.supplement, row.hipparcos, row.withoutMotion].map((x, k) => x.toLocaleString().padStart([10, 10, 11, 10, 15][k])).join(" ")}`,
    );
}

// Near-equal pairs between main and supplement: within 1" and half a magnitude.
const pairs = [];
{
    const grid = new Map();
    const cellKey = (ra, de) => `${Math.floor(de * 360)} ${Math.floor(ra * 360) % 129600}`;
    for (let i = 0; i < total; i++)
        if (stars.source[i] === 1)
            grid.set(cellKey(stars.ra[i], stars.de[i]), [...(grid.get(cellKey(stars.ra[i], stars.de[i])) ?? []), i]);
    for (let i = 0; i < total; i++) {
        if (stars.source[i] !== 0) continue;
        const [ra, de] = [stars.ra[i], stars.de[i]];
        for (const dd of [-1, 0, 1])
            for (const dr of [-1, 0, 1])
                for (const j of grid.get(
                    `${Math.floor(de * 360) + dd} ${(Math.floor(ra * 360) + dr + 129600) % 129600}`,
                ) ?? []) {
                    const apart =
                        Math.hypot((((stars.ra[j] - ra + 540) % 360) - 180) * Math.cos(de * RAD), stars.de[j] - de) *
                        3600;
                    if (apart <= 1 && Math.abs(stars.v[j] - stars.v[i]) <= 500)
                        pairs.push({
                            main: stars.key[i] / 2,
                            supplement: (stars.key[j] - 1) / 2,
                            apart: Number(apart.toFixed(2)),
                            v: [stars.v[i] / 1000, stars.v[j] / 1000],
                        });
                }
    }
    console.log(`${pairs.length} near-equal pairs of main and supplement within 1" and 0.5 magnitudes`);
}

// Cells and order; the stars to V 11.5 only.
const cell = new Uint16Array(total);
const place = new Uint32Array(total);
const kept = [];
for (let i = 0; i < total; i++) {
    if (stars.v[i] > CUTS[2] && !tier4 && !set4) continue;
    const [ra, de] = [stars.ra[i] * RAD, stars.de[i] * RAD];
    const { cell: c, local } = cellOf([Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)]);
    cell[i] = c;
    place[i] =
        (Math.min(Math.floor(local[0] * 65536), 65535) | (Math.min(Math.floor(local[1] * 65536), 65535) << 16)) >>> 0;
    kept.push(i);
}
kept.sort((a, b) => cell[a] - cell[b] || stars.v[a] - stars.v[b] || stars.key[a] - stars.key[b]);
const byCell = Array.from({ length: CELLS }, () => []);
for (const i of kept) byCell[cell[i]].push(i);
const blocksUpTo = (list, to) => Math.ceil(list.filter((i) => stars.v[i] <= to).length / BLOCK);
const bounds = byCell.map((list) => {
    const level = blocksUpTo(list, LEVEL0);
    const b1 = Math.max(level, blocksUpTo(list, cuts[0]));
    const b2 = Math.max(b1, blocksUpTo(list, cuts[1]));
    // Today's tier 3 ends at its last star; tier 4 runs on from there. In the set of four, whole blocks throughout.
    const b3 = Math.max(b2, blocksUpTo(list, cuts[2]));
    const n3 = set4 ? b3 * BLOCK : list.filter((i) => stars.v[i] <= cuts[2]).length;
    return { level, n3, ends: [0, b1, b2, b3, b3 + Math.ceil(Math.max(list.length - n3, 0) / BLOCK)] };
});

// Every star a constellation's line ends on, from data/brightstars.csv, within an arcminute of one of tier 1's stars
// with side records: what matchConstellations moves the lines onto (Mira, a variable, is three magnitudes off).
if (!tier4) {
    const bright = readFileSync(join(DATA, "brightstars.csv"), "utf8").trim().split("\n").slice(1);
    const lines = readFileSync(join(DATA, "constellations.csv"), "utf8").trim().split("\n").slice(1);
    const used = new Set(lines.flatMap((row) => row.split(",").slice(1).map(Number)));
    const grid = new Map();
    const key = (ra, de) => `${Math.floor(de * 60)} ${(Math.floor(ra * 60) + 21600) % 21600}`;
    byCell.forEach((list, c) => {
        for (let k = 0; k < bounds[c].level * BLOCK && k < list.length; k++)
            grid.set(key(stars.ra[list[k]], stars.de[list[k]]), [
                ...(grid.get(key(stars.ra[list[k]], stars.de[list[k]])) ?? []),
                list[k],
            ]);
    });
    let faintest = [Number.NEGATIVE_INFINITY, 0];
    let off = [-1, 0];
    for (const row of used) {
        const [v, raHours, de] = bright[row].split(",").map(Number);
        const ra = raHours * 15;
        const cos = Math.max(Math.cos(de * RAD), 1e-3);
        let found = -1;
        for (let d = -1; d <= 1; d++)
            for (let c = -Math.ceil(1 / cos); c <= Math.ceil(1 / cos); c++)
                for (const i of grid.get(key(ra + c / 60, de + d / 60)) ?? []) {
                    const apart = Math.hypot((((stars.ra[i] - ra + 540) % 360) - 180) * cos, stars.de[i] - de);
                    if (apart <= 1 / 60 && (found < 0 || stars.v[i] < stars.v[found])) found = i;
                }
        if (found < 0)
            throw new Error(`tier 1 lacks star ${row} of brightstars.csv, V ${v}, on a constellation's line`);
        if (v > faintest[0]) faintest = [v, stars.v[found] / 1000];
        if (Math.abs(stars.v[found] / 1000 - v) > Math.abs(off[1])) off = [row, stars.v[found] / 1000 - v];
    }
    const named = new Set(lines.map((row) => row.split(",")[0])).size;
    console.log(
        `tier 1 holds all ${used.size} stars of the lines of ${named} constellations; the faintest V ${faintest[0]} (Yale), ${faintest[1]} here; most off: star ${off[0]}, ${off[1].toFixed(2)}`,
    );
}

const clamp = (x, top) => Math.min(Math.max(x, 0), top);
const magnitudeCode = (mmag) => clamp(Math.round((mmag + 2000) / 62.5), 254);
const colorCode = (bvm) => clamp(Math.round((bvm + 500) / 10), 255);
const int16 = (x) => Math.min(Math.max(Math.round(x), -32768), 32767);

/** Byte planes of `records` records of `stride` bytes, as `writePlanes` in common.mjs lays them out. */
function planes(bytes, stride) {
    const records = bytes.length / stride;
    const p = new Uint8Array(bytes.length);
    for (let k = 0; k < stride; k++) for (let r = 0; r < records; r++) p[k * records + r] = bytes[r * stride + k];
    return p;
}

const lux = (mmag) => MAGNITUDE_ZERO_LUX * 10 ** (-0.4 * (mmag / 1000));
const bandSolidAngle = 2 * Math.PI * (Math.sin(BAND[1] * RAD) - Math.sin(BAND[0] * RAD));
const step = (mmag) => clamp(Math.floor((mmag + 2000) / 250), STEPS - 1);
const tiers = [];
for (const tier of set4 ? [1, 2, 3, 4] : tier4 ? [4] : [1, 2, 3]) {
    const cellBlocks = bounds.map(({ ends }) => ends[tier] - ends[tier - 1]);
    const sideBlocks = bounds.map(({ level }) => (tier === 1 ? level : 0));
    const blocks = cellBlocks.reduce((a, b) => a + b, 0);
    const sides = sideBlocks.reduce((a, b) => a + b, 0) * BLOCK;
    const records = new Uint8Array(blocks * BLOCK * 6).fill(0xff);
    const side = new Uint8Array(sides * 8);
    const sideView = new DataView(side.buffer);
    const recordView = new DataView(records.buffer);
    const band = new Float64Array(STEPS);
    const sky = new Float64Array(STEPS);
    let [slot, sideSlot, count, faintest] = [0, 0, 0, Number.NEGATIVE_INFINITY];
    byCell.forEach((list, c) => {
        const { ends, level, n3 } = bounds[c];
        const first = tier === 4 ? n3 : ends[tier - 1] * BLOCK;
        for (let k = first; k < first + (ends[tier] - ends[tier - 1]) * BLOCK; k++, slot++) {
            const i = list[k];
            if (tier === 1 && k < level * BLOCK) sideSlot++;
            if (i === undefined) continue;
            count++;
            faintest = Math.max(faintest, stars.v[i]);
            recordView.setUint32(slot * 6, place[i], true);
            recordView.setUint16(slot * 6 + 4, magnitudeCode(stars.v[i]) | (colorCode(stars.bv[i]) << 8), true);
            if (tier === 1 && k < level * BLOCK) {
                const at = (sideSlot - 1) * 8;
                const motion = (pm) => (Number.isNaN(pm) ? 0 : int16(pm));
                sideView.setInt16(at, motion(stars.pmRa[i]), true);
                sideView.setInt16(at + 2, motion(stars.pmDe[i]), true);
                sideView.setInt16(at + 4, Math.round(stars.v[i] / 10), true);
                sideView.setInt16(at + 6, Math.round(stars.bv[i] / 10), true);
            }
            const light = lux(stars.v[i]);
            sky[step(stars.v[i])] += light / (4 * Math.PI);
            if (stars.de[i] >= BAND[0] && stars.de[i] <= BAND[1]) band[step(stars.v[i])] += light / bandSolidAngle;
        }
    });
    const header = new DataView(new ArrayBuffer(64));
    for (const [k, word] of [MAGIC, 1, tier, 8, BLOCK, CELLS, count, blocks].entries())
        header.setUint32(k * 4, word, true);
    header.setFloat32(32, tier === 1 ? -99 : cuts[tier - 2] / 1000, true);
    header.setFloat32(36, cuts[tier - 1] / 1000, true);
    header.setFloat32(40, 2000, true);
    header.setUint32(44, sides, true);
    header.setFloat32(48, LEVEL0 / 1000, true);
    const table = new DataView(new ArrayBuffer(CELLS * 4));
    for (let c = 0; c < CELLS; c++) {
        table.setUint16(c * 4, cellBlocks[c], true);
        table.setUint16(c * 4 + 2, sideBlocks[c], true);
    }
    const unpacked = Buffer.concat([
        new Uint8Array(header.buffer),
        new Uint8Array(table.buffer),
        planes(records, 6),
        planes(side, 8),
    ]);
    const packed = gzipSync(unpacked, { level: 9 });
    const path = names[tier - 1];
    writeFileSync(`${path}.part`, packed);
    renameSync(`${path}.part`, path);
    const perCell = cellBlocks.map((b) => b * BLOCK).sort((a, b) => a - b);
    tiers.push({
        name: `stars-${tier}.bin.gz`,
        tier,
        stars: count,
        blocks,
        sideRecords: sides,
        from: tier === 1 ? null : cuts[tier - 2] / 1000,
        completeTo: cuts[tier - 1] / 1000,
        faintest: faintest / 1000,
        slotsPerCell: { least: perCell[0], median: perCell[CELLS / 2], most: perCell[CELLS - 1] },
        size: packed.length,
        unpacked: unpacked.length,
        sha256: createHash("sha256").update(packed).digest("hex"),
        sha256Unpacked: createHash("sha256").update(unpacked).digest("hex"),
        bandLight: Array.from(band, (x) => Number(x.toPrecision(6))),
        skyLight: Array.from(sky, (x) => Number(x.toPrecision(6))),
    });
    console.log(
        `Wrote tier ${tier}, ${count.toLocaleString()} stars to V ${(cuts[tier - 1] / 1000).toFixed(1)}, ${blocks.toLocaleString()} blocks, ${sides.toLocaleString()} side records, ` +
            `faintest ${(faintest / 1000).toFixed(2)}, ${megabytes(unpacked.length)}, ${megabytes(packed.length)} packed, to ${path}`,
    );
}

if (tier4 || set4) process.exit(0);

// The band's light against the integrated starlight the Milky Way's map is calibrated to.
const calibration = JSON.parse(readFileSync(join(DATA, "milkyway.json"), "utf8"));
const starlight = (MAGNITUDE_ZERO_LUX * 10 ** (-0.4 * calibration.magnitudesPerArcsecond)) / (RAD / 3600) ** 2;
let sum = 0;
for (const t of tiers) {
    sum += t.bandLight.reduce((a, b) => a + b, 0);
    console.log(
        `tiers to ${t.tier}: ${((100 * sum) / starlight).toFixed(1)}% of the integrated starlight over declination ${BAND[0]}° to ${BAND[1]}°, ${starlight.toExponential(4)} cd/m²`,
    );
}

const source = (path, url) => ({
    name: path.split("/").at(-1),
    url,
    size: readFileSync(path).length,
    sha256: sha256(path),
});
const manifest = {
    notice: "CC BY-NC 3.0 IGO, credit ESA: see stars-LICENSE.txt",
    made: "pnpm data:stars (packages/sternenheer/scripts/stars.mjs)",
    epoch: 2000,
    grid: 8,
    cells: CELLS,
    block: BLOCK,
    level0: LEVEL0 / 1000,
    band: { declination: BAND, starlight, steps: STEPS, stepMagnitudes: 0.25, from: -2 },
    tiers,
    counts,
    nearPairs: pairs,
    sources: Object.entries(files).map(([key, path]) => source(path, SOURCES[key])),
};
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 1)}\n`);
writeFileSync(noticePath, STARS_NOTICE);
console.log(`Wrote ${manifestPath} and ${noticePath}`);
if (existsSync(join(out, "yale", "catalog.gz"))) console.log("compare with Yale: pnpm test, tests/tiers.spec.ts");
