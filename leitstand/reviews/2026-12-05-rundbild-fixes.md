# rundbild's library fixes before the freeze (2026-12-05)

Task `rb-fixes`, in the shared main tree, no commits. Scope `packages/rundbild/**` and `leitstand/tasks/rundbild.md`.
Starts from `reviews/2026-12-05-rundbild-row.md` and today's Q-112 commit (f3a8b29: `quality` on the specular pass,
BC6H's "low"), both kept as they are. Scripts and raw outputs: `/tmp/claude-1000/s/835310421528/scratchpad/rb-fixes/`
(`bench-ab.mjs`, `ab-idle.json`, `ab-hot.json`, `hdris.mjs`, `hdris.out`, `levels.mjs`), which a reboot clears.

## Fixed

- **rb-052, finite stores (FRAME R3.4).** New internal snippet `src/wgsl/finite.wgsl`, `rbFinite(c)`: where the largest
  channel exceeds 65504 the texel is scaled down to it, its color kept. Applied at every rgba16float store: the panorama
  pass (only when its format is rgba16float; an rgba32float panorama keeps the light, R12), cube from panorama, the
  blend, the irradiance cube both ways (coefficients and convolved) and every level of the specular pass, the mirror's
  too. The mip pass is left as it is: the mean of finite halves stays finite, and dunstkreis bundles it unchanged. The
  split-sum table holds values in [0, 1]. BC6H already clamps per channel to the largest half, as Narkowicz does
  (hue not kept there, left: the format has no other way, and a source from these passes is finite now).
  - Test `tests/finite.spec.ts`: an rgba32float cube of 4e6, 2e6, 1e6 cd/m² through the specular pass (all levels),
    the panorama pass (half and float), cube from an rgba32float panorama (all levels); an rgba16float sky of 30,000
    cd/m² through the irradiance pass, 94,248 lux, both ways; a blend scaling 100 cd/m² by 1000. Every texel finite,
    its largest channel within 1 % under 65504, its color 4 : 2 : 1 within 2e-3; the float panorama keeps 4e6.
  - Proved: with `rbFinite` patched to identity and the dist rebuilt, the test fails at the first texel. On this GPU
    (RADV) the old stores did not give infinity but 65504 in each channel: the light turned white rather than
    infinite. Other drivers may store infinity; the test catches both.
  - Cost, A/B of the old and new dist in one process under the lock, 41 interleaved runs, medians:

    | Case | idled, old | idled, new | busy, old | busy, new |
    |---|---|---|---|---|
    | coefficients | 0.0456 ms | 0.0462 | 0.0211 | 0.0214 |
    | convolved irradiance | 0.1189 | 0.1190 | 0.0525 | 0.0529 |
    | specular 128, 32 | 0.0618 | 0.0710 | 0.0280 | 0.0298 |
    | specular 512, 32 | 0.4481 | 0.4491 | 0.2150 | 0.2144 |

    Within the 15 % noise rule; the 128 idled median is at its edge, its 10th percentile 0.0462 against 0.0476 (3 %).
    Provisional: the desktop was in use (GPU 1 % busy before the runs).
  - Public surface: unchanged (`dist/index.d.ts` the same, the surface snapshot passes untouched). The pass shaders'
    fragment lists in `tests/passes.spec.ts` gained `finite`, as the shaders' header comments now say.
- **rb-015**: closed as moot. The output bindings are in `src/wgsl/internal.ts` since rb-001, on no entry.
- **rb-043**: repeated on six HDRIs (below). README's accuracy paragraph updated; no default changed.

## rb-043: the specular pass on every HDRI at hand

Nothing downloaded. At hand: Golden Gate Hills 1K (kept from 11-29) and five 2K Radiance files from the site's OPFS
cache in the owner's Chrome profile, copied read-only (names unknown, numbered here). Each as the README's quick
start reads it (`half: true`, so a Sun clips at 65504), a 256 cube with 4 samples a texel, prefiltered at 128 by the
shipped `createSpecularPass`, read through `rbPrefilteredLight` at 32 texels a face, against the exact GGX-weighted mean
over every source texel. Mean / 99th percentile / worst, in stops:

| HDRI (peak / mean) | samples | 0.06 | 0.125 | 0.25 | 0.35 | 0.5 | 0.7 | 0.9 |
|---|---|---|---|---|---|---|---|---|
| Golden Gate Hills (97,000) | 32 | 0.13/1.13/2.8 | 0.11/0.66/1.5 | 0.10/0.49/0.7 | 0.14/0.56/1.0 | 0.04/0.21/0.3 | 0.10/0.44/0.6 | 0.06/0.33/0.4 |
| | 128 | 0.11/0.98/2.4 | 0.06/0.35/0.8 | 0.04/0.25/0.5 | 0.12/0.53/1.0 | 0.03/0.18/0.3 | 0.10/0.44/0.6 | 0.06/0.33/0.4 |
| 2K no. 1 (127,000) | 32 | 0.11/0.78/1.9 | 0.10/0.67/1.5 | 0.11/0.42/0.8 | 0.23/0.99/1.1 | 0.07/0.46/0.5 | 0.15/0.82/1.2 | 0.11/0.88/1.4 |
| | 128 | 0.09/0.60/2.0 | 0.06/0.35/0.8 | 0.06/0.29/0.5 | 0.21/0.78/1.0 | 0.07/0.38/0.5 | 0.15/0.84/1.2 | 0.11/0.88/1.4 |
| 2K no. 2 (237,000) | 32 | 0.15/1.34/3.6 | 0.14/0.89/1.7 | 0.10/0.55/0.8 | 0.23/0.75/1.0 | 0.06/0.32/0.5 | 0.11/0.50/0.8 | 0.07/0.37/0.8 |
| | 128 | 0.13/1.30/3.1 | 0.07/0.46/1.2 | 0.05/0.29/0.5 | 0.20/0.66/0.9 | 0.04/0.22/0.3 | 0.11/0.49/0.8 | 0.07/0.37/0.8 |
| 2K no. 3, overcast (29) | 32 | 0.02/0.18/0.4 | 0.02/0.11/0.2 | 0.02/0.06/0.1 | 0.05/0.17/0.2 | 0.01/0.03/0.04 | 0.04/0.15/0.2 | 0.02/0.09/0.1 |
| 2K no. 4 (98,000) | 32 | 0.09/1.06/2.5 | 0.08/0.76/1.7 | 0.07/0.62/1.0 | 0.10/0.63/0.9 | 0.05/0.26/0.3 | 0.10/0.42/0.5 | 0.08/0.39/0.6 |
| | 128 | 0.07/0.86/2.3 | 0.05/0.53/1.0 | 0.03/0.36/0.5 | 0.09/0.51/1.0 | 0.04/0.17/0.2 | 0.10/0.42/0.6 | 0.08/0.39/0.6 |
| 2K no. 5 (209,000) | 32 | 0.24/2.40/3.8 | 0.20/1.21/2.0 | 0.15/0.63/0.9 | 0.27/0.77/0.9 | 0.07/0.27/0.4 | 0.11/0.61/1.1 | 0.06/0.47/1.4 |
| | 128 | 0.19/2.20/3.1 | 0.12/0.75/1.3 | 0.07/0.31/0.6 | 0.25/0.74/1.0 | 0.05/0.21/0.3 | 0.10/0.59/1.1 | 0.06/0.46/1.4 |

All rows with 16, 32, 64 and 128 samples and roughness 0.1 and 0.18 in `hdris.out`.

- Golden Gate Hills reproduces the README's old means (0.044 to 0.14 at 32): the setup matches the tuning's.
- Over the five sunny HDRIs the mean at 32 samples is 0.04 to 0.27 stops, twice the README's old upper end; the
  darkest HDRI with the strongest Sun (no. 5) is worst. Overcast: 0.007 to 0.05.
- On a level's own roughness (0.125, 0.25, 0.5) more samples help: 128 halves the mean at 0.125 and 0.25. Between
  levels (0.35, 0.7) they do not: 0.10 to 0.27 stops at any count. That error is the blend of two lobes, rb-047.
- Defaults kept. 64 samples would cut the on-level means by a quarter for twice the cost (0.11 against 0.072 ms at
  128), and `quality: "high"` gives exactly that already; the larger error lies between levels, which samples do not
  fix. Evidence for a different default is not clear.

## rb-047: the roughness of each level (numbers, no change)

`levels.mjs` (the 11-29 analysis, rerun, plus three spacings): a point light through the GGX lobe, the stored levels
blended as `rbSpecularLevel` blends them, the peak's error against the lobe asked for, worst per range of roughness.
The segment from the mirror to the first level is not counted by this analysis.

| Levels at 128 | stored roughnesses | 0.1 to 0.3 | 0.3 to 0.6 | 0.6 to 1 |
|---|---|---|---|---|
| today: 5, halving | 0, 0.125, 0.25, 0.5, 1 | 1.24 stops | 1.14 | 0.72 |
| 6, halving | 0, 0.063, 0.125, 0.25, 0.5, 1 | 1.26 | 1.14 | 0.72 |
| 6, steps of 2^0.75 | 0, 0.125, 0.21, 0.35, 0.59, 1 | 0.73 | 0.70 | 0.37 |
| Unreal, 6 | 0.056, 0.10, 0.18, 0.32, 0.56, 1 | 0.89 | 0.77 | 0.47 |
| 9, steps of 2^0.5 | 0, 0.088, ..., 0.71, 1 | 0.34 | 0.32 | 0.23 |

Recommendation: after 1.0, steps of 2^0.75 from 0.125 with one level more (the last 4 texels a face at 128), which
roughly halves the peak's error at every roughness for one tiny level; it stays behind `rbSpecularLevel`, which the
docs already allow to change in a minor release. Nine levels (2^0.5) are better still but need a 256 cube. Either
changes how specular light looks, so: pictures first, and a rerun of `hdris.mjs`, since rb-039's halving won on means.

## Not done

- **(c) rb-013** (the spiral to reisszeug): needs dunstkreis, which another agent edits now.
- **(e) rb-026**: the library's side is done (README: BC6H "fast" 0.54 ms, "high" 4.2 ms idled, 0.28 and 2.16
  busy, rerun today). The chapter bench's row is the site's.
- **(e) rb-053**: the README says "GPU idled before" and "GPU busy" throughout; its timings rerun today with the GPU
  1 % busy before: the idled column within 3 % of the 12-05 row run, the busy column within 20 % (specular 512 busy
  0.214 against 0.263). Left: the chapter's wording (site) and a rerun on an idle machine.
- **(b) rb-047**: numbers above; changes the look.
- **(d) rb-046, rb-048**: after 1.0.

## Verification

- `pnpm --filter @himmelszelt/rundbild test:gpu` under the lock: **87 passed** (86 before, the new finite test).
  Without a GPU 21 passed, 66 skipped. Surface snapshot unchanged.
- `pnpm typecheck` at the root: 0 errors. `npx biome check packages/rundbild`: clean. Root `pnpm lint`: only the
  site's CSS warnings, outside this scope.
- The chapter, http://localhost:4321/rundbild/, loaded read-only with Playwright under the lock (Chromium, Vulkan,
  rdna-3): status 200, 23 canvases, no console errors or warnings. No figure there is expected to change: none feeds
  light above 65504 into a half output. Not compared by pictures.
- dunstkreis bundles rundbild's mip pass and `cube`, both unchanged; its dist was not rebuilt here (another agent is
  editing dunstkreis).
- `dist/index.js` 101,305 bytes (99,999 at the row's pack, today's Q-112 change included).

## Proposed states

| Cell | State | Note |
|---|---|---|
| compose | check | Against FRAME point by point 2026-12-05: R1, R3.4 (finite stores, `rbFinite` at every rgba16float store, tested), R7, R9, R11, R12 adopted; `rundbildRequirements`, throwing after destroy and the quality level built. |
| quality | check | Specular error measured on six HDRIs 2026-12-05: 0.04 to 0.27 stops mean with a Sun at the default, the between-level blend the largest part (rb-047, after 1.0). |
| scale | check | Sparse 0.046 ms, full 4.6 ms idled, 0.021 and 2.5 ms busy; rerun 2026-12-05 within 3 % idled, still with the desktop in use (rb-053's idle rerun left). |
