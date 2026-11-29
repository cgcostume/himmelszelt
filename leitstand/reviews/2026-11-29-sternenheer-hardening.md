# Hardening: @himmelszelt/sternenheer, 2026-11-29

The first hardening pass after the freeze (`reviews/2026-11-29-sternenheer-freeze.md`), over what the check against the
state of the art (`reviews/2026-11-29-sternenheer-sota.md`, 20 ranked findings) left that needs no decision by Daniel:
sh-087 to sh-090 and sh-092. Done in the work tree `.claude/worktrees/sh-harden` on `work/sh-harden`, six commits,
nothing pushed. S below is the session's scratchpad, `/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad`.

**The surface.** No export added, removed or renamed (`tests/surface.ts` untouched). The declarations' snapshot took one
line: `readonly memoryBytes: number` on `StarsPass`, API.md E8, which sh-092 asked for.

**Verification.** sternenheer with the GPU, under the lock: 89 passed, 5 skipped (84 and 4 at the freeze: four tests
new, one skipped on purpose, below); without it, as CI runs it, 39 passed, 55 skipped. The 21 references held at every
step: their light within 1e-9, the 18 display pictures by `DISPLAY_MOVED` as the freeze left them. `pnpm typecheck` clean,
`pnpm lint` the site's 23 known CSS warnings, `pnpm build` clean. `/sternenheer/` and `/moep` on this tree's dev server
(port 4334), headless Chromium with WebGPU on the GPU, loaded and scrolled through: no console error.

**Commits.**

1. `8514c27` Yale's large-amplitude variables at their usual brightness (sh-087).
2. `6e774b8` Credits for NASA's map and the lines; the Yale catalog shipped as Q-11 decided (sh-088).
3. `cdb5dfe` The numbers of the air on today's default air (sh-089).
4. `ad9337f` The check's small findings: the scripts' zero point, the deep sums' limit, two pins from outside (sh-090).
5. `985a145` `memoryBytes`, the CHANGELOG, the chapter's prose on the tiers (sh-092).
6. `3b703c6` The chapter: Tycho-2's completeness as counted, osgHimmel's catalog named.
7. This report, the tasks and `status.json`.

## 1. sh-087: the Yale catalog's variable stars

**The check said** (finding 5): "Yale's catalog draws T Coronae Borealis at V 2.0, as bright as the star beside it: a
nova's maximum. Mira at 3.04 and χ Cygni at 4.23 are maxima too."

**Re-verified, and the check was short.** Every one of Yale's 9,096 records matched to the brightest tier star within
1.5 arcminutes (S/sh-harden/`var.mjs`): 24 are more than a magnitude brighter in Yale than in the tiers, 23 of them
Mira-type variables (spectral types ending in "e", GCVS names), plus HR 8166, a double that Hipparcos splits. By HD
number against Hipparcos itself (HEASARC's table, cached): 26 stars that Hipparcos finds periodic with a range over a
magnitude (5th to 95th percentile of Hp) and that Yale lists over half a magnitude brighter, and T CrB. W Cet, absent
from Hipparcos, makes 27 (S/sh-harden/`variables.txt`).

**The convention, from the catalog itself.** The Bright Star Catalogue tabulates one measured V per star, for a variable
at the epoch of that measurement, and for these often near a maximum. Its notes file (CDS V/50 `notes`, read): HR 681,
Mira, "The tabulated magnitude and colors refer to a time near maximum"; HR 5958, T CrB, "Outbursts 1866 and 1946. V
and B-V for 1946 maximum. Near maximum 9.88V"; HR 7564, χ Cyg, "M 3.3 - 14.2v". A planetarium or a sky renderer wants a
star's usual light instead; the tiers already take Hipparcos' V (field H5) for every star whose Hipparcos number is its
own (Q-36).

**Chosen:** Hipparcos' V for the 27 (Tycho-2's, by the tiers, for W Cet), set by `starsFromYale` as it reads the
unaltered file: a table `YALE_VARIABLES` in `src/yale.ts`, applied by `atUsualBrightness`, both internal. 13 stars get a
new magnitude (Mira 3.04 to 6.47, χ Cyg 4.23 to 7.91, R Hya 4.97 to 6.4, R Hor 4.0 to 7.22 and nine more). 14 whose
usual V lies past 7.96, the faintest of the catalog's other stars, are left out (T CrB 10.08, R Leo 10.35, R Cas 9.97,
U Ori 10.62 and ten more): kept, they would push the catalog's depth from 8.46 to 11.2 and past the compact layout's
8.23. The catalog read whole is now 9,082 stars, its depth unchanged. Colors stay Yale's: the change of B-V is small
next to Hipparcos' placeholder 1.5 for many of these. Tests: the table on hand-made records (no file needed), and Mira,
χ Cyg and T CrB through `loadStars({ catalog: "yale" })` on the file.

**The old catalogs and the references: stopped there, as the brief asked.** `brightstars.csv` and its `.bin.gz`, which
the published site and the 21 references draw, hold the same maxima. Changing them would move 13 references: Mira (V
3.04, light 3.5e-2 to 7.4e-2 in the aperture) in 01, 08, 09 and 16; R Cas, R Leo, U Ori, T UMa and four more in 02, 03,
06, 07, 11, 17 to 21 (S/sh-harden/`refhit.mjs`). It would also change the cells' calibration input (R And at 7.39 lies
in the band), which Q-85 holds. Not done. Crops of what would change, the star in a red circle, at 3 times:
S/sh-harden/`sh087-01-figure-default120-Mira.png`, `sh087-02-figure-zenith100-R-Cas.png`,
`sh087-06-figure-pole40-T-UMa.png`, `sh087-11-manual-gc100-summer-R-Ser.png`. Filed as sh-094; the old files go with
sh-086 anyway.

## 2. sh-088: credits and what ships

**NASA's credit**, read at svs.gsfc.nasa.gov/4851 today: "Please give credit for this item to: NASA/Goddard Space Flight
Center Scientific Visualization Studio. Gaia DR2: ESA/Gaia/DPAC. Constellation figures based on those developed for
the IAU by Alan MacRobert of Sky and Telescope magazine (Roger Sinnott and Rick Fienberg)." No license on the page,
which links NASA's reproduction guidelines. The README had the Gaia line since the freeze; `data/LICENSE.md`,
`data/README.md`, the script's notice (`common.mjs`), `site/LICENSE.md` (four rows) and the chapter's reference
`svs4851` had NASA alone. Now all carry the line as asked.

**The lines' source**, read in d3-celestial's readme: "[3] IAU Constellation page, name positions and some line
modifications by me", and "Released under BSD License" (the shipped `LICENSE-d3-celestial.txt` is BSD 3-Clause, ©
2015 Olaf Frohn). The IAU's charts were made with Sky & Telescope (Roger Sinnott, Rick Fienberg; figures by Alan
MacRobert); that the IAU releases them under CC BY 4.0 is a search result, its pages did not load (404, 502). Named in
the same five places, and a reference `d3celestial` in the chapter, cited where the lines are introduced.

**What ships**, `npm pack --dry-run` after this pass: 33 files, 5.51 MB packed, 5.83 MB unpacked. `CHANGELOG.md`
2.8 KB, `LICENSE` 1.1 KB, `README.md` 16.3 KB, `assets.json` 12.3 KB, `data/constellations.bin` 12.6 KB,
`data/constellations.csv` 28.4 KB, `data/LICENSE-d3-celestial.txt` 1.5 KB, `data/LICENSE.md` 4.3 KB,
`data/milkyway-2k.webp` 812.7 KB, `data/milkyway-4k.webp` 3.96 MB, `data/milkyway-cells.bin` 8.2 KB,
`data/milkyway.json` 0.2 KB, `data/README.md` 9.4 KB, `data/yale/catalog.gz` 573.9 KB, `data/yale/ReadMe` 11.6 KB,
`dist/index.d.ts` 43.9 KB, `dist/index.js` 227.6 KB, `dist/shaders-*.js` 6.2 KB, `dist/wgsl.d.ts` 0.1 KB,
`dist/wgsl.js` 0.0 KB, `package.json` 3.4 KB, and the eleven scripts, 98.7 KB together.

**A defect found:** before this pass the pack held 30 files and no `data/yale/`: `package.json`'s `files` lists
`data/yale/catalog.gz` and `ReadMe` as Q-11 decided ("the original file and its ReadMe ship"), but `data/.gitignore`
ignores `yale/`, and npm honors a nested `.gitignore` over `files`. A `data/.npmignore` of one comment line now stands in
for it; the docs that said "fetched by `data yale`" say shipped. The CHANGELOG was not in the tarball either (npm no
longer adds it by itself): added to `files`. **Left:** `pnpm assets` does not fetch Yale's files ("once the mirror holds
it", `data.mjs`), so a publish from a fresh checkout would pack none, silently (sh-097).

## 3. sh-089: the numbers of the air

Recomputed from dunstkreis' `dist` of this tree, whose default air has an aerosol optical depth of 0.05 at 550 nm
(`model.ts:118`), S/sh-harden/`air.mjs`; from 0 m and 1 m alike:

| | red | green | blue |
|---|---|---|---|
| `airTransmittance` at 90° | 0.8724 | 0.8290 | 0.7231 |
| at 5° | 0.2605 | 0.1413 | 0.0293 |
| at 0° | 0.0007 | 0.0000 | 0.0000 |

`refractionAngle` at an apparent 0°: 37.35 arcminutes; `liftedDirection` lifts a star truly on the horizon 30.19.
The chapter now says 83% and 72% at the zenith, a seventh of the green and 3% of the blue at 5°, under a thousandth
of the red on the horizon, 37 arcminutes; the README 37 for 34. The refraction did not change with the air: FACTS had
0.623° (37.4′) since 2026-11-04 while the text said 35. One caption followed: Canopus at 7° over Cairo loses three
quarters of its light (`airAt`: 0.381, 0.249, 0.088, dilution 0.986; luminance kept 0.256), not two thirds. Three FACTS
rows redated.

## 4. sh-090: the twenty findings

| # | Finding (short) | Done here, filed, or waiting |
|---|---|---|
| 1 | The Milky Way's ledger | waits: sh-086, Q-85 |
| 2 | Masana's 75 nW read as above the air | waits: sh-086, Q-85 |
| 3 | No sky floor | dunstkreis' dk-062; recommended P1 there, not touched |
| 4 | `limitingMagnitude` a cut-off, not a camera's limit | done by the freeze: `cutoffMagnitude`, its doc says so |
| 5 | Yale's variables at maximum | done, section 1; the old catalogs filed (sh-094) |
| 6 | Credits | done, section 2 |
| 7 | The map is Gaia DR2 under ESA's new terms | waits: Q-86 |
| 8 | Stale air numbers | done, section 3 |
| 9 | The peak pixel swings 1.0 to 0.6 with `psfPixels` 0.7 | waits: Q-84 and Q-91 |
| 10 | `dither` off with 8-bit targets | done by the freeze: on by default for an 8-bit target |
| 11 | One zero point | scripts done (below); the shaders' literal waits for sh-091 |
| 12 | CI runs no GPU test | measured (below), filed as sh-093, M |
| 13 | No pin from outside the package | done: one live, one prepared and skipped (below) |
| 14 | Ballesteros' range overstated | done: `color.ts` names 3,500 to 10,000 K and Spica's 14,400 K |
| 15 | The map blended in logarithms between texels | filed as sh-095, S |
| 16 | Unstated limits | done: `encode` throws past the binding, README names it and the dispatch limit; requirements' 16:9 assumption filed as sh-098, S |
| 17 | CPU per frame as long as the GPU's floor | sh-038 stands (bind groups per frame); a line added there |
| 18 | Small slips | done: 0.85 µcd/m² for `S10_LUMINANCE`, 2.58 µlx in `light.ts`; "every star the naked eye can see" is no longer in the text |
| 19 | Citations | Moffat done by the freeze; Tycho-2's completeness worded as counted (within a few percent of Gaia's to 11.5); the B-V of a spectral type stays sh-070 |
| 20 | Fine | nothing to do |

**The zero point (11).** `MAGNITUDE_ZERO_LUX` was typed out in four scripts, not three: `milkyway.mjs`, `cells.mjs`,
`stars.mjs`, `tycho.mjs`. Now one constant in `common.mjs`, which a test holds to `MAGNITUDE_ZERO_ILLUMINANCE` to the
last bit (`light.spec.ts`), with the shaders' `SH_MAGNITUDE_ZERO_LUX` checked to lie within 3e-5 of it until sh-091.
Not an import of `dist`: CI runs `pnpm assets` before `pnpm build`, and the scripts run from npm without `src`. The
value is the same double, so no output moves; the scripts' changed dates will make `pnpm data:stars` and the others
rebuild once, to the same bytes.

**The deep sums' binding (16).** `encode` now throws before recording anything where tier 2 or deeper is held and
width × height × 12 passes the device's `maxStorageBufferBindingSize`, naming both numbers and `sternenheerRequirements`.
Tested on the tests' device, which has WebGPU's defaults: 5120 by 2880 throws ("176947200"), 3840 by 2160 does not. A
fallback (sums in two bindings) was not built: the requirements function already names the limit to ask for.

**Two pins (13).** In `tiers.spec.ts`, both skip without the tier files:

- Live: the tiers' cumulative counts against Gaia EDR3 with Tycho-2 in Johnson V, read at hnsky.org/star_count.htm
  today. 7: 15,611 / 16,064 = 0.972; 8: 0.970; 9: 0.964; 10: 0.958; 11: 0.972; 12: 0.859. Pinned within 0.035 of 0.985
  to 11, and under 0.9 at 12. Holds before and after the ledger's fix. Correction to the check: its "within 2.3 %"
  came from the 1/16 magnitude codes, which count stars up to 8.03 as brighter than 8; by the manifest's exact
  magnitudes the tiers are 3 to 4 % short, a few hundredths of a magnitude between the two V scales.
- Prepared, skipped: the sky's whole starlight, tiers 1 to 3 drawn and the Milky Way per cell as the pass' cell factors
  swap it (`max(0, map + counted - drawn past 6.5)`), against Gaia's 105 S10 within a tenth. Today 77.1 S10 (the check:
  75.3, with the last half magnitude faded). Run against the check's second cells file (S/sh-sota/`cells-tycho.bin`,
  the ledger's fix) it passes. Skip reason: "77 S10 until the Milky Way's calibration counts Tycho-2's stars to 11.5
  (sh-086, Q-85)". Unskip it with sh-086.

**GPU tests in CI (12).** CI (`ci.yml`) runs `pnpm test`, so `STERNENHEER_GPU` is unset and no GPU test runs; neither
do the tier tests, whose files `pnpm assets` builds but the cache step does not keep. Tried here: the whole GPU suite on
Mesa's llvmpipe (`VK_ICD_FILENAMES=.../lvp_icd.x86_64.json`, adapter "llvmpipe: Mesa 26.2.6"), which `ubuntu-latest` gets
from `mesa-vulkan-drivers`: 67 passed, 22 failed, in 1 minute 35 against 41 seconds on the RX 7900 XT. The 21 references
fail by float differences (light moved 1.1e-4 against a tolerance of 1e-9), and one exact zero in the swap rule's test
reads 6.8e-7. What it would take: an apt line and `STERNENHEER_GPU=1` in a job, the references left out (or kept to
their own machine, sh-079), that one assertion given a tolerance. Size M with the tier files in CI's cache.

## 5. sh-092: what the freeze left

**`memoryBytes`.** A getter on the pass: the sizes of every buffer and texture it holds now, from one list
(`owned()`) that `destroy` frees too, so the two cannot drift; 0 once destroyed. Not counted: the timestamp query set
under the internal `debug`, the caller's stars, maps, air table and target, and helldunkel's blue noise, a cache per
device. Tested against every allocation through a counting proxy of the device, at two target sizes with the spread
light, and 0 after `destroy`. Measured at 2560 by 1440, EV100 -6.5, 60°: tier 1 30.3 MiB at "medium", 40.9 at "high";
tiers 1 to 2 75.9 and 86.5; 1 to 3 83.7 and 94.2. The check measured 40.9, 86.5 and 94.0 at "high" by its own sum.

**The CHANGELOG.** `packages/sternenheer/CHANGELOG.md`, by hand (no changesets in the repository yet, rel-022):
the freeze's breaking changes, what was added and removed, and this pass' fixes, under "Unreleased". In the tarball.

**The raster bench** (`site/scripts/bench-raster.mjs`, Dawn, 2560x1440, 3 rounds, 143 cases, GPU 6 % busy before;
S/sh-harden/`bench-raster.txt`; not `--write`n). The stars stage against `scripts/raster/bench.json` of 2026-11-29
01:14, before the freeze, over its 58 rows with stars: median 1.135 times, 1.05 to 1.21. The site's settings: hero
night 0.116 to 0.133 ms, wide night 0.137 to 0.153, dome night 0.123 to 0.133. Under the 15 % that counts, but all one
way; the freeze's own A/B in one process found the GPU equal to the percent. Filed as sh-096 for an interleaved A/B.

**The hero bench** (`site/scripts/bench-hero.mjs --only night,sparse` against this tree's server, Chromium 153, 3
rounds of 120 frames, GPU 0 to 3 % busy before; S/sh-harden/`bench-hero.txt`; not `--write`n), against
`src/components/hero/bench.json` of 2026-11-28: the stars stage night 0.482 to 0.476 ms, sparse 0.522 to 0.577. Its
compose pass grew, 0.252 to 0.356 and 0.287 to 0.455 ms, with the stage equal: work moved between the star passes, not
explained here (sh-096). Frames are not comparable: the clouds and the sky changed since.

**The chapter's prose.** Rewritten where the tiers, the swap and the freeze made it false, in the chapter's voice: the
opening (Tycho-2 in tiers, the eye's nine thousand in the first), "Nine thousand stars" (the tiers' counts, light and
packing, `starTierFor` and `with`, the Yale catalog as the shipped alternative with its variables), "The sky turning"
(every star held), the loupe (no `readStars`), "The eye at night" (in display output each star judged by its own lux
over an arcminute; the figure's frame still judged per pixel by the Moon pass), "A frame, pass by pass" (the figure
uses the internals; the pass tells `report()` and `memoryBytes`), the cost section's `loadDeepStars`, `drawMilkyWay`
for `milkyWayCompensation`, the Photos figure's button, the lines (by place, 13 KB), the people (the IAU's charts, Gaia),
and "The data and its scripts" (the tiers' script, Yale shipped unaltered, the lines' file, `pnpm assets`, the
commands, `starsFromList`). FACTS: eight rows rewritten to the new text and checked against the library, one dropped
with its paragraph (the old layouts).

**Left untouched, for the ledger's fix (sh-086):** the three paragraphs on the calibration in "The Milky Way": "A picture
needs a unit..." (the catalog a third of Masana's light, the Hipparcos stars a quarter), "Deeper catalogs break that
bargain..." (nineteen twentieths, the map black, Yale alone), and the planned figure "Where the starlight comes from"
(the catalog's nine thousand and the Hipparcos stars as bars); also `pnpm data:milkyway`'s paragraph ("adds up the two
catalogs along the calibration's band"). **Left for the figures' rework onto the tiers** (sh-099): the Sizes table and
its paragraph, the colors' bars caption, and "What it costs" with its figure, which still measure the old catalogs, so
their text stays true to what they show.

**Not done from sh-092:** quality "low" without the split of tiles and sums. It stays open.

## 6. The aborted requests

Two requests for `hipparcos-compact.bin.gz` and `tycho-compact.bin.gz` show as `net::ERR_ABORTED` in a headless run of
`/sternenheer/`, here as on main. They are `stargroups.ts`' presence check, `fetch(url, { method: "HEAD" })`, for the
figures that still offer the old catalogs. Vite's dev server answers a `.gz` with `Content-Encoding: gzip`, and
Chromium reports a HEAD response with a content encoding as aborted while the page's `fetch` resolves `ok`, status 200
(probed, S/sh-harden/`head.mjs`): the buttons are enabled as they should be. Not a defect. The published site serves
the files without a content encoding.

## 7. Found on the way, filed

- sh-093 [P1] GPU tests in CI on llvmpipe (section 4).
- sh-094 [P2] The old catalogs still draw Yale's variables at maximum (section 1).
- sh-095 [P2] The map blended between texels in logarithms (finding 15).
- sh-096 [P2] The stars stage 13 % slower in the raster bench, the hero's compose pass 0.1 to 0.17 ms longer: an A/B.
- sh-097 [P1] Yale's files ship only where `data/yale/` exists when packing; `pnpm assets` does not fetch them.
- sh-098 [P2] `sternenheerRequirements` sizes the deep sums for a 16:9 target; a square or tall one needs more.
- sh-099 [P2] The Sizes table, the colors' bars and the costs figure on the tiers, and their text.
- Under sh-086: `scripts/catalog.mjs` ships and `npx @himmelszelt/sternenheer data catalog` is offered, but
  `brightstars.csv` does not ship, so it fails from npm; it goes with the old scripts.

## 8. Questions

For the caller, by recommendation:

1. sh-094: leave the old catalogs' maxima until sh-086 deletes them (recommended), or fix them now and move 13
   references, which Q-84's remake (sh-091) could absorb.
2. dk-062, the night sky's floor, from P2 to P1 in dunstkreis (the check's recommendation, seconded).
3. sh-093, the llvmpipe job: worth its 1.5 minutes per push, the references excluded. Recommended.

For Daniel: none new. Q-84, Q-85, Q-86 and Q-91 stand as they were; nothing here moved a picture.
