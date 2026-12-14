# nachtgestirn tasks

From `reviews/2026-11-28-api-nachtgestirn.md`; the number in brackets at a task's end is the finding there.

## API

- [x] **ng-001** [P0] Use one default contract with sternenheer for `format`, `toneMap`, `background` (10.P0.2)
      Here rgba16float, false, false (moon.ts:445-448); sternenheer required, "neutral", true (stars.ts:21, 538, 540).
      Needs decision D1.
      Done 2026-11-29 (freeze): `output`, one `display` group, `format` by output, `background` an encode input.
- [x] **ng-002** [P0] Move `paramsData`, `tablesData`, `PARAMS_SIZE`, `TABLES_SIZE`, `*_SAMPLES` to `./internals` or unexport (10.P0.3)
      Partly done 2026-11-28: the packers and sizes are internal. Left public, unsure: `REFRACTION_SAMPLES`,
      `UMBRA_SAMPLES`.
      `paramsData` is typed by the unexported `MoonDetail` (moon.ts:271-273, 317-441); every change of `NgParams`
      would break them. `REFRACTION_SAMPLES`, `UMBRA_SAMPLES` included. Needs decision D5.
      Done 2026-11-29 (freeze): `REFRACTION_SAMPLES` and `UMBRA_SAMPLES` are off the entry too.
- [x] **ng-003** [P0] Rename `ev100ForLuminance` to `ev100FromLuminance`, helldunkel's name for the same formula (10.P0.4)
      orientation.ts:157; the copy stays for decoupling.
      Done 54f4732; with the freeze the copy is off the entry, helldunkel's is the one name.
- [x] **ng-004** [P0] Rename `liftedDirection(trueDirection, bend)`, e.g. `liftedByBend`, or match dunstkreis' shape (10.P0.5)
      Clashes with dunstkreis' `liftedDirection(table, direction)` (air.ts:212); the site imports it `as moonLifted`.
      Done 2026-11-29 (freeze): off the entry; dunstkreis' `liftedDirection(table, direction)` is the one name.
- [x] **ng-005** [P0] Make `direction` the true direction everywhere, the passes lifting by the air (10.P0.6)
      `MoonParams.direction` is true with `refraction` and shown without (moon.ts:158-160); sternenheer's occluder
      takes the lifted one. Needs decision D2.
      Done 2026-11-29 (freeze): always the true direction, the pass lifts by `air` or `refraction`.
- [x] **ng-006** [P0] Put `RefractionTable`'s `horizon`, `from`, `step` in degrees, or name them `*Radians` (10.P0.7)
      orientation.ts:187-198; its builder's callbacks, dunstkreis' `table.horizon` and sternenheer's `air.horizon`
      are degrees.
      Done 2026-11-29 (freeze): degrees.
- [x] **ng-007** [P1] Accept a `GPUTextureView` with an explicit size in `encode` (10.P1.2)
      `target.createView()` (moon.ts:840, 853): no cube faces, layers, mips.
      Done 2026-11-29 (freeze): `MoonTexture`, a texture or a view with its size, for the target and the layers.
- [x] **ng-008** [P1] Default `createMoonMaps`' `meanReflectance` to the CGI Moon Kit's 0.396, or require it (10.P1.3)
      maps.ts:64 defaults to 1: a direct caller draws the Moon 2.5x too dark; only `loadMoonMaps` hides it.
      Done 2026-11-29 (freeze): 0.396 and the Kit's color by default.
- [x] **ng-009** [P1] Add `"8k"` entries to `MOON_MAPS`, resolved next to the package, as `MILKY_WAY_MAPS["8k"]` (10.P1.6)
      maps.ts:186 stops at `"4k"`; the site carries its own `FINE_MAPS["8k"]` (renderer.ts:82-84).
      Needs decision D7.
      Done 2026-11-29 (freeze): "8k" in both sets, made on request.
- [x] **ng-010** [P1] Export `moonMapsFor(discPixels)`, replacing the site's `moonMapsForDisc` (10.P1.7)
      site sternenheer/renderer.ts:144-145 duplicates the thresholds in `MOON_MAPS` (maps.ts:180-183).
      Done 2026-11-29 (freeze): `moonMapsFor(discPixels, largest?)` returns the set's key.
- [x] **ng-011** [P2] Default `direction` to the camera's axis so the default Moon is in the default view (10.P2.1)
      Zenith (moon.ts:288) vs a camera looking north at the horizon (moon.ts:299).
      Done 2026-11-29 (freeze): north on the horizon, where the default camera looks.
- [x] **ng-012** [P2] Default `earthshine` to `"auto"`, computed from `direction`, `sunDirection`, `distanceKm` (10.P2.2)
      The pass already has the Earth's direction (moon.ts:170-172, 347-354).
      Done 2026-11-29 (freeze).
- [x] **ng-013** [P2] Add an `earthshineIlluminance` overload taking the Moon's phase angle (10.P2.3)
      Every caller passes `180 - moon's` (orientation.ts:123).
      Done 2026-11-29 (freeze): it takes the Moon's phase angle and returns `Rgb`.
- [x] **ng-014** [P2] Rename `moonEV100`'s `compensation = 1` to `stopsOverMidGray`, or default 0 with the constant in the formula (10.P2.4)
      orientation.ts:170; named like the pass' `exposureCompensation`, whose default is 0.
      Done 2026-11-29 (freeze): `stopsOverMidGray`.
- [x] **ng-015** [P2] Add a `blueNoise` option for the dither, as sternenheer and dunstkreis (10.P2.5)
      `hdDither` today (moon.comp.wgsl:818).
      Done 2026-11-29 (freeze): helldunkel's blue noise, `blueNoise` an option.
- [x] **ng-016** [P2] Fold `shadowsFrom`, `softShadowsFrom`, `displacementFrom`, `shadowMapTexels` into one `quality` preset (5)
      `filter` and `reflectance` move to an advanced section.
      Done 2026-11-29 (freeze): `quality`, `MOON_QUALITY`; `filter` and `reflectance` behind the entry.

## Quality

- [x] **ng-017** [P2] Move `cross3`, `dot3`, `normalize3` out of orientation.ts:309 into a private util module (10.P2.12)
      Done 2026-12-05: `src/vec.ts`, private; orientation, shadows and surface import it, the aliases gone; typecheck and tests clean.
- [x] **ng-018** [P2] Default `whiteBalance` to helldunkel's `NO_WHITE_BALANCE` instead of a literal identity (3)
      moon.ts:293.
      Done 2026-11-29 (freeze).
- [x] **ng-019** [P2] Remove the empty `research/` directory (4)
      Done: untracked and empty, nothing in the repository.

## Correctness

- [x] **ng-020** [P1] Give each `encode` its own uniforms and shadow map, or document one encode per submit (10.P1.1)
      moon.ts:772-773: two views in one encoder (cube faces, stereo) draw with the last one's params.
      Done 2026-11-29 (freeze): a ring of 64 slots bound by dynamic offsets, tested.

## Composable

- [x] **ng-021** [P1] Add an optional `behind` texture (the stars alone) attenuated by coverage, or require sternenheer's occluder (10.P1.5)
      With `background` the disc is added over the stars (moon.comp.wgsl:801-806), so stars behind it stay.
      Done 2026-11-29 (freeze): `behind`, an encode input, in the contract with R4's alpha.
- [x] **ng-022** [P2] Move frame finishing (white balance, tone curve for sky and stars) out of the Moon pass, or document it (7)
      The site uses the Moon pass as the frame finisher even with no Moon up; undocumented. Needs decision D4.
      Done 2026-11-29 (freeze): scene output finishes nothing; the site's frames keep the old order behind the entry until hd-041.
- [x] **ng-023** [P2] Accept dunstkreis' GPU air texture besides the CPU refraction table (7)
      Needs decision D3.
      Done 2026-11-29 (freeze): `air: { texture, table }`.
- [ ] **ng-024** [P2] Add a depth or mask input for drawing after opaque geometry (7)
      2026-11-29 (freeze): reserved in `MoonEncodeOptions`, not built.

## Scalable

- [x] **ng-025** [P1] Dispatch only the disc's bounding box for `background: false` and report it (10.P1.4)
      The whole target is dispatched (moon.ts:843) and each pixel early-outs after two `dkProjectRay` and an unbend.
      Done 2026-11-29 (freeze): `pass.box`; 0.011 ms for a small Moon at any target size.
- [x] **ng-026** [P1] Close the decoded bitmaps in `loadMoonMaps` after `createMoonMaps` (10.P1.8)
      maps.ts:281-296.
      Done 2026-11-29 (freeze).
- [x] **ng-027** [P2] Cache bind groups by resource identity instead of up to three per `encode` (10.P2.10)
      moon.ts:775-794.
      Done 2026-11-29 (freeze): bind groups by what they bind; an unchanged frame encodes in 0.010 ms.
- [x] **ng-028** [P2] Rerun the bench and explain the 1303 px anomaly before quoting 1.0 numbers (10.P2.13)
      Defaults 0.424 ms, slower than everything on and than the 2607 px disc; displacement starts at 1,024 px.
      2026-11-29 (freeze): rerun on an idle GPU; the 1,303 px disc 0.55 ms before, 0.38 to 0.40 after, not explained.
      Done 2026-12-05 (explained): the jump at 1,024 px is `displacementFrom`, the displaced limb marched by up to 4 rays (1,303 px 0.645 ms, one ray 0.260, no displacement 0.285); the 2,600 px disc is cheap only because its limb leaves a 1080p view. Any saving moves pixels: Q for the owner. Numbers in reviews/2026-12-05-nachtgestirn-row.md.

## Tests

- [x] **ng-029** [P1] Unit test `planShadows` and `shadowsHold`: window size, budget, reuse (10.P1.11)
      shadows.ts:119, 240: pure CPU, untested, they decide shadow map size and reuse.
      Done 2026-11-29 (freeze): `tests/shadows.spec.ts`.
- [x] **ng-030** [P2] Add value tests for `refractedSunlight` and `typicalUmbra` (9)
      Done 2026-12-05: `tests/eclipse.spec.ts`, `refractedSunlight` against a brute force sum within 3 %, the defaults, dark and unbent air, the shipped table against `pnpm data:umbra`'s.
- [x] **ng-031** [P2] Add GPU contract tests: premultiplied alpha, specialized vs generic pipelines, two encodes, `destroy` (9)
      2026-11-29 (freeze): alpha, two encodes, the box, `destroy`, the composition, the shared camera, the air against the refraction table, the display finish: `tests/contract.spec.ts`. Left: specialized against generic pipelines.
      Done 2026-12-05: `tests/lifecycle.spec.ts`, the fixed pipelines against the first frames' at four views (8 steps, under 1 % of the values), and `memoryBytes` fresh, with a shadow map, after `destroy`.
- [ ] **ng-032** [P2] Add GPU tests for map loading, mips, BC1, the detail strip, eclipse, refraction squeeze, shimmer, roughness (9)
      2026-12-05: map loading (progress, images closed, a missing file), mips (light averaged, peaks kept) and the penumbra in `tests/lifecycle.spec.ts` and `tests/eclipse.spec.ts`. Left: BC1 (Dawn's test device has no BC feature asked), the refraction squeeze, shimmer and roughness drawn.

## Docs

- [x] **ng-033** [P2] Separate `Vec3`'s JSDoc from the module's header comment (10.P2.6)
      orientation.ts:1-6.
      Done 2026-11-29 (freeze): `Vec3` is `hz`'s.
- [x] **ng-034** [P2] Move the `Shimmer` field docs from `MoonParams.shimmer` onto the interface (10.P2.7)
      moon.ts:100-110 vs 223-232.
      Done 2026-11-29 (freeze): the shimmer left.
- [x] **ng-035** [P2] Fix the README: up to four passes, not "one compute pass"; `onReady` in Use; `background` and coverage (10.P2.8)
      README.md:3; "Add the Moon to the sky, don't lay it over" (README.md:160) does not hold with `background: true`.
      Done 2026-11-29 (freeze): README in the family's order.
- [x] **ng-036** [P2] Give one orientation recipe: README topocentric vs site geocentric librations and position angle (10.P2.9)
      README.md:145-150 vs site renderer.ts:119-124.
      Done 2026-11-29 (freeze): the topocentric recipe, in the README and the chapter.
- [x] **ng-037** [P2] Write JSDoc for `createMoonPass`, `MoonMapsOptions`, `EncodeOptions`, `MapFilter`, `wgsl`, and others (8)
      Also `RefractedSunlightOptions`, `EARTH_RADIUS_KM`, `MOON_RADIUS_KM`.
      Done 2026-11-29 (freeze).

## Licenses

- [x] **ng-038** [P2] Add `maps/LICENSE.md` mirroring sternenheer's `data/LICENSE.md` (10.P2.11)
      Done 2026-11-29 (freeze).

## npm

- [x] **ng-039** [P0] Emit declarations for the WGSL chunk, or build one chunk: `dist/index.d.ts` imports a `.js` without a `.d.ts` (10.P0.1)
      `./whitebalance-HaSOt0jZ-BZ9VNx7f.js`: TS7016 for strict consumers without `skipLibCheck`, `wgsl.*` typed `any`
      with it.
      Done 551cacb.
- [x] **ng-040** [P1] Build the map URLs lazily inside the loaders so bundlers emit only what is used (10.P1.9)
      All 24 `new URL("../maps/...")` (maps.ts:186-235, 445-458) are emitted by Vite if present. Verify.
      Done 2026-11-29 (freeze): URLs built when read, the sets pure: `MOON_MAPS` alone bundles to 3.4 KB. A bundler still emits every map of a used set that is on disk.
- [ ] **ng-041** [P1] Add a CI job that packs the package and builds against it, strict typecheck without `skipLibCheck` (10.P1.10)
- [ ] **ng-042** [P1] Publish the whole 512 to 4K maps built on the mirror, as the seen ones (10.P1.12)
      Without them `data maps --whole --size 1k` falls back to a 590 MB NASA download and `sharp`. Needs decision D6.
      2026-11-29 (freeze): not done, an upload; with the roughness out of the tarball, those too.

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

- [x] **ng-043** [P2] The detail strip: some 45 lines in the main shader, two blank bindings, 16 B of uniform, used by nothing: drop or test
      Done 2026-11-29 (freeze): dropped.
- [x] **ng-044** [P2] The default umbra table is written for every pass and `typicalUmbra()` runs at module load: make it lazy
      Audit: `reviews/2026-11-28-illustration-only-features.md`.
      Done 2026-11-29 (freeze): the default table is a literal, made a `Float32Array` on first use.

## From sternzeit's correctness audit

- [x] **ng-045** [P1] Earth's albedo for earthshine: 0.367 "after NASA's fact sheet" against 0.434 on the current sheet; decide and cite
      It sets the earthshine by 18 %. Source: `reviews/2026-11-28-sternzeit-correctness.md`, section 5.
      Done 2026-11-29 (Q-28): 0.434, a full Earth lights the Moon with 15.3 lux; the chapter, the README and `FACTS.md` follow.
- [x] **ng-046** [P1] The drawn Earth shadow uses the same enlargement as sternzeit's lunar eclipses (sz-036)
      Done 2026-11-29 (freeze): the pass takes Earth and the Sun from the radii given, edges to 5 cm.

- [x] **ng-047** [P0] The disc is 0.36 stops (22 %) under the measured Moon from 1.5° to 60° of phase: the map is scaled to an albedo of 0.12 at a phase angle of exactly 0, where the opposition surge peaks, and 0.12 is the albedo without the surge. ROLO carried to 0° gives 0.1555, NASA's sheet V(1,0) -0.08, which is 0.16. One constant, 0.158 (Q-88): done, 0.158
- [x] **ng-048** [P0] Sky and disc disagree: `moonIlluminance` and `moonEV100` follow Allen's law, the disc Hapke's: 0.200 lux drawn against 0.265 metered at 7°, 0.35 to 0.49 stops. The meter follows the disc (Q-88): done, the meter's table is made from the disc's law
- [x] **ng-049** [P0] Earthshine is 0.9 to 1.4 stops too bright if Earth's geometric albedo is 0.24 (Robinson 2026, to be read in the paper) and not the fact sheet's 0.434, which the sheet's own Bond albedo contradicts under Lambert's phase law; Q-28 reopened with pictures at both values (Q-89)
      Done 2026-11-29: 0.242 after Robinson (PSJ 7, 12, 2026: 0.242 +0.005 -0.004 from 0.4 to 0.7 µm), the story of 0.434 at the constant in both packages, in both chapters and FACTS; the night side 0.84 stops dimmer
- [x] **ng-050** [P1] Past 120° of phase the law falls off: 1.1 stops under Allen at 150°, 3.0 at 165°; a gain that holds the integral on the meter's law, after pictures: done, a gain past 132° of phase that holds the disc's light on Allen's curve (1.6 times at 150°, 4.9 at 165°); Rougier 1933 not reached, so that Allen holds to 150° is recalled
- [ ] **ng-051** [P1] Eclipses: the umbra sits at the bright end of what is observed, `typicalUmbra` is 2.7 stops under the integral, two default umbras where one is wanted, no limb darkening of the Sun in the penumbra (Q-90)
      2026-12-14: Q-99 answered: back to clear air as the default (`UMBRA_LIGHT` 1), the falloff with depth stays this task's open part.
      2026-11-29: one default since the freeze; `UMBRA_LIGHT` 0.25 by Q-90, which puts the 2008 photographs two stops off (Q-99). The fault is the falloff with depth: clear air fits the shallow eclipse, deep ones 1.3 to 2 stops bright; one cloud height (8.5 km) mends the level and yellows the copper. To model: a cloud-free share of the limb rising with height. Limb darkening in the penumbra still open
      2026-11-29 (freeze): one default umbra, the integral over the default air, baked; Earth and the Sun from the radii, `topKm` with them. Left: the level (Q-90, `UMBRA_CLOUDS_KM` or `UMBRA_LIGHT`), the Sun's limb darkening.
      2026-12-06 (c61afdb, Q-119): the penumbra takes the Sun's limb darkening, accepted. Left: the umbra's level and its table's even Sun (Q-99).
      2026-12-05: the Sun's limb darkening in the penumbra, `ngSunUncovered`, Hestroffer and Magnan's power law as dunstkreis has it: 0.66 stops darker and 5 % redder 200 km outside the umbra, nothing past 6,400 km; reference `eclipse-partial` moves (18 % of pixels, up to 54 steps), `eclipse-total` by 1 step in 3 % (the old area share's rounding inside the umbra). Left: the level (Q-99), the umbra table still from an even Sun.
- [x] **ng-052** [P0] No reference pictures, no test with maps, shadows, displacement, eclipse or background; CI runs no GPU test: done in part: 15 reference views, the shader's law against a CPU copy at 14 angles, the disc's light golden at five phases; CI still runs no GPU test
- [ ] **ng-053** [P1] Cost and bytes: the pass dispatches the whole target (0.07 to 0.12 ms at 2160p against 0.013 ms for the disc's box), a disc of 1303 px costs 0.55 ms (an anomaly), `encode` takes 0.12 to 0.16 ms of CPU every frame, the README's `refractionTable` recipe 2.6 to 3.0 ms a call; the tarball is 1.43 MB, 645 KB of it roughness maps (out of npm unless used by default); `phaseLaw` alone bundles to 26 KB
      2026-11-29 (freeze): the box built, `encode` 0.010 ms unchanged and 0.04 to 0.15 with a moving camera, the air by dunstkreis' table, the roughness out of the tarball (808 kB), `phaseLaw` alone 2.5 KB. Left: the 1,303 px disc.
      2026-12-05: the 1,303 px disc explained under ng-028; the whole-target dispatch is the display output's, which writes every pixel, the scene output dispatches the box. Left only what moves pixels: owner's.
- [x] **ng-054** [P1] For the freeze plan, four additions from the check (its section 5): the values and meanings of `MOON_GEOMETRIC_ALBEDO`, `createMoonMaps`' `geometricAlbedo`, `EARTH_GEOMETRIC_ALBEDO` and what the meter follows, settled before earthshine becomes a default; the effective radius equal to `refractedSunlight`'s `topKm`, else the air's ring is counted twice; one default umbra; whether roughness ships, before file names freeze
      Done 2026-11-29 (freeze): see the report, section 2.

## After the freeze (2026-11-29)

From `reviews/2026-11-29-nachtgestirn-freeze.md`, section 6.

- [x] **ng-055** [P1] Remake the five references the freeze moved, `eclipse-total` at EV100 3; drop `MOVED` in `reference.spec.ts`, compare alpha in the display views
      Done 2026-11-29: three views moved (earthshine, the two eclipses), all 15 remade, `MOVED` gone, alpha compared
- [ ] **ng-056** [P1] Upload the whole maps to 4K and the roughness maps to the mirror and list them in `assets.json` (ng-042, with what left the tarball)
- [ ] **ng-057** [P2] `memoryBytes` and `report()` (fam-018), `timestampWrites` in `update`, a dials object for `quality`, the shadow map's tolerances as options, `CHANGELOG.md`
      2026-12-05: `MoonPass.memoryBytes` built (ring, shadow map, noise, placeholders; 0 after destroy). Left for the owner: `report()` (fam-018 not approved), `timestampWrites` in `update`, a dials object, tolerances as options, `CHANGELOG.md`.
- [ ] **ng-058** [P2] The site's Moon and stars frames on the contract's order, sky and stars pre-exposed and the finish with night vision in helldunkel's display pass, once hd-041 is built; then `unexposedInputs` and the internal `nightVision` go
- [x] **ng-059** [P2] `relief.comp.wgsl`'s three strip overrides, dead since the detail strip left: remove with the next change to the maps' pipeline
      Done 2026-12-05: the three overrides removed, the strip's wrap and span folded in; all reference pictures with maps bit for bit.
- [x] **ng-060** [P2] The Orientale figure and one eclipse tile differ by up to 4 steps in under 0.2 % of their pixels after the freeze: find why
      Done 2026-12-05 (explained, no fault found): the fixed and generic pipelines and repeated draws are bit-identical under Dawn, on the dev server Orientale differs in 0 pixels between two loads; one ulp of the camera matrix moves 3.5 % of a textured view by up to 12 steps, so the freeze's switch to hz' camera rays covers 4 steps in 0.2 %. The pre-freeze code no longer builds against today's packages, so not proved.
- [ ] **ng-061** [P1] Take helldunkel's `ev100FromLuminance` in place of the own copy with its 1e-6 floor (`src/orientation.ts:221-225`), hd-047's other half; pictures first, the floor may move the meter (`reviews/2026-12-06-library-sync-audit.md`, A1)
- [ ] **ng-062** [P1] E4: `update` records the shadow pass (`src/moon.ts:1011`) but takes no `timestampWrites`; as dunstkreis' `update(params, encoder, { timestampWrites })`
- [ ] **ng-063** [P2] A `tests/readme.spec.ts` as the other packages have: the examples compile and import what exists; the eclipse example at `README.md:163` reads `sunDirection` and `geocentricMoonDirection`, defined nowhere in it
- [ ] **ng-064** [P1] `assets.json`'s hashes do not match five local maps (`moon-height-seen-2k/4k/8k.webp`, `moon-roughness-seen-2k/4k.webp`): find which side is stale before the mirror's upload; `maps/LICENSE.md` says the roughness maps are not shipped while six are in git
- [ ] **ng-065** [P3] Reflow of some 40 lines over 120 columns in `src`, the reason `quality` stays wip
