# nachtgestirn tasks

From `reviews/2026-11-28-api-nachtgestirn.md`; the number in brackets at a task's end is the finding there.

## API

- [ ] **ng-001** [P0] Use one default contract with sternenheer for `format`, `toneMap`, `background` (10.P0.2)
      Here rgba16float, false, false (moon.ts:445-448); sternenheer required, "neutral", true (stars.ts:21, 538, 540).
      Needs decision D1.
- [ ] **ng-002** [P0] Move `paramsData`, `tablesData`, `PARAMS_SIZE`, `TABLES_SIZE`, `*_SAMPLES` to `./internals` or unexport (10.P0.3)
      Partly done 2026-11-28: the packers and sizes are internal. Left public, unsure: `REFRACTION_SAMPLES`,
      `UMBRA_SAMPLES`.
      `paramsData` is typed by the unexported `MoonDetail` (moon.ts:271-273, 317-441); every change of `NgParams`
      would break them. `REFRACTION_SAMPLES`, `UMBRA_SAMPLES` included. Needs decision D5.
- [ ] **ng-003** [P0] Rename `ev100ForLuminance` to `ev100FromLuminance`, helldunkel's name for the same formula (10.P0.4)
      orientation.ts:157; the copy stays for decoupling.
- [ ] **ng-004** [P0] Rename `liftedDirection(trueDirection, bend)`, e.g. `liftedByBend`, or match dunstkreis' shape (10.P0.5)
      Clashes with dunstkreis' `liftedDirection(table, direction)` (air.ts:212); the site imports it `as moonLifted`.
- [ ] **ng-005** [P0] Make `direction` the true direction everywhere, the passes lifting by the air (10.P0.6)
      `MoonParams.direction` is true with `refraction` and shown without (moon.ts:158-160); sternenheer's occluder
      takes the lifted one. Needs decision D2.
- [ ] **ng-006** [P0] Put `RefractionTable`'s `horizon`, `from`, `step` in degrees, or name them `*Radians` (10.P0.7)
      orientation.ts:187-198; its builder's callbacks, dunstkreis' `table.horizon` and sternenheer's `air.horizon`
      are degrees.
- [ ] **ng-007** [P1] Accept a `GPUTextureView` with an explicit size in `encode` (10.P1.2)
      `target.createView()` (moon.ts:840, 853): no cube faces, layers, mips.
- [ ] **ng-008** [P1] Default `createMoonMaps`' `meanReflectance` to the CGI Moon Kit's 0.396, or require it (10.P1.3)
      maps.ts:64 defaults to 1: a direct caller draws the Moon 2.5x too dark; only `loadMoonMaps` hides it.
- [ ] **ng-009** [P1] Add `"8k"` entries to `MOON_MAPS`, resolved next to the package, as `MILKY_WAY_MAPS["8k"]` (10.P1.6)
      maps.ts:186 stops at `"4k"`; the site carries its own `FINE_MAPS["8k"]` (renderer.ts:82-84).
      Needs decision D7.
- [ ] **ng-010** [P1] Export `moonMapsFor(discPixels)`, replacing the site's `moonMapsForDisc` (10.P1.7)
      site sternenheer/renderer.ts:144-145 duplicates the thresholds in `MOON_MAPS` (maps.ts:180-183).
- [ ] **ng-011** [P2] Default `direction` to the camera's axis so the default Moon is in the default view (10.P2.1)
      Zenith (moon.ts:288) vs a camera looking north at the horizon (moon.ts:299).
- [ ] **ng-012** [P2] Default `earthshine` to `"auto"`, computed from `direction`, `sunDirection`, `distanceKm` (10.P2.2)
      The pass already has the Earth's direction (moon.ts:170-172, 347-354).
- [ ] **ng-013** [P2] Add an `earthshineIlluminance` overload taking the Moon's phase angle (10.P2.3)
      Every caller passes `180 - moon's` (orientation.ts:123).
- [ ] **ng-014** [P2] Rename `moonEV100`'s `compensation = 1` to `stopsOverMidGray`, or default 0 with the constant in the formula (10.P2.4)
      orientation.ts:170; named like the pass' `exposureCompensation`, whose default is 0.
- [ ] **ng-015** [P2] Add a `blueNoise` option for the dither, as sternenheer and dunstkreis (10.P2.5)
      `hdDither` today (moon.comp.wgsl:818).
- [ ] **ng-016** [P2] Fold `shadowsFrom`, `softShadowsFrom`, `displacementFrom`, `shadowMapTexels` into one `quality` preset (5)
      `filter` and `reflectance` move to an advanced section.

## Quality

- [ ] **ng-017** [P2] Move `cross3`, `dot3`, `normalize3` out of orientation.ts:309 into a private util module (10.P2.12)
- [ ] **ng-018** [P2] Default `whiteBalance` to helldunkel's `NO_WHITE_BALANCE` instead of a literal identity (3)
      moon.ts:293.
- [ ] **ng-019** [P2] Remove the empty `research/` directory (4)

## Correctness

- [ ] **ng-020** [P1] Give each `encode` its own uniforms and shadow map, or document one encode per submit (10.P1.1)
      moon.ts:772-773: two views in one encoder (cube faces, stereo) draw with the last one's params.

## Composable

- [ ] **ng-021** [P1] Add an optional `behind` texture (the stars alone) attenuated by coverage, or require sternenheer's occluder (10.P1.5)
      With `background` the disc is added over the stars (moon.comp.wgsl:801-806), so stars behind it stay.
- [ ] **ng-022** [P2] Move frame finishing (white balance, tone curve for sky and stars) out of the Moon pass, or document it (7)
      The site uses the Moon pass as the frame finisher even with no Moon up; undocumented. Needs decision D4.
- [ ] **ng-023** [P2] Accept dunstkreis' GPU air texture besides the CPU refraction table (7)
      Needs decision D3.
- [ ] **ng-024** [P2] Add a depth or mask input for drawing after opaque geometry (7)

## Scalable

- [ ] **ng-025** [P1] Dispatch only the disc's bounding box for `background: false` and report it (10.P1.4)
      The whole target is dispatched (moon.ts:843) and each pixel early-outs after two `dkProjectRay` and an unbend.
- [ ] **ng-026** [P1] Close the decoded bitmaps in `loadMoonMaps` after `createMoonMaps` (10.P1.8)
      maps.ts:281-296.
- [ ] **ng-027** [P2] Cache bind groups by resource identity instead of up to three per `encode` (10.P2.10)
      moon.ts:775-794.
- [ ] **ng-028** [P2] Rerun the bench and explain the 1303 px anomaly before quoting 1.0 numbers (10.P2.13)
      Defaults 0.424 ms, slower than everything on and than the 2607 px disc; displacement starts at 1,024 px.

## Tests

- [ ] **ng-029** [P1] Unit test `planShadows` and `shadowsHold`: window size, budget, reuse (10.P1.11)
      shadows.ts:119, 240: pure CPU, untested, they decide shadow map size and reuse.
- [ ] **ng-030** [P2] Add value tests for `refractedSunlight` and `typicalUmbra` (9)
- [ ] **ng-031** [P2] Add GPU contract tests: premultiplied alpha, specialized vs generic pipelines, two encodes, `destroy` (9)
- [ ] **ng-032** [P2] Add GPU tests for map loading, mips, BC1, the detail strip, eclipse, refraction squeeze, shimmer, roughness (9)

## Docs

- [ ] **ng-033** [P2] Separate `Vec3`'s JSDoc from the module's header comment (10.P2.6)
      orientation.ts:1-6.
- [ ] **ng-034** [P2] Move the `Shimmer` field docs from `MoonParams.shimmer` onto the interface (10.P2.7)
      moon.ts:100-110 vs 223-232.
- [ ] **ng-035** [P2] Fix the README: up to four passes, not "one compute pass"; `onReady` in Use; `background` and coverage (10.P2.8)
      README.md:3; "Add the Moon to the sky, don't lay it over" (README.md:160) does not hold with `background: true`.
- [ ] **ng-036** [P2] Give one orientation recipe: README topocentric vs site geocentric librations and position angle (10.P2.9)
      README.md:145-150 vs site renderer.ts:119-124.
- [ ] **ng-037** [P2] Write JSDoc for `createMoonPass`, `MoonMapsOptions`, `EncodeOptions`, `MapFilter`, `wgsl`, and others (8)
      Also `RefractedSunlightOptions`, `EARTH_RADIUS_KM`, `MOON_RADIUS_KM`.

## Licenses

- [ ] **ng-038** [P2] Add `maps/LICENSE.md` mirroring sternenheer's `data/LICENSE.md` (10.P2.11)

## npm

- [ ] **ng-039** [P0] Emit declarations for the WGSL chunk, or build one chunk: `dist/index.d.ts` imports a `.js` without a `.d.ts` (10.P0.1)
      `./whitebalance-HaSOt0jZ-BZ9VNx7f.js`: TS7016 for strict consumers without `skipLibCheck`, `wgsl.*` typed `any`
      with it.
- [ ] **ng-040** [P1] Build the map URLs lazily inside the loaders so bundlers emit only what is used (10.P1.9)
      All 24 `new URL("../maps/...")` (maps.ts:186-235, 445-458) are emitted by Vite if present. Verify.
- [ ] **ng-041** [P1] Add a CI job that packs the package and builds against it, strict typecheck without `skipLibCheck` (10.P1.10)
- [ ] **ng-042** [P1] Publish the whole 512 to 4K maps built on the mirror, as the seen ones (10.P1.12)
      Without them `data maps --whole --size 1k` falls back to a 590 MB NASA download and `sharp`. Needs decision D6.

## Decisions for Daniel

1. One default contract for both passes: compositor first (linear rgba16float) or canvas first (tone mapped)?
   Recommended: compositor first, since the default linear premultiplied output is exactly what a renderer blends.
2. True directions everywhere with the passes lifting by the air, or shown directions everywhere? Recommended: true
   directions with the passes lifting, so a caller never lifts one input and not the other.
3. Air input: keep CPU callbacks here and the GPU texture in sternenheer, or offer both in both? No recommendation.
4. Should the Moon pass stay the frame finisher (white balance, tone curve for sky and stars), or should that move to
   helldunkel? Recommended: move it to helldunkel, since the Moon pass now finishes the frame even when no Moon is up.
5. A `./internals` subpath for the packing functions, or unexported? No recommendation.
6. Publish the whole 512 to 4K maps on the mirror, or keep them git-only? Recommended: publish them, since an npm user
   otherwise downloads 590 MB from NASA.
7. Add the 8K sets to `MOON_MAPS`, or keep 8K as "yours to host" via `--out`? Recommended: add them, as sternenheer
   lists its 8K Milky Way and the site already rebuilds them.

## Figure-only cost

- [ ] **ng-043** [P2] The detail strip: some 45 lines in the main shader, two blank bindings, 16 B of uniform, used by nothing: drop or test
- [ ] **ng-044** [P2] The default umbra table is written for every pass and `typicalUmbra()` runs at module load: make it lazy
      Audit: `reviews/2026-11-28-illustration-only-features.md`.

## From sternzeit's correctness audit

- [x] **ng-045** [P1] Earth's albedo for earthshine: 0.367 "after NASA's fact sheet" against 0.434 on the current sheet; decide and cite
      It sets the earthshine by 18 %. Source: `reviews/2026-11-28-sternzeit-correctness.md`, section 5.
      Done 2026-11-29 (Q-28): 0.434, a full Earth lights the Moon with 15.3 lux; the chapter, the README and `FACTS.md` follow.
- [ ] **ng-046** [P1] The drawn Earth shadow uses the same enlargement as sternzeit's lunar eclipses (sz-036)

- [x] **ng-047** [P0] The disc is 0.36 stops (22 %) under the measured Moon from 1.5° to 60° of phase: the map is scaled to an albedo of 0.12 at a phase angle of exactly 0, where the opposition surge peaks, and 0.12 is the albedo without the surge. ROLO carried to 0° gives 0.1555, NASA's sheet V(1,0) -0.08, which is 0.16. One constant, 0.158 (Q-88): done, 0.158
- [x] **ng-048** [P0] Sky and disc disagree: `moonIlluminance` and `moonEV100` follow Allen's law, the disc Hapke's: 0.200 lux drawn against 0.265 metered at 7°, 0.35 to 0.49 stops. The meter follows the disc (Q-88): done, the meter's table is made from the disc's law
- [ ] **ng-049** [P0] Earthshine is 0.9 to 1.4 stops too bright if Earth's geometric albedo is 0.24 (Robinson 2026, to be read in the paper) and not the fact sheet's 0.434, which the sheet's own Bond albedo contradicts under Lambert's phase law; Q-28 reopened with pictures at both values (Q-89)
- [x] **ng-050** [P1] Past 120° of phase the law falls off: 1.1 stops under Allen at 150°, 3.0 at 165°; a gain that holds the integral on the meter's law, after pictures: done, a gain past 132° of phase that holds the disc's light on Allen's curve (1.6 times at 150°, 4.9 at 165°); Rougier 1933 not reached, so that Allen holds to 150° is recalled
- [ ] **ng-051** [P1] Eclipses: the umbra sits at the bright end of what is observed, `typicalUmbra` is 2.7 stops under the integral, two default umbras where one is wanted, no limb darkening of the Sun in the penumbra (Q-90)
- [x] **ng-052** [P0] No reference pictures, no test with maps, shadows, displacement, eclipse or background; CI runs no GPU test: done in part: 15 reference views, the shader's law against a CPU copy at 14 angles, the disc's light golden at five phases; CI still runs no GPU test
- [ ] **ng-053** [P1] Cost and bytes: the pass dispatches the whole target (0.07 to 0.12 ms at 2160p against 0.013 ms for the disc's box), a disc of 1303 px costs 0.55 ms (an anomaly), `encode` takes 0.12 to 0.16 ms of CPU every frame, the README's `refractionTable` recipe 2.6 to 3.0 ms a call; the tarball is 1.43 MB, 645 KB of it roughness maps (out of npm unless used by default); `phaseLaw` alone bundles to 26 KB
- [ ] **ng-054** [P1] For the freeze plan, four additions from the check (its section 5): the values and meanings of `MOON_GEOMETRIC_ALBEDO`, `createMoonMaps`' `geometricAlbedo`, `EARTH_GEOMETRIC_ALBEDO` and what the meter follows, settled before earthshine becomes a default; the effective radius equal to `refractedSunlight`'s `topKm`, else the air's ring is counted twice; one default umbra; whether roughness ships, before file names freeze
