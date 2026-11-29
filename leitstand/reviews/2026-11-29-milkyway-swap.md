# The Milky Way under the tiers: the swap rule built

sh-080, Q-51 ("swap", Daniel, 2026-11-29). Branch `work/sh-milkyway`. Every number carries its origin: **M** measured
here, **C** counted from the files, **D** derived. Temporary files are in
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/sh-milkyway/` (S below).

## 0. Short answer

- Built: per direction the map's light plus the light the calibration's stars held there minus the light of the stars
  drawn there, never below black, applied to the map as a factor per cell, read filtered. No path keeps the one factor.
- The prototype's 19 % was a bug, not physics: it read NASA's map half a turn off in right ascension (section 3).
  Correctly aligned, the calibration band keeps its total to 1.4 % with all three tiers drawn to 11.5, and exactly
  (to 0.2 %) at every limit up to V 11.
- Cells: 32 by 32 on pbrt's octahedral equal-area square, 1,024 cells of 40 square degrees, chosen by pictures (section 2).
  Shipped beside the map: `milkyway-cells.bin`, 8,208 bytes. The drawn stars' table is built at load: 168 KB.
- Pictures for the owner: `site/public/leitstand/Q-51/built-*.png` in the main tree, three panels: the reference, the
  package before this change, the build.

## 1. The rule as built

For a cell c and the frame's limit m (the camera's, held to `completeTo` and `magnitudeLimit`, as the stars use it):

```
factor(c, m) = max(0, 1 + (R(c) - D(c, m)) / M(c))
```

with M the map's mean luminance in the cell, R the light of the shipped catalog's and the Hipparcos stars fainter than
V 6.5 there (the stars the calibration counted, `brightstars.csv` and `hipparcos.csv`), D the light of the stars the
pass holds fainter than 6.5, each faded by the same smoothstep over the last half magnitude the stars use. The map's
texel is multiplied by the factor, so map plus stars in the cell stay M + R while the factor is above 0, and the map's
own structure within the cell (lanes, clouds) stays the map's. The factor texture is (32 + 2)² rgba16float with a
border copied across the square's folds (pbrt's WrapEqualAreaSquare), so compose reads it with one filtered sample and
no edge shows at any field of view.

Why 6.5 as the floor: two catalogs list a few bright stars differently (T CrB at 2.0 in Yale, near 10 in Tycho-2; Mira
3.0 against 6.5; places at 2030 against 2000 near a cell edge). With every magnitude in, those differences lit or
darkened single cells: the bright end's difference R − D over M reached 65 in one cell and passed ±0.5 in 1 % of
cells at 2.5 deg² (C, `bright.mjs`). From 6.5 on the catalogs agree (to 0.5 % of the light, design review 1.6). The
cost: the light of stars brighter than 6.5 that the exposure leaves out is not handed to the map. It would show nowhere:
spread over a cell it is far below the cut-off the star itself missed (a pixel over a cell's area).

Where it lives:

| Piece | File |
|---|---|
| cells: map and calibration stars per cell, from the 4K map and the two CSVs | `scripts/cells.mjs`, `pnpm data:cells`, run by `data:milkyway` |
| the cells fetched with the map, `MilkyWay.cells` | `src/milkyway.ts` (`loadMilkyWay`, `createMilkyWay(..., cells)`) |
| the drawn stars' table per cell and limit (41 limits, 6.5 to 11.5 by 0.125) | `src/tiers.ts`, `StarDepth.cells` (replaces `bandLight`) |
| the factors when the limit moves | `src/wgsl/cells.comp.wgsl`, `src/stars.ts` |
| the factor read | `src/wgsl/compose.comp.wgsl`, `shEqualArea`, binding 18 |

The old catalogs (`loadCatalog`, `loadFaintStars`, no `depth`): the factor texture is one texel of 1, the reference's
own path, pixel for pixel (the 21 references pass in the default run, M). With Yale and Hipparcos drawn whole the swap
gives exactly that factor, since D = R. The old Tycho-2 deep stars on top stay counted twice, as before; that path
leaves with S1. A map of one's own (`createMilkyWay` without cells) is drawn as it is, with or without `depth`.

## 2. Cell size, by pictures

Rendered: 256, 128, 64 and 32 cells across (0.16, 2.5, 10 and 40 deg²), the galactic center at 60° and 10°, the hero
at 85°, the default figure, the zenith with Yale alone (S/`t256`, `tiers`, `t64`, `t32`, `cmp32-*.png`, `yale-cells.png`).

- The lanes of the galactic center survive at every size: the factor multiplies the map, it does not replace it. At
  10° the four sizes are indistinguishable from each other and from the reference (`cmp32-15-*.png`).
- What decides is the dark sky away from the plane with Yale alone: R holds the Hipparcos stars past 6.5, a few per
  2.5 deg² cell. At 128 across that noise drew streaks radiating over the sky (the card's "spokes" were the same thing in
  the prototype's plate carrée cells), at 64 a mottle, at 32 none (`yale-cells.png`).
- The factor's own picture (S/`ratio-all.png`, map now over map before at 128 across): smooth at 10°, patchy at 60° and
  85° where cells clamp at 0. Corrected after the merge (section 10): the counts of clamped cells first given here came
  from the analysis script, which left out the stars in each tier's last blocks past its cut (tier 1 to 9.5, tier 2
  past 10), which the pass draws once the next tier is in. With the library's own table, at 11.5 the factor is 0 over
  54 % of the band's area at 32 across; the excess of 1.4 % below was always the library's number.

Chosen 32. A cell spans 6.3°: at 10° it is 170 pixels wide, so interpolation is needed and given; the kinks of bilinear
interpolation sit in a smooth factor and did not show in any picture.

## 3. The calibration: why 19 %, and what is left

The prototype (`tiers-site/proto/proto.spec.ts`, `cells.mjs`) put a texel x at right ascension (1 − u)·360°. The map
and the shader have it at (0.5 − u)·360° (`shMilkyWayAt`: `fract(0.5 - ra / 2π)`). So every cell paired the stars of one
direction with the map of the opposite one, and the clamps where the stars exceeded the wrong map added up. Reproduced
(C, S/`analyse.mjs`, first run, with the prototype's mapping): band total 1.17 to 1.18 of the anchor at V 11.5 for any
cell size and either bright cut, 46 % of the band's cells clamped. With the mapping fixed: 1.02 at 128 across (that
script counts a few per cent of the stars too few, section 10; the direction of the finding stands).

Not the bright end counted twice: the bright cut changed the total by 0.001 (C). Not the fit's anchor: the anchor is
met at every limit to 11 (below).

What is left, with the shipped cells and the library's own table, cells weighed by their share of the band (C,
S/`band.mjs`), as a share of the anchor (Masana's 23.2 mag/arcsec²):

| Limit | Tiers: map's share | Excess over the anchor | Yale alone: map's share |
|---|---|---|---|
| 6.5 | 0.680 | 0 | 0.680 |
| 8 | 0.548 | 0 | 0.673 |
| 10 | 0.297 | 0 | 0.673 |
| 11 | 0.163 | 0.20 % | 0.673 |
| 11.5 | 0.108 | 1.44 % | 0.673 |

The excess is exactly the clamp: cells far from the plane where Tycho-2's stars to 11.5 carry more light than the map
and the calibration's stars together, so the map goes to black and the stars keep their surplus. It is real starlight,
and it says the anchor is a little low for that band, as the design review's section 5.2 suspected (Tycho-2 to 11.5
alone is 94.6 % of it). The integrated starlight the chapter quotes (23.2 mag/arcsec² at the zenith of 40° N, the
catalog a third, Hipparcos a quarter, the map the rest) is unchanged: it is the calibration, and the map's constant
`MILKY_WAY_LUMINANCE` did not move.

## 4. The 21 reference pictures, drawn at the reference's depth

The references draw Yale and the Hipparcos file, which is complete to about V 8 and a survey beyond. The tiers
held at V 8 (`STERNENHEER_LIMIT=8`, a new switch of the harness) are the same stars to 8; the Hipparcos stars past 8 the
references draw as points, the swap draws as glow in their cells. So pixel equality cannot hold (stars past 8 are
points in one, glow in the other, and the tiers' places are Hipparcos' at 2030), and every picture differs at the pixel
(max step 1,193 to 65,160 of 65,535, M). The measure that can hold is the total light of the view. Ratios to the
reference, sum / stars / map (M, S/`f32-8.jsonl`):

| Picture | Sum | Holds? Why not |
|---|---|---|
| 01-figure-default120 | 1.051 | yes, within 5 % |
| 02-figure-zenith100 | 1.053 | yes, within 5 % |
| 03-figure-orion60 | 1.005 | yes |
| 04-figure-orion40 | 0.998 | yes |
| 05-figure-orion10 | 0.962 | yes, within 4 %: a 10° view covers a quarter of a cell, the cell's total is kept, not the view's |
| 06-figure-pole40 | 1.003 | yes |
| 07-figure-horizon60 | 1.006 | yes |
| 08-hero-85 | 1.024 | yes |
| 09-hero-60 | 1.004 | yes |
| 10-hero-30 | 0.990 | yes |
| 11-manual-gc100-summer | 1.033 | yes |
| 12-manual-gc60-summer | 1.005 | yes |
| 13-manual-gc60-summer-vacuum | 1.006 | yes |
| 14-manual-gc40-summer-tycho | 0.811 | no, by design: its reference adds the old Tycho-2 deep stars on top of everything, 146 % of the anchor in the band; the swap counts them once |
| 15-manual-gc10-summer-tycho | 0.883 | no, by design, as 14 |
| 16-manual-figure120 | 1.045 | yes, within 5 % |
| 17-manual-zenith100 | 1.051 | yes, within 5 % |
| 18-manual-zenith100-yale | 1.460 | no, by design: its reference draws Yale alone with the map as calibrated for Yale plus Hipparcos, so it lacks the Hipparcos stars' light; the swap carries it as glow (map 1.68 times) |
| 19-camera-zenith100-night | 1.117 | no: its reference's exposure cut off the Hipparcos stars fainter than its limit, 10.65, and lost their light; the swap hands it to the map |
| 20-camera-zenith100-twilight | 1.184 | no, as 19, limit 8.77 |
| 21-camera-horizon60-twilight | 1.080 | no, as 19, limit 9.19 |

The 5 % at the wide zenith views: the Hipparcos stars past 8 are a survey, uneven on the sky, and their light is
spread over 40 deg² cells where the reference had it as points, and the views' edges cut cells. The map's own light in
the YH views is 1.07 to 1.31 times the reference's, the stars' 0.77 to 0.86: the swap moved what the tiers do not draw
at 8 into the glow, as it should.

At the camera's own depth (all tiers, limit 11.5 in 1 to 17, M, S/`f32.jsonl`) the sums are 0.90 to 1.23 of the
references': the deep stars replace the map, which keeps 4 % to 70 % of its light (a tenth in the winter views, 0.52 to
0.70 toward the galactic center). The one factor before kept 19.4 % everywhere: 0.29 of the reference's total at the
galactic center at 10°, now 0.86 (with the reference's Tycho-2 double count, see 15).

## 5. Pictures for the owner

`/mnt/data/Development/himmel/site/public/leitstand/Q-51/built-*.png`, panels from left: the reference, the package
before this change (HEAD 8f2b99f built in S/`before`), the build; all tiers at the camera's depth, Yale's original for
18.

| File | View | What to see |
|---|---|---|
| `built-11-manual-gc100-summer.png` | galactic center, 100° | core and lanes back; before, a fifth |
| `built-12-manual-gc60-summer.png` | galactic center, 60° | as the reference, with the deeper stars |
| `built-15-manual-gc10-summer-tycho.png` | galactic center, 10° | the lanes at full detail |
| `built-08-hero-85.png` | the hero's 85° | the winter sky, nearly unchanged: the map was faint there |
| `built-01-figure-default120.png` | sh Fig. 1 at 120° | as before: the deep stars carry the winter band |
| `built-18-manual-zenith100-yale.png` | zenith, Yale alone | the dark sky lifted by the Hipparcos stars' light as glow, smooth, no spokes |

## 6. Cost and memory

Load (M, Node, median of 5, S/`load.mjs`): `starsPassOptions` for all three tiers 137 ms before, 192 ms after (the
table, with the light per magnitude code cached); tier 1 20 ms both; Yale's catalog 12 and 11 ms. The table is built in
the same loop that tallies the stars; sh-081 (a worker) would take both off the main thread.

Bytes: shipped `milkyway-cells.bin` 8,208 (two floats per cell); at load the table 1,024 × 41 floats, 168 KB, on the CPU
while built twice that; on the GPU the table 168 KB, the factors 9.2 KB, a uniform of 32 bytes. Shipped against computed
at load: the calibration's stars (Hipparcos) are not in the npm package, so their share per cell must ship, and at 8 KB
there is nothing to save; the drawn stars' part depends on the tiers loaded, so it is built from them.

GPU: the cells pass is 1,156 threads, dispatched only when the limit moves, not timed. Compose, A/B in one process
under Dawn, interleaved, medians of 41 rounds, galactic center, 1920 by 1080, all tiers, EV100 -9, under the lock
(M, S/`bench.mjs`): at 85° 0.116 ms before, 0.124 after (+7 %); at 10° 0.092 and 0.104 (+12 %). Both under the
15 % the noise allows, but both the same way: some 0.01 ms for the equal-area mapping and one filtered sample a pixel.
The view is the galactic center at both fields, not the hero's own direction; the compose pass' cost does not depend
on where it looks.

## 7. Public surface

No export added. Changed: `StarDepth` holds `cells` in place of `bandLight`; `depthDrawn` returns `{ stars }`, its
`milkyWay` was the one factor and is meaningless under the swap; `MilkyWayFiles.cells` and `MilkyWay.cells` added
(fields, not exports; `MilkyWayCells` is an unexported type); `createMilkyWay` takes the cells' bytes as a fourth
argument; `pass.depth().milkyWay` is now the factor over the whole sky. `MILKY_WAY_BAND` stays meaningful as the
calibration's record (the test of the cells uses it) but nothing in the pass reads it any more; `depthDrawn` and
`MILKY_WAY_BAND` go internal in S2 as planned, which this change makes easier.

## 8. Verification

`pnpm build` (every package and the site, 9 pages), `pnpm typecheck` (0 errors), `pnpm lint` (no errors; the 23 warnings are site CSS, not
touched), sternenheer's tests and GPU tests under the lock: 73 passed, 4 skipped (the EXR files not cached, making the
references). New tests (`milkyway.spec.ts`): the shipped cells' header and their band mean against `MILKY_WAY_BAND`
(within 1 %), the depth table's sky total against the faded sum at all 41 limits (1e-5), the rule on the GPU (before the
stars show the map carries the calibration's stars, drawn it gives them up, half faded half of them; continuous and
monotonic over limits in steps of 0.05; never below 0). From my own server on port 4334: `/moep` and `/sternenheer/`
without console errors (after a restart: the first start served Vite's "Outdated Optimize Dep" 504s, the server's,
not the code's). The stars figure on "A new moon in August", metered off, scrubbed from EV100 -1 to -9 in quarter
stops (the limit from V 7.8 through both tier cuts to 11.5) and zoomed in 24 wheel steps (the camera's limit to 18.4):
the frames' mean brightness rises by 0.0 to 1.5 steps of 255 a frame and falls smoothly through the zoom, no outlier,
no visible jump (S/`scrub2/`, strips `scrub-ev-strip.png`, `scrub-zoom-strip.png`).

## 9. Open

- The anchor: Tycho-2 to 11.5 overshoots it by 1.4 % in the band through clamped cells; a literature check of the
  integrated starlight at 40° N against Leinert et al. (1998) would say whether the anchor or the clamp is the better
  truth. Nothing to do for the picture.
- S3: the limit and with it the factors are the CPU's; the cells pass already runs on the GPU from a uniform, so moving
  the limit to the GPU is a binding, not a redesign.
- sh-074 (the Milky Way in the sky's pass): the factor texture and `shEqualArea` go with it.

## 10. The swap with four tiers (after merging main at 6ee35b7)

**What changed.** The drawn stars' table now runs to the tiers' magnitude code's end, 13.875: 60 limits in place of 41.
`starsPassOptions(stars, drawn)` builds it from the drawn tiers only, so a tier the dev switches turn off is neither
drawn nor counted, and its light stays in the map (test "a tier left out ...": the table's sky total drops by exactly
that tier's light past 6.5, to 1e-4). Nothing else in the rule moved. The default three tiers' results are unchanged:
the 21 references at the camera's depth and at V 8 give the same totals, digit for digit, as in section 4 (M), and the
GPU tests pass (74, 4 skipped).

**Bytes and load time.** The table is 1,024 × 60 floats, 245,760 bytes on the CPU (twice that while built) and on the
GPU, was 167,936. `starsPassOptions`, Node, median of 5, before (0dfa3af, the one factor) against the swap (M,
S/`load4.mjs`): tiers 1-3 143 → 211 ms; tiers 1-4 220 → 340 ms; the set of four: tier 1 4 → 5, 1-2 21 → 37, 1-3 132
→ 207, 1-4 223 → 335 ms.

**The calibration band** (C, S/`band4.mjs`, the shipped cells and the library's table, drawn to where each set ends):

| Stars | Map's share of the anchor | Excess over the anchor | Band area where the map is black |
|---|---|---|---|
| set of four, low (to 7) | 0.654 | 0 | 0 % |
| medium (to 9.5) | 0.364 | 0 | 0 % |
| high (to 11.5) | 0.108 | 1.4 % | 54 % |
| ultra (all, to 13.875) | 0.055 | 6.4 % | 75 % |
| today's 1-3, to 8 / 10 / 11.5 | 0.548 / 0.297 / 0.108 | 0 / 0 / 1.4 % | 0 / 0 / 54 % |
| today's 1-4, to 13.875 | 0.055 | 6.4 % | 75 % |

Past 11.5 Tycho-2 is incomplete (the tier report: 70 %, 30 %, 10 % in the next half magnitudes) and its stars are also
in NASA's map, which holds Gaia's stars from about 11.5 on: ultra counts them twice in the cells where the map is gone,
hence the 6.4 %. Within the Milky Way the map keeps its light (the galactic center's cells never clamp).

**What the 120° view shows now** (`site/public/leitstand/Q-72/wide-120-levels.png`, `gc-10-levels.png` in the main
tree, remade from the tier report's harness against my server on port 4334, the old layout with "the Milky Way by the
swap rule" in the title). At high and ultra the band through Sagittarius and Scorpius keeps its glow and its dark lanes,
as bright as at medium; the one-factor pictures had it gone. Away from the band the faint background goes dark at high
and ultra, which at 120° and EV100 -7 shows as nothing: it was below the display's first steps already. At 10° on the
galactic center the clouds hold at every level; what changes is only the stars added.

**Correction to section 2.** The clamped-cell counts there came from my analysis script, which left out the stars in
each tier's last blocks past its cut; the library's table includes them, as the pass draws them. The band's excess of
1.4 % was always the library's number; the black share at high is 54 % of the band's area, not 13 %.

## 11. The set of four as the only set (Q-72)

**Data.** `scripts/stars.mjs` writes by default `stars-1..4.bin.gz` cut at V 7.0, 9.5 and 11.5, the fourth every star
past it (the magnitude code clips the 400 past 13.875), with `stars.json` and `stars-LICENSE.txt` naming the four;
`--tier4`, `--set4` and the `stars-set4-*` names are gone. Tier 1 keeps the check of the 757 stars of the 88
constellations' lines (it passes: the faintest V 5.89). The four files are byte for byte the earlier `stars-set4-1..4`
(C, `cmp`): 27,840 stars, 254,483 bytes; 203,008, 1,019,765; 1,282,752, 6,350,869; 1,044,163, 5,205,891. Cumulative
band light, each tier with its last blocks: 44.9 %, 68.8 %, 94.8 %, 101.5 % of the anchor.

Files that name the tiers, changed: `scripts/stars.mjs`; `scripts/data.mjs` (the `stars` entry, `--tier 1|2|3|all`,
`all` four files); `assets.json` (the six built files under a new tag `sternenheer-stars-2026-11-29b`, sizes and
SHA-256 of the files in my tree; the caller publishes them); `README.md`, `data/LICENSE.md`. Unchanged and why: `pnpm
data` and `pnpm assets` run `data:stars` and `stars --tier all` by name, which now mean the four; CI's cache
(`.github/workflows/ci.yml`) names no star tier, as `pnpm assets` takes them from the mirror alone; `package.json`
`files` ships none of them.

**Library.** `StarTier` 1 to 4 with the new cuts in its doc, `TIER_CUTS` 7 and 9.5, `STAR_FILES` 1 to 4. `starTierFor`
returns 3 at most: past 11.5 Tycho-2 is incomplete and NASA's map holds those stars too, so the fourth is the
application's to ask for. Tests follow the four (counts, cuts, order, the Tycho-2 rows found in their tier or the one
before when a last block runs past a cut, the band shares).

**Site.** The dev switch "4 tiers" and `stars-set4-*` fetching are gone; the per-tier switches 1 to 4 stay, with the new
cuts in their titles; tier 4 is fetched only while pressed, the next tier still from each file's `completeTo`. The
chapter names no tier cut; `site/FACTS.md`: two rows of section 10's numbers updated (94.8 % to 11.5, 6.4 % with the
fourth).

**Proposed, not built: quality levels.** A level is the deepest tier fetched: low 1 (to 7, no deep pass at all),
medium 2 (to 9.5), high 3 (to 11.5, today's picture), ultra 4, never by default. The library needs nothing but one
additive argument: `starTierFor(view, margin, deepest = 3)`, the embedder appending tiers with `with` up to it, as the
site's `wantTierFor(..., deepest)` already does. The level's names and whether they also set `capacity` and
`threshold` are the freeze's (S10); the swap needs nothing from them, since a tier not fetched is a tier not drawn, and
its light stays in the map.

**Verified.** `pnpm build` (packages and site), typecheck (0 errors), lint (the 23 site CSS warnings only); package
tests and GPU tests under the lock: 74 passed, 4 skipped, the 21 references unchanged (drawn from Yale and Hipparcos);
`/sternenheer/` and `/moep` from port 4334 without console errors, the figure through exposure and zoom on the four
tiers; the server stopped. The old three tiers and `stars.json` are kept in S/`old-tiers/`, the set-of-four copies in
S/`set4-files/`.
