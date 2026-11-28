# Release readiness for 1.0.0, 2026-11-28

Mechanical audit of the seven `@himmelszelt/*` packages at 0.1.0, repo `himmelszelt` at `147ad72` (main, clean but for
untracked `.claude/`). Ran `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test` (no GPU), `pnpm pack` into a
scratch folder. Nothing in the repo was changed. Package names are abbreviated: sz sternzeit, hd helldunkel, rb
rundbild, dk dunstkreis, gw gewoelk, sh sternenheer, ng nachtgestirn.

## 1. package.json

Common to all seven: `version` 0.1.0, `license` MIT, `author` "Daniel Limberger <cgdaniel@outlook.com>
(https://github.com/cgcostume)", `repository` git+https://github.com/cgcostume/himmelszelt.git with `directory`,
`type: module`, `sideEffects: false`, `main`/`types` set, `exports` with `types` first, every entry resolving to a file
in `dist` after build. Missing in all seven: `bugs`, `engines`, `publishConfig` (`access: public` is required for a
scoped package's first publish; `provenance: true`). No runtime `dependencies` anywhere; `workspace:*` only in
devDependencies (pnpm pack rewrites them to `0.1.0`). `homepage` points to the GitHub README in every package; the site
is `https://himmelszelt.dev` (`site/astro.config.mjs`), chapters at `/<name>/`, but six of seven chapters are
`draft: true` and publish as placeholders.

| pkg | description | keywords | exports | files | bin | peer | notes |
|---|---|---|---|---|---|---|---|
| sz | "...a TypeScript port of osgHimmel's astronomy core..." (unwanted framing; omits ΔT, eclipses, librations) | astronomy, sidereal-time, julian-day, sun-position, moon-position, webgpu (no WebGPU in the package) | `.`, `./approx` | dist | - | - | `test` does not build first (reads src) |
| hd | ok, matches CLAUDE.md | exposure, tone-mapping, hdr, wgsl, webgpu | `.`, `./wgsl` | dist | - | - | |
| rb | ok; omits ground/lifted horizon, Radiance HDR, BC6H | 6, ok | `.`, `./wgsl` | dist | - | - | |
| dk | "...(Bruneton precomputed model)..., a TypeScript port of osgHimmel's atmosphere rendering" (wrong: Hillaire tables; unwanted framing) | includes `bruneton` | `.`, `./wgsl` | dist | - | - | |
| gw | ok | 6, ok | `.` only (no `./wgsl`, though it exports `wgsl`) | dist | - | - | |
| sh | ok, 230 chars | 8, ok | `.` | dist, scripts (all 10), assets.json, 12 data files | `sternenheer` -> scripts/data.mjs (shebang, 755) | sharp ^0.35.4 optional | ships scripts/hipparcos.mjs, tycho.mjs, exr.d.mts |
| ng | ok, 230 chars | 7, ok | `.` | dist, 5 scripts, assets.json, 7 map files | `nachtgestirn` -> scripts/data.mjs (shebang, 755) | sharp ^0.35.4 optional | |

Types: every GPU package's d.ts uses `GPUDevice` etc. with no `/// <reference types="@webgpu/types">` and no peer or
README note. Works on TypeScript 7 (WebGPU in lib.dom); older TypeScript consumers need `@webgpu/types` themselves.

## 2. Tarballs

No source maps, no tests, no research, no src in any tarball. Each has README.md, LICENSE, package.json.

| pkg | files | packed | unpacked | ships that maybe should not | missing |
|---|---|---|---|---|---|
| sz | 9 | 43.8 kB | 175 kB | - | - |
| hd | 8 | 34.0 kB | 92 kB | - | - |
| rb | 10 | 28.4 kB | 100 kB | - | - |
| dk | 10 | 152.9 kB | 485 kB | - | - |
| gw | 6 | 149.8 kB | 508 kB | - | - |
| sh | 28 | 5.31 MB | 5.75 MB | `data/brightstars.csv` (374 kB, source of truth, not loaded by code); milkyway-4k.webp 3.96 MB | `data/milkyway-8k.webp`, `hipparcos*.bin.gz`, `tycho*.bin.gz` are referenced by exported URLs but by design made on demand (`npx @himmelszelt/sternenheer data ...`) |
| ng | 19 | 1.43 MB | 1.62 MB | - | exported `MOON_MAPS_WHOLE`, `MOON_ROUGHNESS_WHOLE` and the 2K/4K seen maps point to files not shipped (made on demand by `npx @himmelszelt/nachtgestirn data`) |

Data licenses in tarballs: sh ships `data/LICENSE.md`, `data/LICENSE-d3-celestial.txt`, `data/README.md`; ng ships
`maps/README.md` (credits NASA SVS and Rosenburg et al. 2011, no separate license file). Hipparcos/Tycho-2: verified
absent from the sh tarball (only `brightstars*` data; csv columns vmag, ra, de, pmRa, pmDe, bv; the words appear only
in LICENSE.md/README.md and in the two download scripts). Note: on-demand writes go into the installed package folder
(`node_modules/.pnpm/...`), which a pnpm store, a read-only `node_modules` or a CI cache may not keep.

## 3. dist

Sizes per public entry, the entry plus the chunks it imports, as built (not minified):

| entry | raw | gzip -9 | d.ts | WGSL comment bytes (share of dist js) |
|---|---|---|---|---|
| sz `.` | 92.7 kB | 24.0 kB | 7.2 kB (+52 kB chunk) | no WGSL, JS comments stripped |
| sz `./approx` | 94.2 kB | 24.2 kB | 7.9 kB | - |
| hd `.` | 61.7 kB | 24.0 kB | 16.9 kB | 9.8 kB (16%) |
| hd `./wgsl` | 31.0 kB | 10.6 kB | 3.9 kB | |
| rb `.` | 78.3 kB | 22.1 kB | 10.4 kB | 15.6 kB (20%) |
| rb `./wgsl` | 60.1 kB | 17.4 kB | 0.6 kB | |
| dk `.` | 361 kB | 111 kB | 69.0 kB | 105 kB (29%) |
| dk `./wgsl` | 205 kB | 59.9 kB | 2.0 kB | |
| gw `.` | 415 kB | 122 kB | 74.6 kB | 108 kB (26%) |
| sh `.` | 164 kB | 53.2 kB | 35.7 kB | 32.0 kB (20%) |
| ng `.` | 175 kB | 54.5 kB | 40.6 kB | 44.2 kB (25%) |

d.ts completeness: a strict consumer importing every runtime export by name typechecks (no missing names). But seven
d.ts files import WGSL string chunks (`./spiral-*.js`, `./voxel.comp-*.js`, `./whitebalance-*.js`) that have no d.ts:
TS7016 under `skipLibCheck: false`, and the `wgsl` namespace's members are `any` otherwise. Affected: dk index and
wgsl, gw index, hd wgsl, ng index, rb index and wgsl, sh index. sz is clean.

Tree shaking, one import bundled with rolldown `--minify`:

| import | min | gzip | what survives |
|---|---|---|---|
| sz `julianDay` | 4.4 kB | 1.7 kB | nutation `terms` and `flatTable(terms)` at module level |
| hd `exposureFromEV100` | 0.7 kB | 0.4 kB | clean |
| rb `decodeRgbe` | 1.2 kB | 0.7 kB | clean |
| dk `exposureFromEV100` | 2.5 kB | 1.4 kB | PLAN case 1 still: `TRAINING_SPECTRA` loop, spectral tables, helldunkel's sRGB/LMS matrices; PLAN case 2 (WGSL `.join()`) no longer survives |
| sh `illuminanceFromMagnitude` | 1.4 kB | 0.7 kB | near clean |
| ng `moonIlluminance` | 25.3 kB | 8.5 kB | `prefixed(...)` WGSL compositions (hash, noise, turbulence, shimmer) and `typicalUmbra` computed at module level |
| gw `bowRadius` | 84.9 kB | 26.7 kB | WGSL `prefixed(...)`/`.join()` compositions, color matrices, `CLOUD_TYPES` tables |

Inlining: no `import` of `@himmelszelt/*` in any dist js or d.ts. The name occurs only in comments and strings (WGSL
comments, the `npx` hints). Inlined chunks seen: helldunkel's whitebalance/tonemap in dk, gw, ng; rundbild's cube and
spiral in dk and sh; dunstkreis' camera and aerial in gw.

## 4. Docs

| pkg | README lines/words | install | quick start | API overview | chapter link | license section | data credits | stale |
|---|---|---|---|---|---|---|---|---|
| sz | 94 / 759 | no (only `pnpm install` for the repo) | no | Status, Conventions | site root only | no | n/a | intro "A TypeScript port of osgHimmel" |
| hd | 72 / 956 | no | inline example | yes, one block | no | no | n/a | - |
| rb | 82 / 922 | no | no | per section | no | no | BC6H port named, n/a | - |
| dk | 575 / 6940 | no | sections | long, many sections | localhost only | no | n/a | intro "a TypeScript port of osgHimmel"; Development section says `http://localhost:4321/himmelszelt/dunstkreis/`, the site has no `/himmelszelt/` base |
| gw | 208 / 2406 | no | Use | Use, Kinds | no | no | n/a | - |
| sh | 146 / 1970 | no npm line | Quick start | What it draws | no | yes | yes, The data | - |
| ng | 170 / 2233 | `npm install sharp` only | Use | What it draws, The maps | no | no | yes, NASA SVS, Rosenburg | - |

Backticked identifiers in every README checked against src, scripts and reisszeug: all resolve (namespace members such
as `earth.apparentAltitude`, WGSL functions and other packages' names included). No README imports a name its package
does not export. The root README also says "A port of osghimmel to TypeScript".

CHANGELOG: none in the repo, no changesets. Needed: one `CHANGELOG.md` per package (shipped in the tarball, npm shows
it), starting with 1.0.0, generated by changesets or written by hand.

API reference: does not exist. No TypeDoc dependency, config, script or page anywhere (`site/package.json`,
`site/scripts`, `site/src/pages` has only `[chapter]`, `index.astro`, `moep.astro`). Only CLAUDE.md mentions it.

## 5. Licenses

Root `LICENSE` and each package's `LICENSE`: MIT, "Copyright (c) 2026, Daniel Limberger <cgdaniel@outlook.com>
(cgcostume)", identical bodies. `site/LICENSE.md`: code MIT, prose and figures CC BY 4.0, third-party table.
`himmelszelt-assets/LICENSES.md`: Hipparcos/Tycho-2 (CC BY-NC 3.0 IGO), Deep Star Maps, CGI Moon Kit (public domain).

Third-party items that ship in a tarball:

| item | where it ships | license | credited where |
|---|---|---|---|
| BC6H encoder, Narkowicz's GPURealTimeBC6H (port) | rb dist (WGSL string) | MIT, (c) 2015 Narkowicz | full MIT notice in `bc6h.comp.wgsl`, ships in rb dist; not in rb LICENSE or README |
| Golden sets of webgl-operate (table) | rb dist (`goldenset.wgsl`) | MIT, CG Internals | URL in comment only, no notice |
| Khronos PBR Neutral tone curve | hd dist, inlined into dk, gw, ng, sh | reference code Apache-2.0 (KhronosGroup/ToneMapping); verify whether this is a port | named in comment and README, no notice |
| AgX, Wrensch's minimal fit (matrices verbatim) | hd dist, inlined into dk, gw, ng | verify Wrensch's terms | named in comment and README, no notice |
| ACES fit, Narkowicz 2016 (constants) | hd dist, inlined | blog code, no stated license; verify | named in comment |
| Solar irradiance and ozone cross-section tables "as in Bruneton's 2017 implementation" | dk dist (`spectral.ts`) | Bruneton's code is BSD-3-Clause; the numbers may be facts, verify | named in comment, no notice |
| Yale Bright Star Catalogue (derived csv and bin) | sh data | U.S. Government work per HEASARC; the ADC terms quoted ask that the files not be redistributed altered | `data/LICENSE.md`; the "not altered" condition conflicts with shipping a derived file, decide |
| d3-celestial constellation figures | sh data | BSD-3-Clause, (c) 2015 Olaf Frohn | `data/LICENSE-d3-celestial.txt`, `data/LICENSE.md` |
| Deep Star Maps 2020 (Milky Way 2K/4K) | sh data | public domain, credit requested | `data/LICENSE.md` |
| CGI Moon Kit color and LOLA heights | ng maps | public domain | `maps/README.md` |
| LOLA roughness, Rosenburg et al. 2011 | ng maps | public domain (PDS) | `maps/README.md` |
| Blue noise 64x64 | hd dist (base64) | own, generated by `scripts/bluenoise.mjs` (void-and-cluster) | n/a |
| Algorithms only (no code): pcg3d (Jarzynski and Olano), interleaved gradient noise (Jimenez 2014), R2 (Roberts), Vogel spiral, Hapke, Hufnagel-Valley, Link | various | n/a | cited in comments |

Neither LICENSE file nor any README lists third-party notices; MIT, BSD-3 and Apache-2.0 each require the notice to
travel with the copies (WGSL strings inside dist count only if the comments are kept, which conflicts with stripping
WGSL comments, see section 3).

## 6. Source references

A file counts as cited if a comment names an author with a year, a possessive author ("Hillaire's"), "et al." or a URL.

| pkg | ts | wgsl | cited | notable files without a citation |
|---|---|---|---|---|
| sz | 11 | 0 | 11/11 | - |
| hd | 11 | 7 | 14/18 | - (only index and data files) |
| rb | 9 | 9 | 7/18 | `ibl.ts` (nine SH coefficients: Ramamoorthi and Hanrahan 2001 uncited), `rgbe.ts` (Ward's RGBE), `ground.wgsl` (252 lines), `panorama.wgsl`, `cube.wgsl` (cubify) |
| dk | 21 | 27 | 28/48 | `transmittance.comp.wgsl`, `air.wgsl`, `atmosphere.wgsl`, `shimmer.ts`/`shimmer.wgsl`, `exposure.comp.wgsl`, `groundgrid` |
| gw | 15 | 21 | 16/36 | `clouds.ts` (1161 lines), `layers.comp.wgsl` (615), `sheet.wgsl` (370), `voxel.comp.wgsl` (183), `highmap.comp.wgsl`, `weather.ts`, `layerpass.ts`: the Nubis3 march and up-rez and the jump-flood SDF carry no citation in these files |
| sh | 10 | 7 | 10/17 | `constellations.ts`, `halo.comp.wgsl`, `lines.comp.wgsl` |
| ng | 10 | 11 | 12/21 | `shadows.ts` (soft shadows through LOLA heights), `shadow.comp.wgsl`, `surface.ts`/`surface.wgsl` |

## 7. Tests

`pnpm test` (no GPU env), exit 0, no failures:

| pkg | spec files | tests | passed | skipped (need `*_GPU=1`) | failed | kinds |
|---|---|---|---|---|---|---|
| sz | 7 | 108 | 108 | 0 | 0 | golden values (Meeus, Espenak), cross-check vs astronomia 4.2.0, real eclipses |
| hd | 7 | 29 | 16 | 13 | 0 | golden values, GPU readback of WGSL |
| rb | 6 | 36 | 6 | 30 | 0 | round trips, GPU readback |
| dk | 18 | 100 | 43 | 57 | 0 | golden values, CPU vs GPU, physics invariants |
| gw | 11 | 56 | 25 | 31 | 0 | invariants, smoke compiles |
| sh | 8 | 35 | 19 | 16 | 0 | catalog decode, invariants, readback |
| ng | 3 | 29 | 19 | 10 | 0 | orientation golden values, smoke compiles |
| total | 60 | 393 | 236 | 157 | 0 | |

No image comparison (`toHaveScreenshot`) tests anywhere. Without a GPU, 40% of all tests never run, in CI too.
Modules with exports no test references (heuristic: no import of the file and no exported name in any spec): dk
`pass.ts`, `requirements.ts`; hd `bluenoise-data.ts` (data); rb `ibl.ts` (`createIrradiancePass`, `mixCoefficients`);
ng `shadows.ts`, `umbra.ts`. ng has 3 spec files for 21 sources.

Site: `site/tests`, 6 specs (dunstkreis 1, nachtgestirn 4, rundbild 2, site 1, sternenheer 2, webgpu 1, about 11
tests), `pnpm --filter @himmelszelt/sternwarte test:browser`, needs a real GPU and a dev server; not part of `pnpm
test` or CI. Not run here.

## 8. CI and release

`.github/workflows/ci.yml`, on every push and PR: checkout (full history), pnpm, Node 22, `pnpm install
--frozen-lockfile`, cache and `pnpm assets` (ESA catalogs, 8K maps), `pnpm build`, `pnpm typecheck`, `pnpm lint`,
Playwright Chromium, `pnpm test`; on main, upload `site/dist` and deploy to GitHub Pages.

Missing for releases: version management (changesets or similar), CHANGELOGs, a publish workflow (`npm publish
--provenance` needs `id-token: write` and an npm token or trusted publishing), git tags per package, GitHub releases, a
prepublish check (`prepublishOnly` build plus test, `publint`/`arethetypeswrong`, a tarball file list check, a check
that no ESA file enters sh). GPU tests run nowhere in CI (no GPU runner; SwiftShader or Dawn on CPU not tried). The site
tests do not run in CI either.

## 9. Repo hygiene

- `pnpm typecheck`: 0 errors in all packages; site `astro check`: 0 errors, 0 warnings, 10 hints (deprecated `z` in
  `site/src/content.config.ts`).
- `pnpm lint` at the root: fails here with "Found a nested root configuration" from
  `.claude/worktrees/agent-a125c91681146063f/biome.json` (an untracked agent worktree). On `packages site reisszeug`:
  0 errors, 23 warnings, all in site CSS (21 `noDescendingSpecificity`, 2 `noImportantStyles` in
  `resolutions.css`). Packages and reisszeug clean.
- TODO/FIXME/XXX/HACK: 0 in every package, site and reisszeug.
- Em-dash characters in tracked files: 0.
- Lines over 120 columns (ts, wgsl, mjs, js; then md): sz 17/4, hd 48/6, rb 31/7, dk 127/33, gw 168/4, sh 62/12,
  ng 74/12, reisszeug 5/0, site 1636/471 (incl. astro, css, mdx). Mostly WGSL tables, URLs and strings Biome does not
  wrap.
- Leftovers: `site/src/components/sternenheer/moon/flicker-*.png`, 7 tracked PNGs (1.2 MB), referenced nowhere;
  `site/src/pages/moep.astro` (a whole-sky test page, published as `/moep/`); `packages/nachtgestirn/research/`, an
  empty folder; `test-results/` in every package and the site (ignored).
- `.gitignore` gaps: `.claude/` is untracked except `settings.local.json` (agents, worktrees); `.bench/` is ignored
  only by `.git/info/exclude`, so another clone would track `site/src/components/nachtgestirn/.bench/`. `biome.json`
  has no exclusion for `.claude/`.

## 10. Summary

| pkg | package.json | tarball | dist | README | changelog | API ref | licenses | source refs | tests | CI/release |
|---|---|---|---|---|---|---|---|---|---|---|
| sz | gaps 1,2 | ok | gaps 5 | gaps 7,8 | missing 9 | missing 10 | ok | ok | ok | missing 14 |
| hd | gaps 1 | ok | gaps 4 | gaps 7 | missing 9 | missing 10 | gaps 12 | ok | gaps 13 | missing 14 |
| rb | gaps 1 | ok | gaps 3,4 | gaps 7 | missing 9 | missing 10 | gaps 12 | gaps 15 | gaps 13 | missing 14 |
| dk | gaps 1,2 | ok | gaps 3,4,5 | gaps 7,8 | missing 9 | missing 10 | gaps 12 | gaps 15 | gaps 13 | missing 14 |
| gw | gaps 1,16 | ok | gaps 3,4,5 | gaps 7 | missing 9 | missing 10 | gaps 12 | gaps 15 | gaps 13 | missing 14 |
| sh | gaps 1 | gaps 6 | gaps 3,4 | gaps 7 | missing 9 | missing 10 | gaps 11,12 | gaps 15 | gaps 13 | missing 14 |
| ng | gaps 1 | gaps 6 | gaps 3,4,5 | gaps 7 | missing 9 | missing 10 | gaps 12 | gaps 15 | gaps 13 | missing 14 |

1. No `bugs`, `engines`, `publishConfig`; `homepage` to GitHub, not the chapter (section 1).
2. Description says "TypeScript port of osgHimmel"; dk also "Bruneton precomputed model" and keyword `bruneton`.
3. d.ts imports chunks without d.ts, `wgsl` types degrade to `any` (section 3).
4. WGSL ships with comments, 16 to 29% of dist.
5. Not fully tree-shakeable: sz 4.4 kB, dk 2.5 kB, ng 25 kB, gw 85 kB for one small function.
6. Exported URLs to data files not shipped (on demand by the `data` bin); sh ships a 374 kB csv nothing loads.
7. No npm install line, no link to the published chapter, mostly no license section.
8. Unwanted port framing in the intro; dk's stale localhost URL.
9. No CHANGELOG.
10. No TypeDoc reference anywhere.
11. Yale BSC terms ask for unaltered redistribution; sh ships derived files.
12. Third-party code (BC6H, PBR Neutral, AgX, ACES, Bruneton tables, golden sets) shipped without notices in LICENSE.
13. Most GPU tests skipped without a GPU; no image tests; untested modules listed in section 7.
14. No versioning, publish workflow, provenance, tags, releases, prepublish checks; no GPU tests in CI.
15. Many shaders and the cloud march uncited (section 6).
16. No `./wgsl` export, unlike dk, hd, rb.

## 11. To-dos for npm publish readiness

1. Decide the Yale BSC redistribution question (derived csv and bin vs "not altered"); document the decision in
   `packages/sternenheer/data/LICENSE.md`.
2. Verify the terms of Khronos PBR Neutral, Wrensch's AgX, Narkowicz's ACES fit and Bruneton's spectral tables.
3. Add a "Third-party notices" section to each affected package's LICENSE (rb: BC6H, golden sets; hd and the packages
   inlining its tone curves: dk, gw, ng, sh), or a `THIRD_PARTY_NOTICES.md` in `files`.
4. Rewrite the `description` of sz and dk without the port framing; drop dk's `bruneton` keyword and sz's `webgpu`.
5. Rewrite the intros of `packages/sternzeit/README.md`, `packages/dunstkreis/README.md` and the root README likewise.
6. Fix dk README's `http://localhost:4321/himmelszelt/dunstkreis/` to `/dunstkreis/`.
7. Add `publishConfig: { access: "public", provenance: true }` to all seven.
8. Add `bugs: { url: "https://github.com/cgcostume/himmelszelt/issues" }` to all seven.
9. Add `engines: { node: ">=22" }` to sh and ng (their bins), or to all seven.
10. Set `homepage` to `https://himmelszelt.dev/<name>/` once the chapters leave draft; until then keep GitHub.
11. Fix the d.ts chunk imports (rolldown-plugin-dts emitting d.ts for the WGSL string chunks, or one d.ts per entry);
    add a consumer typecheck with `skipLibCheck: false` to the tests.
12. Strip WGSL comments at build time in a rolldown plugin, after item 3 so no notice lives only in a comment.
13. Make dk's `TRAINING_SPECTRA` and the color matrices lazy or `/* @__PURE__ */`.
14. Make gw's and ng's module-level `prefixed(...)`/`.join()` WGSL compositions and ng's `typicalUmbra` lazy or pure.
15. Make sz's `flatTable(terms)` lazy.
16. Add a tree-shaking check (one import per package, size budget) to the tests.
17. Decide whether gw gets a `./wgsl` export like dk, hd and rb.
18. Drop `data/brightstars.csv` from sh's `files`, or say in its README why it ships.
19. Document in sh and ng READMEs that the larger data is written into the installed package and may not survive
    reinstalls; consider an `--out` default in the project.
20. State the `@webgpu/types` requirement for TypeScript before 7 in each GPU package's README (or as an optional peer).
21. Add to each README: an `npm install @himmelszelt/<name>` line, a link to the chapter, a License section.
22. Add citations to the files listed in section 6, gw's march and up-rez and rb's `ibl.ts` first.
23. Add specs for ng `shadows.ts` and `umbra.ts`, rb `ibl.ts`, dk `requirements.ts`.
24. Adopt changesets (or equivalent) for versions and per-package CHANGELOG.md; write the 1.0.0 entries.
25. Add a publish workflow: on tag or changesets release PR, build, test, `pnpm publish -r --provenance`, with
    `id-token: write`; create tags and GitHub releases.
26. Add a prepublish check: `prepublishOnly` (build and test), publint and arethetypeswrong, a tarball file list
    snapshot, an assertion that no `hipparcos*`/`tycho*` data is packed.
27. Decide on GPU tests in CI (a self-hosted GPU runner, or Dawn/SwiftShader on CPU for the compile and readback
    subset), or state in the release notes that they run locally only.
28. Generate the TypeDoc reference (typedoc plus typedoc-plugin-markdown) into the site, or drop the claim from
    CLAUDE.md.
29. Remove the unreferenced `site/src/components/sternenheer/moon/flicker-*.png` and the empty
    `packages/nachtgestirn/research/`; decide on `site/src/pages/moep.astro`.
30. Add `.claude/` (or `.claude/worktrees/`) and `.bench/` to `.gitignore`, and exclude `.claude` in `biome.json`, so
    `pnpm lint` passes with an agent worktree present.
31. Fix the 23 site CSS lint warnings and the deprecated `z` import in `site/content.config.ts` (not blocking npm).
32. Bump all seven to 1.0.0 together, pack, inspect, publish.
