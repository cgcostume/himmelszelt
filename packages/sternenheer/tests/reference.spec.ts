import { existsSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { gpuDevice } from "./gpu.js";
import {
    aperture,
    commit,
    contactSheet,
    DISPLAY_MOVED,
    differencePng,
    displayDifference,
    type Expectation,
    FIXED,
    files,
    linearMoved,
    MANIFEST,
    type Manifest,
    type ManifestEntry,
    mapFor,
    missingFiles,
    PICTURES,
    png,
    REFERENCE_DIR,
    readManifest,
    readPicture,
    renderPicture,
    steps,
    TIERS,
    totals,
    totalsMoved,
    writePicture,
} from "./reference.js";

test.describe.configure({ mode: "default" });

// `node tests/reference.mjs` sets this to make the references, "force" to make them over existing ones.
const MAKE = TIERS ? undefined : process.env.STERNENHEER_REFERENCE;
// Where a picture that differs is written, as it is now and its difference: beside the references, or for the tiers
// to `STERNENHEER_OUT`.
const OUT = TIERS ? (process.env.STERNENHEER_OUT ?? "") : REFERENCE_DIR;

// The tolerance of pixel equality, from the repeat the references were made with (the manifest's `repeat`): drawing the
// same picture twice moved a display value by at most 1 step of 16 bits, in 8 of 21 pictures and up to 18 pixels, a
// total by a share of at most 1e-10 and a linear value by 1.2e-7 of the frame's brightest. Twice the steps, ten times
// the totals' share; `beyond` counts the pixels more than a step apart.
const TOLERANCE = { steps: 2, beyond: 1, totals: 1e-9 };

test("the reference pictures are made, never over existing ones without --force", async () => {
    test.skip(!MAKE, "made by pnpm reference");
    test.setTimeout(30 * 60_000);
    const device = await gpuDevice();
    if (!device) throw new Error("pnpm reference needs the GPU: STERNENHEER_GPU=1");
    const existing = PICTURES.flatMap((p) => Object.values(files(p.name))).filter((f) =>
        existsSync(`${REFERENCE_DIR}${f}`),
    );
    if (existing.length > 0 && MAKE !== "force")
        throw new Error(`references exist (${existing.length} files in ${REFERENCE_DIR}); pass --force to remake them`);
    const entries: ManifestEntry[] = [];
    for (const picture of PICTURES) {
        const missing = missingFiles(picture);
        if (missing.length > 0) {
            console.log(`skipped ${picture.name}: missing ${missing.join(", ")}`);
            continue;
        }
        const first = await renderPicture(device, picture);
        const again = await renderPicture(device, picture);
        const [a, b] = [totals(picture, first), totals(picture, again)];
        const repeat = {
            display: displayDifference(steps(first.display), steps(again.display), 0),
            totals: totalsMoved(a, b),
            linear: linearMoved(first.linear, again.linear),
        };
        const hashes = await writePicture(picture, first);
        const ev100 = FIXED.exposures[picture.exposure];
        entries.push({ picture, map: mapFor(picture), ev100, totals: a, repeat, files: hashes });
        console.log(`${picture.name}: ${JSON.stringify({ totals: a, repeat })}`);
    }
    const manifest: Manifest = { made: new Date().toISOString(), ...commit(), fixed: FIXED, pictures: entries };
    writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 4)}\n`);
    await contactSheet(
        entries.map((e) => e.picture),
        `${REFERENCE_DIR}contact.png`,
    );
});

/** Checks one expectation, and says how far the picture is from it. */
function check(
    expectation: Expectation,
    reference: ManifestEntry,
    now: ReturnType<typeof totals>,
    darker: number,
    stars: { reference: { magnitude: number; pixel: [number, number]; light: number }[]; plane: Float32Array },
): { ok: boolean; found: string } {
    if (expectation.kind === "totalLight") {
        const share = now[expectation.of].luminance / reference.totals[expectation.of].luminance - 1;
        return { ok: Math.abs(share) <= expectation.within, found: `${expectation.of} moved by ${share}` };
    }
    if (expectation.kind === "noDarker") {
        const by = darker / 65535;
        return { ok: by <= expectation.by, found: `darker by up to ${by}` };
    }
    let worst = 0;
    for (const star of stars.reference) {
        if (star.magnitude >= expectation.brighterThan || star.light <= 0) continue;
        const share = aperture(stars.plane, star.pixel[0], star.pixel[1]) / star.light - 1;
        if (Math.abs(share) > Math.abs(worst)) worst = share;
    }
    return {
        ok: Math.abs(worst) <= expectation.within,
        found: `a star brighter than ${expectation.brighterThan} moved by ${worst}`,
    };
}

for (const picture of PICTURES) {
    test(`${picture.name} looks as its reference`, async () => {
        test.skip(Boolean(MAKE), "making the references");
        test.setTimeout(5 * 60_000);
        const device = await gpuDevice();
        test.skip(device === null, "GPU tests disabled; run pnpm test:gpu");
        const reference = readManifest()?.pictures.find((e) => e.picture.name === picture.name);
        const kept = Object.values(files(picture.name)).every((f) => existsSync(`${REFERENCE_DIR}${f}`));
        test.skip(
            !reference || !kept,
            `no reference on this machine: pnpm --filter @himmelszelt/sternenheer reference`,
        );
        const missing = missingFiles(picture);
        test.skip(missing.length > 0, `missing ${missing.join(", ")}`);
        if (!device || !reference) return;
        const before = await readPicture(picture, reference.files);
        const rendered = await renderPicture(device, picture);
        const now = totals(picture, rendered);
        const display = steps(rendered.display);
        const difference = displayDifference(before.display, display, TOLERANCE.beyond);
        const moved = totalsMoved(reference.totals, now);
        const report = { difference, moved, totals: now, ...(TIERS && { depth: rendered.depth }) };
        console.log(`${picture.name}: ${JSON.stringify(report)}`);
        const results = (picture.expect ?? []).map((e) => ({
            expectation: e,
            ...check(e, reference, now, difference.darker, { reference: before.bright, plane: rendered.stars }),
        }));
        const shown = DISPLAY_MOVED.includes(picture.look) || difference.max <= TOLERANCE.steps;
        const ok = picture.expect ? results.every((r) => r.ok) : shown && moved <= TOLERANCE.totals;
        if ((!ok || process.env.STERNENHEER_NOW) && OUT) {
            writeFileSync(`${OUT}${picture.name}.now.png`, await png(display));
            writeFileSync(`${OUT}${picture.name}.diff.png`, await differencePng(before.display, display, 64));
        }
        expect(ok, JSON.stringify({ ...report, results }, null, 2)).toBe(true);
    });
}
