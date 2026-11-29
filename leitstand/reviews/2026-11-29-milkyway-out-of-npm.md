# The Milky Way out of the npm package, one air object (2026-11-29)

sh-100 (Q-86, Q-75), sh-097 and sh-102, in the work tree `.claude/worktrees/sh-assets` on the branch `work/sh-assets`,
commit `8050e8f`. Nothing pushed, nothing published, the asset mirror untouched.

## 1. The tarball

`npm pack --dry-run` in `packages/sternenheer`:

| | files | packed | unpacked |
|---|---|---|---|
| before | 33 | 5,517,204 B | 5,838,033 B |
| after | 29 | 739,387 B | 1,069,275 B |

Gone: `data/milkyway-2k.webp` (812,714 B), `data/milkyway-4k.webp` (3,956,238 B), `data/milkyway.json` (140 B),
`data/milkyway-cells.bin` (8,212 B). Left: `CHANGELOG.md`, `LICENSE`, `README.md`, `assets.json`, `package.json`,
`data/constellations.bin`, `.csv`, `data/LICENSE-d3-celestial.txt`, `data/LICENSE.md`, `data/README.md`,
`data/yale/catalog.gz`, `data/yale/ReadMe`, five files of `dist`, the twelve scripts.

The four files stay checked in, unchanged (SHA-256 below equal to `HEAD`'s): the decision is about the MIT package,
and the repository already holds ESA-derived files under their own terms (`hipparcos.csv`). Kept in git, the site and
CI draw the Milky Way from the repository as before, with no plugin and no new CI step. `data/milkyway-LICENSE.txt` is
new and checked in beside them.

## 2. The library

The tiers' pattern, `loadStars({ tier, catalog, from })` over `STAR_FILES`, now for the map:

- `loadMilkyWay(device, { size, from, cells, luminance, stops })`: `size` "2k" (default), "4k", "8k", the keys of
  `MILKY_WAY_MAPS` and the CLI's `--size`; `from` a URL, a `Response` or bytes in place of the default file, as
  `loadStars`' `from`; `cells` the same kinds or `null`, `MILKY_WAY_CELLS` by default and none once `from` is given;
  `luminance` and `stops` as `createMilkyWay`'s, the package's encoding by default.
- One fetch for both loaders, `src/fetched.ts`: a missing file throws `sternenheer: 404 fetching <url>; the Milky Way's
  map` (or `; the Milky Way's cells`, `; a file of stars`), a static server's HTML fallback too. The 8K map's error no
  longer names its build command; the docs do, as for the tiers.
- With no `milkyWay` the pass draws the stars alone; it fetches nothing by itself, so nothing fails and nothing warns.
  Tested: a stubbed 404 names the URL, and a map `from` elsewhere asks for no cells (`milkyway.spec.ts`, last test).

**The frozen surface**, every changed name:

| name | change |
|---|---|
| `MilkyWayFiles` (type) | removed |
| `MILKY_WAY_MAPS` | each entry a `URL`, no longer `{ url, width, luminance, stops, cells, build }` |
| `loadMilkyWay` | `(device, files?: MilkyWayFiles)` to `(device, options?)` as above |
| `StarsParams.air` | `{ texture, horizon }` to `{ texture, table: AirTable }` (sh-102) |
| `AirTable` (type) | added, re-exported from dunstkreis as nachtgestirn does |

`MILKY_WAY_CELLS`, `createMilkyWay`, `MilkyWayOptions`, `MILKY_WAY_LUMINANCE`, `MILKY_WAY_STOPS` unchanged. Found on
the way, not changed: `STAR_FILES` declares its five entries as `any` in `dist/index.d.ts` (the `/* @__PURE__ */ new
URL` without a type); `MILKY_WAY_MAPS` got an explicit type to avoid the same.

## 3. Licenses and credits

- `data/milkyway-LICENSE.txt`, written by `scripts/milkyway.mjs` with either size: the maps after NASA's SVS 4851,
  credit "NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC.", NASA's media
  guidelines, the changes; the cells as derived from Tycho-2 and Hipparcos, credit "ESA", CC BY-NC 3.0 IGO with ESA's
  address for commercial use; the himmelszelt project made the changes, neither NASA nor ESA endorses them.
- `data/LICENSE.md`: the row for the maps, the 8K map, `milkyway.json`, the cells and the notice ("made or fetched, not
  shipped"), Gaia's terms named; the closing paragraph: nothing ESA-derived ships, `data stars milkyway` fetches it.
- `data/README.md`, the package README (install line, quick start, the `milkyWay` and `air` rows, Data),
  `scripts/common.mjs`' printed notice, `site/LICENSE.md` (the maps row, a new cells row, both "not in the npm
  package"). The package's `LICENSE` is the plain MIT text and stays so; its README's License section already points
  at `data/LICENSE.md`.

## 4. `pnpm assets`, `pnpm data:*`, CI

- `pnpm data:milkyway` makes the maps, `milkyway.json`, the notice and, by `cells.mjs`, the cells; `pnpm data:cells`
  the cells alone. Unchanged in what they compute.
- `npx @himmelszelt/sternenheer data milkyway` fetches the five files from the mirror (`BUILT.milkyway` in
  `scripts/data.mjs`), checked by SHA-256, and builds them where the mirror lacks them; `--size 8k` fetches the 8K map
  and the notice. Fixed on the way: `data milkyway --size 8k` typed on the command line never looked at the mirror
  (the key was built from `assets`' options only).
- `pnpm assets` in a checkout: unchanged, the tiers, ESA's catalogues and the 8K map; the 2K and 4K maps and the cells
  are in git. Run here: nothing fetched, every listed file "current".
- **CI needs nothing new.** It builds the site from the checked-in maps and cells; `pnpm assets` fetches the 8K map as
  before, and the notice it now lists beside it is checked in, so it counts as present. The cache key changes once
  (`assets.json` changed). **The published site does not lose its Milky Way**, before or after the mirror has the
  files: `site/dist/_astro` holds `milkyway-2k`, `-4k`, `-8k` and `milkyway-cells` after `pnpm build` here. No
  stand-in like `unpublished-stars` is needed.
- `assets.json` lists the five files under the tag below already, as it lists the tiers' `2026-11-29b` before they are
  published: a fetch of a missing file fails over to the build, a present one is checked and kept.

## 5. sh-097: Yale's files

The smaller correct one: `prepack` in `package.json` fails when `data/yale/catalog.gz` or `ReadMe` is missing,
naming `pnpm data:yale`. Seen: with `data/yale` moved aside `npm pack --dry-run` exits 1. Not done: `yale` in `pnpm
assets`, which waits until the mirror holds `cds-yale-bsc5-2026-11-29` (else it hangs on the CfA server, `data.mjs`).

## 6. The manifest for the mirror

Tag: **`sternenheer-milkyway-2026-11-29`**, files from `packages/sternenheer/data/` of commit `8050e8f`:

| file | bytes | SHA-256 | license line |
|---|---|---|---|
| `milkyway-2k.webp` | 812,714 | `c105aeb0c1511d4341206c087c205ccfa45213fbdb97f207cd041a1b30a41faf` | Public domain (NASA media usage guidelines), credit asked; its stars are Gaia DR2's, which ESA licenses under CC BY-NC 3.0 IGO |
| `milkyway-4k.webp` | 3,956,238 | `ad0b2943c8927584cf9d34341eeae85b9d6def510a72d9ded713a9379b748d09` | as above |
| `milkyway.json` | 140 | `4b7a4916fef7d632e743229cd738a04c913e8525a647b6cbf8acc0366e113be5` | as above |
| `milkyway-cells.bin` | 8,212 | `80ab7dead24f51ac4a1149a9486eb06576f9c1aa7dbd07cb847d7d91e256db33` | CC BY-NC 3.0 IGO: sums of the star tiers' light, from Tycho-2 and Hipparcos; the map's means as the maps |
| `milkyway-LICENSE.txt` | 1,629 | `0ebc94c6a1dd5f148d6a9c3f14d4ecd8c92e4f28d6d69cd24afa668a52fa4c68` | the notice of the files above |

Credits as `assets.json` has them: the maps "NASA/Goddard Space Flight Center Scientific Visualization Studio. Gaia
DR2: ESA/Gaia/DPAC."; the cells "ESA; Høg, E. et al. 2000, A&A 355, L27;" and NASA's line. The published 8K map
(`sternenheer-milkyway-8k-2026-11-21`) keeps its file; its `assets.json` entry now carries the Gaia line and the same
license line, and the mirror's `manifest.json` should say the same.

**Steps for sh-083**, after Q-96 (the mirror's uncommitted changes):

1. Release `sternenheer-milkyway-2026-11-29` on the asset mirror with the five files; check each against the table.
2. The mirror's `manifest.json`: the five entries as in `assets.json`, the 8K entry's credit and license as above;
   `LICENSES.md` and `notices/` with `milkyway-LICENSE.txt`.
3. Check: `node packages/sternenheer/scripts/data.mjs data milkyway --out <empty dir>` fetches all five, SHA-256 ok,
   and `--size 8k` the 8K map and the notice; `npm pack --dry-run` still lists no `milkyway*`.
4. For the Milky Way nothing flips on the site: it keeps serving the checked-in files. For the tiers, as sh-083 has it:
   `STAR_TIERS` to `true` in `site/src/components/sternenheer/tiers.ts`, the `unpublished-stars` plugin out of
   `site/astro.config.mjs`. With it gone the build resolves `data/yale/catalog.gz` too, which is git-ignored: `["yale"]`
   joins `UNSHIPPED` in `scripts/data.mjs` once the Yale release is up (the comment there goes), or the published site
   asks for a file it does not have. Worth adding to CI's cache paths: `packages/sternenheer/data/stars-*.bin.gz`,
   `stars.json`, `stars-LICENSE.txt`, `data/yale/`.
5. Publishing to npm afterwards: `prepack` refuses a tarball without Yale's files.

## 7. sh-102: one air input

Checked first: nachtgestirn takes `air: { texture: GPUTexture; table: AirTable }` (`moon.ts:172`), sternenheer took
`{ texture, horizon }`, and every caller built `horizon` as `table.horizon` from the same `airTable` and
`createAirTexture` (site renderer, passes, starred, budget bench, dunstkreis' grading figure, the raster scripts, the
tests): the same object. The pass reads `table.horizon` where it read `horizon`, once per update on the CPU, for the
cone of cells it dispatches; the GPU gets the same numbers. Callers updated: the five site components, `grading.ts`,
`scripts/raster/frame.mjs`, `scripts/bench-raster.mjs`, the tests, README, CHANGELOG, the chapter's quick start.
`tests/bench.mjs` passes both shapes, so a baseline dist of before still reads its air.

## 8. Checks

- Root `pnpm build`, `pnpm typecheck` (0 errors), `pnpm lint` (23 warnings, none in a file of this change), `pnpm test`
  pass; sternenheer 41 passed, 54 skipped without a GPU.
- `pnpm test:gpu` in `packages/sternenheer` under the lock: 91 passed, 4 skipped (three EXR checks without NASA's files,
  the reference maker). The 21 references: light moved at most 9.7e-11, display at most one 8-bit step in a few pixels
  (mean under 2.3e-6). A second run moved other pictures by one step the same way (04 and 07 from 0 to 1, 01 back),
  so those steps are the float atomics' order, not this change.
- The bench, `tests/bench.mjs`, interleaved three times with a dist built from `HEAD` (S/sh-assets/base), 72 rows
  each: GPU 0.3806 against 0.3807 ms, CPU 0.2590 against 0.2608 ms. Equal.
- Dev server on 4334 (stopped by its pid), Playwright with real WebGPU (amd): `/sternenheer/`, `/` and `/moep` without
  console errors; the maps and cells answered 200. Two aborted requests on `/sternenheer/` (`tycho-compact.bin.gz`,
  `hipparcos-compact.bin.gz`) happen on the owner's server from `main` alike. sh Fig. 1 at 2026-08-12 21:30 UTC,
  Berlin, screenshotted on both servers: byte-identical, the Milky Way across it
  (S/sh-assets/`fig1-branch.png`, `fig1-main.png`).

S is `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad`.

## 9. Left

- sh-083 as in section 6, Yale into `pnpm assets` with it.
- `STAR_FILES`' entries typed `any` in the declarations (section 2): a one-line type, a change of the frozen surface's
  snapshot, not made here.
- The chapter's "Who may not use ESA's data takes the Yale catalog" now also means no Milky Way; true as written, left.
