# dunstkreis tasks

Frozen 2026-11-29 (`reviews/2026-11-29-dunstkreis-freeze.md`, branch `freeze/dunstkreis`): what is ticked below was done in
that pass, or closed there as answered or moot (dk-010, dk-012, dk-014, dk-019, dk-021, dk-023, dk-031, dk-033, dk-050).
Open: dk-024, dk-032, dk-035, dk-043, dk-048, dk-051.

From `reviews/2026-11-28-api-dunstkreis.md`; the number in brackets at a task's end is the finding there.

## API

- [x] **dk-001** [P0] Keep the 15 internal shaders and layouts private in `./wgsl`, export only binding-free snippets (10.P0.1)
      Done 2026-11-28: public snippets through `./wgsl` only, the rest in `src/wgsl/internal.ts`.
      `wgsl/index.ts:63-89`. Public stay atmosphere, common, lut, sampling, raymarch, scattering, aerial, air, seeing,
      shimmer, sun, camera. Exporting the rest freezes `DkSkyParams`, the bindings and 22 override names.
- [x] **dk-002** [P0] Remove `export * as wgsl` from the main entry, WGSL only from `./wgsl` (`index.ts:152`) (10.P0.2)
      Done 2026-11-28: public snippets through `./wgsl` only, the rest in `src/wgsl/internal.ts`.
      Pulls every shader string into a CPU-only import. The site's 7 files that use it switch to `./wgsl`.
- [x] **dk-003** [P0] Put the CPU air functions in one argument order, `(model, observerHeightM, ...)` (`refraction.ts:431-505`) (10.P0.3)
      `apparentDirection`, `refractionAngle`, `airTransmittance`, `lightThroughAir`, `airTable` (`air.ts:127`) use three
      orders today. Name the parameter `observerHeightM` as the pass does.
- [x] **dk-004** [P0] Clamp the observer height to 1 m inside the CPU twins, as the pass does (`refraction.ts`, `air.ts`) (10.P0.3, 10.P1.6)
      The site then rarely needs `clampObserverHeight` (12 files call it).
- [x] **dk-005** [P0] Pick one default per switch and derive `DEFAULT_FEATURES` and the WGSL defaults from it (10.P0.4)
      `dither`: false in `sky.ts:287`, true in `quality.ts:79` and `features.wgsl:14`. Aureole: 0.05 in
      `quality.ts:149`, 0.0 in `common.wgsl:22`. Dither on for 8-bit formats, off for float ones, as the site does
      (sec. 5).
- [x] **dk-006** [P0] Replace the four light readback promises with one `readLight()` over one staging buffer (`sky.ts:587-752`) (10.P0.5)
- [x] **dk-007** [P0] Move the ground grid to the site: `groundgrid.ts`, `wgsl.groundgrid`, `wgsl.groundgridlayer` (`index.ts:144-146`) (10.P0.6)
      Only the site's flight figure uses it.
      Reversed 2026-11-29 (Q-47): the ground grid stays public, as a pass of its own. What is left of this task is its place in the API and its docs.
- [x] **dk-008** [P0] Drop or keep the re-exported helldunkel and rundbild values (`index.ts:43-47`, `wgsl/index.ts:58-59`) (10.P0.7)
      Dropping them after 1.0 is breaking; nobody imports them from dunstkreis. Needs decision D2.
- [x] **dk-009** [P1] Narrow `SkyPassOptions.format` to a literal union like the cube's, and validate the shimmer's (10.P1.10)
      `sky.ts:38`, `shimmer.ts:86`.
- [x] **dk-010** [P1] Move debug fields into `debug: { grid, ink, pixelRatio }` (`pass.ts:80, 106`, `sky.ts:66`) (10.P1.11)
- [x] **dk-011** [P1] Use one off value per kind, `false` for features and `0` for quantities; `sunDiscCeiling: 0` for none (10.P1.12)
      `pass.ts:114` is the one nullable switch.
- [x] **dk-012** [P1] Lower the default `autoExposureRange` floor of 4 so moonlight can be metered (`sky.ts:201`) (10.P1.14)
      The site uses [-10, 20]; tie it to `moonlight` or change it by default, after PLAN's exposure curve.
- [x] **dk-013** [P1] Default the shimmer pass' camera to the sky pass' valid camera, not zeros (`shimmer.ts:139`) (10.P1.15)
      Zeros give NaN rays.
- [x] **dk-014** [P2] Rename `wgsl.exposure`, which is the meter's shader, to `meter`, if it stays public (10.P2.3)
- [x] **dk-015** [P2] Hide `MULTI_SCATTERING_LOG2_OFFSET`: decode in `readTexture` or a `decodeMultiScattering` helper (`luts.ts:19`) (10.P2.5)
- [x] **dk-016** [P2] Take the target second in every `encode`, also in shimmer (`shimmer.ts:104`) and the cube (`pass.ts:218`) (10.P2.8)
- [x] **dk-017** [P2] Give `SkyCubePass` and `AerialPerspectivePass` a `destroy()`, or document they die with the sky pass (10.P2.9)
      `pass.ts:151, 216`.
- [x] **dk-018** [P2] Move the spectral and seeing research functions to a `./research` subpath or mark them `@internal` (10.P2.10)
      `fitSpectrumToRgb`, `rgbOfSpectrum`, `skySpectrum`, `rayleighAt`, `turbulenceWind`, `zenithTilt` and others listed
      in sec. 4. Needs decision D5.
- [x] **dk-019** [P2] Set the `autoExposure` default per the decision; `ev100: 14` shows a newcomer's dusk black (`sky.ts:200`) (sec. 5)
      Needs decision D3.
- [x] **dk-020** [P2] Type the camera matrix one way: `Float32Array` (`pass.ts:53`, `shimmer.ts:36`) vs `ArrayLike<number>` (sec. 3)
- [x] **dk-021** [P2] Reserve a sky-view filler option name now, for example `skyView: "hillaire" | "bruneton"` (sec. 11)
      Needs decision D7.
- [x] **dk-053** [P0] The debug overlay becomes the sky grid, public: `debugGrid` renamed, the twin of the ground grid, with finer altitude and azimuth lines as the field of view narrows (Q-47)
      Today: altitude lines every 10 degrees, the compass directions and a mark where the Sun truly stands. In the freeze pass.

## Quality

- [x] **dk-022** [P2] State air dispersion once: keep `AIR_CHANNEL_DISPERSION`, derive `AIR_DISPERSION` and `DK_AIR_DISPERSION` (10.P2.1)
      `shimmer.ts:10-12`, `air.wgsl:25`.
- [x] **dk-023** [P2] Drop the unused `scatteringWithQuality` (`wgsl/index.ts:98`) (10.P2.2)
- [ ] **dk-024** [P2] Move the `dkHash*` functions of `seeing.wgsl:30-49` to reisszeug, prefixed `dk` at build (10.P2.4)
      Prepared 2026-12-05, not applied: `rzHash` is taken by hash.wgsl's pcg3d, so `dkHash` becomes `dkHash1`, which breaks sternenheer's `bin.comp.wgsl` (`dkHash(seed)`, under edit by another agent). Patch and steps in `reviews/2026-12-05-dunstkreis-row.md`.
- [x] **dk-025** [P2] Drop `DEFAULT_QUALITY` or derive it, it repeats `DEFAULT_TEXTURE_CONFIG` (sec. 4)

## Correctness

- [x] **dk-026** [P1] Fix the understated limits in `requirements.ts:205-210` and add a test (10.P1.1)
      Bindings per group 9 (`sky.comp.wgsl:22`), sampled textures 5, storage textures 2
      (`aerialvolume.comp.wgsl:19-20`).

## Composable

- [x] **dk-027** [P0] Document a fixed `lightBuffer` layout: final exposure, EV100, Sun, Moon and sky irradiance in RGB lux (10.P0.5)
      `pass.ts:241-275` mixes RGB lux with spectral sky irradiance and holds the meter's raw log2 luminance, so later
      passes redo the clamp and compensation or read `meteredEV100()` back a frame late.
- [x] **dk-028** [P1] Expose `apparentSunDirection` and `apparentMoonDirection` on `SkyPass` (`sky.ts:584`) (10.P1.4)
      The site traces them again (`site/src/components/dunstkreis/sky.ts:240`).
- [x] **dk-029** [P1] Export `skyCamera({ forward, right, up, fovY, aspect, fisheye })` and `projectDirection` (10.P1.5)
      Returns `{ inverseViewProjection, projectionDistance }`; replaces 5 site copies, `projectDirection` twins
      `dkProjectRay`.
- [x] **dk-030** [P1] Export one `shaderConstants(model, { aureole, scattering, config })` for composed shaders (`quality.ts:122-155`) (10.P1.7)
      Only `aureoleConstants` and `pipelineConstants` exist; `common.wgsl`'s refraction and scattering overrides have
      none.
- [x] **dk-031** [P2] Add a render-pass or depth-aware sky variant for renderers with mostly covered frames (10.P2.11)
      About 0.2 ms wasted at 1440p with the aureole on. Needs decision D6.
- [ ] **dk-032** [P2] Add a sky-radiance-per-direction snippet over the sky-view table, with its scale, bend and Sun frame (sec. 7)
      A cloud march or a reflection in one's own shader must use the cube map or march today.
      2026-12-05: additive, needs the sky-view texture and its scale public (`debug` holds them today); after 1.0 unless the owner wants it in.
- [x] **dk-033** [P2] Let the aerial apply pass work in place and with MSAA (sec. 7)

## Scalable

- [x] **dk-034** [P1] Add `rebuildTolerance` (angle, height share) to the sky-view and aerial keys (`sky.ts:676, 684`) (10.P1.2)
      Exact float keys rebuild every frame under an animated clock or a camera bobbing by a centimeter.
- [x] **dk-035** [P1] Tabulate the aureole in a small Sun-centered table built with the sky view (`sky.comp.wgsl:286-300`) (10.P1.3)
      The per-pixel march is two thirds of the pass; changes the result slightly. Needs decision D4.
- [x] **dk-036** [P1] Have `update()` return `{ skyView, moonView, aerial }` booleans of what it rebuilt (`pass.ts:254`) (10.P1.13)
      The caller re-encodes the cube map only then; the site keeps its own key (`site/.../dunstkreis/sky.ts:286`).
- [x] **dk-037** [P2] Add `TEXTURE_CONFIGS.fast/default/reference` presets from research/README.md's numbers (`model.ts`) (10.P2.6)
- [x] **dk-038** [P2] Compare numbers instead of per-update string keys over 16 floats (`sky.ts:635-684`) (10.P2.7)
- [x] **dk-039** [P2] Add a 400 km bench case (per-pixel march) and rerun the bench on an idle GPU (10.P2.13)
      `site/src/components/dunstkreis/bench.ts`; FACTS:250 is provisional.

## Tests

- [x] **dk-040** [P1] Add an export-list and d.ts snapshot test so the 1.0 surface cannot drift (10.P1.16)
- [x] **dk-041** [P2] Test option validation errors, and `destroy` against leaks (sec. 9)
- [x] **dk-042** [P2] Test the rebuild keys in `update()`: what rebuilds when (sec. 9)
- [x] **dk-043** [P2] Test cube mip levels, `headroom` HDR output, `readTexture`'s half decode, fisheye `projectionDistance` (sec. 9)
      The last against the CPU `inFrame` (`sky.ts:166`).

## Sources

- [x] **dk-044** [P1] Add the missing references to the README's list: Baumbach 1937, Hestroffer and Magnan 1998, CIE 146 (10.P1.8)
      Also Henyey and Greenstein 1941, Cornette and Shanks 1992, Wyman, Sloan and Shirley 2013, Bruneton's 2017
      implementation (`spectral.ts:11`), Serdyuchenko et al.

## Docs

- [x] **dk-045** [P1] Add the chapter's seven-line quick start to the README (`dunstkreis.mdx:98`) (10.P1.8)
      Mention the bgra8unorm trap of `getPreferredCanvasFormat()` (`sky.ts:291`).
- [x] **dk-046** [P1] Fix stale README facts: 176 bytes, "fifth row", night paragraph, "Off by default", Status, site link (10.P1.8)
      `README.md:487` (256), `:324` (row 3 of five), `:119-122` (predates moonlight), `:139`, `:421-447`, `:19`.
- [x] **dk-047** [P1] Add JSDoc to the 12 undocumented exports; move the orphan doc of `model.ts:97-102` to `DEFAULT_ATMOSPHERE_MODEL` (10.P1.9)
      Also `ShimmerPass.update`, `AerialPerspectiveOptions.height` and every `destroy`.
- [x] **dk-048** [P1] Fix the sky pass cost: chapter's 0.05 ms (`dunstkreis.mdx:290`), `skyView` JSDoc's 0.07 ms (`model.ts:188-195`) (10.P1.3)
      Measured 0.175 ms at 1080p; the rebuild is 0.214 ms with meter and ground gather.
      Library side done 2026-12-05: the `skyView` JSDoc's 0.07 ms is the table alone and right; it now names the whole rebuild (0.26 ms) and the sky pass (0.16 ms at 1080p), measured under the lock; the multiple-scattering table's 0.7 ms corrected to 1.7. The chapter's 0.05 ms is the site's.

## npm

- [x] **dk-049** [P2] Change the `package.json` description to "Hillaire's sky on Bruneton's model" (`package.json:4`) (10.P2.12)

## Decisions for Daniel

1. Air kit, seeing and shimmer: stay in dunstkreis for 1.0, or become their own package that sternenheer and
   nachtgestirn bundle without the sky? No recommendation; the report calls it a coherent second library, no more.
2. Re-exports of helldunkel and rundbild: keep them as a convenience, or keep only the types and require helldunkel for
   the functions? Recommended: keep only `ToneCurve` and `WhiteBalance`, since nobody imports the values from here.
3. Default exposure: `autoExposure` on for a first sky, or the fixed EV100 that engines expect? Recommended: on, since
   the fixed `ev100: 14` shows a newcomer's twilight as black.
4. The aureole: tabulate it, changing the result slightly, or keep it exact per pixel and document the cost?
   Recommended: tabulate it, since the per-pixel march is two thirds of the sky pass.
5. Research exports: keep them public, move them to `./research`, or make them site-only? Recommended: `./research`,
   since they back the chapter's figures but are not part of the sky's API.
6. Is a raster or depth-aware sky pass in scope for 1.0, or explicitly compute-only? Recommended: compute-only for 1.0,
   since the report ranks the raster variant P2.
7. Does Bruneton's 4D table remain a planned filler? Recommended: keep it planned and reserve the option name now, as
   the report suggests.

## Figure-only cost

- [x] **dk-050** [P2] `grid.wgsl` (102 lines) is appended to every sky and cube pipeline: append it only with `debugGrid`, or move it to the site
      Measured 2026-11-28: 3.7 of 299 ms cold compile, inside the noise; no frame time. Tidy, not speed.
- [x] **dk-051** [P1] `spectrumToRgb` fits 85 spectra on its first call for every user: bake the default matrix
      Audit: `reviews/2026-11-28-illustration-only-features.md`.
- [x] **dk-052** [P0] Write the sky's metered exposure into the lights buffer on the GPU: auto exposure with no pass and no readback
      Decided 2026-11-28 (FRAME.md choice 14). Today `meteredEV100()` is a readback.

## After the freeze (2026-11-29)

- [ ] **dk-054** [P1] `meteredLuminance` takes in the Moon's sky once the hero's hand-tuned cloud light goes (decided by Claude; today it would darken moonlit nights by half a stop)
- [ ] **dk-055** [P1] The veil leaves scene output once helldunkel draws it (hd-041); the option then throws there
- [x] **dk-056** [P1] The stable sine in `hz` with the next remake of the stars' references: it moves one pixel of picture 01
      Done 2026-12-06 (b579f6f, Q-133).
- [ ] **dk-057** [P2] `hzCameraRay` written as `(pixel + jitter) / size` shifts rays by a last bit at jitter 0: the sky adds the jitter in clip space; the other packages meet this when they adopt the camera
- [x] **dk-058** [P1] Height tests for the cube and the moonlight from space, and the public snippets above 100 km
- [ ] **dk-059** [P1] `rebuildTolerance: { degrees, heightRatio }` is the family's name and shape (decided by Claude): into `API.md`

## State of the art (2026-11-29)

Report: `reviews/2026-11-29-dunstkreis-sota.md`. At or ahead: four fitted wavelengths, the tables' layouts, refraction, the disc, moonlight, metering.

- [x] **dk-060** [P0] Deep twilight is too dark by stops: the multiple scattering table sums over 8 by 8 directions and misses the thin lit band on the solar horizon; zenith -1.4 stops at a Sun of -9°, about -3 at -12°. 16 by 16 or 24 by 24 (Q-69); moves every twilight picture and the references
      Q-69 approved (8 by 16 at the horizon). Held before landing: the fix was checked at the ground only, and half way up the table moves 0.8 stops with nobody knowing which value is right (the limb lies 7° below the horizontal there). The table is being measured against a converged reference at every height, 0 to 408 km, on `proto/twilight`.
      Prototype 2026-11-29 on branch `proto/twilight` (2825491): 8 azimuths by 16 rings bunched at the horizon is as right as 24 by 24 (-0.18 stops at -9°) at 0.9 to 1.7 ms once. Report: `reviews/2026-11-29-twilight-and-haze.md`. Waits for Q-69.
- [x] **dk-061** [P1] The default air is near no aerosols at all: optical depth 0.004, a visual range of 232 km; real clear days have 0.05 to 0.15. A helper by optical depth, Ångström exponent and scale height, and named airs (Q-70): done, the clear day at optical depth 0.05 with OPAC's clean continental particles (Q-70, Q-81), `aerosolLayer`, `visualRangeKm`, five named airs, the haze figure; `reviews/2026-11-29-haze.md`
      Done 2026-11-29. Report: `reviews/2026-11-29-haze.md`. Default 0.05 at 550 nm, α 1.3, OPAC's continental clean particles; `aerosolLayer`, `AEROSOL_TYPES`, `visualRangeKm`; dk Fig. haze. References of dunstkreis, gewoelk and sternenheer to remake.
- [ ] **dk-062** [P1] No airglow or zodiacal light: a moonless sky has no floor; additive
      Checked 2026-12-05: nothing exists to build on. co-043 (airglow's irradiance into the lights) was dropped by Q-57, never built; only sternenheer's README and `light.ts` name the missing floor. Needs a Q-number: a van Rhijn layer in the sky pass, its luminance an option.
      Raised to P1, 2026-11-29: starlight is a fifth of a natural dark zenith (Masana 2021, Table 4: airglow 48 %, zodiacal light 28 %). Without the floor the stars are drawn 4.6 magnitudes deeper than a real sky allows (`reviews/2026-11-29-sternenheer-sota.md`, 1.4).
- [ ] **dk-063** [P2] Rayleigh column 9 to 13 % above Bodhaine; refraction on the horizon 37.4' for Bennett's 34.5'; no shadowed air in the aerial volume
- [x] **dk-064** [P1] Two comments off: limb darkening "within a hundredth of Allen" holds to mu 0.4 only; solar illuminance 128,000 against the spectrum's own 132,600
      Done 2026-12-05: `sun.wgsl` says within a hundredth down to mu 0.4, 0.035 at 0.2, 0.08 at 0.1 (recomputed); `model.ts` names the spectrum's 132,600 lux, 0.05 stops more. Comments only.
- [x] **dk-065** [P0] Hardening pass: the lights' sky irradiance above the air is 0 (it kept the last ground frame's), a one-function import from 56.9 KB to 1.1 KB, options that cannot take effect throw, energy checks against closed forms, Kasten-Young and Erbs et al., 12 reference pictures; 145 GPU tests
      Done 2026-11-29. Report: `reviews/2026-11-29-dunstkreis-hardening.md`. No picture moved.
- [x] **dk-066** [P1] `RequirementOptions.cube.format` changes nothing: drop it or make it count, before 1.0 (the surface changes)
      Done 2026-12-05: dropped, `cube?: { size? }`; neither format needs a feature or a limit. Surface snapshot follows; nobody passed it (grep).
- [x] **dk-067** [P2] The ground-light gather runs in one workgroup, 0.14 ms of a 0.23 ms rebuild: spread it out, with the next remake of the references
      Done 2026-12-06 (b579f6f, Q-133).
- [ ] **dk-068** [P1] `API.md` D5 names its exception: a per-frame parameter of a feature that is off stays silent (`moonIlluminance` without `moonlight`); creation options throw
- [x] **dk-069** [P0] The aureole from a table, always (Q-40): 32 by 512 per light, 128 KiB, the march only in a solar eclipse and in tests; the sky pass at 1440p and a field of 10° from 1.61 to 0.26 ms, with moonlight 2.93 to 0.34; 121 cases within one display step
      Done 2026-11-29. Report: `reviews/2026-11-29-aureole-table-built.md`. The aerosol march's uneven steps below the horizontal were 36 % too bright in a thin band and are fixed. References of dunstkreis and gewoelk remade (one step in a few pixels).
- [x] **dk-070** [P1] The sky's own march (`dkRaymarchSegment`) has the same uneven-step switch and is about 10 % too bright in the band of rays just below the horizontal that still leave the air: fix with pictures, it moves every reference
      Done 2026-12-06 (f3585b2, Q-118): applied, references and the sky-view golden value remade, 158 GPU tests.
      Prepared 2026-12-05, then not in the tree (the references fail to the bit): quadratic for every ray that starts inside the air and leaves it; from space as before, since `!hitsGround` alone made limb rays worse. Mean error at 30 steps against 4096 from 1 m 0.74 to 0.18 %, worst 7.2 to 1.1 %; 9 of 12 references move, one or two horizon rows by 1 to 4 steps, the three from orbit not. Patch and pictures in `reviews/2026-12-05-dunstkreis-row.md`.
- [ ] **dk-071** [P1] The wavelengths figure's variant B draws its "chosen" canvas black (seen with the Sun at -6°, before and after the ramp's removal)
- [ ] **dk-072** [P2] Without the ramp the end of civil twilight (Sun at -6°) is metered as bright as day in dk Fig. 1: the meter's reading, but it reads as day. A matter for the meter's range or the eye's adaptation, not for a ramp (Q-80)

## Release row (2026-12-05)

Report: `reviews/2026-12-05-dunstkreis-row.md`.

- [x] **dk-073** [P1] `update(params, encoder, { timestampWrites })`, API.md E4: the one compute pass a rebuild records
      Done 2026-12-05: additive, surface snapshot follows; measured 0.268 ms for a rebuild through it.
- [x] **dk-074** [P1] Third-party notices in `LICENSE`: Bruneton's BSD-3 for the spectral tables, and what the sky pass bundles of helldunkel (Wrensch's AgX MIT, Khronos PBR Neutral and Filament Apache-2.0, with the Apache text)
      Done 2026-12-05, checked against Bruneton's upstream LICENSE and `demo.cc`.
- [ ] **dk-075** [P2] The sky cube map a face per encode, FRAME R9.4 (spread over frames): additive
- [ ] **dk-076** [P2] Baumbach's fit: the code says the eclipses of 1905 to 1929, a secondary source 1905 to 1927; check the paper (AN 263, 121)
- [ ] **dk-077** [P2] README's 408 km costs (0.64, 0.92, 1.79 ms over the limb) measured 1.04, 1.80 and 3.43 ms (low, medium, high with moonlight) on a lower limb view, 1.97 to 5.59 looking at the lit planet: state the view, rerun on the freeze's view
- [x] **dk-078** [P1] `memoryBytes` on the tables and every pass, API.md E8
      Done 2026-12-05: textures and buffers as made, the sky pass' own tables with it, 0 once destroyed; a test pins the bytes (418 KiB for a sky pass on shared tables).
- [x] **dk-079** [P1] dk-056 (the stable sine in `reisszeug/hz.wgsl:81-83`) and dk-067 (the ground-light gather spread out) were to ride on the next remake of the references; the remakes of 2026-12-06 (f3585b2, 273a171, 35b33e3) went without them. Do both in one pass with one more remake of dunstkreis', sternenheer's and gewoelk's references, or move them after 1.0: the owner's call
      Done 2026-12-06 (b579f6f, Q-133).
- [ ] **dk-080** [P2] dk-024 and rb-013 are unblocked: move the hashes and the spiral to `reisszeug/` in one cross-package pass; sternenheer follows at `bin.comp.wgsl:344` and `:442`
- [ ] **dk-081** [P2] E11 names the function `<package>Requirements`; dunstkreis has `skyRequirements`. Rename the frozen export or record the exception: the owner's call
- [ ] **dk-082** [P1] The view meter counts the eye's whole veil whatever `veil` is (`meter.comp.wgsl:213`, `sunVeilMean` and `moonVeilMean` not scaled by `DK_VEIL`): with a lens' veil or none, `meteredEV100` darkens the frame for a veil that is not drawn, 1 to 2 stops over the whole-sky meter in the views of Q-110. Found 2026-12-06, unverified by me
- [ ] **dk-083** [P2] `sky.comp.wgsl:317` calls the veil blue-green for an eye of thirty; `hdVeil` is neutral and the veil drawn is the Sun's warm color, warmer than the aureole at noon: the comment or the color is wrong (pictures of Q-110)
- [ ] **dk-084** [P1] `readLights()` pending when the pass is destroyed rejects, one uncaught error per queued read (Daniel flying in gw Fig. 1, 2026-12-06, some 60 at once, the figure reads every frame and they queue behind one staging buffer). Decide: resolve pending reads with the last lights or reject once and documented; and whether a read per frame should queue at all. The site catches it in `gewoelk/clouds.ts`; the same uncaught pattern in `sternenheer/renderer.ts:727`, `nachtgestirn/renderer.ts:851`, `dunstkreis/stages.ts:425`
