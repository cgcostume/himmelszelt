# dunstkreis' row: library todos, sources, licenses, docs, composable, scalable (2026-12-05)

Task `dk-row`, in the shared main tree. Scope `packages/dunstkreis/**` and `leitstand/tasks/dunstkreis.md`; nothing in
`reisszeug/` or `site/` was changed. S is `/tmp/claude-1000/s/835310421528/scratchpad`. The API stays frozen: one
removal of an option that did nothing (dk-066) and three additive pieces (E4's timestamps on `update`, E8's
`memoryBytes`, JSDoc); the surface snapshot (`tests/surface.d.ts.txt`) shows them as 9 added and 2 changed lines.

## Verification

- `pnpm --filter @himmelszelt/dunstkreis build`: clean. Root `pnpm typecheck`: 0 errors in every package and the site.
  `npx biome check packages/dunstkreis`: clean. Root `pnpm lint`: 23 warnings, all in `site/**/*.css`, none here.
- Tests: `pnpm test:gpu` under the lock, **158 passed, 1 skipped** (155 and 1 before: 3 new). Without a GPU 64
  passed, 95 skipped. The 12 reference pictures hold to the bit: no shader changed but comments.
- The chapter, http://localhost:4321/dunstkreis/, loaded read-only with Playwright under the lock (Chromium, Vulkan),
  scrolled through: status 200, 40 canvases, no console errors or warnings, no page errors.
- Tarball (`npm pack --dry-run --json`): 9 files, 180.3 kB packed, 569.7 kB unpacked: `LICENSE` 16488, `README.md`
  54529, `dist/index.d.ts` 77782, `dist/index.js` 315444, `dist/shaders-*.js` 98100, `dist/wgsl-*.js` 3042,
  `dist/wgsl.d.ts` 1583, `dist/wgsl.js` 678, `package.json` 2078.

## Job 1: the open library todos

| task | class | what happened |
|---|---|---|
| dk-064 | a, done | `sun.wgsl`: Allen's law within a hundredth down to mu 0.4, 0.035 at 0.2, 0.08 at 0.1 (recomputed: 0.0073, 0.0352, 0.0802); `model.ts`: the spectrum's own 132,600 lux, 0.05 stops over the 128,000 used. Comments only |
| dk-066 | a, done | `RequirementOptions.cube` is `{ size? }`: neither format needs a feature or a limit (rgba32float is read nearest without "float32-filterable", which `skyRequirements` asks for anyway where the adapter has it). Nobody passed it (grep of site and packages) |
| dk-048 | a, library side done | the `skyView` JSDoc's 0.07 ms is the table's march alone and right; it now names the whole rebuild, 0.26 ms, and the sky pass, 0.16 ms at 1080p (measured, below). The multiple-scattering table's JSDoc said 0.7 ms, from before the 120 directions: 1.7 ms, as `research/README.md` measured. The chapter's 0.05 ms is the site's |
| dk-070 | b, prepared, not in the tree | below |
| dk-024 | c, prepared, not applied | below |
| dk-062 | b, checked, nothing built | below |
| dk-032 | d | additive: a snippet needs the sky-view texture and its scale public, which `debug` holds outside the frozen surface today; the cube map serves a cloud march or a reflection meanwhile. Recommended after 1.0 |
| dk-054 | c | waits on the hero's hand-tuned cloud light going (co-045) |
| dk-055 | c | waits on helldunkel's veil, hd-041 |
| dk-056, dk-067 | c | move the stars' references: left |
| dk-057 | c | met by each package as it adopts the camera; dunstkreis already adds the jitter in clip space |
| dk-063 | b | changes the look: Rayleigh column 9 to 13 % above Bodhaine (Bruneton's constant), refraction 37.4' at the horizon for Bennett's 34.5' (one scale height), shadowed air (additive) |
| dk-059, dk-068 | e | `API.md` wording, below |
| dk-071, dk-072 | e | the site's |

### dk-070, the sky's march below the horizontal

`dkRaymarchSegment` laid its 30 steps quadratically for rays going up and evenly for the rest; a ray just below the
horizontal that still leaves the air, over a thousand km, got 40 km steps across haze that lies within a few. Measured
under Dawn (`S/dk-row/march.mjs`, one process per height): `dkRaymarchSky` at 30 steps against 4096, luminance Y,
4 azimuths from the Sun by some 27 altitudes crowded at the horizon, the Sun at 45°, 10°, 2°, 0°, -3°, -6°:

| observer | shipped, mean / worst | `!hitsGround` | proposed |
|---|---|---|---|
| 1 m | 0.74 % / +7.2 % | 0.18 % / +1.1 % | as `!hitsGround` |
| 100 m | 0.82 % / -6.8 % | 0.17 % / +1.0 % | as `!hitsGround` |
| 1 km | 0.47 % / -6.1 % | 0.14 % / +0.6 % | as `!hitsGround` |
| 10 km | 0.22 % / -10.5 % | 0.10 % / -0.8 % | as `!hitsGround` |
| 30 km | 0.21 % / -8.3 % | 0.09 % / -1.8 % | as `!hitsGround` |
| 60 km | 0.48 % / +1.5 % | 0.47 % / -1.3 % | as `!hitsGround` |
| 408 km | 3.34 % | 3.50 %: limb rays entering from above get worse, their densest air lies mid-ray | as shipped |

(4096 steps quadratic and even agree to 4e-5.) Proposed, `S/dk-row/dk-070.patch`:
`let quadratic = mu >= 0.0 || (!result.hitsGround && h < a.Rt - a.Rg);`, quadratic for every ray that starts inside
the air and leaves it, the march from space unchanged (it starts at exactly the top).

Not in the tree: the reference pictures fail to the bit with it, and remaking them is not this task's. What moves,
dist patched in a copy, each picture before, after and the difference times 16 side by side in
`S/dk-row/dk070-<view>.png`:

| reference | channels changed of 388,800 | largest step | rows |
|---|---|---|---|
| noon | 9 | 1 | one, the horizon |
| morning | 149 | 1 | one |
| sunset (20° field) | 1,982 | 4, darker | two at the horizon |
| civil | 849 | 1 | one |
| nautical | 32 | 1 | one |
| moonlit | 10 | 1 | one |
| noon-scene, sunset-scene, moonlit-scene | 2, 1,671, 8 | 1, 2, 1 | the same rows |
| limb, orbit, limb-scene | 0 | 0 | none |

So 9 of dunstkreis' 12 references move (the three from orbit do not), by the row or two of pixels at the horizon, a
touch darker; gewoelk's and sternenheer's references, drawn over dunstkreis' sky, would move the same way. To land:
apply the patch, `pnpm reference --force` in dunstkreis and the others' remakes, owner's look first.

### dk-024, the hashes to reisszeug

Not applied. `reisszeug/hash.wgsl` already has `rzHash` (pcg3d, gewoelk's and nachtgestirn's), so the one-number PCG
hash cannot keep the name: as `rzHash1` it becomes `dkHash1`, and sternenheer's `bin.comp.wgsl:442` calls
`dkHash(seed)` through dunstkreis' `seeing` snippet. That file is under edit by sternenheer's agent right now, and the
site reads dunstkreis' source live, so the rename would break the stars figure mid-session. Prepared in
`S/dk-row/dk-024-reisszeug-random.wgsl` (the new `reisszeug/random.wgsl`: `rzHash1`, `rzHashUniform`,
`rzHashNormal`, `rzHashNoise`, the same arithmetic) and `S/dk-row/dk-024-NOTES.txt` (six steps, the sternenheer line
the only break). No picture moves. Meanwhile `dkHash` now names its source, Jarzynski and Olano 2020.

### dk-062, airglow and zodiacal light

Nothing exists to build on: co-043 (airglow's irradiance into the lights) was dropped by Q-57 and never built; only
sternenheer's README and `light.ts` say the floor is missing, and `sun.wgsl` that the corona stops where the
zodiacal light would begin. Building it changes how every moonless night looks, so it needs a Q-number: an additive
van Rhijn layer in the sky pass (airglow peaks some 90 km up and brightens towards the horizon by the path through
that shell), its zenith luminance an option with a measured default, the zodiacal light a second option along the
ecliptic. Its share of the lights (`skyIrradiance`) follows from the same layer.

### Wording for `API.md` (not edited)

- **D5**, after "must throw, or the type must not admit it.": "Exception: a per-frame parameter of a feature that is
  off stays silent, so one params object serves passes made with and without it (dk's `moonIlluminance` without
  `moonlight`); a creation option that cannot take effect throws."
- **F2**, after "so a chapter's figure can set its own (decided 2026-11-28).": "The option is `rebuildTolerance:
  { degrees, heightRatio }` in every package that rebuilds on a direction and the observer's height (dk's shape, 0.01°
  and 0.001 by default); a package whose tables follow other inputs adds fields in their units, and `{ degrees: 0,
  heightRatio: 0 }` is exact."

## Job 2: the row

### State of the art

The 11-29 review's findings against today's code: 1, deep twilight, fixed (0480570: 120 directions crowded at the
limb, within 0.05 stops of 65,536 directions from the ground to the top, the Sun down to 18° below); 2, the default
haze, fixed (the clear day, optical depth 0.05, named airs); 7, the aureole's cost, fixed (its table, dk-069); 9 and
10, the two comments, fixed today (dk-064); 11 to 16 at or ahead. Left: 3, airglow and zodiacal light (dk-062, P1,
needs the owner); 4 and 5, the Rayleigh column and the horizon's refraction (dk-063, P2, both change the look); 6, the
march from space over the frame's budget (P2, additive; measured below); 8, shadowed air (P2, additive).

### Correct

Twilight is right at every height (above); energy checks against closed forms, Kasten-Young and Erbs et al. hold by
day (hardening); the GPU tests pin heights from 1 m to 408 km. Open: dk-070's 7 to 10 % in a thin band below the
horizontal, prepared above with its pictures, and dk-063's two constants.

### Sources

Every source file read for what it relies on. Already cited and in the README: Hillaire 2020, Bruneton and Neyret
2008, Bruneton 2017, Nishita et al. 1993, Riley et al. 2004, Edlén 1966, Fried 1966 and 1982, Andrews and Phillips
2005, Ångström 1929, Hess, Koepke and Schult 1998, Tomasi et al. 2007, Dubovik et al. 2002, Koschmieder 1924, Wyman,
Sloan and Shirley 2013, Serdyuchenko et al. 2014, Kopp and Lean 2011, Lagarde and de Rousiers 2014, Ulichney 1993,
Roberts 2018, Vogel 1979, CIE 146:2002, Henyey and Greenstein 1941, and helldunkel's bundled tone curves.

Verified on the web this session with generic queries (bibliographic record found; contents only where said):

| source | verified | where |
|---|---|---|
| Bruneton 2017, `demo.cc` | read: `kSolarIrradiance` from ASTM G-173's ETR column, `kOzoneCrossSection` from Serdyuchenko et al. at 233 K, both binned per 10 nm; first values equal `spectral.ts`' | GitHub, raw file |
| Hestroffer, Magnan 1998, A&A | the law's exponent -0.023 + 0.292 / λ, fitted for some 416 to 1099 nm (the code's 465 nm inside), through a 2024 paper quoting it | arXiv |
| Baumbach 1937, AN 263, 121 | record; a secondary source dates the eclipses 1905 to 1927, the code says 1929 (dk-076) | Scilit, Springer, arXiv |
| Bennett 1982, J. Navigation 35(2), 255 | record | Cambridge |
| Cornette, Shanks 1992, Appl. Opt. 31(16), 3152 | record, and its 1995 errata | Scilit, ScienceGate |
| Valley 1980, Appl. Opt. 19(4), 574 | record | a paper citing it |
| Bufton 1973, Appl. Opt. 12, 1785 | record and abstract | DOI |
| Dravins et al. 1997, 1997, 1998, PASP 109 and 110 | the three papers' records | IOP, citing papers |
| Sarazin, Roddier 1990, A&A 227, 294 | record | citing papers |
| Jarzynski, Olano 2020, JCGT 9(3) | record; the one-number PCG hash is O'Neill's RXS-M-XS, as `dkHash` is | JCGT, UMBC |
| Kasten, Young 1989, Appl. Opt. 28, 4735 | record | DOI, PV Education |
| Box, Muller 1958, Ann. Math. Stat. 29(2), 610 | record | Project Euclid |
| Nowell 2005, "Mapping a Cube to a Sphere" | cited as such by Reynolds 2017; the post itself not found | Reynolds' blog |

Added this session: Jarzynski and Olano (in `seeing.wgsl` and the README), and in the README Box and Muller, Kolmogorov
1941, Kasten and Young, Meeus (ch. 16), Abramowitz and Stegun (9.8.1, 9.8.2) and Nowell, each cited in the code before
but missing from the list. Recalled, not verified: Kolmogorov 1941's title and journal, Meeus' equation number 16.3,
Abramowitz and Stegun's 9.8.1 and 9.8.2. Original work, nothing to cite: the eclipse's scattering kernel, the meter's
weights, the air table's layout, the aureole table.

### License

The dist bundles third-party material, and `LICENSE` said only MIT. Now it carries, after the MIT text:

- **Bruneton's spectral tables** (`SOLAR_SPECTRUM`, `OZONE_CROSS_SECTION`, the Rayleigh constant): from his 2017
  implementation, BSD-3-Clause, "Copyright (c) 2017 Eric Bruneton"; the notice and conditions in full, checked word for
  word against the repository's `LICENSE` fetched today. Numbers binned from ASTM G-173 and Serdyuchenko et al., as
  `demo.cc` says; facts may not be copyrightable, but the notice costs nothing and settles as-013's dunstkreis part.
- **What the sky pass bundles of helldunkel** (`dist/index.js` holds `hdToneMapAgx`, `hdToneMapNeutral`, the Kirk and
  O'Brien and Wanat and Mantiuk models, `nightVisionParams`): Wrensch's minimal AgX (MIT, notice in full), Khronos PBR
  Neutral and Filament's `scotopicAdaptation` (Apache-2.0), with the Apache License 2.0's text, as helldunkel's own
  `LICENSE` has them; the blue noise stated as helldunkel's own work.
- rundbild's cube layout and mip pass and reisszeug's chunks: the same author's, MIT, said so. No other port found
  (grep for port, adapted, copied, sebh, three.js, takram, Bevy; nothing): the tables and passes are written from
  Hillaire's paper, not from his repository.

### Assets

No data files ship: the tarball holds `dist`, README, LICENSE and package.json only. Inlined data: Bruneton's spectral
tables (credited above), Wyman et al.'s fitted CIE curves (a paper's coefficients, cited), the baked color matrix (the
package's own fit, reproduced by a test to 1e-9), helldunkel's blue noise (its own script's output).

### Docs

- README against the code, export by export: 20 values and 49 types of `.` were not named. Added a section "The rest
  of the root entry" naming each value with what it is and every exported type; `update`'s timestamps and
  `memoryBytes` in the lifecycle paragraph; seven references.
- JSDoc: every export has one now (script over `src/` and `reisszeug/hz.ts`): added `AIR_TABLE_WIDTH`,
  `AIR_TABLE_ROWS`, `PrecomputeOptions`, `TexturePixels` and its fields.
- `tests/readme.spec.ts` gained two tests, as helldunkel's: every name the README's examples import exists in the
  built entry it names, and every export, values, types and WGSL strings, is named in the README. The quick start ran
  as a test already. The WGSL fragments in the README are not compiled (they elide with `...`).
- Numbers checked against measurement: the rebuild and table costs (above, dk-048); the 408 km costs are not
  comparable to mine (dk-077, below). No generated API reference: the site's (TypeDoc).

### Composable, against FRAME.md

| rule | dunstkreis | state |
|---|---|---|
| R1 ENU, units | ENU, true directions in, km and m suffixed, degrees in TS, radians in WGSL, cd/m² and lux per channel | adopted |
| R2 camera | `camera: Camera` or a shared `GPUBuffer` (`cameraData`), `hz` exported; rays from `camera.size`; the aerial volume takes the matrix, not the fisheye bend (documented) | adopted |
| R3 exposure | `camera.exposure` only; scene output stores at most 65504, color kept (R3.4); `sunDiscCeiling` 2 in scene, 0 in display (R3.5); the analytic meter writes `meteredEV100` on the GPU (R3.6, R3.7) | adopted |
| R4 layer | rgba16float scene, alpha the sky's share, 0 under the ground; the backmost layer takes no `background` | adopted |
| R5 order | the backmost layer; the air table for the bodies; the aerial volume for the clouds | adopted |
| R6 depth | the aerial apply pass: depth32float or depth24plus, `clearDepth` and `unitKm` from the camera, no white balance | adopted |
| R7 finish | display output runs helldunkel's steps, bundled; scene output has no curve, balance, dither or night vision, and no veil by default, but `veil` given outright still draws one there | partly: dk-055, waits on hd-041 |
| R8 lights | `sky.lights`, `HzLights`, written on the GPU in `update`, `readLights()` | adopted |
| R9 environment | the cube pass in cd/m² or times `environmentScale`, without discs, mips by rundbild; six faces per call, not one a frame (R9.4) | partly: dk-075, additive |
| R11 rebuilds | `rebuildTolerance`, `update` returns what it rebuilt, `encode` writes no buffer; no clock, nothing to show as `pending` (no adaptation in the pass) | adopted |
| R12 precise | rgba32float with exposure 1, read nearest | adopted |

API.md's lifecycle rules: **E4 built today**, `update(params, encoder, { timestampWrites })` times its one compute
pass (checked: 0.268 ms for a rebuild through it); **E8 built today**, `memoryBytes` on the tables, the sky pass (its
own tables with it where it made them), the cube, aerial, shimmer and ground grid passes, 0 once destroyed, pinned by
a test to the byte. E9 (views as targets) is not, as everywhere.

### Scalable

Under the GPU lock, Dawn in Node (`webgpu` 0.6.1), RADV, RX 7900 XT, timestamps unquantized, medians of 41 runs
interleaved case by case, every compute pass of a case from the first beginning to the last end; the GPU read 1 to 2 %
busy before the run (idle). Sun 30° up, camera 20° up with a 60° field, display output, rgba8unorm. Script
`S/dk-row/bench.mjs`, output `S/dk-row/bench.json`.

| case | 1080p | 1440p |
|---|---|---|
| sparse: "low" tables and pass, sky-view lookup, aureole from its table | 0.134 ms | 0.231 ms |
| default: "medium" | 0.161 | 0.276 |
| full: "high", moonlight, aerial volume | 0.206 | 0.352 |
| aerial apply over a scene (full tier, rasterized) | 0.072 | 0.131 |
| rebuild in `update`, sparse / default / full (with the Moon's tables and the volume) | 0.229 / 0.260 / 0.658 | |
| from 408 km over the lit planet, low / medium / full | 1.97 / 2.89 / 5.59 | |
| from 408 km, 20° down at the limb, low / medium / full | 1.04 / 1.80 / 3.43 | |

Memory: a sky pass on shared tables 418 KiB, its own tables 192 KiB more, moonlight and the default aerial volume 896
KiB more; the full tier about 1.5 MiB.

- **Sparse tier**, steady state (Sun moving less than the tolerance): 0.13 ms at 1080p, 0.23 ms at 1440p; with a
  rebuild every frame 0.36 and 0.46 ms.
- **Full tier**, steady state with the aerial apply: 0.28 ms at 1080p, 0.48 ms at 1440p; with a rebuild every frame
  0.94 and 1.14 ms, the rebuild being the Moon's second table and the volume. Within the 1 ms budget at 1440p when
  the tables hold, as they do under the default tolerance at any clock short of a time lapse.
- From orbit the per-pixel march is 8 to 40 times the lookup, over budget above "low" (sota finding 6, P2). The
  README's 0.64, 0.92, 1.79 ms were the freeze's view over the limb with the Sun behind it, mostly space: not
  comparable, and the README does not say which view (dk-077).

## Files changed

`packages/dunstkreis/`: `LICENSE`, `README.md`, `src/air.ts`, `src/groundgrid.ts`, `src/luts.ts`, `src/model.ts`,
`src/pass.ts`, `src/readback.ts`, `src/requirements.ts`, `src/shimmer.ts`, `src/sky.ts`, `src/wgsl/seeing.wgsl`
(comment), `src/wgsl/sun.wgsl` (comment), `tests/lifecycle.spec.ts`, `tests/readme.spec.ts`,
`tests/surface.d.ts.txt`; `leitstand/tasks/dunstkreis.md` (dk-048, dk-064, dk-066 ticked; dk-024, dk-032, dk-062,
dk-070 annotated; dk-073 to dk-078 added).

## Proposed states

| cell | state | note |
|---|---|---|
| sota | check | 11-29's findings: twilight (120 directions), haze (clear day), the aureole's table and the two comments fixed; left: airglow and zodiacal light (dk-062, needs a Q), the Rayleigh column and the horizon's refraction (dk-063), the march from space and shadowed air (P2, additive). |
| correct | wip | Twilight within 0.05 stops of a converged sum from the ground to orbit, energy checks hold by day; dk-070's 7 to 10 % band below the horizontal is prepared with pictures (9 of 12 references move by a row) and waits on the owner's look. |
| compose | wip | FRAME adopted but the veil in scene output (dk-055, waits on hd-041) and the cube a face per frame (dk-075, additive); E4's timestamps on `update` and E8's `memoryBytes` built 2026-12-05. |
| scale | check | Measured idle 2026-12-05: sparse 0.13 / 0.23 ms at 1080p / 1440p, full 0.28 / 0.48 with the aerial apply, a rebuild 0.23 to 0.66 ms past the tolerance; from orbit 1.0 to 5.6 ms (P2). |
| sources | check | Every source cited in the code is in the README's list, seven added; the citations verified on the web 2026-12-05, Bruneton's data read at its source; Baumbach's eclipse years to check (dk-076). |
| docs | check | README names every export, value and type, a test keeps it so; JSDoc on every export; costs rechecked, the 408 km view to state (dk-077). |
| license | check | `LICENSE` credits Bruneton's spectral tables (BSD-3) and what the sky pass bundles of helldunkel (Wrensch MIT, Khronos and Filament Apache-2.0, the Apache text); the tarball ships it. |
| assets | check | No data files ship; the inlined spectral tables are credited (as-013's dunstkreis part), the rest is the family's own or cited coefficients. |

## Questions

For the caller, by recommendation: land dk-024 together with sternenheer's one-line rename once its agent is done
(recommended); dk-032 after 1.0 (recommended); `API.md` D5 and F2 as worded above.

For the owner: dk-070's look, the horizon a row darker in 9 references (pictures `S/dk-row/dk070-*.png`, sunset the
clearest), and the remakes it brings in gewoelk and sternenheer; dk-062, whether the sky gets an airglow floor before
1.0, and at what default.
