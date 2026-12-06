# sternenheer tasks

From `reviews/2026-11-28-api-sternenheer.md`; the number in brackets at a task's end is the finding there.

## API

- [x] **sh-001** [P0] Rename the params that share an option's name: `faintStarCount`, `deepStarMagnitude`, `constellationNames` (10.P0.2)
      Freeze, 2026-11-29: one `stars` option; `constellations` a style group; `background` an encode input only.
      `faintStars`, `deepStars`, `constellations` are data in `StarsPassOptions` and a count, a magnitude, a selection
      in `StarsParams` (stars.ts:27/128, 31/130, 33/135). Also `background`: a boolean option (stars.ts:48) and a
      texture in `EncodeOptions` (stars.ts:195).
- [x] **sh-002** [P0] Drop the `starLight` and `milkyWay` multipliers, keep the compensations in stops (10.P0.3)
      Freeze, 2026-11-29: `drawStars`, `drawMilkyWay`; the compensations in stops.
      stars.ts:116-123, multiplied together at 466-467; the site uses the multipliers as on/off only. Off by data
      absence or `drawStars`/`drawMilkyWay` booleans.
- [x] **sh-003** [P0] Move the internals to `./internals` or stop exporting them (10.P0.4)
      Freeze, 2026-11-29: behind `src/internal.ts`, not an entry of the package.
      Partly done 2026-11-28: `PARAMS_SIZE` and `paramsData` are internal. Left public, unsure: `halo*`,
      `deepStarBlocks`. Its `./wgsl` holds only other packages' snippets: sternenheer has no binding-free snippet of
      its own yet, which the fused path will need (`shStarsAt`).
      `paramsData` (typed by unexported `Frame`), `PARAMS_SIZE`, `deepStarBlocks` (returns unexported `Vec3`),
      `haloGrid`, `haloLevels`, `haloLevelWidth`, `haloWeights`, `packedStarColors`, `COMPACT_BLOCK_WORDS`,
      `DEEP_STEPS`, `cellDirection`, `isCompact`, `constellationMask`. Export `Frame` if `paramsData` stays.
      Needs decision D3.
- [x] **sh-004** [P0] Use one default contract with nachtgestirn for `format`, `toneMap`, `background` (10.P0.5)
      Freeze, 2026-11-29: `output`, one `display` group, `format` optional, as dunstkreis.
      Here `format` required, `toneMap` "neutral", `background` true (stars.ts:21, 538, 540); nachtgestirn rgba16float,
      false, false (moon.ts:445-448). Preferably linear, no background, rgba16float. Needs decision D2.
- [x] **sh-005** [P0] Take the Moon's true direction in `occluder.direction` and lift it in compose with `dkAirLifted` (10.P0.6)
      Freeze, 2026-11-29: obsolete: `occluder` is gone, the Moon pass hides the stars behind its disc (`behind`).
      Today the lifted direction (stars.ts:81-83), while nachtgestirn's `direction` is the true one with refraction.
      Needs nachtgestirn's decision D2 on true vs shown directions.
- [x] **sh-006** [P0] Dropped, decided 2026-11-28 (Q-08): the lines stay in the stars pass, see sh-035 (10.P0.7)
      Option 2: run after the final tone map with the same `skyRotation`, view, `air`, `horizonZ`, `occluder`;
      removes 5 params, 3 bindings and 12 uniform words from `StarsPass`. Breaking, so before 1.0. Needs decision D1.
- [x] **sh-007** [P1] Accept a `GPUTextureView` with an explicit size in `encode`, for cube faces, layers and mips (10.P1.2)
      Freeze, 2026-11-29: `StarsTexture`, a texture or `{ view, width, height }`, for the target and the background.
      `encode` calls `target.createView()` (stars.ts:1257).
- [x] **sh-008** [P1] Export `fetchPlanes`, or let the `*FromBuffer` functions take the gzip container directly (10.P1.5)
      Freeze, 2026-11-29: obsolete: the byte-plane loaders left the surface.
      Their docs require it (catalog.ts:112, 133, 264, 335), but it is not exported.
- [x] **sh-009** [P1] Let the loaders accept `string | URL | ArrayBuffer | Response`, not only fetched URLs (10.P1.6)
      Freeze, 2026-11-29: `loadStars` and `loadConstellations` take a URL, a `Response` or the bytes.
      catalog.ts:139, milkyway.ts:289: no bytes, no `Response`, no Node.
- [x] **sh-010** [P1] Default `knee` to `headroom` (10.P1.9)
      Freeze, 2026-11-29: the default `knee` is the display's `headroom`.
      stars.ts:248 vs 40; the site sets `knee: headroom` by hand (renderer.ts:566).
- [x] **sh-011** [P1] Derive the default `capacity` from the star count: 64 for the BSC, 256 with Hipparcos (10.P1.10)
      Freeze, 2026-11-29: by the quality level: 64 to "medium", 256 from "high".
      64 overflows with `faintStars` (stars.ts:543); the site raises it to 256 (renderer.ts:383).
- [x] **sh-012** [P0] Reserve a per-frame `points: { direction, illuminance, color }[]` param for planets in the 1.0 design (10.P1.11); what sternzeit hands over per planet and the proposed B-V colors: `reviews/2026-11-29-sternzeit-planets.md` section 6
      Freeze, 2026-11-29: built: `points`, 64 at most, drawn through the stars' bin pass, without twinkling.
      Leave room in the binning's index bits (stars.ts:352-356) and the splat layout now. Needs decision D5.
- [ ] **sh-013** [P1] Add a CPU helper for label anchors, a J2000 direction per constellation, no text in the library (Constellations)
      The report's recommendation with option 2. Needs decision D1.
- [x] **sh-014** [P2] Default `SH_DITHER` to false in compose.comp.wgsl, as the TS default (10.P2.3)
      Freeze, 2026-11-29: `SH_DITHER` false; dither on by default for an 8-bit target, the family's rule.
      compose.comp.wgsl:37 vs stars.ts:547: a consumer composing `wgsl.compose` gets dither on.
- [x] **sh-015** [P2] Type `loadCatalog`'s parameter `CatalogVariant | (string & {}) | URL` so the hint survives the d.ts (10.P2.4)
      Freeze, 2026-11-29: obsolete: `loadCatalog` left the surface.
      catalog.ts:176.
- [x] **sh-016** [P2] Key `MILKY_WAY_MAPS` `"2k"`, `"4k"`, `"8k"`, as nachtgestirn sizes its maps (10.P2.7)
      Freeze, 2026-11-29: "2k", "4k", "8k".
      milkyway.ts:188: `small`, `large`, `8k`.
- [x] **sh-017** [P2] Add a `pixelRatio` param for `psfPixels` and the line widths, as dunstkreis has (10.P2.9)
      Freeze, 2026-11-29: `pixelRatio` scales the lines' width and gap; `psfPixels` stays in device pixels.
      The site scales the line params by `pixelRatio` but not `psfPixels` (renderer.ts:576-577).
- [x] **sh-018** [P2] Type `loadFaintStars`' result as `PackedStars | DeepStars` (3)
      Freeze, 2026-11-29: obsolete: the loader left the surface.
      At runtime it is a `DeepStars` when compact (catalog.ts:296-300); callers need `isCompact` to see it.
- [x] **sh-019** [P2] Mark `readStars`, `StarImage`, `inspect`, `debug`, `timings` as debug API outside the frozen surface (4)
      Freeze, 2026-11-29: `StarsDebug`, only on `createStarsPassWith` of the internal entry.
      `StarImage` fixes the 48-byte splat layout (stars.ts:228) as API.
- [x] **sh-020** [P2] Make `maxRadius` internal and `threshold` a creation option (5)
      Freeze, 2026-11-29: `threshold` a creation option, the level's by default; the radius internal.

## Quality

- [x] **sh-021** [P2] Write the debug clock's "compose" entry also when `timestampWrites` is given, or document it (10.P2.2)
      Freeze, 2026-11-29: the caller's `timestampWrites` span the call, the first pass to the last; the debug clock is then not resolved.
      stars.ts:1259-1264.
- [x] **sh-022** [P2] Warn when `deepStars` or `faintStars` are given without a `catalog` (4)
      Freeze, 2026-11-29: obsolete with the one `stars` option.
      Silently dropped today (stars.ts:587, 636).
- [x] **sh-023** [P2] Load constellations through the gzip byte-plane container like every other loader (3)
      Done 2026-12-06 (sh-row) in part: `loadConstellations` takes a `FileSource` and reads through `bytesOf` and the same gunzip as `loadStars`, so a missing file or an HTML fallback throws by name and a gzipped file reads; the shipped 12.6 KB file stays plain (a byte-plane container would save some 6 KB). README test and surface snapshot.
      `loadConstellations` fetches a raw `.bin` (constellations.ts:137-141).
- [x] **sh-024** [P2] Confirm zero scratch in the passes with RADV's shader stats, then update the stale uniform-copy memory note (4)
      Done 2026-12-06 (sh-row): RADV shader stats of all 21 pipelines (bin, prepare, place, deep, spread down and up, cells, compose and both line pipelines, scene and display with night vision): scratch 0 in every one, VGPRs 12 to 60, 24 to 32 subgroups per SIMD. The memory note already says so.
      No whole-struct copy of `shParams` remains in `src/wgsl/`.

## Correctness

- [x] **sh-064** [P0] A night metering by the view: weighted to its center, the Moon by its distance from it, and a night that shows the Milky Way
      Built 2026-11-29, uncommitted (`site/src/components/sternenheer/meter.ts`, `renderer.ts`): an analytic meter, the sky by
      dunstkreis' 4,096 meter samples under a lobe around the view's center, the Sun and the Moon by the veil they lay in
      the eye. A full Moon in a 60° view meters 0.32 centered and -1.41 out of the frame, without the old step of 1.4
      stops at the frame's edge; second by second at most 0.004 stops through moonset and sunset. Daylight moves
      too: noon 0.38 stops brighter, dusk up to 0.82 darker than the frame's histogram gave. It reads a private part
      of dunstkreis' light buffer (sh-068). Report: `reviews/2026-11-28-night-tint-and-metering.md`.
      Asked for by Daniel on 2026-11-28. Today's meter holds any moonless night at EV100 -2.5 (`DARKEST_EV100`),
      where the Milky Way practically does not show. His eye: +1 to +2 stops over that "looks always more
      fitting", and the figure by hand at -9 is "a tint too bright". Analytic, no readback; the level of the
      night as one named value, chosen from pictures.
      Decided 2026-11-29: Daniel chose EV100 -6.5 for a moonless night from the sheet `night-levels.png`.
- [x] **sh-065** [P1] Fact check the dark-adapted eye's blue tint: its strength, and whether bright stars keep their color
      Checked 2026-11-29. The rods' color is Jensen's x 0.25, y 0.25, where "the bluest paintings lie", uncalibrated by
      its own source; the paintings' mean is 0.29, 0.28. Two errors: the figure's white balance on the Moon's white
      runs after the eye and doubles the blue (sh-066), and a star's core is capped at white before the eye judges it,
      so at long exposures every star turns the rods' blue (sh-067). The air reddens a white star to 3,400 K at 5°,
      which the eye then erases. Sheet: `tests/reference/night-tint.png`.
      Asked for by Daniel on 2026-11-28: the blue may be too strong, and stars at the horizon should turn
      more orange through the air. Check the extinction's reddening and what the eye's shift leaves of it.

- [x] **sh-025** [P1] Give each `encode` its own uniforms (a small ring), or document one encode per submit (10.P1.1)
      Freeze, 2026-11-29: a ring of 64 frames' uniforms and of deep block lists; `encode` writes no buffer it has bound before.
      Two `encode`s before one submit share the buffer written by `queue.writeBuffer` (stars.ts:1122): cube faces and
      stereo views draw with the second call's params.
- [x] **sh-026** [P1] Dropped, decided 2026-11-28: the lines are light in the sky and keep going through the air and the tone curve (10.P1.3)
      compose.comp.wgsl:171-191. Daniel wants them bent and colored by the air like the stars.
- [x] **sh-027** [P2] Name `CONSTELLATIONS`' "Ser" "Serpens", not "Serpens Cauda" (10.P2.8)
      Freeze, 2026-11-29: "Serpens".
      constellations.ts:79; the lines hold both halves.
- [x] **sh-028** [P2] Make the occluder an antialiased ellipse squeezed by the air, not a hard disc (10.P2.11)
      Freeze, 2026-11-29: obsolete: no occluder.
      compose.comp.wgsl:146; it is the only thing removing stars behind the Moon.
- [x] **sh-029** [P2] Stop pairing the shipped lines with another catalog after `setCatalog` (4)
      Freeze, 2026-11-29: the lines are matched by place to whatever stars are held, at `setStars` too.
      Lines index BSC rows (constellations.ts:113-118): drop or reject them for a foreign catalog.

- [x] **sh-066** [P0] The order of white balance and night vision: the balance before the eye, or none while night vision is on (with helldunkel's display pass)
      Done 2026-11-29 on the site: no white balance while night vision is on; blue over red in the stars figure 3.99 to 2.24 without the Moon. Left: the hero's clouds are composed after the Moon pass' night vision and stay golden by moonlight (Q-53, M3's display step). Report: `reviews/2026-11-29-helldunkel-site-adoption.md`.
- [x] **sh-067** [P0] Each star's share of cones from its own illuminance, before the cap at white: bright stars keep their color at any exposure
      Freeze, 2026-11-29: in display output: `shStarSeen`, each star judged over an eye point spread of an arcminute; composed frames wait for M3.
      Changes the bin and compose passes: measure the cost.
- [ ] **sh-068** [P1] dunstkreis exports its meter samples: their count, their offsets in the light buffer, and each sample's direction (with dk-027)
- [ ] **sh-069** [P0] The site moves to the tiers: `loadStars` and `starsPassOptions` in the renderer and the hero, the lines matched by place, tier 2 under a field of view where tier 1 thins out
      In work since 2026-11-29: Daniel wants to see the tiers on the site before the files are published (Q-37), the next tier loading as soon as its first star would show, with a margin.
      Built 2026-11-29, uncommitted: under dev the figure and the hero load tier 1, then the next when the camera's limit plus 0.5 mag passes its cut (7.5, 9.5); published builds keep today's catalogs. At night every view ends with all three tiers, drawn to V 11.5: the hero's stars 0.65 ms against 0.30, 11.7 MiB against 6.7. Tier 1 goes through the tiles, tiers 2 and 3 through the deep path.
      Committed 2026-11-29 (21da3ac), dev only. Left: publishing the files (Q-37), then `STAR_TIERS` on and the build guard out.
- [ ] **sh-070** [P1] A cited source for the B-V a spectral type stands for, used for Yale's 310 stars without one
      2026-12-06 (sh-row): not FitzGerald 1970 (A0 -0.01, F0 0.32 there against -0.02, 0.30 here). The values at F0, F5, F8, G0, K0, K5 and the giants' G5 to K5 agree with Schmidt-Kaler 1982 (Landolt-Börnstein VI/2b) as recalled, unverified: a look in the book or Allen's settles it.
- [x] **sh-071** [P1] The override list: Betelgeuse's color, Canopus' magnitude and four stars' motions from Yale, where Tycho-2 is saturated or silent; to decide
      Closed 2026-12-06: Q-36 decided it as built, without an override list.
      Decided 2026-11-29 (Q-36): as built, with the tiers' three other choices: tier 2 drawn as tiles, Yale's original checked in, stars without a known motion placed for 2030.

- [x] **sh-072** [P0] The stars' cost has a floor of some 0.33 ms at 2560x1440 whatever their number: find where it goes, and a structure that costs by the stars drawn
      Daniel, 2026-11-29: "0.365 is too much for stars". Asked for: a series from 10,000 stars doubling, with time
      and file size; stars encoded in clusters with offsets local to their tile, in the file and on the GPU; a number
      of stars that grows continuously with the zoom. Also his: the switch to the larger catalogs comes too late and
      pops in. Decided the same day: the tint is the eye's shift alone, once (sh-066); for the stars' own color
      whatever is physically more correct (sh-067); at full night the stars look too bright to him in the hero.
      Done 2026-11-29, a study, no library change. Report: `reviews/2026-11-29-stars-cost.md`.
      Of 0.33 ms for one star at 85 deg: compose 0.20 (the Milky Way 0.06 of it), the spread grid 0.067, binning 0.017, clears 0.046.
      Each star as an additive quad: 0.05 ms for 10,000 stars with an equal picture. Deep stars (0.58 ms at 85 deg) unsolved.
      Encodings by cluster save 9 % of the file and no time. The pop-in: at EV -6.5 the limit at 85 deg is V 12.3, below the whole catalog.
      Prototypes kept in `~/.claude/projects/-mnt-data-Development-himmel/keep/stars-cost-prototypes.tar.gz`.
- [x] **sh-073** [P0] A limiting magnitude that moves continuously with zoom and exposure, the last half magnitude faded in, the Milky Way scaled by the same limit
      Freeze, 2026-11-29: the limit is computed on the GPU from the camera's exposure.
      Cures the pop-in; needs tiers 2 and 3 already at 85 deg at night (7.6 MB, 1.1 ms today). A wanted change against the 85 deg reference: Daniel decides.
      Decided 2026-11-29: the limit is always the camera's, with night vision on or off.
      Built 2026-11-29, uncommitted: `limitingMagnitude`, the pass' `depth` option, the last half magnitude faded by smoothstep on both paths. Its Milky Way rule is sh-080.
- [ ] **sh-074** [P1] The Milky Way sampled by the pass that fills the sky anyway: a snippet the sky's stage calls, or a cube map of the map
      Equal picture in the prototype; 0.05 to 0.06 ms less here for about 0.04 there. Its real cost inside dunstkreis' sky pass is estimated. A compose question (M3).
      2026-11-29: moved into a stand-in sky pass, the Milky Way differs from the compose pass' by up to 1.9 % a pixel, 0.8 steps at EV100 -9; cause not found. To settle before it moves.
- [ ] **sh-075** [P1] Each star's skirt drawn exactly instead of the spread grid: equal picture, 25 MiB and 0.067 ms of fixed cost less
- [x] **sh-076** [P1] Tile-path stars as additive quads in one render pass: 0.05 ms at naked-eye depth, 27 MiB instead of 40; to decide, the library is compute-first
      Before any decision: the 21 reference pictures, and the limit of 8 storage buffers a stage (the prototype asks for 16).
      2026-11-29: Daniel likes the quads and waits for the reference pictures (Q-35); the check runs, with fill rate at its worst cases and the deep stars as quads (sh-077).
      Daniel, 2026-11-29 (Q-35): he prefers one compute path and expects the quads to run into fill rate when zooming in; the check's numbers decide. To try beside it: faster compute by atomics, subgroups or other newer shader features.
      Checked 2026-11-29 (`reviews/2026-11-29-stars-quads.md`): the prototype fails 4 of the 21 pictures, 4K and long exposures; tuned it passes at 1080p, about 30 % faster, but per-star skirts cost 1.7 to 2.9 ms at EV100 -12 and -14 on a wide field. Zooming in is not the problem. Only quads with the skirts left on the spread grid hold everywhere, 6 to 17 % faster without deep stars, which is near noise. A compute path without tiles matches the picture to 0.04 steps and is not faster.
      Closed 2026-11-29 (Q-35): dropped. The quads were a reference measure, never the plan.
- [ ] **sh-077** [P1] The deep stars' cost, 0.58 ms at 85 deg in every variant: quads for them, or their light below the limit handed to the map; untried
      Measured 2026-11-29: 88 % of the deep pass is its atomic adds, 0.085 of 0.717 ms without them. As quads the deep stars are 24 to 41 % cheaper at 85° with an equal picture. Untried in compute: sums in workgroup memory with the deep stars binned by tile, subgroup reductions.
      Measured 2026-11-29 (`reviews/2026-11-29-deep-stars.md`): a gather over 8 by 8 tiles from workgroup memory keeps the picture (0.07 steps) and takes 32 to 55 % off the deep passes at wide fields, nothing at 120° and 1080p, and loses at 10°; 80 to 155 MB more memory. Scatter into workgroup memory and 16 by 16 tiles lose. Subgroups cut 0 to 2 % of a frame. Packing two channels a word is cheaper but noisy. Untried: a per-view sort, dispatch over non-empty tiles only. Q-55.
- [ ] **sh-078** [P2] Streaming: each cell's block runs compressed on their own with an index, so a prefix can be fetched; the cluster encoding (9 % smaller) can wait
- [x] **sh-080** [P0] The Milky Way under the deeper tiers: the whole map scaled by the share drawn darkens the galactic center (Q-51): done by the swap rule per cell of 40 square degrees (Q-51, Q-74), over four tiers (Q-72); `reviews/2026-11-29-milkyway-swap.md`
      Seen 2026-11-29 on the references with all tiers: totals 0.29 to 0.67 of today's at the center, the map at 0.19 everywhere. To do per direction.
      Second round 2026-11-29: the map is NASA's layer of the stars fainter than the catalogs, so it never held the catalog's light; its level is a fit to one band of sky. Prototypes of two per-direction rules with pictures, none in the package yet (Q-51).
- [ ] **sh-081** [P2] Tier 3's arrival hitches the main thread for about 0.2 s (decoding 46 ms, `starsPassOptions` 157 ms): a worker, or in pieces
- [ ] **sh-083** [P0] Publish the four tiers (Q-37): the six files to the assets repository under a new tag, `STAR_TIERS` on, the `unpublished-stars` plugin removed; where `milkyway-cells.bin` goes first (Q-75)
      Q-75 and Q-86 answered 2026-11-29: the cells table and the map go to the mirror too; waits for Q-96 (the mirror's uncommitted changes)
- [x] **sh-100** [P0] NASA's Milky Way map and the cells table out of the npm package, fetched like the tiers (Q-86, Q-75): `files` in package.json, the default source of `createMilkyWay`, `pnpm assets`, CI's data set, README, LICENSE.md with NASA's credit line beside the files, the chapter; out of the box the package draws Yale's stars and no Milky Way
      Done 2026-11-29 (`reviews/2026-11-29-milkyway-out-of-npm.md`): the maps, `milkyway.json` and the cells out of the tarball (33 files and 5.52 MB to 29 and 0.74 MB), `loadMilkyWay` on the tiers' pattern, their license beside them; the files stay in the repository, so the site and CI need nothing new. The manifest for the mirror is in the report (sh-083)
- [x] **sh-084** [P1] A quality level caps the deepest tier fetched (low 1, medium 2, high 3, ultra 4, never by default): proposed in the swap report's section 11, the freeze decides the names
      Freeze, 2026-11-29: `quality` on the pass and on `starTierFor(view, { margin, quality })`: low 1, medium 2, high 3, ultra 4.
- [x] **sh-085** [P2] With all tiers the map is black in 54 % of the calibration band's cells at high and 75 % at ultra, the total 1.4 % and 6.4 % over: Tycho-2's stars past 11.5 are also in NASA's map. Stars only there; the anchor is slightly low
      Cause found by the check of 2026-11-29: not a low anchor. NASA's map holds only the stars past 11.5, the calibration counted it as holding Tycho-2's 8 to 11.5 too, so the swap subtracts light the map never had (Q-85, sh-086).
- [x] **sh-086** [P0] The Milky Way's ledger: the cells' calibration stars are all the tiers' stars from V 6.5 to 11.5, the map's own luminance unchanged; whole sky 100 S10 against 105 by Gaia's counts and 75 today; no black cell; Masana's 75 nW/m²/sr named as what it is, the zenith's starlight under his air (aerosol optical depth 0.2); `MILKY_WAY_BAND` a record of the check or gone; FACTS and three chapter paragraphs rewritten (Q-85)
      Done 2026-11-29 (`reviews/2026-11-29-milkyway-ledger.md`): the sky 100.1 S10 with tiers 1 to 3 and 101.9 with all four, no black cell; the cells file version 2, remade byte for byte by `pnpm data:cells --force`; `MILKY_WAY_BAND` gone; no reference moved (Q-98)
      With it, 2026-11-29: unskip the pin "the sky's whole starlight" in `tiers.spec.ts` (77 S10 today, passes on the check's second cells file); delete `scripts/catalog.mjs` and `data catalog`, which ship without `brightstars.csv` and fail from npm; the chapter's paragraphs to rewrite are listed in `reviews/2026-11-29-sternenheer-hardening.md`, section 5.
- [x] **sh-087** [P1] Yale's catalog alone draws variable stars at their brightest: T CrB at V 2.0 (10.06 in the tiers), Mira 3.04 (6.47), chi Cyg 4.23 (7.94): three magnitudes set at load
      Done 2026-11-29 (`reviews/2026-11-29-sternenheer-hardening.md`): 27 such stars by the catalog's notes and Hipparcos, 13 at Hipparcos' V, 14 left out past 7.96; 9,082 stars. The old catalogs not touched (sh-094).
- [x] **sh-088** [P0] Credits and what ships: NASA's line "Gaia DR2: ESA/Gaia/DPAC" for the map, the constellation lines' source named (the IAU's charts by way of d3-celestial), `brightstars.*` still in `package.json`'s `files` against Q-11; where the map ships (Q-86)
      Done 2026-11-29: both credit lines in five places; the pack had no `data/yale/` (a nested `.gitignore`), now it has, and the CHANGELOG; where the map ships stays Q-86.
- [x] **sh-089** [P1] Numbers stale since the default air changed: the zenith's 0.83 and 0.72 (not 0.87 and 0.77), the horizon's lift 37.4' (not 34' or 35') in README, chapter and FACTS
      Done 2026-11-29: recomputed, 0.829 and 0.723, 37.35'; Canopus' caption too.
- [x] **sh-090** [P1] The rest of the check's ranked list, 20 findings: `reviews/2026-11-29-sternenheer-sota.md`. Among them: one zero point exported, not `SUN_ILLUMINANCE` and `SUN_MAGNITUDE` typed out in four places; `psfPixels`' peak pixel swings from 1.0 to 0.60 with the star's place within a pixel; dither off with an 8-bit target; the deep sums pass WebGPU's default 128 MiB binding beyond 11.2 megapixels; two test pins from outside the package (the counts' table, the sky's total)
      Done 2026-11-29: each of the 20 fixed, filed or waiting, section 4 of `reviews/2026-11-29-sternenheer-hardening.md`; the counts pinned, the sky's total prepared and skipped until sh-086.
- [x] **sh-082** [P2] Under dev the catalog buttons "Hipparcos" and "Tycho-2" now do the same; one goes or both are renamed (with the UX batch)
      Done 2026-11-29: under dev the group offers Yale alone and the tiers, one pressed at a time.

## Composable

- [x] **sh-030** [P2] Wrap the bundled `dk*`/`hd*` snippets under `sh` with `prefixed`, or document the collision (10.P2.14)
      Freeze, 2026-11-29: `./wgsl` holds `hz` alone.
      A consumer who also concatenates dunstkreis' or helldunkel's snippets gets duplicate declarations
      (wgsl/index.ts:18-19).
- [x] **sh-031** [P2] Accept a CPU refraction table besides dunstkreis' GPU air texture (7)
      Freeze, 2026-11-29: obsolete (Q-19): the air is dunstkreis' texture.
      Without dunstkreis there is no way to feed refraction or extinction; the air texture's layout is private.
      Needs decision D4.
- [ ] **sh-032** [P2] Add a depth or mask input so a rasterizer drawing the sky last can skip covered pixels (7)
- [ ] **sh-033** [P2] Add an additive-into-target mode without a second texture (7)
      Needs read-write storage of rgba16float (texture-formats-tier1/tier2) or a render pipeline with blending.
- [ ] **sh-034** [P2] Add a Milky-Way-only lookup function or cube bake for image-based lighting (7)

## Scalable

- [x] **sh-035** [P0] Constellation lines cost nothing when off: no buffers, no pipeline, compiled out of the compose shader (10.P1.4)
      Daniel's condition for keeping them in the pass (Q-08). Today the line buffers (0.98 MB at 1440p) and the
      pipeline always exist, and compose carries the bindings and a branch. An override compiles the lines out;
      check with `report()` and RADV's shader stats that off equals a build without them. And nothing in the bin
      or compose design may exist for the lines' sake: they reuse the stars' tiles or bring their own.
      stars.ts:573-576, 611, 758-770, 924-929: about 1 MB at 1440p and one pipeline compile when off.
      Done 2026-11-28 (6b5980b): the lines have their own uniform and a compose variant appended only for
      their pipeline; nothing of them is created until a frame draws them, and a frame without them frees their
      buffers. At 1440p, off: 17.0 MB where it was 18.0 to 18.3 MB, one pipeline fewer. Pictures with and without
      lines differ by 4.8e-7 at most, the noise of summing order. A test checks that off leaves no line buffer,
      pipeline, binding or identifier. Open: the first frame with lines compiles two pipelines synchronously, a
      stall once (sh-056); RADV's shader stats not compared.
      Moot with option 2. Needs decision D1.
- [ ] **sh-055** [P1] Constellation lines dimmed and colored by the air, as the stars are: today they are bent but not attenuated
      Decided 2026-11-28 (Q-08): the lines are light in the sky. Changes the pictures with lines on.
- [ ] **sh-056** [P2] Compile the lines' pipelines ahead where the caller knows lines will come: an option or `prepareLines()`
      2026-12-06 (sh-row): compiling ahead when `constellations` is given would break sh-035's rule (no line pipeline until a frame draws lines); needs an option or `prepareLines()`, the owner's.
      Today the first frame that draws lines compiles two pipelines synchronously.
- [ ] **sh-036** [P1] Rerun the bench so `bench.json` holds every row of `BUDGET_ROWS`, before quoting 1.0 numbers (10.P1.12)
      Missing: `halo`, `faint`, `milkyway`, `twinkle`, `lines`, `1440p`.
- [x] **sh-037** [P2] Close the decoded `ImageBitmap` in `loadMilkyWay` after upload (10.P2.5)
      Done 2026-12-06 (sh-row): closed in `finally`; the README test counts the close.
      milkyway.ts:295-299.
- [x] **sh-038** [P2] Cache bind groups by resource identity instead of creating them per pass and halo level each frame (10.P2.6)
      Done 2026-12-06 (sh-row): bind groups kept by what they bind, views one per texture; under Dawn at 2560x1440 medium, update and encode 0.30 to 0.15 ms once the ring's 64 slots come round (A/B interleaved), GPU equal, references unmoved. A test pins it.
      Check of 2026-11-29 (finding 17): `update` and `encode` take 0.20 to 0.29 ms of the CPU under Dawn, as long as the GPU's floor at 1080p.
      stars.ts:865, 1151, 1202, 1236, 1255.
- [x] **sh-039** [P2] Skip the deep pass after `setCatalog(null)` (10.P2.12)
      Checked 2026-12-06 (sh-row): already so, `setStars(null)` frees the deep stars and `encode` runs the deep pass only with them.
      stars.ts:1207-1228; compose discards its sums.
- [ ] **sh-040** [P2] Keep tile buffers across alternating target sizes instead of reallocating on every change (6)
      stars.ts:903-932.
- [ ] **sh-041** [P2] Skip the halo pyramid when no star crossed the knee (6)
- [ ] **sh-042** [P2] Add a sky-only compose path without the background read, if the 1.0 budget is set below 0.3 ms (6)
      Needs decision D8.

## Tests

- [ ] **sh-079** [P1] Trim the tests for 1.0: the reference pictures (652 MB on disk, git-ignored, 21 views) down to the manifest's numbers or a few small views; `reference.ts` (688 lines) and `variants.spec.ts` kept only as far as they guard the release
      Daniel, 2026-11-29: good while the stars are worked on, out of proportion to keep. In git the tests are 3,519 lines beside 3,511 of source, like sternzeit's. After the freeze (M5).
- [x] **sh-043** [P2] Add GPU contract tests: `background: false` alpha 0, `occluder`, two encodes, size changes, `destroy` (9)
      Freeze, 2026-11-29: `tests/contract.spec.ts`.
- [x] **sh-044** [P2] Add GPU tests for constellation lines, tone curves, `setCatalog` and `debug` timings (9)
      Done 2026-12-06 (sh-row): `tests/finish.spec.ts`: display output against helldunkel's display pass for every tone curve, with and without a white balance, within one 8-bit step; `timings()` and `inspect().milliseconds` name the passes that ran, null without "timestamp-query". Lines and `setStars` were covered (lines.spec.ts, contract.spec.ts).

## Sources

- [x] **sh-045** [P2] Cite Moffat 1969 for the halo profile (10.P2.13)
      Freeze, 2026-11-29: in the README's references and at `spreadWeights`.
      stars.ts:309-314.

## Docs

- [x] **sh-046** [P2] Fix the README's PSF floor (0.6 px, README.md:21) and the ESA download sizes (mirror first, README.md:119) (10.P2.10)
      Freeze, 2026-11-29: README rewritten in G2's order.
      The CLI fetches 1.3 MB and 26 MB from the mirror; 15 and 200 MB apply only with `--build`.
- [x] **sh-047** [P2] Correct the README's "lines the same at any exposure": they pass white balance, dark adaptation, tone curve (8)
      Freeze, 2026-11-29: README rewritten.
- [x] **sh-048** [P2] Add the `ev100: UNIT_EV100, displayEV100: ev100` pairing to the README for a renderer that exposes later (5)
      Freeze, 2026-11-29: README, "Use", `displayEV100`.
- [x] **sh-049** [P2] Write JSDoc for `createStarsPass`, `StarsPassOptions`, `EncodeOptions`, `Rgb`, `SUN_MAGNITUDE`, `wgsl`, `capacity` (10.P2.1)
      Checked 2026-12-06 (sh-row): every declaration of `dist/index.d.ts` has JSDoc but `Rgb`, which is reisszeug's `hz.ts`.
      Also fix `update`'s doc (stars.ts:206): it takes the parameters over, `encode` writes them.

## Licenses

- [ ] **sh-050** [P1] Settle `data/hipparcos.csv` in the public repo and the built ESA files on the mirror (CC BY-NC 3.0 IGO) (8)
      Allowed non-commercially with credit; `data/LICENSE.md` states the terms. Needs decision D6.
- [x] **sh-051** [P1] Settle the Yale BSC's "not redistributed altered" against the compact file and the 310 filled-in B-V values (8)
      Closed 2026-12-06: decided by Q-11, the unaltered catalog ships and is read at load (sh-057); the files left in git are as-008.

## npm

- [x] **sh-052** [P0] Emit declarations for the WGSL chunk, or build one chunk: `dist/index.d.ts` imports a `.js` without a `.d.ts` (10.P0.1)
      Done 2026-11-28 (551cacb): in a declaration a `.wgsl` import resolves to a string declaration, so no d.ts imports a chunk; `tests/dist-types.spec.ts` in every package typechecks a consumer of every entry with `skipLibCheck: false`.
      `./spiral-D4xOWLua-BDfb0zYx-C-6T8guX.js`: TS7016 for strict consumers without `skipLibCheck`, `wgsl.*` typed
      `any` with it.
- [x] **sh-053** [P1] Build asset URLs lazily inside the loaders, or one module per asset family, so bundlers emit only what is used (10.P1.7)
      Freeze, 2026-11-29: the URLs are `/* @__PURE__ */` constants.
      Vite emits every `new URL("../data/...", import.meta.url)` present at build time: Tycho (26 MB), the 8K map
      (18.5 MB), ESA files (catalog.ts:170-173, 289-292, 425-428; milkyway.ts:188-197). Verify with a Vite build.
- [ ] **sh-054** [P1] Add a CI job that packs the package and builds a minimal Vite app, strict typecheck without `skipLibCheck` (10.P1.8)

## Decisions for Daniel

1. Constellations: keep them in `StarsPass` (option 1), a separate pass (option 2), or site only (option 3)?
   Recommended: option 2 with the data exports kept and a CPU helper for label anchors, since it fixes the overlay
   semantics and is breaking, so it has to happen before 1.0.
2. One default contract for both packages: compositor first (linear rgba16float, no background, no tone map) or
   tone-mapped canvas first? Recommended: compositor first, as a compositing renderer wants.
3. Internals: a `./internals` subpath (semver-exempt) or unexported? No recommendation.
4. Air input: keep dunstkreis' GPU air texture as the one contract, or also accept a CPU refraction table as
   nachtgestirn does? Recommended: also accept a CPU table, since otherwise a renderer without dunstkreis cannot lift or
   dim stars.
5. Planets for 1.0, or reserve the hook only? Recommended: reserve the hook only, since adding the points later is not
   breaking if the binning and splat layout leave room.
6. ESA data: keep `hipparcos.csv` in the public repo and built ESA files on the public mirror, or build only from
   HEASARC? No recommendation.
7. Yale BSC "not redistributed altered": are the recoded compact file and the B-V fill acceptable, or ship
   `catalog.dat`-faithful data plus a converter? No recommendation.
8. Accept about 0.3 ms at 1440p for the chapter sky plus a small Moon as the 1.0 budget, or set a lower target that
   needs a sky-only compose path? No recommendation.

## The Yale catalog's terms

Decided 2026-11-28 (Q-11): the original goes out unaltered and everything else is derived from it.

- [x] **sh-057** [P1] Yale as the fallback for commercial use: read from the catalog's unaltered file at load, `catalog.gz` and its ReadMe ship, nothing derived does
      Done 2026-11-29, uncommitted: `parseYale` reads the unaltered `catalog.gz` in 20 ms, 9,096 stars; all rows of
      `brightstars.csv` equal the parse. Open: checking the 574 KB file in so it ships, and a cited source for the
      colors of the 310 stars without B-V (sh-070).
      Decided 2026-11-28: the stars are Tycho-2's (sh-062), under ESA's non-commercial terms; Yale's 9,110 stay
      as the option for who may not use those, until the license question is taken up again after the release.
      The ADC's terms allow the original files with a program, credit kept, and no altered copies. So the altered
      copy may only come to be on the machine that draws: the loader fetches the original (9,110 records of 197
      bytes, 1.8 MB raw, some 0.6 MB gzipped, to measure) and parses it, a few milliseconds to measure, kept in
      the browser's own cache if that pays. An app that embeds the library serves the same unaltered file, so
      nobody down the line redistributes an altered one. `brightstars.csv` and both `brightstars*.bin.gz` leave
      the repository and the tarball; `data bright` still makes the compact form for a machine's own use, with
      the note that publishing it needs the authors' leave. Check that the stars drawn are the same.
- [x] **sh-058** [P1] Dropped 2026-11-28, no letters for now: Ask Yale's observatory for leave to ship the compact binary; with it the 89 kB form is the default again
- [ ] **sh-060** [P3] After the release, when Daniel takes the license up again: ask ESA for leave to ship a reformatted Hipparcos subset in an MIT package, credited "Credit: ESA"
      Its archive terms name the way: data.licences@esa.int. With it the 118,218 stars ship in the package and
      Yale is not needed. Checked 2026-11-28 (`reviews/2026-11-28-star-catalog-terms.md`): ESA's CC BY-NC 3.0 IGO
      on Hipparcos and Tycho-2 is confirmed and recent (2024 to 2025), Gaia DR3 is under it too since 2025, and no
      catalog reaches magnitude 8 to 9 with V and B-V without ESA's data: SKY2000 and the USNO catalogs take
      their bright stars from Hipparcos and Tycho. Claude drafts the letter, Daniel sends it.
- [ ] **sh-061** [P2] Tier 1 also as an npm data package under CC BY-NC 3.0 IGO, for one install
      As Celestia labels its `stars.dat`. Keeps the MIT package clean and gives the 118 thousand stars without a
      build step; who uses it commercially asks ESA. Needs Daniel's word (Q-11).

## Figure-only cost

- [ ] **sh-059** [P2] `inspect`, `timings` and `readStars` are 3 KB that cannot be shaken out: fold into the family's report and timer (fam-018)
      Audit: `reviews/2026-11-28-illustration-only-features.md`.
- [x] **sh-062** [P0] One source for every star: Tycho-2 with its first supplement, cut by magnitude into three tiers that add up
      Package side built 2026-11-29, uncommitted: `scripts/stars.mjs` from the unaltered sources in 10 s, byte-identical
      on a second run; 45,973, 357,674 and 1,501,268 stars to V 8, 10 and 11.5; files of 0.4, 1.6 and 5.6 MB;
      `loadStars`, `starsPassOptions`; 11 tests. At 2560x1440 and 85°: tier 1 0.365 ms against today's 0.405, tiers
      1 and 2 0.719, all three 1.376 against 1.914 with today's Tycho. Left: the site's move (sh-069), the Milky
      Way's calibration per tier, the override list, publishing the files.
      Decided 2026-11-28 (Q-11). Today's three catalogs overlap by
      subtraction and the middle one is uneven: Yale and Hipparcos together are complete to magnitude 8 (41,127
      stars), then thin out (83,024 under 9 where the sky has some 120 thousand; 107,781 under 10 where it has
      some 340 thousand), and Hipparcos' file carries no proper motions. Tiers, cumulative, sizes at the compact
      format's 5 bytes a star gzipped: to V 9.0, some 120 thousand, 0.6 MB, for views of 40 degrees and wider at
      4K; to V 10.5, some 550 thousand, 2.8 MB, for 20 to 40 degrees and long exposures; all 2.5 million, 12.5 MB,
      below 20 degrees. Counts beyond 8 are from the literature: the build gives the exact ones. V and B-V from
      BT and VT by ESA's formulas; the stars brighter than VT 1.9 come from the supplement. Yale leaves, the
      constellation figures are matched anew. Check what the cut does to the Milky Way map's calibration, which
      stands for the stars no catalog tier draws. The license is ESA's for all of it; the README says what a commercial user does (sh-057, sh-060).
      Designed 2026-11-28: `reviews/2026-11-28-star-tiers-design.md`, with counts from the real data. To V 9.0
      131,085 stars, to 10.5 586,700, all 2,557,763; files 0.81, 2.27 and 9.72 MB. One order for all tiers: by
      cell, brightest first, blocks of 64; a tier file is a run of whole blocks per cell. The first 25,024 stars
      carry proper motion. Corrections to the plan: the Hipparcos table stays a build input, since the supplement
      has no colors for the brightest stars (Sirius would be Sun-colored), 351 naked-eye stars lack a motion in
      Tycho-2, and four naked-eye stars are in neither file; an override list for some 24 of the very brightest;
      6,541 pairs share one mean place; beyond V 11.5 Tycho-2 overlaps NASA's map. The Milky Way's calibration
      is tied to the files that leave: the design scales the map by the stars drawn, and today's picture with
      Tycho-2 loaded holds 146 % of the anchor. Binning tier 1 every frame would be some 0.08 ms at 1080p; with
      block lists by view and exposure about 0.045 to 0.05 ms. Decided 2026-11-28: the cuts are V 8.0, 10.0 and
      11.5, in place of the design's 9.0, 10.5 and all. Open with Daniel: Q-21.
- [x] **sh-063** [P0] Reference pictures of today's stars and Milky Way, before anything changes: fixed views and moments, kept for comparison
      Daniel's bar, 2026-11-28: faster is welcome, worse is not. Wide, 40 and 10 degrees, with and without the
      air, by night and in twilight; the comparison and its tolerance as a test. Before sh-062 and co-034.
      Done 2026-11-28, uncommitted: 21 pictures at 1920x1080 in `tests/reference/` (git-ignored, 603 MB, the
      manifest in git), `pnpm --filter @himmelszelt/sternenheer reference`, compared in `test:gpu` (a repeat
      differs by 1 step of 16 bits at most), expectations for wanted differences (total light, no darker, bright
      stars), a contact sheet. Finding: at the site's metered night, EV100 -2.5 by `DARKEST_EV100`, the stars
      figure and the hero show the Milky Way practically not at all; the look with the Milky Way is the figure
      with metering off, at -9 (pictures 11 to 18). Daniel to say which look is the bar. SDR only: the hero's
      HDR headroom is not in the set.
- [ ] **sh-082** [P1] The reference pictures' `figure` and `manual` looks (01 to 07, 11 to 18) still carry the doubled blue: move them to night vision without white balance, shown before and after, with the freeze
- [x] **sh-091** [P0] After Q-84: the 18 display reference pictures remade once, together with the move to `hzCameraProject` and `hzCameraRay` and the one zero point in WGSL (today 2.6e-5 apart from the exported one), since each of the three moves every reference
      Done 2026-11-29: the passes call `hzCameraRay` and `hzCameraProject` (the struct by value costs nothing: 0.254/0.285/0.279 ms before and after), WGSL's zero point comes from the exported one, `DISPLAY_MOVED` gone, all 21 views remade; the largest display move 1.25 of 255, the light's totals within 5.5e-5
- [ ] **sh-101** [P2] The Milky Way's mip level hangs on the f32 difference of two nearly equal rays: at a 10° field single pixels move by up to 8e-3 when the compiler merely rearranges the ray's arithmetic (mean 7e-6). Take the level from the camera's pixel angle instead
- [ ] **sh-092** [P1] Left by the freeze: quality "low" without the split of tiles and sums, `memoryBytes`, the chapter's prose (still the old catalogs' story), the CHANGELOG, the raster and hero benches rerun on the new API
      2026-11-29 (`reviews/2026-11-29-sternenheer-hardening.md`): `memoryBytes`, the CHANGELOG, the prose and both benches done; quality "low"'s split left.
- [ ] **sh-093** [P1] GPU tests in CI on Mesa's llvmpipe (`mesa-vulkan-drivers`): 67 pass in 1.5 min here, 22 fail: the 21 references fail by float differences (1.1e-4), one exact zero in the swap rule's test reads 6.8e-7. M
- [ ] **sh-094** [P2] The old catalogs (`brightstars.*`) still draw Yale's variables at maximum, on the published site and in 13 references (Mira in 01, 08, 09, 16): goes with sh-086, or with the remake of sh-091. S
- [ ] **sh-095** [P2] The map read between texels in logarithms, a geometric mean up to 6 % dark between texels a factor 2 apart, magnified only: four fetches decoded before the blend, or leave (check's finding 15). S
- [ ] **sh-096** [P2] The stars stage 1.135 times its pre-freeze rows in the raster bench (1.05 to 1.21), and the hero's compose pass 0.25 and 0.29 to 0.36 and 0.46 ms with the stage equal: an interleaved A/B of the two dists. S
- [x] **sh-097** [P1] Yale's files ship only where `data/yale/` exists when packing, and `pnpm assets` does not fetch them: onto the mirror with sh-083 and into `assets`, or a pack check that fails without them. S
      Done 2026-11-29: a `prepack` check fails without `data/yale/`; the fetch by `pnpm assets` goes with sh-083, once the mirror holds Yale's release
- [ ] **sh-098** [P2] `sternenheerRequirements` sizes the deep sums for a 16:9 target of `outputSize`; a square or tall one needs more: say so, or take width and height. S
      2026-12-06 (sh-row): said so in `outputSize`'s JSDoc. Taking width and height changes the family's shape of `outputSize` (owner).
- [ ] **sh-099** [P2] The Sizes table, the colors' bars and the costs figure still measure the old catalogs: onto the tiers, with their text and FACTS rows. M
- [x] **sh-102** [P1] The `air` input is `{ texture, horizon }` here and `{ texture, table }` in nachtgestirn since its freeze: take the table too and read `table.horizon`, so one object serves both passes
      Done 2026-11-29: `air` is `{ texture, table }`, `AirTable` re-exported from dunstkreis; the GPU gets the same values
- [x] **sh-103** [P1] A whole-sky frame shows 13.1 S10 of star light at EV100 -9 where tier 1 holds 23.9 (19.3 at EV100 -2): find where the stars' drawing loses light (the knee, the spread, the cut-off) and whether it is wanted
      Done 2026-11-29 (`reviews/2026-11-29-stars-light.md`): the budget measured stage by stage. A defect, fixed: a star off the axis showed the cosine of its light (the pixel's solid angle), 15 % over the sky; a conservation test holds one star within 1 %; all 21 references remade (Q-100). Wanted: the limit's fade, 7 %, which the map carries. Open: the spread's curve (sh-106, Q-101)
- [ ] **sh-104** [P2] The map's unit against the counts: 4 % low (18 % high to 10 % low by region), 19 % low by its own stars' photometry; look again once the references are remade on the tiers
- [x] **sh-105** [P2] `STAR_FILES` is typed `any` in the declarations: one line, moves the surface snapshot
      Done 2026-12-06 (sh-row): typed `{ readonly [tier in StarTier | "yale"]: URL }`; surface snapshot taken over.
- [x] **sh-106** [P1] The spread's log curve takes 28 % of the stars' light over the sky at EV100 -9 (14 % at -6.5, 1 % at -2; 45 to 89 % in 10° fields): linear in scene output and the curve a named dial for the display, then the spread store's clamp at 6e4 for the brightest stars (Q-101)
      Done 2026-12-05 (`reviews/2026-12-05-stars-curve.md`, Q-109): the spread light linear in both outputs, the curve the param `spreadKnee` (Infinity by default, 0.25 today's look, within one 8-bit step); the grid stores each level at its own scale, a point up to 6.7e7 times display white. Tier 1 keeps 99.9 % of its drawn light over the sky and in Orion's belt at EV100 -9, -6.5 and -2 (was 61, 81, 98 % and 6, 17, 60 %); GPU time unchanged within 2 %; all 21 references remade. Open: the site's `starpatch.ts` and `passes.ts` still undo or redo the old curve on the CPU
- [ ] **sh-107** [P1] Two site files still hold the old 0.25 curve of the spread (sh-106): `site/src/components/sternenheer/starpatch.ts` undoes it and so over-counts the light it reports, `passes.ts` draws the spread grid darker than the frame; both take `spreadKnee` from the params
- [x] **sh-108** [P1] Bright stars show square white centers: the spread grid's finest level has texels of 2 pixels. Try drawing the innermost spread per star in the compose pass instead; before and after pictures and the pass' time on a card (stars may never look worse). The 2 by 2 blocks of the cores, 0.6 pixels wide, are a second question: a wider core dims faint stars
      2026-12-05: the square centers fixed, not committed, waits for Q-117 (`reviews/2026-12-05-star-squares.md`); then the 20 references are remade. The cores' 2 by 2 blocks stay open.
- [x] **sh-109** [P3] Display output with night vision judges the deep stars' light twice (older than sh-108); scene output, which the site uses, is not affected
      2026-12-06 (sh-row): cause found, the deep sums count into the rest the pixel's eye judges again (`compose.comp.wgsl`, `stars` lacks `deep`); the one-line fix moves references 14 and 15 (up to 12,473 of 65,535 steps darker, 785k and 384k pixels): before and after in the scratch folder `sh-row/sh109/`. Not applied, for the owner's look.
- [ ] **sh-110** [P2] The site's picture of the spread grid's levels (`site/src/components/sternenheer/passes.ts`) lacks the finest level's share since sh-108: draw it from the stars or say so in the caption
- [ ] **sh-111** [P1] `data/README.md` ships in npm and still describes `brightstars.*` with `loadCatalog` and `loadFaintStars`, both removed: rewrite it for what ships and what is made
- [ ] **sh-112** [P3] Reflow of some 50 lines over 120 columns in `src`, the reason `quality` stays wip
