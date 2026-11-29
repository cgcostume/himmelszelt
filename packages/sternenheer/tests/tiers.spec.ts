import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import {
    atUsualBrightness,
    cellDirection,
    cutoffMagnitude,
    depthDrawn,
    equalAreaCell,
    illuminanceFromMagnitude,
    loadStars,
    MAGNITUDE_ZERO_ILLUMINANCE,
    parseYale,
    S10_LUMINANCE,
    type StarCatalog,
    type StarDepth,
    type Stars,
    starAt,
    starSet,
    starsFromList,
    starsFromYale,
    starTierFor,
    typicalColorIndex,
    YALE_VARIABLES,
} from "../dist-internal/internal.js";

const DATA = new URL("../data/", import.meta.url);
const file = (name: string) => new URL(name, DATA);
const RAD = Math.PI / 180;
const yaleFile = file("yale/catalog.gz");
const tierFiles = [1, 2, 3, 4].map((t) => file(`stars-${t}.bin.gz`));
const haveTiers = tierFiles.every(existsSync) && existsSync(file("stars.json"));

/** The angle between two places, in arcseconds. */
function apart(a: [number, number], b: [number, number]): number {
    const [x, y] = [(b[0] - a[0]) * RAD, (b[1] - a[1]) * RAD];
    const h = Math.sin(y / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(x / 2) ** 2;
    return ((2 * Math.asin(Math.sqrt(h))) / RAD) * 3600;
}
const hms = (h: number, m: number, s: number) => (h + m / 60 + s / 3600) * 15;
const dms = (sign: number, d: number, m: number, s: number) => sign * (d + m / 60 + s / 3600);

test.describe("the Yale catalog read from its original file", () => {
    test.skip(!existsSync(yaleFile), "no data/yale/catalog.gz: pnpm data:yale");
    const text = () => gunzipSync(readFileSync(yaleFile)).toString("latin1");

    test("9,096 of the 9,110 records have a place; the 14 removed ones are left out", () => {
        const records = text()
            .split("\n")
            .filter((line) => line.length > 0);
        expect(records.length).toBe(9110);
        const stars = parseYale(text());
        expect(stars.length).toBe(9096);
        expect(stars.some(({ hr }) => hr === 92)).toBe(false);
        expect(Math.max(...stars.map(({ magnitude }) => magnitude))).toBe(7.96);
    });

    test("Sirius, Vega and Polaris as their records list them", () => {
        const stars = new Map(parseYale(text()).map((s) => [s.hr, s]));
        const known = [
            [2491, -1.46, 0.0, -0.553, -1.205, hms(6, 45, 8.9), dms(-1, 16, 42, 58)],
            [7001, 0.03, 0.0, 0.202, 0.286, hms(18, 36, 56.3), dms(1, 38, 47, 1)],
            [424, 2.02, 0.6, 0.038, -0.015, hms(2, 31, 48.7), dms(1, 89, 15, 51)],
        ] as const;
        for (const [hr, v, bv, pmRa, pmDe, ra, de] of known) {
            const star = stars.get(hr);
            expect(star?.magnitude).toBe(v);
            expect(star?.colorIndex).toBe(bv);
            expect(star?.measuredColor).toBe(true);
            expect(star?.properMotionRightAscension).toBe(pmRa);
            expect(star?.properMotionDeclination).toBe(pmDe);
            expect(apart([star?.rightAscension ?? 0, star?.declination ?? 0], [ra, de])).toBeLessThan(0.01);
        }
    });

    test("a record without B-V takes its spectral type's typical one, and the 9,093 stars of brightstars.csv are its records", () => {
        const stars = parseYale(text());
        const hr52 = stars.find(({ hr }) => hr === 52);
        expect(hr52?.measuredColor).toBe(false);
        expect(hr52?.colorIndex).toBe(1.15);
        expect(typicalColorIndex("K2III")).toBe(1.2);
        expect(typicalColorIndex("G5III+F2V")).toBe(0.68);
        expect(stars.filter(({ measuredColor }) => !measuredColor).length).toBe(310);
        // The CSV, today's catalog, lacks HR 423, 1607 and 7220; every other record matches it to the digit.
        const rows = readFileSync(file("brightstars.csv"), "utf8")
            .trim()
            .split("\n")
            .slice(1)
            .map((r) => r.split(",").map(Number));
        const rest = stars.filter(({ hr }) => ![423, 1607, 7220].includes(hr));
        expect(rest.length).toBe(rows.length);
        rest.forEach((star, i) => {
            const [v, hours, de, pmRa, pmDe, bv] = rows[i] as number[];
            expect([
                star.magnitude,
                star.properMotionRightAscension,
                star.properMotionDeclination,
                star.colorIndex,
            ]).toEqual([v, pmRa, pmDe, bv]);
            // osgHimmel's places, which the CSV keeps, round some a fraction of the catalog's last digit apart.
            expect(apart([star.rightAscension, star.declination], [(hours ?? 0) * 15, de ?? 0])).toBeLessThan(0.5);
        });
    });

    test("loadStars reads it whole into the compact catalog, HR 1607's B-V of 5.74 held to 4.61", async () => {
        const stars = await loadStars({ catalog: "yale", from: readFileSync(yaleFile).buffer as ArrayBuffer });
        expect([stars.source, stars.count, stars.completeTo]).toEqual(["yale", 9082, 7.96 + 0.5]);
        const { catalog, faint: faintStars, deep: deepStars } = starSet(stars);
        expect([catalog.count, faintStars, deepStars]).toEqual([9082, null, null]);
        const parsed = atUsualBrightness(parseYale(text()));
        // Mira and chi Cyg at their usual brightness, T CrB, 10.08 outside its outbursts, left out.
        for (const [hr, v] of [
            [681, 6.47],
            [7564, 7.91],
        ] as const)
            expect(
                starAt(
                    catalog,
                    parsed.findIndex((s) => s.hr === hr),
                ).magnitude,
            ).toBeCloseTo(v, 5);
        expect(parsed.some(({ hr }) => hr === 5958)).toBe(false);
        const i = parsed.findIndex(({ hr }) => hr === 1607);
        expect(starAt(catalog, i).colorIndex).toBeCloseTo(4.61, 5);
        expect(
            starAt(
                catalog,
                parsed.findIndex(({ hr }) => hr === 2491),
            ).magnitude,
        ).toBeCloseTo(-1.46, 5);
        expect(() => stars.with(stars)).toThrow();
        expect((await starsFromYale(gunzipSync(readFileSync(yaleFile)))).count).toBe(9082);
        // Its depth: all 9,082.
        const depth = starSet(stars).depth as StarDepth;
        expect(depth.completeTo).toBe(7.96 + 0.5);
        expect(depthDrawn(depth, 8.5).stars).toBe(9082);
    });
});

test("the Yale catalog's variables listed near a maximum: their usual V, or left out past its faintest", () => {
    const star = (hr: number, magnitude: number) =>
        ({
            hr,
            magnitude,
            rightAscension: 0,
            declination: 0,
            properMotionRightAscension: 0,
            properMotionDeclination: 0,
            color: [1, 1, 1],
            colorIndex: 1,
            measuredColor: true,
        }) as const;
    const read = atUsualBrightness([star(681, 3.04), star(5958, 2.0), star(7564, 4.23), star(2491, -1.46)]);
    expect(read.map(({ hr, magnitude }) => [hr, magnitude])).toEqual([
        [681, 6.47],
        [7564, 7.91],
        [2491, -1.46],
    ]);
    expect([...YALE_VARIABLES.values()].filter((v) => v <= 7.96).length).toBe(13);
    expect(YALE_VARIABLES.size).toBe(27);
});

/** A tier file decoded on its own, from the layout `scripts/stars.mjs` documents. */
function decode(path: URL) {
    const packed = readFileSync(path);
    const bytes = gunzipSync(packed);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const word = (k: number) => view.getUint32(k * 4, true);
    const [tier, count, blocks, sides] = [word(2), word(6), word(7), word(11)];
    const cellBlocks = Array.from({ length: 384 }, (_, c) => view.getUint16(64 + c * 4, true));
    const sideBlocks = Array.from({ length: 384 }, (_, c) => view.getUint16(64 + c * 4 + 2, true));
    const slots = blocks * 64;
    const start = 64 + 384 * 4;
    const byte = (at: number, n: number, k: number, r: number) => bytes[at + k * n + r] ?? 0;
    const cells = new Uint16Array(slots);
    const u = new Uint16Array(slots);
    const v = new Uint16Array(slots);
    const magnitude = new Uint8Array(slots);
    const color = new Uint8Array(slots);
    let slot = 0;
    cellBlocks.forEach((n, c) => {
        for (let k = 0; k < n * 64; k++, slot++) cells[slot] = c;
    });
    for (let r = 0; r < slots; r++) {
        u[r] = byte(start, slots, 0, r) | (byte(start, slots, 1, r) << 8);
        v[r] = byte(start, slots, 2, r) | (byte(start, slots, 3, r) << 8);
        magnitude[r] = byte(start, slots, 4, r);
        color[r] = byte(start, slots, 5, r);
    }
    const sideAt = start + slots * 6;
    const side = (r: number, f: number) =>
        (((byte(sideAt, sides, f * 2 + 1, r) << 8) | byte(sideAt, sides, f * 2, r)) << 16) >> 16;
    const place = (r: number): [number, number] => {
        const [x, y, z] = cellDirection(cells[r] ?? 0, ((u[r] ?? 0) + 0.5) / 65536, ((v[r] ?? 0) + 0.5) / 65536);
        return [(((Math.atan2(y, x) / RAD) % 360) + 360) % 360, Math.asin(z) / RAD];
    };
    // The side records follow level 0's slots cell by cell.
    const firstSlot = cellBlocks.map((_, c) => cellBlocks.slice(0, c).reduce((a, b) => a + b, 0) * 64);
    const firstSide = sideBlocks.map((_, c) => sideBlocks.slice(0, c).reduce((a, b) => a + b, 0) * 64);
    const sideIndex = (r: number) => {
        const c = cells[r] ?? 0;
        const k = r - (firstSlot[c] ?? 0);
        return k < (sideBlocks[c] ?? 0) * 64 ? (firstSide[c] ?? 0) + k : -1;
    };
    const empty = (r: number) => u[r] === 0xffff && v[r] === 0xffff && magnitude[r] === 0xff && color[r] === 0xff;
    return {
        tier,
        count,
        blocks,
        sides,
        cellBlocks,
        sideBlocks,
        slots,
        cells,
        magnitude,
        color,
        place,
        side,
        sideIndex,
        empty,
        from: view.getFloat32(32, true),
        completeTo: view.getFloat32(36, true),
        sha256: createHash("sha256").update(packed).digest("hex"),
        sha256Unpacked: createHash("sha256").update(bytes).digest("hex"),
    };
}
type Tier = ReturnType<typeof decode>;
/** The cell a place lies in, the six faces of a cube cut 8 by 8, as `cellOf` in scripts/common.mjs. */
function cubeCell([ra, de]: [number, number]): number {
    const d = [Math.cos(de * RAD) * Math.cos(ra * RAD), Math.cos(de * RAD) * Math.sin(ra * RAD), Math.sin(de * RAD)];
    const axis = d.reduce((best, c, i, all) => (Math.abs(c) > Math.abs(all[best] ?? 0) ? i : best), 0);
    const major = d[axis] ?? 1;
    const at = (k: number) => Math.min(Math.floor((((d[(axis + k) % 3] ?? 0) / Math.abs(major) + 1) / 2) * 8), 7);
    return ((axis * 2 + (major < 0 ? 1 : 0)) * 8 + at(2)) * 8 + at(1);
}
const placeCache = new Map<Tier, Float64Array>();
function placesOf(t: Tier): Float64Array {
    let places = placeCache.get(t);
    if (!places) {
        places = new Float64Array(t.slots * 2);
        for (let r = 0; r < t.slots; r++) places.set(t.place(r), r * 2);
        placeCache.set(t, places);
    }
    return places;
}

test.describe("the star tiers", () => {
    test.skip(!haveTiers, "no data/stars-*.bin.gz: pnpm data:stars");
    test.describe.configure({ mode: "serial", timeout: 120_000 });
    let tiers: Tier[] = [];
    let manifest: {
        tiers: {
            stars: number;
            blocks: number;
            sideRecords: number;
            sha256: string;
            sha256Unpacked: string;
            bandLight: number[];
            skyLight: number[];
        }[];
        counts: { to: number; all: number }[];
        band: { starlight: number };
    };
    test.beforeAll(() => {
        tiers = tierFiles.map(decode);
        manifest = JSON.parse(readFileSync(file("stars.json"), "utf8"));
    });

    test("counts per tier, as the manifest lists them and against the design's", () => {
        expect(tiers.map(({ tier }) => tier)).toEqual([1, 2, 3, 4]);
        expect(tiers.map(({ count }) => count)).toEqual(manifest.tiers.map(({ stars }) => stars));
        expect(tiers.map(({ blocks }) => blocks)).toEqual(manifest.tiers.map(({ blocks }) => blocks));
        expect(tiers.map(({ sha256, sha256Unpacked }) => [sha256, sha256Unpacked])).toEqual(
            manifest.tiers.map((t) => [t.sha256, t.sha256Unpacked]),
        );
        // The design counted 45,968, 357,479 and 1,500,622 with V in single floats; here V is in thousandths.
        const total = tiers.reduce((sum, { count }) => sum + count, 0);
        expect(total).toBe(manifest.counts.at(-1)?.all);
        for (const [to, design] of [
            [8, 45968],
            [10, 357479],
            [11.5, 1500622],
        ] as const) {
            const all = manifest.counts.find((row) => row.to === to)?.all ?? 0;
            expect(Math.abs(all - design) / design).toBeLessThan(0.001);
        }
        // Level 0: the blocks to each cell's last star of V 6.5, every one with a side record.
        expect(tiers[0]?.sides).toBe(25024);
        expect(tiers[0]?.sideBlocks.reduce((a, b) => a + b, 0)).toBe(391);
        expect([
            tiers[0]?.from,
            tiers[0]?.completeTo,
            tiers[1]?.from,
            tiers[1]?.completeTo,
            tiers[2]?.from,
            tiers[2]?.completeTo,
            tiers[3]?.from,
            tiers[3]?.completeTo,
        ]).toEqual([-99, 7, 7, 9.5, 9.5, 11.5, 11.5, 13.875]);
    });

    test("one order: by cell, brightest first across the tiers, whole blocks, empty slots only at a cell's end", () => {
        const cuts = [7, 9.5, 11.5, 13.875].map((m) => Math.round((m + 2) / 0.0625));
        const wrong = { cell: 0, gap: 0, order: 0, cut: 0 };
        for (let cell = 0; cell < 384; cell++) {
            let last = -1;
            let ended = false;
            tiers.forEach((t, k) => {
                const first = t.cellBlocks.slice(0, cell).reduce((a, b) => a + b, 0) * 64;
                const n = (t.cellBlocks[cell] ?? 0) * 64;
                for (let r = first; r < first + n; r++) {
                    if (t.cells[r] !== cell || (!t.empty(r) && r % 61 === 0 && cubeCell(t.place(r)) !== cell))
                        wrong.cell++;
                    if (t.empty(r)) {
                        ended = true;
                        continue;
                    }
                    if (ended) wrong.gap++;
                    const m = t.magnitude[r] ?? 0;
                    if (m < last) wrong.order++;
                    // A star a tier holds lies past the cut before it, to the sixteenth, and within the last.
                    if ((k > 0 && m < (cuts[k - 1] ?? 0) - 1) || m > (cuts[3] ?? 0)) wrong.cut++;
                    last = m;
                }
            });
        }
        expect(wrong).toEqual({ cell: 0, gap: 0, order: 0, cut: 0 });
    });

    /** The stars of a tier within `reach` arcseconds of a place: magnitude and B-V from their codes. */
    const near = (t: Tier, at: [number, number], reach = 2) => {
        const found: { slot: number; magnitude: number; colorIndex: number; apart: number }[] = [];
        const places = placesOf(t);
        for (let r = 0; r < t.slots; r++) {
            if (Math.abs((places[r * 2 + 1] ?? 0) - at[1]) > 0.01 || t.empty(r)) continue;
            const p: [number, number] = [places[r * 2] ?? 0, places[r * 2 + 1] ?? 0];
            const d = apart(p, at);
            if (d <= reach)
                found.push({
                    slot: r,
                    magnitude: (t.magnitude[r] ?? 0) * 0.0625 - 2,
                    colorIndex: (t.color[r] ?? 0) * 0.01 - 0.5,
                    apart: d,
                });
        }
        return found;
    };

    test("well-known stars per tier against the catalogues' rows", () => {
        // Hipparcos (HIP 32349, 91262, 11767, 27989): place at J1991.25 moved by its motion, V and B-V as listed.
        const hipparcos = [
            ["Sirius", 101.28854105, -16.71314306, -546.01, -1223.08, -1.44, 0.009],
            ["Vega", 279.23410832, 38.78299311, 201.02, 287.46, 0.03, -0.001],
            ["Polaris", 37.94614689, 89.26413805, 44.22, -11.74, 1.97, 0.636],
            ["Betelgeuse", 88.79287161, 7.40703634, 27.33, 10.86, 0.45, 1.5],
        ] as const;
        const t1 = tiers[0] as Tier;
        for (const [name, ra0, de0, pmRa, pmDe, v, bv] of hipparcos) {
            const years = 2000 - 1991.25;
            const at: [number, number] = [
                ra0 + (pmRa * years) / 3.6e6 / Math.cos(de0 * RAD),
                de0 + (pmDe * years) / 3.6e6,
            ];
            const [star] = near(t1, at).sort((a, b) => a.magnitude - b.magnitude);
            expect(star, name).toBeDefined();
            expect(star?.apart, name).toBeLessThan(1);
            expect(Math.abs((star?.magnitude ?? 99) - v), name).toBeLessThanOrEqual(1 / 32);
            expect(Math.abs((star?.colorIndex ?? 99) - bv), name).toBeLessThanOrEqual(0.006);
            // Level 0: its side record, motions in mas a year, V and B-V in hundredths.
            const slot = t1.sideIndex(star?.slot ?? 0);
            expect(slot, name).toBeGreaterThanOrEqual(0);
            // The supplement lists Hipparcos' motions to a tenth: Vega's 287.46 is 287.5 there, 288 here.
            expect(Math.abs(t1.side(slot, 0) - pmRa), name).toBeLessThanOrEqual(0.55);
            expect(Math.abs(t1.side(slot, 1) - pmDe), name).toBeLessThanOrEqual(0.55);
            expect([t1.side(slot, 2), t1.side(slot, 3)], name).toEqual([
                Math.round(v * 100),
                Math.round(bv * 100) || 0,
            ]);
        }
        // Tycho-2 alone, by the transformation, from the rows of TYC 1-13-1, 1-39-1, 1-150-1 and the pair 1-17-1, 1-17-2;
        // the tier by V, or the one before where its last block runs past the cut.
        const tycho = [
            [2, 1.12558209, 2.267394, 10.488, 8.67],
            [2, 2.37141849, 2.30400355, 9.51, 9.387],
            [3, 0.13485371, 1.95565839, 11.735, 10.666],
            // The pair's observed places, moved to 2000 by its motion of 32.1 and -20.7 mas a year.
            [
                3,
                0.05086583 + (32.1 * (2000 - 1991.78)) / 3.6e6 / Math.cos(1.7715 * RAD),
                1.77151389 - (20.7 * (2000 - 1991.55)) / 3.6e6,
                11.318,
                10.521,
            ],
            [
                3,
                0.05037611 + (32.1 * (2000 - 1991.78)) / 3.6e6 / Math.cos(1.7715 * RAD),
                1.77148194 - (20.7 * (2000 - 1991.57)) / 3.6e6,
                10.772,
                10.093,
            ],
        ] as const;
        for (const [tier, ra, de, bt, vt] of tycho) {
            const found = [tiers[tier - 1], tiers[tier - 2]].flatMap((t) => (t ? near(t, [ra, de], 1) : []));
            expect(found.length, `${ra} ${de}`).toBe(1);
            expect(Math.abs((found[0]?.magnitude ?? 99) - (vt - 0.09 * (bt - vt)))).toBeLessThanOrEqual(1 / 32);
            expect(Math.abs((found[0]?.colorIndex ?? 99) - 0.85 * (bt - vt))).toBeLessThanOrEqual(0.006);
        }
    });

    test("loadStars, with and starSet: the tiers add up and the pass gets the stars to completeTo", async () => {
        const read = (t: number) => readFileSync(tierFiles[t - 1] as URL).buffer as ArrayBuffer;
        const one = await loadStars({ from: read(1) });
        const two = await loadStars({ tier: 2, from: read(2) });
        const three = await loadStars({ tier: 3, from: read(3) });
        expect(() => one.with(three)).toThrow();
        const all: Stars = one.with(two).with(three);
        expect([all.tiers, all.from, all.completeTo, all.count]).toEqual([
            [1, 2, 3],
            Number.NEGATIVE_INFINITY,
            11.5,
            tiers.slice(0, 3).reduce((s, t) => s + t.count, 0),
        ]);
        const drawn = (s: Stars) => {
            const { catalog, faint: faintStars, deep: deepStars } = starSet(s);
            return catalog.count + (faintStars?.count ?? 0) + (deepStars?.count ?? 0);
        };
        const upTo = (m: number, held: number) =>
            tiers
                .slice(0, held)
                .reduce(
                    (sum, t) =>
                        sum +
                        Array.from(t.magnitude).filter((c, r) => !t.empty(r) && c <= Math.round((m + 2) / 0.0625))
                            .length,
                    0,
                );
        expect(drawn(one)).toBe(upTo(7, 1));
        expect(drawn(one.with(two))).toBe(upTo(9.5, 2));
        expect(drawn(all)).toBe(upTo(11.5, 3));
        const four = all.with(await loadStars({ tier: 4, from: read(4) }));
        expect([four.tiers, four.completeTo]).toEqual([[1, 2, 3, 4], 13.875]);
        expect(drawn(four)).toBe(upTo(13.875, 4));
        // The depth counts the same stars; the band's light as the manifest lists it to 11.5, faded over the last half.
        const depth = starSet(all).depth as StarDepth;
        expect(depth.completeTo).toBe(11.5);
        expect(depth.counts.reduce((a, b) => a + b, 0)).toBe(upTo(11.5, 3));
        expect(depthDrawn(depth, 11.5, 0).stars).toBe(upTo(11.5, 3));
        const catalog = starSet(one).catalog as StarCatalog;
        const sirius = Array.from({ length: catalog.count }, (_, i) => starAt(catalog, i)).find(
            (s) => s.magnitude < -1.4,
        );
        const round = (x: number | undefined) => Math.round((x ?? 0) * 1000) / 1000;
        expect(
            [
                sirius?.magnitude,
                sirius?.colorIndex,
                sirius?.properMotionRightAscension,
                sirius?.properMotionDeclination,
            ].map(round),
        ).toEqual([-1.44, 0.01, -0.546, -1.223]);
    });

    test("a tier left out is neither drawn nor counted in the depth table, so its light stays the Milky Way's", async () => {
        const read = (t: number) => readFileSync(tierFiles[t - 1] as URL).buffer as ArrayBuffer;
        const all: Stars = (await loadStars({ from: read(1) }))
            .with(await loadStars({ tier: 2, from: read(2) }))
            .with(await loadStars({ tier: 3, from: read(3) }));
        const [every, without] = [starSet(all).depth as StarDepth, starSet(all, [1, 3]).depth as StarDepth];
        // The last level of the table holds every star past V 6.5 in full; summed over the sky, per magnitude code.
        const sky = (cells: Float32Array, levels = 60) => {
            let sum = 0;
            for (let at = levels - 1; at < cells.length; at += levels) sum += cells[at] ?? 0;
            return (sum * 4 * Math.PI) / (cells.length / levels);
        };
        let left = 0;
        for (let code = 0; code < 256; code++)
            if (code * 0.0625 - 2 > 6.5)
                left +=
                    ((every.counts[code] ?? 0) - (without.counts[code] ?? 0)) *
                    illuminanceFromMagnitude(code * 0.0625 - 2);
        expect(left).toBeGreaterThan(0);
        expect(Math.abs(sky(every.cells) - sky(without.cells) - left) / left).toBeLessThan(1e-4);
    });

    test("the tiers' light along declination 35° to 45° against the zenith's starlight under Masana's air", () => {
        // 75 nW/m²/sr at the zenith of 40° N, through an air of aerosol optical depth 0.2: a yardstick, not the sky's.
        const { starlight } = manifest.band;
        expect(starlight).toBeCloseTo(5.7448e-5, 8);
        // The band from the decoded stars, as the build tallies it from its exact magnitudes.
        const solidAngle = 2 * Math.PI * (Math.sin(45 * RAD) - Math.sin(35 * RAD));
        let sum = 0;
        const shares = tiers.map((t, k) => {
            let band = 0;
            for (let r = 0; r < t.slots; r++) {
                if (t.empty(r)) continue;
                const de = placesOf(t)[r * 2 + 1] ?? 0;
                if (de >= 35 && de <= 45) band += illuminanceFromMagnitude((t.magnitude[r] ?? 0) * 0.0625 - 2);
            }
            sum += band / solidAngle;
            const listed = manifest.tiers
                .slice(0, k + 1)
                .reduce((s, x) => s + x.bandLight.reduce((a, b) => a + b, 0), 0);
            expect(Math.abs(sum / listed - 1)).toBeLessThan(0.01);
            return listed / starlight;
        });
        // Cumulative, each tier with its last blocks' surplus: the stars to 11.5 alone are 94.8 % of it, before the map.
        expect(shares.map((s) => Math.round(s * 1000) / 10)).toEqual([44.9, 68.8, 94.8, 101.5]);
        // The design's table, to V 8.0 alone 48.6 %, from the stars' light per quarter magnitude.
        const to8 = manifest.tiers.reduce((s, t) => s + t.bandLight.slice(0, 40).reduce((a, b) => a + b, 0), 0);
        expect(to8 / starlight).toBeGreaterThan(0.48);
        expect(to8 / starlight).toBeLessThan(0.495);
        // Whole sky, in stars of magnitude 0: the design's 137.67 to V 8.0.
        const sky = manifest.tiers.reduce((s, t) => s + t.skyLight.slice(0, 40).reduce((a, b) => a + b, 0), 0);
        expect((sky * 4 * Math.PI) / MAGNITUDE_ZERO_ILLUMINANCE / 137.67).toBeCloseTo(1, 1);
    });

    test("stars per magnitude against Gaia EDR3 with Tycho-2 in Johnson V, a count from outside the package", () => {
        // hnsky.org's star count (2023): all stars to V 7, 8, 9, 10, 11 and 12 by Gaia EDR3, Tycho-2 for the brightest.
        const gaia: [number, number][] = [
            [7, 16064],
            [8, 47405],
            [9, 136017],
            [10, 373520],
            [11, 973888],
            [12, 2426684],
        ];
        const ratio = gaia.map(([to, all]) => (manifest.counts.find((row) => row.to === to)?.all ?? 0) / all);
        // 3 to 4 % short to 11, as a few hundredths of a magnitude between the two V scales make; Tycho-2 thins past it.
        for (const r of ratio.slice(0, 5)) expect(Math.abs(r - 0.985)).toBeLessThan(0.035);
        expect(ratio[5]).toBeLessThan(0.9);
    });

    test("the ledger: no cell dark, each cell's light kept, the sky's starlight within a tenth of Gaia's 105 S10", async () => {
        const bytes = readFileSync(file("milkyway-cells.bin"));
        const [n, levels] = [32, 60];
        const map = new Float32Array(bytes.buffer, bytes.byteOffset + 20, n * n);
        const lacked = new Float32Array(bytes.buffer, bytes.byteOffset + 20 + n * n * 4, n * n);
        const cellAngle = (4 * Math.PI) / (n * n);
        const cellsOf = tiers.map((t) =>
            Int16Array.from({ length: t.slots }, (_, r) => {
                const [ra, de] = [(placesOf(t)[r * 2] ?? 0) * RAD, (placesOf(t)[r * 2 + 1] ?? 0) * RAD];
                return equalAreaCell(n, Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de));
            }),
        );
        const read = (t: number) => readFileSync(tierFiles[t - 1] as URL).buffer as ArrayBuffer;
        let stars: Stars = await loadStars({ from: read(1) });
        const totals: number[] = [];
        for (const held of [1, 2, 3, 4] as const) {
            if (held > 1) stars = stars.with(await loadStars({ tier: held, from: read(held) }));
            const depth = starSet(stars).depth as StarDepth;
            // Every cell at every limit the pass may draw to, by the rule of its cell factors, never below black:
            // the least factor, and how far map and what the stars took are from what the cell held.
            let [least, off] = [Number.POSITIVE_INFINITY, 0];
            for (let c = 0; c < n * n; c++)
                for (let level = 0; level < levels; level++) {
                    const [m, held0, taken] = [map[c] ?? 0, lacked[c] ?? 0, depth.cells[c * levels + level] ?? 0];
                    const factor = Math.max(0, 1 + (held0 - taken) / m);
                    least = Math.min(least, factor);
                    off = Math.max(off, Math.abs((m * factor + taken) / (m + held0) - 1));
                }
            expect(off).toBeLessThan(1e-5);
            // With tiers 1 to 3 the map gives up none of its own light. Tier 4's stars take the share of theirs the map
            // holds, a fifth of the map where it is most.
            expect(least).toBeGreaterThan(held < 4 ? 1 - 1e-5 : 0.75);
            // The whole sky with every star held drawn in full: the stars, and the map as the table's last level has it.
            const top = Math.round((depth.completeTo + 2) / 0.0625);
            let sum = 0;
            for (let c = 0; c < n * n; c++)
                sum += (map[c] ?? 0) + (lacked[c] ?? 0) - (depth.cells[c * levels + levels - 1] ?? 0);
            tiers.slice(0, held).forEach((t, k) => {
                for (let r = 0; r < t.slots; r++)
                    if (!t.empty(r) && (t.magnitude[r] ?? 0) <= top && (cellsOf[k]?.[r] ?? 0) >= 0)
                        sum += illuminanceFromMagnitude((t.magnitude[r] ?? 0) * 0.0625 - 2) / cellAngle;
            });
            totals.push(sum / (n * n) / S10_LUMINANCE);
        }
        // 100 S10 with the tiers that end where the map begins; tier 4 adds 1.8 S10 of stars neither held.
        for (const total of totals) expect(Math.abs(total / 105 - 1), `${total.toFixed(1)} S10`).toBeLessThan(0.1);
        expect(totals.map((t) => Math.round(t))).toEqual([100, 100, 100, 102]);
    });
});

test("starTierFor: the tier the faintest star a frame shows needs", () => {
    expect(starTierFor({ ev100: -2.5, pixelsPerRadian: 300 })).toBe(2);
    expect(starTierFor({ ev100: 0, pixelsPerRadian: 300 })).toBe(1);
    expect(starTierFor({ ev100: -2.5, pixelsPerRadian: 700 })).toBe(2);
    // The site's figure at EV100 -9, 363.7 pixels a radian: magnitude 12.96, past where Tycho-2 is complete: still 3.
    expect(starTierFor({ ev100: -9, pixelsPerRadian: 363.7 }, { quality: "high" })).toBe(3);
    expect(starTierFor({ ev100: 6, pixelsPerRadian: 4000 })).toBe(1);
    // By the limit itself, and half a magnitude early: tier 2 from 6.5 on, tier 3 from 9.
    const high = { quality: "high" } as const;
    expect([6.4, 6.6, 8.9, 9.1].map((limit) => starTierFor(limit, { margin: 0.5, ...high }))).toEqual([1, 2, 2, 3]);
    expect([7, 7.01, 9.5, 9.51, 20].map((limit) => starTierFor(limit, high))).toEqual([1, 2, 2, 3, 3]);
    // Never deeper than the quality level's: 1 for "low", 2 by default, all four for "ultra" alone.
    expect((["low", "medium", "high", "ultra"] as const).map((quality) => starTierFor(20, { quality }))).toEqual([
        1, 2, 3, 4,
    ]);
    expect(starTierFor(20)).toBe(2);
    expect(starTierFor(11.6, { quality: "ultra" })).toBe(4);
});

test("the magnitude the display cuts off at: 1.5 magnitudes a doubling of the pixels a radian, 0.75 a stop", () => {
    // The study's m_cut = 12.26 at 786 pixels a radian and EV100 -6.5, 2560x1440 at 85°, and half a magnitude more.
    const at = (ev100: number, pixelsPerRadian: number, more = {}) =>
        cutoffMagnitude({ ev100, pixelsPerRadian, ...more });
    expect(at(-6.5, 786)).toBeCloseTo(12.26 + 0.5, 1);
    expect(at(-6.5, 1572) - at(-6.5, 786)).toBeCloseTo(5 * Math.log10(2), 6);
    expect(at(-7.5, 786) - at(-6.5, 786)).toBeCloseTo(2.5 * Math.log10(2), 6);
    // Twice the light, a stop of compensation, as a stop more exposure; a threshold twice as high as half a stop less.
    expect(at(-6.5, 786, { starCompensation: 1 })).toBeCloseTo(at(-7.5, 786), 6);
    expect(at(-6.5, 786, { threshold: 2 / 2048 })).toBeCloseTo(at(-5.5, 786), 6);
});

test("depthDrawn: the stars a limit takes, those within the last half magnitude fading in", () => {
    const counts = new Float64Array(256);
    const code = (m: number) => Math.round((m + 2) / 0.0625);
    for (const m of [5, 6]) counts[code(m)] = 1;
    const depth = { completeTo: 6, counts, cells: new Float32Array(0) };
    expect(depthDrawn(depth, 4).stars).toBe(0);
    // At the limit a star shows none of its light, just past it some.
    expect(depthDrawn(depth, 5).stars).toBe(0);
    expect(depthDrawn(depth, 5.01).stars).toBe(1);
    expect(depthDrawn(depth, 6.5)).toEqual({ stars: 2 });
    // Without a fade, a hard cut.
    expect(depthDrawn(depth, 5, 0).stars).toBe(1);
});

test("the constellations' lines find their stars by place in Yale's original and in tier 1, the same stars", async () => {
    test.skip(!existsSync(yaleFile) || !haveTiers, "needs data/yale/catalog.gz and the tiers");
    const { constellationsFromBuffer, matchConstellations } = await import("../dist-internal/internal.js");
    const lines = constellationsFromBuffer(new Uint8Array(readFileSync(file("constellations.bin"))).buffer);
    expect(lines.count).toBe(743);
    expect(new Set(lines.constellations).size).toBe(88);
    const yale = starSet(await loadStars({ catalog: "yale", from: readFileSync(yaleFile).buffer as ArrayBuffer }))
        .catalog as StarCatalog;
    const tier1 = starSet(await loadStars({ from: readFileSync(tierFiles[0] as URL).buffer as ArrayBuffer }))
        .catalog as StarCatalog;
    const [onYale, onTier] = [matchConstellations(lines, yale), matchConstellations(lines, tier1)];
    // Every line finds both its stars in either.
    expect([onYale.count, onTier.count]).toEqual([743, 743]);
    const ends = (l: typeof onYale, c: StarCatalog) =>
        Array.from({ length: l.count * 2 }, (_, k) => starAt(c, l.data[Math.floor(k / 2) * 4 + 1 + (k % 2)] ?? 0));
    const [a, b] = [ends(onYale, yale), ends(onTier, tier1)];
    const far = b.map((s, k) =>
        apart([s.rightAscension, s.declination], [a[k]?.rightAscension ?? 0, a[k]?.declination ?? 0]),
    );
    expect(Math.max(...far)).toBeLessThan(60);
    expect(far.sort((x, y) => x - y)[Math.floor(far.length / 2)]).toBeLessThan(2);
    // Each end within half an arcminute of where the line's file puts it.
    const off = a.map((s, k) => {
        const at = Math.floor(k / 2) * 4 + (k % 2) * 2;
        return apart([s.rightAscension, s.declination], [lines.ends[at] ?? 0, lines.ends[at + 1] ?? 0]);
    });
    expect(Math.max(...off)).toBeLessThan(31);
    // A catalog that lacks a line's star leaves the line out.
    const one = starSet(
        starsFromList([
            {
                magnitude: 1,
                rightAscension: 10,
                declination: 10,
                properMotionRightAscension: 0,
                properMotionDeclination: 0,
                color: [1, 1, 1],
            },
        ]),
    ).catalog as StarCatalog;
    expect(matchConstellations(lines, one).count).toBe(0);
});
