# gewoelk: the softness dial landed with the 0.3 set (gw-107, Q-97)

2026-12-06, after the merge of `work/gw-softness` into main (1b31172, not pushed). Nothing committed.

## The presets

The record: `LOG.md` (2026-11-29) names the script that made the card's 0.3 set, kept at
`~/.claude/projects/-mnt-data-Development-himmel/keep/scratch-2026-11-29/gw-softness/presets-low.py`. It scales every
`softness:` in `src/layers.ts`, `src/weather.ts` and `src/params.ts` by 0.6, rounded to two places, and leaves
`DEFAULT_HIGH_SHEET.softness` alone (the high sheet's own fade past a puff's rim, not the dial). The same script was
run on main, so the set is the card's to the digit, not a guess:

| Where | 0.5 set | 0.3 set |
|---|---|---|
| Layered low and middle defaults; voxel humilis, mediocris; the cloudscapes of clear, mackerel, cirrus, altocumulus, frontAhead | 0.5 | 0.3 |
| Layered deep default (towers, storms, congestus) | 0.3 | 0.18 |
| Voxel congestus | 0.35 | 0.21 |
| Layered deep showers, frontAhead, frontOverhead; the showers cloudscape | 0.4 | 0.24 |
| Default cloudscape (`DEFAULT_CLOUDSCAPE`) | 0.4 | 0.24 |
| Layered low deck; voxel stratocumulus (overcast); the underFront cloudscape | 0.6 | 0.36 |
| Middle deck, voxel stratus | 0.7 | 0.42 |

The voxel overcast deck (stratocumulus, 0.36) keeps the set's value, as asked. The site's sliders follow: gw Fig. 1's
cloudscape softness and the voxel designer start at 0.24, the layered designer's three layers at 0.3, 0.18 and 0.3;
the layered designer's softness step went from 0.05 to 0.01, as the voxel one has, since 0.18, 0.24, 0.36 and 0.42
are not on a 0.05 grid and a range input would have snapped them.

## The typecheck failure

Neither the branch's fault nor the merge's: `tests/softness.spec.ts` imports `../dist/index.js`, so `tsc` types it
against `dist/index.d.ts`, and main's `dist` was built 2026-12-05 15:28, before the merge, without `softness`. Rebuilding
the package (`pnpm --filter @himmelszelt/gewoelk build`) fixed it; no test changed. Root `pnpm typecheck`: all packages
Done, site 0 errors.

## Tests

- `pnpm --filter @himmelszelt/gewoelk test`: 34 passed, 72 skipped (GPU).
- `test:gpu` under the lock: 104 passed, 2 skipped (making references, measuring baselines), the softness spec and all
  32 references bit for bit included.
- Surface snapshot passes unchanged by the presets (their values are not in the declarations). What the dial changed
  against main before the merge (b5268e0): `softness: number` added, required, to `CloudLayer` and `CloudscapeParams`;
  `profileDepthKm` removed from `CloudscapeParams` (breaking); the shapes of `CLOUD_TYPES` (low.deck, deep.showers,
  deep.frontAhead, deep.frontOverhead, middle.deck), `CLOUDSCAPE_TYPES.*.shape` and `WEATHER.*.cloudscape` gain
  `softness`; the docs of `detail` and `sharpness` now say they do not set the edge's width. No value export added.
- `npx biome check packages/gewoelk site/src/components/gewoelk`: clean.

## Cost

A/B in one Dawn process, `S/gw-soft/ab.mjs` (the branch's `ab.mjs`, one dist, A with every place's and the
cloudscape's softness 0, B the presets), 2560 x 1440, medium quality, scene 1 of the references study pitched to 4°,
7 interleaved rounds of 21 timed frames each, medians. The GPU sat at 9 to 12 % busy before (the owner's browsers,
28 Chromium processes) and at a median of 66 % during the run.

| Weather | Layered: 0 / presets | Voxel: 0 / presets |
|---|---|---|
| fair | 1.42 / 1.71 ms, +21 % | 1.28 / 1.59 ms, +25 % |
| scattered | 1.48 / 1.82 ms, +23 % | 1.76 / 2.09 ms, +19 % |
| towering | 3.62 / 4.02 ms, +11 % | 1.75 / 1.90 ms, +9 % |
| overcast | 1.16 / 1.41 ms, +21 % | 1.66 / 2.53 ms, **+53 %** |
| showers | 3.19 / 3.62 ms, +13 % | |
| frontAhead | 4.40 / 4.81 ms, +9 % | 2.71 / 3.10 ms, +14 % |
| altocumulus | 1.85 / 2.18 ms, +18 % | |

The rows under 15 % are within noise by the session's rule. The card's numbers (+7 to +24 %, overcast voxel +51 %)
hold; the absolute times are some 10 % higher than on 2026-11-29, likely dunstkreis' changed march and the load.
The README now says "a tenth to a quarter longer than at softness 0, the voxel model's overcast deck half as long
again".

## Numbers in the text

- README: presets "0.3 for heaps, 0.36 to 0.42 for decks and 0.18 to 0.24 for towers and fronts"; the cost as above;
  the edge at 0 "some 0.13° to 0.15°" (the card's 0.125° voxel and 0.148° layered), "the edge both models drew before
  the dial" in place of "the crispest edge the march resolves", which 7db4fc3 made untrue.
- Chapter and FACTS: "some 200 m at 0" was stale since 7db4fc3 (the voxel table starts at 1, not 1.4): `PROFILE_KM`
  0.15 x 1 = 0.15 km, so "some 150 m". The FACTS row is redated; its cover figures of fair heaps are still the
  2026-11-29 measurement with the old 1.4, said so in the row.
- No other sentence in the chapter names a preset's softness or its cost.

## Pictures

All 32 references remade (`pnpm reference --force` under the lock), all repeatable. The manifest says
`sourcesClean: false`, since the sources are not committed; remake after the commit if a clean manifest matters (the
pictures will not change). Contact sheets, before (the references on disk, made 2026-11-29 19:30 from main before the
dial) against after:

- `/tmp/claude-1000/s/835310421528/scratchpad/gw-soft/sheet-noon.png` (fair, towering, overcast, both models)
- `/tmp/claude-1000/s/835310421528/scratchpad/gw-soft/sheet-low-sun-night.png` (low Sun, full moon, showers)
- `/tmp/claude-1000/s/835310421528/scratchpad/gw-soft/sheet-crops.png` (1:1 crops of edges)

What they show:

- Fair heaps, layered (noon and full moon): the near heaps lose their crisp cauliflower texture, not only their rims;
  at 1:1 the largest near cloud reads slightly out of focus. The far heaps look better, rounder and less cut out.
- Fair heaps, voxel: the comb-like teeth along the near cloud's lower edge, there before, stay, softened but still
  hard-sided teeth: a hard edge left.
- Towers: crisp as intended; the tower's outline against the sky barely moves.
- The voxel overcast deck shows more structure at the top left, a lighter patch where before was even gray.
- The mackerel sheet's puffs (high sheet, not on the dial) stay hard and blocky, next to softer heaps the contrast
  grows: the clearest hard edge left in the fair sky.
- Banding: none new. A high pass shows the same 8-bit contours inside clouds and faint horizontal steps in the sky in
  both before and after.

## The page

http://localhost:4321/gewoelk/ loaded read-only under the lock with real WebGPU (amd, rdna-3), scrolled through:
0 console errors, 0 warnings. gw Fig. 1 draws (night at the clock of the run).

## Left for the owner

- The layered heaps near the camera at 0.3 begin to read out of focus (sheet-crops, rows 4 and 5). Keep, or hold the
  layered low layer lower (0.2) while the voxel heaps stay at 0.3?
- The voxel overcast deck at +53 %: keep at 0.36 until gw-127's cheaper soft edge, or hold it at 0.2 meanwhile?
