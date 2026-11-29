import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { expect, test } from "@playwright/test";
import { gpuDevice } from "./gpu.js";
import {
    compared,
    distHash,
    MANIFEST,
    type Manifest,
    png,
    REFERENCE_DIR,
    SIZE,
    settled,
    sha256,
    shown,
    VIEWS,
} from "./reference.js";

test.describe.configure({ mode: "serial" });

// `node tests/reference.mjs` sets this to make the references, "force" to make them over existing ones.
const MAKE = process.env.NACHTGESTIRN_REFERENCE;
const file = (name: string) => `${REFERENCE_DIR}${name}.png`;

// The views the freeze of 2026-11-29 moved on purpose, held to what they may differ by from the pictures on disk until
// those are remade, `pnpm reference --force`; then this list goes. Null: not compared.
const MOVED: Record<string, { max: number; pixels: number } | null> = {
    // Earth's light per channel in one value rounds one pixel the other way.
    earthshine: { max: 1, pixels: 2 },
    // Earth's shadow by the radii given, and one default umbra, the integral over dunstkreis' air.
    "eclipse-partial": null,
    "eclipse-total": null,
    // The layer's alpha is what the disc leaves, 1 minus its coverage; its light is as it was.
    "plain-linear": { max: 0, pixels: 0 },
    "quarter-linear": { max: 0, pixels: 0 },
};

/** The RGB of a PNG this file wrote: one IDAT, every row unfiltered. */
function unpng(bytes: Buffer): Uint8Array {
    const start = bytes.indexOf("IDAT") + 4;
    const rows = inflateSync(bytes.subarray(start, start + bytes.readUInt32BE(start - 8)));
    const [width, height] = SIZE;
    const rgb = new Uint8Array(width * height * 3);
    for (let y = 0; y < height; y++)
        rgb.set(rows.subarray(y * (1 + width * 3) + 1, (y + 1) * (1 + width * 3)), y * width * 3);
    return rgb;
}

test("the reference pictures are made, never over existing ones without --force", async () => {
    test.skip(!MAKE, "made by pnpm reference");
    const device = await gpuDevice();
    if (!device) throw new Error("pnpm reference needs the GPU");
    if (VIEWS.some((v) => existsSync(file(v.name))) && MAKE !== "force")
        throw new Error(`references exist in ${REFERENCE_DIR}; pass --force to remake them`);
    mkdirSync(REFERENCE_DIR, { recursive: true });
    const pictures: Manifest["pictures"] = [];
    for (const view of VIEWS) {
        const bytes = await settled(device, view);
        const hash = sha256(compared(view, bytes));
        expect(sha256(compared(view, await settled(device, view))), `${view.name} drawn twice alike`).toBe(hash);
        writeFileSync(file(view.name), png(shown(view, bytes)));
        pictures.push({ view, sha256: hash });
    }
    const manifest: Manifest = { made: new Date().toISOString(), dist: distHash(), size: SIZE, pictures };
    writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 4)}\n`);
});

for (const view of VIEWS) {
    test(`the Moon's ${view.name} view is drawn as its reference, bit for bit`, async () => {
        test.skip(Boolean(MAKE), "making the references");
        const device = await gpuDevice();
        test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
        const manifest: Manifest | null = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : null;
        const reference = manifest?.pictures.find((p) => p.view.name === view.name);
        test.skip(!reference || !existsSync(file(view.name)), "no reference on this machine: pnpm reference");
        test.skip(MOVED[view.name] === null, "moved by the freeze: pnpm reference --force");
        if (!device || !reference) return;
        expect(reference.view).toEqual(view);
        const bytes = await settled(device, view);
        if (sha256(compared(view, bytes)) === reference.sha256) return;
        const [before, now] = [unpng(readFileSync(file(view.name))), shown(view, bytes)];
        let [max, sum, pixels] = [0, 0, 0];
        for (let i = 0; i < now.length; i += 3) {
            const step = Math.max(
                ...[0, 1, 2].map((c) => Math.abs((now[i + c] as number) - (before[i + c] as number))),
            );
            [max, sum, pixels] = [Math.max(max, step), sum + step, pixels + (step > 0 ? 1 : 0)];
        }
        writeFileSync(`${REFERENCE_DIR}${view.name}.now.png`, png(now));
        const moved = MOVED[view.name];
        if (moved) {
            expect(max, `${view.name}: 8-bit steps apart`).toBeLessThanOrEqual(moved.max);
            expect(pixels, `${view.name}: pixels apart`).toBeLessThanOrEqual(moved.pixels);
            return;
        }
        expect
            .soft({ max, mean: sum / (now.length / 3), pixels }, `8-bit steps apart; ${view.name}.now.png written`)
            .toEqual({
                max: 0,
                mean: 0,
                pixels: 0,
            });
        expect(sha256(compared(view, bytes)), "the pass' output differs from the reference's").toBe(reference.sha256);
    });
}
