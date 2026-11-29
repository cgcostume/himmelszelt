#!/usr/bin/env node
// The package's data, made where it is installed: `npx @himmelszelt/sternenheer data <name...> [options]`, or in the
// repository `pnpm assets [--all]`. Each name runs its script, which prints the terms its data comes under and the
// credit they ask for, caches its downloads and skips the work while its output is newer than its inputs. The files the
// asset mirror holds built come from there instead, checked by their SHA-256, unless `--build` is given.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ASSETS, DATA, notice } from "./common.mjs";
import { fetchBuilt, fetchSource } from "./mirror.mjs";

const SCRIPTS = {
    catalog: "the Yale Bright Star Catalogue, brightstars-compact.bin.gz and brightstars.bin.gz, shipped",
    constellations: "the constellations' lines, constellations.bin, shipped",
    milkyway:
        "the Milky Way's maps, 2K and 4K (4.8 MB), milkyway.json, its cells and milkyway-LICENSE.txt, NASA, credit Gaia DR2: ESA/Gaia/DPAC, the cells ESA's, CC BY-NC 3.0 IGO; from the mirror, or made with sharp from a 35 MB download and the star tiers to 3; --size 8k, 19 MB, from the mirror or made with sharp from a 137 MB download",
    hipparcos:
        "the Hipparcos stars, hipparcos-compact.bin.gz and hipparcos.bin.gz, ESA, CC BY-NC 3.0 IGO; 15 MB download outside the repository",
    tycho: "the Tycho-2 stars, tycho-compact.bin.gz and tycho.bin.gz, ESA, CC BY-NC 3.0 IGO, after hipparcos; 200 MB download",
    stars: "the star tiers from Tycho-2 and Hipparcos, stars-1.bin.gz to V 7 (0.25 MB), --tier 2 also stars-2.bin.gz to 9.5 (1.0 MB), --tier 3 also stars-3.bin.gz to 11.5 (6.4 MB), --tier all also stars-4.bin.gz, the rest (5.2 MB), ESA, CC BY-NC 3.0 IGO; --build makes all four, 216 MB download",
    yale: 'the Yale Bright Star Catalogue\'s unaltered catalog.gz and ReadMe (CDS V/50), into yale/, for loadStars({ catalog: "yale" })',
};
// The Yale catalog's files, as the CDS mirror at the Harvard-Smithsonian CfA serves them.
const YALE = ["catalog.gz", "ReadMe"].map((name) => [name, `https://vizier.cfa.harvard.edu/ftp/cats/5/50/${name}`]);
// What `assets` makes: the files neither the package ships nor the repository holds, the site's 8K map among them, and
// with --all the others too.
// Yale's original joins them once the mirror holds it: until then `assets` would hang on its source's server.
const UNSHIPPED = [["hipparcos"], ["tycho"], ["stars", ["--tier", "all"]], ["milkyway", ["--size", "8k"]]];
// The files a name makes, with its options, that the mirror holds built.
const BUILT = {
    hipparcos: ["hipparcos.bin.gz", "hipparcos-compact.bin.gz"],
    tycho: ["tycho.bin.gz", "tycho-compact.bin.gz"],
    milkyway: ["milkyway-2k.webp", "milkyway-4k.webp", "milkyway.json", "milkyway-cells.bin", "milkyway-LICENSE.txt"],
    "milkyway --size 8k": ["milkyway-8k.webp", "milkyway-LICENSE.txt"],
};

const [command, ...rest] = process.argv.slice(2);
const names = rest.filter((arg, i) => !arg.startsWith("--") && !rest[i - 1]?.match(/^--(out|cache|limit|size|tier)$/));
const tierAt = rest.indexOf("--tier");
const options = rest.filter(
    (arg, i) => !names.includes(arg) && arg !== "--all" && arg !== "--build" && i !== tierAt && i !== tierAt + 1,
);
const out = resolve(rest.includes("--out") ? rest[rest.indexOf("--out") + 1] : DATA);

/** Whether `file` is in `out` as the mirror holds it, fetched if need be; one built here is kept. */
function fetched(file) {
    const state = fetchBuilt(ASSETS, file, join(out, file));
    if (state === "kept")
        console.log(`${file} differs from the mirror's and is kept; delete it to fetch it, --build remakes it`);
    return state !== "missing";
}

const sizeOf = (args) => (args.includes("--size") ? args[args.indexOf("--size") + 1] : "4k");

/** The star tiers up to `tier` ("1", "2", "3" or "all"), with their manifest and notice. */
const tiersUpTo = (tier) => [
    ...["stars-1.bin.gz", "stars-2.bin.gz", "stars-3.bin.gz", "stars-4.bin.gz"].slice(
        0,
        tier === "all" ? 4 : Number(tier),
    ),
    "stars.json",
    "stars-LICENSE.txt",
];

function run(name, extra = []) {
    console.log(`\n${name}: ${SCRIPTS[name]}`);
    if (name === "yale") {
        for (const [file, url] of YALE) {
            const path = join(out, "yale", file);
            if (!existsSync(path)) fetchSource(ASSETS, url, path);
        }
        notice("yale");
        return;
    }
    const built =
        name === "stars"
            ? tiersUpTo(
                  extra.includes("--tier") ? extra[extra.indexOf("--tier") + 1] : tierAt >= 0 ? rest[tierAt + 1] : "1",
              )
            : (BUILT[name === "milkyway" && sizeOf([...extra, ...rest]) === "8k" ? "milkyway --size 8k" : name] ?? []);
    if (!rest.includes("--build") && built.length > 0 && built.every(fetched)) {
        notice(name);
        return;
    }
    // `assets` takes the tiers from the mirror alone, so a CI run without them neither builds nor deploys them.
    if (name === "stars" && command === "assets" && !rest.includes("--build")) {
        console.log("not on the asset mirror: pnpm data:stars makes them from the catalogues");
        return;
    }
    const passed = name === "stars" ? [] : extra;
    execFileSync(process.execPath, [fileURLToPath(new URL(`${name}.mjs`, import.meta.url)), ...options, ...passed], {
        stdio: "inherit",
    });
}

if (command === "assets") {
    if (rest.includes("--all")) for (const name of Object.keys(SCRIPTS)) run(name);
    for (const [name, extra] of UNSHIPPED) if (!rest.includes("--all") || extra) run(name, extra);
} else if (command === "data" && names.length > 0 && names.every((name) => name in SCRIPTS)) {
    for (const name of names) run(name);
} else {
    console.log(`usage: sternenheer data <name...> [--out <dir>] [--cache <dir>] [--force] [--build] [--size 4k|8k] [--tier 1|2|3|all]
       sternenheer assets [--all] [--build]

Makes the package's data files, by default into its own data directory, where its loaders find them; downloads are
cached in node_modules/.cache/sternenheer of the directory you run it from. Files the asset mirror
(github.com/cgcostume/himmelszelt-assets) holds built are fetched from there, unless --build is given. ESA's
catalogues come under CC BY-NC 3.0 IGO, not the package's MIT license: making them, you accept ESA's terms. Names:
${Object.entries(SCRIPTS)
    .map(([name, what]) => `  ${name.padEnd(15)}${what}`)
    .join("\n")}`);
    process.exit(command === undefined || command === "help" || command === "--help" ? 0 : 1);
}
