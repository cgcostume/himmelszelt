# sternenheer's release row, 2026-12-06

The library's open todos fixed or classed (LIB-FIXES), and the row's cells walked one by one, as the nachtgestirn and
dunstkreis rows were. Nothing committed or staged. Scratch work, pictures and benches under the task's scratch folder
`sh-row/` (outside the repo). The tree's dunstkreis and nachtgestirn changes of 2026-12-05 were in place for every run.

## Files changed

| File | Change |
|---|---|
| `src/stars.ts` | bind groups kept by what they bind, one view per texture (sh-038); cleared on `destroy` |
| `src/tiers.ts` | `STAR_FILES` typed (sh-105); the gunzip moved to `fetched.ts` |
| `src/fetched.ts` | `unzipped`, shared by `loadStars` and `loadConstellations` |
| `src/constellations.ts` | `loadConstellations(from?: FileSource)` through `bytesOf` and `unzipped` (sh-023) |
| `src/milkyway.ts` | `loadMilkyWay` closes its `ImageBitmap` in `finally` (sh-037) |
| `src/requirements.ts` | `outputSize`'s JSDoc says the deep sums are sized for 16:9 (sh-098) |
| `scripts/data.mjs`, `package.json` | `data catalog` out of the CLI, `scripts/catalog.mjs` out of the tarball (`!scripts/catalog.mjs`) |
| `tests/finish.spec.ts` (new) | display output against helldunkel's display pass, every tone curve; timings; bind groups kept (sh-044, sh-038) |
| `tests/readme.spec.ts` (new) | every export named in the README, the examples' imports exist, the quick start runs on the GPU |
| `tests/gpu.ts` | `timedDevice()`, a device with "timestamp-query" from the same adapter |
| `tests/bench.mjs` | prints the pass' `memoryBytes` per row |
| `tests/surface.d.ts.txt` | `UPDATE_SURFACE=1`: `STAR_FILES`' type, `loadConstellations`' parameter |
| `README.md` | "Every export", grouped; Abramowitz & Stegun, Kang et al., Pharr et al. in References |
| `CHANGELOG.md` | the changes above |
| `leitstand/tasks/sternenheer.md` | sh-023, -024, -037, -038, -039, -044, -049, -071, -105 ticked; -056, -070, -098, -109 annotated |

Public surface: `STAR_FILES` typed `{ readonly [tier in StarTier | "yale"]: URL }` (was `any`); `loadConstellations`
takes a `Response` too (`FileSource`, widened, nothing breaks). Nothing added or removed from `.` or `./wgsl`.

## Verification

- `pnpm --filter @himmelszelt/sternenheer test`: 47 passed, 58 skipped (GPU). `test:gpu` under the lock: 104 passed,
  1 skipped (98 and 1 before; 6 new). The 21 references: 11 at max 0, 10 at max 1 step of 16 bits, as the baseline run
  before any change (`sh-row/gpu-baseline.txt`, `gpu-after.txt`). No reference touched or remade.
- `pnpm typecheck` at the root: 0 errors. `npx biome check packages/sternenheer`: clean.
- `npm pack --dry-run --json`: 28 files, 743 kB packed, 1.08 MB unpacked; no file of Tycho-2 or Hipparcos (no
  `stars-*`, `hipparcos*`, `tycho*`); `data/yale/catalog.gz` and `ReadMe`, the lines and their licenses ship.

## Job 1: the open todos (48)

| Task | Class | What |
|---|---|---|
| sh-105 | a, done | see Files |
| sh-037 | a, done | the README test counts the close |
| sh-038 | a, done | below |
| sh-039 | a, checked | already so: `setStars(null)` frees the deep stars, `encode` skips the deep pass without them |
| sh-044 | a, done | tone curves and a white balance against helldunkel's finish, within 1 step of 8 bits; timings named, null without the feature; lines and `setStars` were tested |
| sh-049 | a, checked | every declaration in `dist/index.d.ts` has JSDoc but `Rgb`, reisszeug's `hz.ts` |
| sh-024 | a, done | RADV: scratch 0 in all 21 pipelines, VGPRs 12 to 60, 24 to 32 subgroups per SIMD (`sh-row/stats.txt`) |
| sh-023 | a, part | the loader as every other (missing file and HTML fallback named, gzip read); the 12.6 kB file stays plain |
| sh-071 | closed | Q-36: as built, no override list |
| sh-098 | a part, b | documented; width and height change the family's `outputSize` shape |
| sh-070 | b | source not found, below |
| sh-109 | b | found and fixed in one line, not applied: moves references 14 and 15, below |
| sh-056 | b | compiling the line pipelines ahead breaks sh-035's rule; needs an option or `prepareLines()` |
| sh-013 | b | D1: a CPU helper for label anchors is a new export |
| sh-055 | b | decided as wanted (Q-08), but changes the pictures with lines: pictures first |
| sh-074 | b | the stand-in's 1.9 % difference unexplained; a compose design question (M3) |
| sh-075, sh-095, sh-101 | b | each moves pixels (skirts per star; the map's blend in light; the mip level from the pixel angle) |
| sh-077 | b | Q-55, the deep stars' cost |
| sh-082 | b | the references' looks: remaking them is the owner's |
| sh-092 | b | "low" by tiles and sums (design 2.7): a look of its own |
| sh-040 | b | keeps two sizes' tiles: memory against a rare case |
| sh-041 | b | the CPU cannot know whether a star passed the knee: an indirect dispatch, cost unmeasured |
| sh-042 | b | D8, the budget |
| sh-079 | b | which tests to drop for 1.0 |
| sh-050, sh-051 | b | D6, D7: `hipparcos.csv` and `brightstars.csv` in git; Q-11 settled the shipped Yale file |
| sh-059, sh-061 | b | fam-018 not approved; Q-11 |
| sh-081 | b | the tier's arrival on the main thread: a worker is the site's or a new API |
| sh-096 | c | needs a pre-freeze build for `bench.mjs --old`; none kept |
| sh-104 | b | the map's unit against the counts, research |
| sh-068 | c | dunstkreis' (dk-027) |
| sh-083 | c | the mirror's uploads, Q-96 |
| sh-094 | c / e | the old catalogs go with sh-069 and sh-083 |
| sh-032, sh-033, sh-034, sh-078, sh-060 | d | depth input, additive mode, a Milky Way for IBL (R9.2: no stars), streaming, ESA's letter: after 1.0 |
| sh-069, sh-036, sh-099, sh-107, sh-110 | e | the site's and the chapter's (sh-110 needs no library change) |
| sh-054, sh-093 | e | CI |

### sh-038, bind groups

Every bind group of a frame names the frame's slot in the uniform ring, so a turning camera makes new ones for 64
frames and then meets the first again; a still one meets them at once. Groups are kept in a map by pipeline, group
index and each entry's resource and range (cleared past 4,096 and on `destroy`), and each texture has one view. A/B in
one process, interleaved, 300 frames each, 2560x1440, medium, tiers 1 and 2, GPU 10 to 15 % busy (`sh-row/ab.mjs`):

| | first 64 frames | after | GPU |
|---|---|---|---|
| before | 0.321 / 0.335 ms | 0.296 / 0.305 ms | 0.474 / 0.468 ms |
| after | 0.302 / 0.338 ms | 0.148 / 0.158 ms | 0.470 / 0.475 ms |

`tests/finish.spec.ts` pins it: a frame encoded again makes no bind group, a second round of 64 cameras none either.

### sh-109, the deep stars judged twice

With night vision the bin pass judges each star by its own light, deep ones included (`shStarImage`, `shStarSeen`);
compose then judges the pixel's rest, `light.all - light.stars`, by the pixel's light. The deep sums are in `all` but
not in `stars`, so they are judged twice. The fix: `stars = near.stars + deep` in `shSkyLight`. Applied for a test and
taken back: references 01 to 03 unmoved; 14 (40°, Tycho) up to 11,980 of 65,535 steps darker, mean 395, 784,880
pixels past one step; 15 (10°) up to 12,473, mean 234, 384,008 pixels. Light totals unmoved (scene output is not
affected, nor is the site, which draws scene output). The faint field of deep stars loses the blue-grey veil the
second judgment gave it; the bright stars and the Milky Way stay. Pictures in `sh-row/sh109/`:
`14-manual-gc40-summer-tycho.before.png`, `.after.png`, `.diff.png`, `.before-after.png`, and the same for 15.

### sh-070, the colors by spectral type

The tables match no source checked: FitzGerald (1970) as tabulated by STScI differs (A0 -0.01, A8 0.27, F0 0.32
there; -0.02, 0.24, 0.30 here). Recalled, unverified: F0 0.30, F5 0.44, F8 0.52, G0 0.58, K0 0.81, K5 1.15 and the
giants' G5 0.86 to K5 1.50 are Schmidt-Kaler's (1982, Landolt-Börnstein VI/2b). A look in the book or Allen's settles it.

### dk-024

`src/wgsl/bin.comp.wgsl:442` still calls `dkHash(seed)` as described; the rename also needs `dkHashUniform(seed)` at
line 344. Not done.

## Job 2: the row

### quality (todo, propose wip)

No uniform copies (RADV scratch 0 everywhere), the bitmap closed, bind groups kept, the old catalog script out of the
tarball, types and lint clean. Left: some 50 lines over 120 columns in `src` (12 in `stars.ts`, the rest comments in
WGSL) and more in `scripts` (long CLI strings); the old catalogs' loaders behind the internal entry until the site
moves (sh-069); `tests/reference.ts` 725 lines (sh-079).

### sota (wip, unchanged)

Nothing new: the 2025 star paper's architecture; the night sky's floor (dk-062) open.

### correct (wip, note)

sh-108 committed (273a171), the references remade; Q-109 and Q-91 answered. New finding: sh-109, display output
with night vision only. Open: sh-104, sh-070's source.

### compose (check, unchanged; note)

Against `FRAME.md`: R1 true directions in, ENU, lux and cd/m², points in lux (yes). R2 the shared 128-byte camera,
rays by `hzCameraRay` (yes). R3 exposure from the camera only, cutoff, knee and spread from it, the 65504 ceiling in
scene output (yes). R4 alpha 1, background an encode input (yes). R5 dimmed and bent by dunstkreis' air texture,
lines as light in the layer (yes; lines not dimmed, sh-055). R6 no depth input (sh-032, after 1.0). R7 display
output equals helldunkel's display pass within one 8-bit step for every tone curve, now a test. R8, R9, R10 not the
stars'. R11 `update` records nothing and returns false; two encodes before one submit hold (test); the cells rebuilt on
change only. R12 `rgba32float` with `displayEV100`. Left: depth, `shStarsAt` as a binding-free part (M3).

### scale (wip, propose check)

2560x1440, `bench.mjs --quality`, GPU 0 to 12 % busy before, medians of 64 frames, the two rounds:

| level, tiers | 85° GPU | 30° GPU | CPU | memory |
|---|---|---|---|---|
| low, 1 (sparse) | 0.161 ms | 0.186 ms | 0.14 to 0.16 ms | 5.1 MiB |
| medium, 1-2 | 0.445 | 0.384 | 0.25 to 0.29 | 76.1 MiB |
| high, 1-3 | 0.769 | 0.538 | 0.25 to 0.27 | 94.4 MiB |
| ultra, 1-4 (full) | 1.06 | 0.666 | 0.25 to 0.28 | 100.8 MiB |

CPU after the ring comes round: 0.15 ms at medium. The medium-to-low step is the deep sums (12 bytes a pixel, 42 MiB
here) and the spread grid. Left: sh-077 (Q-55).

### tests (wip, propose check)

105 tests, 104 run with the GPU. New: display output against helldunkel's finish, timings, bind groups kept, the
README's exports and its quick start drawn. The 21 references hold (max 1 step, as a repeat). Left: CI runs no GPU
test (sh-093), sh-079's trim.

### sources (wip, keep wip)

Audited: Ballesteros 2012 (EPL 97, 34008), ESA 1997 (SP-1200), Høg et al. 2000 (A&A 355, L27), Hoffleit & Warren
1991, Jensen et al. 2001, Masana et al. 2021 (MNRAS 501, 5443), Moffat 1969 (A&A 3, 455), Kleijn 2023 (checked on the
web: hnsky.org, 2023-04-12, a "Johnson-V (calculated)" column beside BP, as the test uses), Kang et al. 2002
(checked: J. Korean Phys. Soc. 41, 865), Vos 1984 (CIE Journal 3, 39: not confirmed by a generic search, plausible).
Cited in the code, missing from the README, added: Abramowitz & Stegun 7.1.26, Kang et al., pbrt-v4. Left: sh-070.

### docs (wip, propose check)

`tests/readme.spec.ts`: every one of the 75 exports named in the README (47 were not; a grouped list added), the
examples import only exports, the quick start runs on the GPU and draws stars. Left: no API reference; the chapter's
figures (sh-099, the site's).

### license (wip, unchanged)

D6 and D7 (sh-050, sh-051) open: `hipparcos.csv` and `brightstars.csv` in git.

### assets (wip, note)

Ships in npm: `data/constellations.bin` (12,644 B) and `.csv`, `data/yale/catalog.gz` (573,921 B) and `ReadMe`,
`LICENSE.md`, `LICENSE-d3-celestial.txt`, `README.md`; no ESA data. Local files against `assets.json`: all 22 present
match size and SHA-256 (tiers 1 to 4, `stars.json`, `stars-LICENSE.txt`, the 2K, 4K, 8K maps, `milkyway.json`, the cells,
the license, the old Hipparcos and Tycho builds, Yale's two files, NASA's three EXR sources); not on this machine: the
HEASARC Hipparcos and Tycho-2 sources, CDS I/259's supplement and ReadMe. The mirror was not queried; by the tasks it
lacks the tiers, the 2K and 4K maps, the cells and Yale (sh-083, Q-96). Credits and terms per file in `assets.json`
and `data/LICENSE.md`.

### npm (wip, note)

28 files, 743 kB, no ESA data; `scripts/catalog.mjs` and `data catalog` gone; CHANGELOG carries today's changes.
Left: the mirror (sh-083), a pack-and-build CI job (sh-054).

## Proposed cells

| Cell | State | Note |
|---|---|---|
| quality | wip | 2026-12-06: no scratch in any of 21 pipelines, bind groups kept (CPU 0.30 to 0.15 ms a frame), loaders close what they open, the old catalog script out of the tarball; left a reflow of some 50 lines over 120 columns and the old loaders until the site moves. |
| correct | wip | Square centers fixed and references remade (sh-108); found: display output with night vision judges the deep stars twice (sh-109, the owner's look); open sh-104 and sh-070's source. |
| scale | check | Measured 2026-12-06 at 1440p: sparse (low, tier 1) 0.16 to 0.19 ms, 5.1 MiB; full (ultra, tiers 1-4) 0.67 to 1.06 ms, 101 MiB; CPU 0.15 ms once bind groups are kept. The deep stars' cost (sh-077) open. |
| tests | check | 105 tests, 104 on the GPU: the 21 references, the display finish against helldunkel's, timings, the README's quick start; no GPU test in CI (sh-093). |
| sources | wip | Audited 2026-12-06; Kang, pbrt-v4 and Abramowitz & Stegun added; the colors by spectral type still lack a source (sh-070). |
| docs | check | Every export named in the README, checked by a test that also runs the quick start; no API reference. |
| assets | wip | Every local file matches `assets.json`; no ESA data in npm; the mirror's uploads open (sh-083, Q-96). |
| npm | wip | 28 files, 743 kB, no ESA data, CHANGELOG current; the mirror and a pack CI job (sh-054) open. |

## Questions

Caller can decide (recommendation given):
1. Keep the bind group cache: yes, half the CPU per frame, pixels equal.
2. sh-023's container for a 12.6 kB file: no, the loader's consistency was the point.
3. sh-098: leave `outputSize` a number, as the family has it: yes.

Owner only:
4. sh-109: apply the one-line fix (references 14 and 15 darker in the faint field, pictures in `sh-row/sh109/`).
5. sh-056: an option or `prepareLines()` to compile the lines ahead, against sh-035's rule.
6. sh-070: the source of the colors by spectral type (Schmidt-Kaler 1982 as recalled).
