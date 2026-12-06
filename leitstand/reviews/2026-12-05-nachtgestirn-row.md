# nachtgestirn's release row, 2026-12-05

The library's open todos fixed or classed (LIB-FIXES), and the row's cells walked one by one, as the helldunkel and
rundbild rows were. Nothing committed or staged. Scratch work, pictures and benches under the task's scratch folder
`ng-row/` (outside the repo).

## Files changed

| File | Change |
|---|---|
| `src/vec.ts` (new) | `cross`, `dot`, `normalize`, private (ng-017) |
| `src/orientation.ts`, `src/shadows.ts`, `src/surface.ts` | import them; the `cross3`, `dot3`, `normalize3` aliases and two local copies gone |
| `src/wgsl/relief.comp.wgsl` | the three dead strip overrides removed, wrap and span folded in (ng-059) |
| `src/wgsl/surface.wgsl` | `ngSunUncovered`: the share of the limb-darkened Sun's light left, per channel (ng-051) |
| `src/wgsl/moon.comp.wgsl` | `ngEarthShadow` takes it instead of the area share of `ngLens` |
| `src/wgsl/index.ts` | `surface` JSDoc names `ngSunUncovered` |
| `src/moon.ts` | `MoonPass.memoryBytes` (ng-057, API.md E8) |
| `src/maps.ts` | `loadMoonMaps` closes both images whatever fails (`allSettled`), `loadMoonRoughness` in `finally` |
| `src/umbra.ts` | `refractedSunlight`'s JSDoc corrected (the rings end at `topKm`, where the direct term starts) and reflowed |
| `src/wgsl/reflectance.wgsl`, `hapke1963.wgsl` | stale `MoonPassOptions.reflectance` comments |
| `scripts/umbra.mjs`, `scripts/umbra.d.mts` (new) | the table as `umbraTable()`, written only when run; rerun reproduces `src/umbratable.ts` byte for byte |
| `tests/eclipse.spec.ts` (new) | ng-030, the penumbra |
| `tests/lifecycle.spec.ts` (new) | ng-031, ng-032 in part |
| `tests/reference.ts` | `passOf`, `render`/`settled` take a pass, `shimImages`/`decoded` exported |
| `tests/api.d.ts.txt` | `memoryBytes` taken over (`UPDATE_SURFACE=1`) |
| `tests/reference/manifest.json` | `pnpm reference --force`: `eclipse-partial` and `eclipse-total` moved, see ng-051 |
| `README.md` | the penumbra's limb darkening, `memoryBytes`, Hestroffer & Magnan in References |
| `leitstand/tasks/nachtgestirn.md` | ng-017, -028, -030, -031, -059, -060 ticked; -032, -051, -053, -057 reworded |

Public surface: `MoonPass.memoryBytes` (new, read-only), `ngSunUncovered` in the `surface` snippet (new). Nothing
removed from `.` or `./wgsl`.

## Verification

- `pnpm --filter @himmelszelt/nachtgestirn test`: 38 passed, 44 skipped (GPU). `test:gpu` under the lock: 81 passed,
  1 skipped (72 before).
- `pnpm reference --force`: 13 of 15 pictures bit-identical to the backup taken before; `eclipse-partial` 11,991 of
  65,536 pixels, up to 54 steps, mean 6.4 (the limb darkening); `eclipse-total` 1,970 pixels by exactly 1 step (inside
  the umbra the old area share left float residue of the Sun, the new function returns 0). Before and after pictures:
  `ng-row/ng051/eclipse-partial-before.png`, `-after.png`, `-before-after.png`; old references in `ng-row/reference-before/`.
- ng-059: every reference with maps bit-identical before the limb darkening went in.
- `pnpm typecheck`: 0 errors. `pnpm lint`: 23 warnings, all in `site/**/*.css` (not mine). `npx biome check` on the
  package: clean.

## Job 1: the open todos

| Task | Class | What |
|---|---|---|
| ng-017 | a, done | see Files |
| ng-059 | a, done | see Files |
| ng-030 | a, done | `refractedSunlight` against a brute force ring-by-azimuth sum within 3 % at five depths; dark air adds nothing; unbent rays never reach the axis; defaults equal explicit `topKm`/`cloudsKm`; `DEFAULT_UMBRA` equals `umbraTable()` to 6 digits. `typicalUmbra` no longer exists (one default since the freeze) |
| ng-031 | a, done | fixed pipelines vs the first frames' generic one at four views (full, terminator, eclipse-partial, horizon): within 8 steps, under 1 % of values; `memoryBytes` fresh 160 KiB, with the shadow map, 0 after `destroy`, `encode` throws after |
| ng-032 | a, part | map loading (progress monotone to the total, both images closed, a 404 names the file and closes the other image), mips (black and white columns average to sRGB 188, not 128; a 2 km peak stays 2 km to the last level), the penumbra on the GPU. Left: BC1 (the test device asks no BC feature), refraction squeeze, shimmer, roughness drawn |
| ng-051 | a, part | limb darkening done (below); the level is Q-99 (owner) |
| ng-028 / ng-053 | explained; any cost cut is b | below |
| ng-060 | explained, no fault | below |
| ng-057 | a part, b rest | `memoryBytes` done; `report()` (fam-018 not approved), `timestampWrites` in `update`, a dials object, the shadow map's tolerances as options, `CHANGELOG.md`: owner |
| ng-024 | d | depth or mask input, after 1.0 |
| ng-041 | e | CI's |
| ng-042, ng-056 | c / e | uploads to the mirror, the owner's: the whole maps to 4K and the roughness maps. Note: the local seen 2K/4K/8K heights and 2K/4K roughness do not match `assets.json`'s SHA-256 (color does); the upload should carry the files the manifest names, or the manifest be remade from what is uploaded |
| ng-058 | c / e | the site's, waits on hd-041 |

### ng-051, the Sun's limb in the penumbra

`ngSunUncovered` sums the Sun's disc in 32 rings of equal area, each weighted by Hestroffer & Magnan's (1998) power law
mu^alpha, alpha = -0.023 + 0.292/lambda(µm): 0.4557, 0.5079, 0.6050 at 610, 550, 465 nm, the same constants as
dunstkreis' `dkSunLimbDarkening`; each ring's uncovered share is its arc outside Earth's disc. Against a CPU sum of
4,000 rings it is within 2e-3. The penumbra at the 4,600/8,200 km radii, against an even Sun (stops, red over green):
4,650 km -1.15, 1.09; 4,800 -0.66, 1.05; 5,000 -0.42, 1.03; 5,400 -0.20; 6,000 -0.06; 6,400 -0.01; 7,000 to 8,000
+0.01 to +0.03. The penumbra's inner edge is darker and redder, its outer rim a trace brighter; whole penumbral
eclipses barely change. Which pictures move: the reference `eclipse-partial` (near the umbra's edge), `eclipse-total`
by 1 step; on the site every figure with a penumbra (the eclipse row, the photo eclipse, the configurator's eclipse).
Not changed: `refractedSunlight` still takes the Sun as evenly bright (changing it moves `eclipse-total` and the
umbra's level, which is Q-99's).

### ng-028 / ng-053, the 1,303 px disc

1080p, phase 90, box-only scene output, medians (ms):

| Disc px | medium | one ray | no displacement | neither |
|---|---|---|---|---|
| 1,000 | 0.234 | 0.083 | 0.233 | 0.083 |
| 1,150 | 0.671 | 0.256 | 0.266 | 0.099 |
| 1,303 | 0.645 | 0.260 | 0.285 | 0.111 |
| 1,450 | 0.642 | 0.336 | 0.270 | 0.169 |
| 1,700 | 0.744 | 0.438 | 0.225 | 0.190 |
| 2,000 | 0.644 | 0.423 | 0.206 | 0.191 |
| 2,600 | 0.286 | 0.276 | 0.207 | 0.195 |

The step at 1,024 px is `displacementFrom`: the displaced limb is marched with up to four rays, since the terminator
band test (|cos| < 0.35) catches the whole limb and its rays are not "alike". 2,600 px looks cheap only because a
centered disc that big has its limb outside a 1080p view (with the limb in view 0.500). Every saving (one ray at the
limb, displacement from a larger disc) changes pixels, so it is the owner's. The whole-target dispatch is the display
output's, which must write every pixel; the scene output already dispatches the box. RADV: no scratch in any pipeline
(no uniform copies); the generic Moon pipeline 96 VGPRs, 16 waves; fixed ones 60 to 84 VGPRs, 18 to 24 waves.

### ng-060

Under Dawn, an Orientale-like view (4K maps, displacement 0, soft shadows): generic and fixed pipelines bit-identical,
repeated draws identical with and without dither. On the dev server, two fresh loads: Orientale 0 of 736x553 pixels
differ; the eclipse row 1.5 % by 1 step (the dither's frame). One ulp in one camera matrix entry moves 3.5 % of a
textured view by up to 12 steps, so the freeze's switch to hz' `cameraData`/`cameraRay` covers 4 steps in under 0.2 %.
The pre-freeze code no longer builds against today's dunstkreis and helldunkel, so this is the likely cause, not proved.

## Job 2: the row

### quality (todo, propose wip)

Dead code: the strip overrides and the vector aliases gone. Uniform copies: none (RADV scratch
0 in every pipeline). Leaks: both loaders close their images on every path; `destroy` frees ring, placeholders,
shadow map and noise (`memoryBytes` 0 after). Types and lint clean. Left: about 40 lines over 120 columns in `src`, mostly
comments (10 in `moon.ts`, 9 in `moon.comp.wgsl`, the rest one to four per file), a pass of reflowing; the generic pipeline's 96
VGPRs.

### sota and correct (wip, propose check for sota, wip for correct)

The 2026-11-29 sota findings: 1 to 4 done (hardening), 5 the umbra's level (Q-99, owner), 6 the penumbra's limb
darkening done today and the ring counted twice resolved by `topKm`, 7 references done (CI runs no GPU test, ng-041),
8 to 10 done in the freeze, 11 the color map's contrast after 1.0, 12, 13 and 16 done, 14 and 15 text (site).
Correct: the law's constants, color, orientation and air held at the freeze; earthshine 0.242 (ng-049) and the meter
on the disc's law (ng-048) done; open only the umbra's level (Q-99) and the umbra table's even Sun.

### scale (wip, propose check)

2560x1440, box, phase 60, maps by `moonMapsFor`, medians of 31 (GPU 9 % busy before), ms for low/medium/high/ultra:
8 px 0.009/0.015/0.023/0.057; 20 px 0.009/0.019/0.030/0.119; 162 px 0.010/0.030/0.058/0.473; 651 px (2K maps)
0.034/0.108/0.739/1.617; 2,607 px (4K) 0.149/0.491/1.270/3.881. Memory the pass owns: 0.16 MiB small, 1.66 MiB at
651 px high, 6.16 to 24.16 MiB at 2,607 px (the shadow map). Display output, 20 px, whole target low/high: 1080p
0.043/0.052, 1440p 0.073/0.075, 2160p 0.159/0.162. Sparse tier: a few-pixel Moon costs 0.01 ms; full tier: a 4K disc
on ultra 3.9 ms. Left: the 1,024 px step (ng-028, owner).

### tests (wip, propose check)

82 tests, 81 run with the GPU. New: the umbra's values (ng-030), the penumbra on the GPU, pipelines alike (ng-031),
`memoryBytes`, mips, map loading. Each would catch a real regression: a wrong table, an even Sun again, a fixed
pipeline that draws differently, a leaked image, codes averaged instead of light. Left (ng-032): BC1, refraction
squeeze, shimmer, roughness drawn; CI runs no GPU test.

### sources (wip, propose check)

Audited file by file; each checked on the web with generic queries: Hapke 2012 (book), Hapke 2002 (Icarus 157, 523),
Hapke 1984, Sato et al. 2014 (JGR Planets 119, 1775), Kieffer & Stone 2005 (AJ 129, 2887), Cox 2000 (Allen's),
Thejll et al. 2014 (A&A 563, A38; 0.150 mag bluer in B-V), Robinson 2026 (PSJ 7, 12; 0.242 +0.005 -0.004), Mallama,
Krobusek & Pavlov 2017 (Icarus 282, 19), Rosenburg et al. 2011 (JGR 116, E02001), Jensen et al. 2001 (SIGGRAPH),
van Waveren 2006 (id Software), Danjon 1951 (L'Astronomie 65, 51), Hestroffer & Magnan 1998 (A&A 333, 338), NASA SVS
4720. All as cited. Hestroffer & Magnan added to the README today.

### docs (wip, propose check)

Every name exported from `.` and `./wgsl` (from `dist/*.d.ts`) appears in the README; the seven code blocks import only
names that exist. README now names `memoryBytes` and the penumbra's limb darkening. Left: no compile test of the
README's examples (helldunkel has `readme.spec.ts`); three README lines over 120 (URLs and a table).

### assets (todo, propose wip)

Shipped in npm (`files`): `maps/moon-color-seen-512.webp` 14,230 B (sha256 0aac8b8a280eb8a4...), `-seen-1k` 52,592 B
(0c0f12d92935ac26...), `moon-height-seen-512` 131,896 B (c89b767a42ce59ee...), `-seen-1k` 497,478 B
(bf11a469032f0763...), plus `maps/README.md` and `LICENSE.md`; the tarball 20 files, 1.0 MB unpacked. In git, not in
npm: the whole 512 to 4K color and heights (21.9 kB to 10.2 MB) and the roughness maps, seen 512/1K and whole 512 to
4K, for the site. Sources: CGI Moon Kit (SVS 4720, December 2025, LROC WAC Hapke-normalized mosaic; LOLA 64 ppd),
Rosenburg et al. 2011 via NASA PDS; all public domain, credits as `maps/LICENSE.md` gives them ("NASA's Scientific
Visualization Studio", "NASA/GSFC/Arizona State University", "NASA/GSFC/LOLA"). Left: the mirror (ng-042, ng-056, the
owner's), and the hash mismatch above. `maps/LICENSE.md` says the roughness maps are "made on request, not shipped",
true for npm, but six of them are in git.

### npm (wip, unchanged)

Release track. No `CHANGELOG.md` (ng-057, owner); sternenheer has a hand-written one.

## Proposed cells

| Cell | State | Note |
|---|---|---|
| quality | wip | 2026-12-05: dead overrides and aliases gone, no uniform copies (RADV scratch 0), loaders close images on every path, `memoryBytes`; left a reflow of some 40 lines over 120 columns. |
| sota | check | 2026-12-05: the 2026-11-29 findings walked, the penumbra's limb darkening built; left the umbra's level (Q-99) and the color map's contrast after 1.0. |
| correct | wip | Earthshine and the meter settled; the penumbra limb-darkened (Hestroffer & Magnan); open the umbra's level (Q-99) and its table's even Sun. |
| scale | check | Measured 2026-12-05 at 1440p, 8 px to 2,607 px, four levels: 0.009 to 3.9 ms, 0.16 to 24 MiB; the 1,024 px step is displacement's limb march (ng-028, owner). |
| tests | check | 82 tests, 81 on the GPU: umbra values, penumbra, fixed against generic pipelines, `memoryBytes`, mips, map loading; left BC1, squeeze, shimmer, roughness (ng-032); no GPU test in CI. |
| sources | check | Audited 2026-12-05, every citation checked on the web; Hestroffer & Magnan added. |
| docs | check | Every export named in the README, its examples import what exists; no compile test of them. |
| assets | wip | Four maps ship (696 kB), sources, terms and credits in `maps/LICENSE.md`; the mirror's uploads open (ng-042, ng-056), local heights and roughness do not match `assets.json`'s hashes. |

## Questions

Caller can decide (recommendation given):
1. Keep the limb darkening in the tree: yes; the move in `eclipse-partial` is the effect asked for, the `eclipse-total`
   step is rounding.
2. Add a `readme.spec.ts` compiling the README's examples, as helldunkel: yes, next.
3. hd-047: take helldunkel's EV100 floor (2^-32) over nachtgestirn's 1e-6 in `ev100FromLuminance`: yes, but it may move
   exposures where transmittance is 0, so with pictures.

Owner only:
4. Q-99, the umbra's level; with it whether the umbra table takes the limb-darkened Sun too.
5. ng-028: cut the displaced limb's cost (one ray at the limb, or displacement from a larger disc); moves pixels.
6. ng-057: `report()`, `timestampWrites` in `update`, a dials object, tolerances as options, a `CHANGELOG.md`.
7. Mirror: upload which files, and remake `assets.json` from them (hash mismatch for heights and roughness).
