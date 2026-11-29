// The shipped maps as files: their layout and encodings are API (maps/README.md), so a few texels are pinned here.
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { MOON_MAPS, MOON_MAPS_WHOLE, MOON_ROUGHNESS, moonMapsFor } from "../dist/index.js";

const raw = (url: string | URL) => sharp(fileURLToPath(url)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

test("the map sets name the files by size, seen and whole, each URL built when read", () => {
    for (const [sets, seen] of [
        [MOON_MAPS, "seen-"],
        [MOON_MAPS_WHOLE, ""],
    ] as const)
        for (const [size, width] of Object.entries({ "512": 512, "1k": 1024, "2k": 2048, "4k": 4096, "8k": 8192 })) {
            const files = sets[size as keyof typeof sets];
            expect(String(files.color)).toMatch(new RegExp(`/maps/moon-color-${seen}${size}\\.webp$`));
            expect(String(files.heights)).toMatch(new RegExp(`/maps/moon-height-${seen}${size}\\.webp$`));
            expect(files.width).toBe(width);
            expect(files.meanReflectance).toBe(0.396);
        }
    expect(String(MOON_ROUGHNESS["1k"])).toMatch(/\/maps\/moon-roughness-seen-1k\.webp$/);
    expect(Object.keys(MOON_ROUGHNESS)).toEqual(["512", "1k", "2k", "4k"]);
});

test("moonMapsFor picks the smallest set with a texel to a pixel at the disc's middle", () => {
    expect([20, 162, 164, 325, 327, 651, 653, 5000].map((disc) => moonMapsFor(disc))).toEqual([
        "512",
        "512",
        "1k",
        "1k",
        "2k",
        "2k",
        "4k",
        "4k",
    ]);
    expect(moonMapsFor(1400, "8k")).toBe("8k");
    expect(moonMapsFor(1400, "1k")).toBe("1k");
});

test("the shipped heights are LOLA's half meters offset by 20,000, red the high byte, green the low", async () => {
    const { data, info } = await raw(MOON_MAPS["512"].heights as URL);
    expect([info.width, info.height]).toEqual([512, 256]);
    const meters = (x: number, y: number) => {
        const at = (y * info.width + x) * 4;
        return ((data[at] as number) * 256 + (data[at + 1] as number) - 20_000) * 0.5;
    };
    let [low, high] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (let y = 0; y < info.height; y++)
        for (let x = 0; x < info.width; x++) [low, high] = [Math.min(low, meters(x, y)), Math.max(high, meters(x, y))];
    // Within the Moon's relief, Antoniadi's floor to the Selenean summit, and with real depth and height.
    expect(low).toBeGreaterThan(-9200);
    expect(low).toBeLessThan(-3000);
    expect(high).toBeLessThan(10_800);
    expect(high).toBeGreaterThan(3000);
    // The far side's middle, which Earth never sees: the mean radius, in the seen maps.
    expect(meters(0, 128)).toBe(0);
    // Mare Imbrium lies low, the highlands south of the center higher: 16° west 33° north, and 5° east 20° south.
    const texel = (longitude: number, latitude: number) =>
        [Math.round((longitude / 360 + 0.5) * 512), Math.round((0.5 - latitude / 180) * 256)] as const;
    expect(meters(...texel(-16, 33))).toBeLessThan(-1500);
    expect(meters(...texel(5, -20))).toBeGreaterThan(meters(...texel(-16, 33)) + 1000);
});

test("the shipped color map is sRGB, centered on 0° longitude, its near side's mean the one the sets carry", async () => {
    const { data, info } = await raw(MOON_MAPS["512"].color);
    expect([info.width, info.height]).toEqual([512, 256]);
    const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    let [sum, weights] = [0, 0];
    for (let y = 0; y < info.height; y++) {
        const latitude = (0.5 - (y + 0.5) / info.height) * Math.PI;
        for (let x = 0; x < info.width; x++) {
            const longitude = ((x + 0.5) / info.width - 0.5) * 2 * Math.PI;
            // The near side as a disc seen from far off: each texel by its area and how squarely it faces Earth.
            const facing = Math.cos(latitude) * Math.cos(longitude);
            if (facing <= 0) continue;
            const at = (y * info.width + x) * 4;
            const [r, g, b] = [0, 1, 2].map((c) => linear((data[at + c] as number) / 255)) as [number, number, number];
            sum += (0.2126 * r + 0.7152 * g + 0.0722 * b) * facing * Math.cos(latitude);
            weights += facing * Math.cos(latitude);
        }
    }
    expect(sum / weights).toBeGreaterThan(0.37);
    expect(sum / weights).toBeLessThan(0.42);
    // Mare Imbrium is darker than the highlands south of the center.
    const at = (longitude: number, latitude: number) =>
        data[
            (Math.round((0.5 - latitude / 180) * 256) * 512 + Math.round((longitude / 360 + 0.5) * 512)) * 4 + 1
        ] as number;
    expect(at(-16, 33)).toBeLessThan(at(5, -20));
});
