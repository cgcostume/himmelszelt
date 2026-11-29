# Hardening: @himmelszelt/dunstkreis, 2026-11-29

Scope `packages/dunstkreis` only (src, tests, README, package.json, a `.gitignore` of its own). The public surface is
unchanged: `tests/surface.spec.ts` holds the export names and the declarations of `.` to the line, untouched. Read
before this: the freeze report of today, `reviews/2026-11-29-dunstkreis-freeze.md`. The state of the art check is a
separate report. S below is the session's scratchpad.

**Verification.** dunstkreis: 145 GPU tests pass (117 before), 1 skipped (the maker of the references); 58 without a
GPU. `pnpm typecheck` clean, `pnpm lint` the site's 23 CSS warnings and nothing else, the package builds. gewoelk 93,
sternenheer 73 and nachtgestirn 30 GPU tests pass, their reference pictures held. Every one of the twelve new reference pictures is drawn bit for bit alike
by the `dist` from before this pass and by the new one, so no picture moved. The raster bench before and after, 143
cases at 2560x1440, 3 rounds, medians of after over before: sky 1.000 (0.69 to 1.32), frame 0.998, aerial 1.03,
update 1.01, lights 1.00: all noise (`S/dk-harden/bench-raster-before.txt`, `bench-raster-after.txt`).

## 1. Found and fixed

**A bug: the lights' `skyIrradiance` above the atmosphere depended on where the pass had been.** Above the air no
gather runs, so the lights kept whatever the last rebuild inside it had gathered: 4213, 6546, 12782 lux at 408 km after
a frame on the ground, 0 for a pass made up there. It is now 0 above the atmosphere, where no sky lies above the
observer (`meter.comp.wgsl`, one `select`), documented in the README's table. Test: `heights.spec.ts`, ground then
orbit; the old code fails it. The sky pass' pictures do not read it, so none moved. See Q1.

**Module scope that defeated tree-shaking (dk-051 and more).** A one-function import, rolldown minified, from `dist`:

| import | before | after |
|---|---|---|
| `discUncovered` | 56,884 B | 1,144 B |
| `airRefractivity` | 56,561 B | 893 B |
| `readTexture` | 57,411 B | 2,127 B |
| `DEFAULT_ATMOSPHERE_MODEL` | 56,580 B | 2,364 B |
| `createShimmerPass` | 83,012 B | 37,523 B |
| `createSkyPass` | 254,257 B | 242,116 B |

What was kept in every import: the `prefixed()` compositions of `wgsl.common`, `wgsl.shimmer` and `wgsl.scattering`
with every shader string they hold, the 85 training spectra built by a loop at module scope, the osgHimmel preset's
object spread and `TEXTURE_CONFIGS` through a property read. Now `/* @__PURE__ */` on the compositions and the presets,
the spectra a function (`trainingSpectra()`), `DEFAULT_TEXTURE_CONFIG` and `TEXTURE_CONFIGS.medium` one object as
before. The default color matrix is baked (dk-051): `fitSpectrumToRgb(DEFAULT_WAVELENGTHS)` took 14.5 ms on the first
call of every page; the baked numbers are the fit's to the last bit (`model.spec.ts` recomputes them), so nothing
moved. What is left of the 1,144 B is helldunkel's module scope, inlined into `dist` (the sRGB and LMS matrices, two
`Object.freeze`): helldunkel's to fix (Q5).

**Nothing silently ignored (API.md D5), signatures unchanged:**

- `createSkyPass`: `moonVeil` given without `moonlight`, and `solarCorona: true` with `sunDisc: false`, now throw.
  Nobody passes either (the site's one `moonVeil` comes with `moonlight`).
- `readTexture`: any format but rgba16float and rgba32float was decoded as half floats, garbage; a layer or mip level
  out of range went to a validation error. All three throw now.
- `airTableFrom`: a `top` not above `horizon` gave a table of NaN. Throws now.
- Left, as questions: per-frame parameters that take no effect in a pass made without the feature (Q2), and
  `RequirementOptions.cube.format`, which changes nothing (Q3).

**Resources.** The cube pass' `destroy()` now destroys its rundbild mip pass too (a no-op there today, but it is the pass'
to call). Every other pass destroys what it makes; the blue noise is helldunkel's, cached per device, rightly not
destroyed. No `writeBuffer` in any `encode`: the sky, cube, aerial, shimmer and ground grid passes write in `update`
alone. No uniform struct with arrays copied by value: the `let a = dkAtmosphere` copies are of a struct of vectors and
a matrix, the snippets' by-value design; `dkGroundGrid`'s `offsets: array<vec4f, 4>` is a by-value array in a public
signature, indexed in a loop of eight that unrolls; not measured with RADV's statistics (the ground grid is one
figure's).

**Comments and docs that were wrong**, each checked:

| where | said | is |
|---|---|---|
| `refraction.ts` `lightThroughAir`, `eclipse.ts`, `sun.wgsl` `dkSunDisc` | `SkyPass.sunIlluminance()`, `moonIlluminance()` | gone in the freeze: the lights' `sunIlluminance`, `moonIlluminance` |
| `model.ts` | the orphaned doc above `earthAt`, no doc on `DEFAULT_ATMOSPHERE_MODEL` | moved onto it |
| `sky.comp.wgsl` | `dkCubeTexel`'s comment above another function | moved |
| `model.ts`, transmittance | 0.9 ms for 100 samples, 512x128 2 ms | 0.40 ms, 0.79 ms [measured] |
| `model.ts`, sky view | 0.07 ms per rebuild | the table's share, true; the meter adds 0.03 ms, the ground gather 0.14: now said |
| `sky.ts` `groundLight`, README | off, "a sky-view dispatch cheaper" | 0.23 ms against 0.095 a rebuild: the gather is the larger part |
| README, aerial volume | "about a tenth of a millisecond" | 0.17 ms (32³) |
| README, eclipse | zenith "a two-thousandth of the day's, some 1 cd/m²" | 1/2736, 0.63 cd/m² (Sun 60° up, 100 m): "a three-thousandth, 0.6" |
| `writeAirTexture` | no JSDoc | one line |

Duplicated math: `dkR2` in the sky pass was `dkSunDiscOffset` of `wgsl.sun` again; it now calls it, bit for bit.
`dkMeterLog2` rebuilds `dkMeterDirection`'s direction from mu and azimuth; merging them changes how the cosine of the
azimuth is rounded, so left. Sources added where a constant had none: the aerosols' albedo 0.9 as Hillaire's
3.996e-3 over 4.44e-3, Cornette and Shanks 1992 at `dkPhaseMie`. Checked and true: Baumbach's corona (5.0e-6 at the
limb), Hestroffer and Magnan's exponents (0.4557, 0.5079, 0.6050 at 610, 550, 465 nm), Kopp and Lean's 1361 W/m² at
94 lm/W (127,934 lx), the aerial volume's first slice (7.8 m at 32 km, 98 m at 400 km), the air texture's 20 KiB, the
air table's 9 ms on the CPU [measured: 9.08 from the ground, 9.06 from 408 km], the full Moon's sky at EV100 -2.4 to
-3.0 by the view's meter [measured, 0.25 lx, 20° to 60° up], the aerial apply pass' 0.04 ms at 1080p [0.039].

## 2. Energy, against what does not come from the tables (`energy.spec.ts`, new)

- **The transmittance table against an exponential atmosphere.** With the straight march, the texels straight up
  against the closed form of each layer's column, βH (e^(-h/H) - e^(-top/H)) and the ozone's tent integrated: within
  1e-3 at every height (the midpoint rule and the half float). Every fifth texel of every third row against a
  4000-step integral in doubles: within 1 % where the light is above a thousandth, within 1e-5 absolute below. The
  last column, the horizon itself, is the shader's cut a millionth above it and left out.
- **The Sun at the ground against Kasten and Young's air mass** (1989), from the model's own zenith transmittance,
  per channel, from 1 m: 0.04 % at 60°, 0.25 % at 30°, 3.4 % at 10° (red), 13 % at 5° (red). Low down the layers part:
  the ozone 25 km up crosses less air than the air's own air mass says, so red and green come through brighter than one
  air mass for all three would let them. That is the model being right, not the formula; the test holds 0.2 %, 0.5 %,
  4 % and 15 %. The Sun shows 0.3° below the true horizon and is gone 2° below it.
- **The sky's light on the ground against a published clear sky.** Erbs, Klein and Duffie's correlation (1982) gives
  the sky's share of the light on a level ground as 0.165 above a clearness index of 0.8. The default air is far
  clearer than any measured hour (an aerosol optical depth of 0.004): kt 0.92 and a share of 0.076 at 60°. With the
  haze of a clear day, an aerosol optical depth of 0.1, kt 0.91 and 0.160 at 60° [tested within 0.02]; lower down the
  model's share grows faster than Erbs' (0.24 at 30° for 0.165, 0.39 at 15° for 0.28), which a statistical fit of
  hours with clouds in them does not decide. Not a test there, numbers only.
- **Multiple scattering keeps the energy.** Air that only scatters (no ozone, aerosols that do not absorb) over a
  black ground: the light at the ground, the Sun's and the sky's, never exceeds what came in, and is what came in less
  the two-stream estimate of what goes back to space, τ / (τ + 2 μ0), within 2 % per channel at 90°, 45° and 20°
  (kept 0.97, 0.95, 0.89 straight up for red, green, blue). Through `skyIrradiance`, so the multiple scattering
  table, the sky-view march and the gather are checked together; the table's own series sum is not read apart.
- **The lights against a CPU integration of the same sky.** The sky-view table read back and integrated again in
  doubles, ∫ L μ dω over a 600 by 240 grid with the sampler's bilinear filter: `skyIrradiance` within 1.3e-4 per
  channel; the whole-sky mean, both caps' Fibonacci spirals and the 10-stop floor done again, within 5e-5 stops; at the
  Sun 40°, 3° and -4° up from 1 m and 20° from 5 km [tested within 1e-3]. The Sun's light against the CPU twin
  `lightThroughAir` was tested already (`refraction.spec.ts`).

## 3. The observer's height (dk-058, `heights.spec.ts`, new)

- The cube map from 408 km: the lit planet straight below as the sky pass draws the same ray, within 1e-3; every texel
  of every face finite and not negative; straight up black.
- Moonlight from 408 km: the night side below lit by the Moon at its share of the Sun's light, within 1 % of the day
  the Sun would give in its place; the Moon's light whole above the air (luminance 0.25 lx for 0.25), the Sun's 0, the
  sky's irradiance 0, the view's EV100 finite.
- The public snippets above the atmosphere: `dkHorizonMu` at 150 and 408 km against the CPU's `apparentHorizon` to
  0.005°; `dkIntersectsGround` on both sides of it; `dkRaymarchAerialPerspective` from 408 km, nothing in the way of a
  point short of the air and the air alone, less than `dkRaymarchFromSpace` with the ground, beyond it; and across the
  top, 99.99 km against 100.01 km, the same light within 1 %. Not covered: `dkSampleTransmittanceToTop` above the top,
  where its mapping clamps to the top row; the snippet's header gives no range, the passes never call it there.

## 4. Exports against tests

"closed" an independent value (a closed form, a published value, a CPU integral or twin); "prop" a property.

| export | test that fails if its output drifts |
|---|---|
| `precomputeAtmosphere` | closed: transmittance against the closed form and integral (new); golden texels (tables) |
| `createSkyPass` | closed: lights against a CPU integration (new), energy (new), CIE veil, Baumbach, Hestroffer; golden pixels; 12 reference pictures bit for bit (new) |
| `SkyPass.createCubePass` | prop: mips are means (new), faces agree, the planet from orbit as the sky pass (new) |
| `SkyPass.createAerialPerspectivePass`, the volume | closed: against the raymarch at its froxels; prop: by depth |
| `airTable`, `airAt`, `airLift`, `liftedDirection`, `unbentDirection`, `airShows` | closed: against the tracing |
| `airTableFrom` | closed: Bennett with Kasten and Young; throws (new) |
| `refractionAngle`, `apparentDirection`, `airTransmittance`, `lightThroughAir`, `airRefractivity` | closed: Bennett, Edlén, the transmittance table |
| `discUncovered` | closed: rings, lenses |
| `scintillation`, `scintillationIndex`, `turbulenceThrough`, `seeingUniformData` | closed: HV 5/7, Fried, WGSL twin |
| `createShimmerPass`, `shimmerExtent`, `shimmerReach`, `shimmerShows` | prop |
| `createGroundGridPass`, `groundGridOffsets` | prop; closed for the offsets |
| `readTexture` | closed: every kind of half float, full floats, layers, throws (new) |
| `skyRequirements`, `unmetRequirements` | closed: limits against a device; messages (new) |
| `createAirTexture`, `writeAirTexture` | closed: read back equals the table (new) |
| `AIR_CHANNEL_DISPERSION`, `AIR_TABLE_FORMAT`, `DEFAULT_AUREOLE`, `MIN_/MAX_OBSERVER_HEIGHT_M` | closed: the WGSL's and the documented values (new) |
| `atmosphereUniformData`, `ATMOSPHERE_UNIFORM_SIZE`, `shaderConstants`, `luminanceScale`, `spectrumToRgb` | closed: struct layout, overrides, the Sun's illuminance; baked matrix (new) |
| `DEFAULT_ATMOSPHERE_MODEL`, `TEXTURE_CONFIGS`, `DEFAULT_TEXTURE_CONFIG`, `DEFAULT_WAVELENGTHS` | closed: Bruneton's data, the presets (new) |
| `hz`: `cameraData`, `cameraRay`, `skyCamera`, `projectDirection`, `lightsData`, `lightsFromData`, offsets | closed: offsets, CPU against WGSL |
| fisheye `projectionDistance`, the veil's frame | closed: `inFrame` against `cameraRay` at 0, 0.5, 1 (new, dk-043) |
| display `headroom` | closed: sRGB extended at 4, never above it (new, dk-043) |
| `wgsl.*` snippets | compile alone; `common`, `lut`, `raymarch`, `aerial`, `air`, `seeing`, `sun`, `hz` evaluated against twins |

Weak spots left: the shimmer and the ground grid by properties only; `wgsl.skygrid` by compiling; the table of the
multiple scattering only through the energy at the ground.

## 5. Reference pictures (`tests/reference.ts`, `reference.spec.ts`, `reference.mjs`, new)

Twelve views at 480x270, by `dist` under Dawn: noon, morning (Sun 10°), sunset (0.2°, 20° field), civil twilight
(-4°), nautical (-9°), a moonlit night (0.25 lx, Moon 35° up, view meter), the limb from 408 km and the planet below
it, in display output; noon, sunset, the moonlit night and the limb in scene output (rgba16float, hashed as half
floats, a preview tone mapped). `pnpm reference [--force]` makes them, `test:gpu` compares bit for bit and on a
difference writes `<name>.now.png` and the 8-bit steps apart. Pictures git-ignored by `packages/dunstkreis/.gitignore`,
the manifest tracked; `biome.json` already exempts `packages/*/tests/reference/manifest.json`. Drawn twice alike when
made. Made with the new `dist`, then compared with the old: all twelve identical.

## 6. The README

Every number above checked or corrected; the quick start is a test (`readme.spec.ts`); the aerial snippet, the air
snippet and the composing example are fragments, not runnable alone, and were read against the exports (all names
exist). New: `skyIrradiance` is 0 above the atmosphere; `pnpm reference` under Development.

## 7. Measured

- Precompute, GPU ms, RX 7900 XT under Dawn: transmittance 0.17 / 0.40 / 1.01 and multiple scattering 0.19 / 0.68 /
  1.07 at low / medium / ultra. A rebuild (table, meter, lights): 0.20 / 0.23 / 0.53 with the ground's light, 0.095 at
  medium without it. The sky pass at 1080p, Sun out of view: 0.08 to 0.11. Files: `S/dk-harden/timing.mjs`,
  `timing2.mjs`.
- The ground's gather is one workgroup of 64 summing 16,384 texels, 0.14 ms of every 0.23 ms rebuild (Q4).
- gewoelk 93 passed (its 32 reference pictures held), sternenheer 73 (its 21 held), nachtgestirn 30.
- The pages `http://localhost:4321/dunstkreis/` and `/moep` under the lock with Playwright (Chromium, Vulkan, amd
  rdna-3): 39 and 1 canvases drawn, no console error or warning (`S/dk-harden/page-dunstkreis-.png`, `page-moep.png`).

## 8. Tasks

Done: dk-043 (cube mips, headroom, half decode, fisheye `inFrame`, `outputs.spec.ts`), dk-051 (baked), dk-058
(heights), and dk-048 in the package's JSDoc (the chapter's numbers are the site's). Left: dk-024 moves the hashes to
`reisszeug`, outside this scope; dk-032, dk-035, dk-054 to dk-057 as told. To tick in `tasks/dunstkreis.md`, outside
this scope.

## 9. Questions

The caller can decide (my recommendation first):

- **Q1. `skyIrradiance` is 0 above the atmosphere.** It was the last ground value or 0, by history. Recommend: keep 0.
  A renderer lighting something in orbit by the planet below needs the upward light, which no field holds; a field
  for it would be additive.
- **Q2. Per-frame parameters that cannot take effect stay silent:** `moonIlluminance` without `moonlight`,
  `exposureCompensation` and `autoExposureRange` without `autoExposure`, `skyGridInk` and `pixelRatio` without
  `skyGrid`, `Seeing.exposure` in the shimmer pass. Recommend: leave them silent and write the exception into D5:
  a frame's shared state is handed to every pass, and throwing per frame on a field another pass reads would break
  gewoelk's harness and the site, which pass the Moon's lux to skies without moonlight.
- **Q3. `RequirementOptions.cube.format` changes nothing** (the mip pass reads unfilterable floats, so rgba32float needs
  no feature). Recommend: say so in its JSDoc for 1.0 and drop it at 2.0; removing it now is a surface change.
- **Q4. The ground's gather in one workgroup**, 0.14 ms a rebuild: spread over 32 workgroups and sum as the meter does.
  Recommend as a task; the sum's order changes, so the lit ground moves in the last bits and the references are
  remade.
- **Q5. helldunkel's module scope** rides in every dunstkreis import (some 0.9 KB minified, computed on load):
  helldunkel's hardening.

Only the owner: none.
