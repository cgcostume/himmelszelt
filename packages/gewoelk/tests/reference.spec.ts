import { existsSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import {
    difference,
    differencePng,
    FIXED,
    files,
    MANIFEST,
    type Manifest,
    type ManifestEntry,
    MOMENTS,
    PICTURES,
    pngOf,
    provenance,
    REFERENCE_DIR,
    readManifest,
    readPicture,
    referenceDevice,
    renderPicture,
    sha256,
    shown,
    writePicture,
} from "./reference.js";

test.describe.configure({ mode: "serial" });

// `node tests/reference.mjs` sets this to make the references, "force" to make them over existing ones.
const MAKE = process.env.GEWOELK_REFERENCE;
const bytesOf = (a: Uint16Array) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);

test("the reference pictures are made, never over existing ones without --force", async () => {
    test.skip(!MAKE, "made by pnpm reference");
    test.setTimeout(30 * 60_000);
    const device = await referenceDevice();
    if (!device) throw new Error("pnpm reference needs the GPU: GEWOELK_GPU=1");
    const existing = PICTURES.flatMap((p) => Object.values(files(p))).filter((f) => existsSync(`${REFERENCE_DIR}${f}`));
    if (existing.length > 0 && MAKE !== "force")
        throw new Error(`references exist (${existing.length} files in ${REFERENCE_DIR}); pass --force to remake them`);
    const entries: ManifestEntry[] = [];
    for (const picture of PICTURES) {
        const first = await renderPicture(device, picture);
        const again = await renderPicture(device, picture);
        const hashes = writePicture(picture, first);
        const repeatable = sha256(bytesOf(again)) === hashes.halfs;
        entries.push({ picture, ev100: MOMENTS[picture.moment].ev100, ...hashes, repeatable });
        console.log(`${picture.name}: ${repeatable ? "repeatable" : "NOT repeatable"}`);
    }
    const manifest: Manifest = {
        made: new Date().toISOString(),
        ...provenance(),
        fixed: FIXED,
        moments: MOMENTS,
        pictures: entries,
    };
    writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 4)}\n`);
    expect(entries.filter((e) => !e.repeatable).map((e) => e.picture.name)).toEqual([]);
});

for (const picture of PICTURES) {
    test(`${picture.name} is drawn as its reference, bit for bit`, async () => {
        test.skip(Boolean(MAKE), "making the references");
        test.setTimeout(2 * 60_000);
        const device = await referenceDevice();
        test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
        const reference = readManifest()?.pictures.find((e) => e.picture.name === picture.name);
        const kept = Object.values(files(picture)).every((f) => existsSync(`${REFERENCE_DIR}${f}`));
        test.skip(!reference || !kept, "no reference on this machine: pnpm --filter @himmelszelt/gewoelk reference");
        if (!device || !reference) return;
        expect(reference.picture).toEqual(picture);
        const before = readPicture(reference);
        const halfs = await renderPicture(device, picture);
        if (sha256(bytesOf(halfs)) === reference.halfs) return;
        const now = shown(halfs, picture.output, MOMENTS[picture.moment].ev100);
        const apart = difference(before.rgb, now);
        writeFileSync(`${REFERENCE_DIR}${picture.name}.now.png`, pngOf(picture, halfs));
        writeFileSync(`${REFERENCE_DIR}${picture.name}.diff.png`, differencePng(before.rgb, now, 16));
        expect.soft(apart, `8-bit steps apart; ${picture.name}.now.png and .diff.png written`).toEqual({
            max: 0,
            mean: 0,
            pixels: 0,
        });
        expect(sha256(bytesOf(halfs)), "the half floats differ from the reference's").toBe(reference.halfs);
    });
}
