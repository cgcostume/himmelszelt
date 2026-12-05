# helldunkel's release row, 2026-12-05

Task `hd-row`: bring `@himmelszelt/helldunkel` to "waits for the owner's check" on State of the art, Composable,
Scalable, Sources, Docs, Licenses and Assets. API frozen: nothing renamed or removed; the only additions are a test and
comments. Worked in the shared main tree, scope `packages/helldunkel/**` and `leitstand/tasks/helldunkel.md`.

## Files changed

- `packages/helldunkel/LICENSE`: Filament's notice (Apache-2.0) added, the blue noise stated as the package's own, the
  Apache License 2.0's full text appended (for Khronos' and Filament's code; checked word for word against apache.org).
- `packages/helldunkel/README.md`: a "Types" section naming every exported type, `BLUE_NOISE_SIZE` and the blue noise'
  origin, titles added to the references, the License section names the third-party code, the panorama meter's cost
  corrected from 0.106 to 0.17 ms.
- `src/exposure.ts`, `src/glare.ts`, `src/meter.ts`, `src/white.ts`, `src/wgsl/exposure.wgsl`, `src/wgsl/glare.wgsl`,
  `src/wgsl/tonemap.wgsl`, `src/wgsl/vision.wgsl`: comments only, citations with title or standard number; one JSDoc
  sentence on `adaptationDegree` (CIECAM02 carried down to moonlight is an extrapolation, sota finding 7).
- `src/bluenoise-data.ts`, `scripts/bluenoise.mjs`: the generated file's header states its origin and terms; the script
  writes the same header, so a rerun still reproduces the file byte for byte (checked).
- `tests/readme.spec.ts` (new): every export (values, types, WGSL strings) is named in the README; every name the
  README's examples import exists in `dist`; the README's WGSL example compiles under Dawn.
- `leitstand/tasks/helldunkel.md`: hd-024 ticked (documented core only), hd-047 annotated, hd-057 to hd-064 added.

## Verification

- `pnpm --filter @himmelszelt/helldunkel build`: clean. `pnpm typecheck` at the root: helldunkel clean; the site fails
  in `site/src/components/sternzeit/bench.ts` and `Costs.astro` (sternzeit's `PLANETS`, a missing `bench.json`), outside
  this scope. `pnpm lint`: 23 warnings, all in `site/**/*.css`, none in helldunkel; `biome check packages/helldunkel` clean.
- Tests: `flock gpu.lock env HELLDUNKEL_GPU=1 playwright test`: 73 passed, 0 skipped (was 70 with 46 GPU; now 3 more,
  one of them on the GPU). Without the GPU: 27 passed, 46 skipped.
- Site: http://localhost:4321/helldunkel/ in Chromium with real WebGPU (amd rdna-3), scrolled through so every island
  draws: status 200, 17 canvases, no console errors or warnings. Screenshot `S/hd-row/helldunkel-top.png`.

## 1. State of the art

Each finding of `2026-11-29-helldunkel-sota.md` against today's code:

| # | Finding | Today | State |
|---|---|---|---|
| 1 | Night vision: Jensen's one blue | three models since Q-53, Wanat and Mantiuk's the default; README calls Jensen's hue "a painter's convention" | done |
| 2 | `"aces"` names Narkowicz's fit; Neutral "after Khronos" | `"filmic"` everywhere, no `"aces"` id left in any package or the site (grep); Neutral documented "after Khronos PBR Neutral" with both departures in README, JSDoc, WGSL | done |
| 3 | "looks the same", ISO 12232 claim, "saturates" | `exposure.ts` says stored the same, shown 0.79 stops brighter; `tonemap.wgsl` and README say 118 of 255 is helldunkel's choice, 0.3 stops above ISO 12232 with K = 12.5; "saturates" names the sensor, not the display | done |
| 4 | Dither lifts black (12.5 % on code 1) | `hdDitherBy` fades to uniform noise within half a step of black and white, after Gjoel 2016; pinned in `dither.spec.ts` | done; float target at 1,023 levels stays hd-052 |
| 5 | Veil: "a two-hundredth for a camera" stated as fact | README: dunstkreis' `LENS_VEIL` "only stands in for it, at a strength no measurement here gives" | done |
| 6 | Display P3, gamut mapping | absent, as decided (D8) | after 1.0, hd-052 |
| 7 | White balance "within a few percent" | the claim is in the chapter only (`helldunkel.mdx:198`); JSDoc now flags the night degree as an extrapolation | package done, site left |
| 8 | Metering | at the state of the art; `lowLight` default open | hd-014, owner (D5) |
| 9 | EV100 | at | done |
| 10 | Chapter draft stale | still in `helldunkel.mdx`: `ulichney1988` cited for void and cluster (lines 31, 307, 429; the method is Ulichney 1993), "1.12, 1, 0.98" and "1.35, 1, 0.78" without "relative to green" (204), "within a few percent" (198), "0.02 ms" for the finish (399; measured 0.048 at 1080p), "three quarters of white" (271) | site, outside scope |

Proposed: **sota `check`**: every finding is fixed in the package or is a decided 1.x addition (hd-052); the chapter's
stale lines are text work for the site.

## 2. Sources

Every source file audited. Each citation now carries author, year and title, or a standard number. Verified on the web
this session (opened, or the bibliographic record found):

- Lagarde, de Rousiers 2014, Moving Frostbite to Physically Based Rendering 3.0 (title; content not opened, as before).
- Krawczyk, Myszkowski, Seidel 2005, Perceptual effects in real-time tone mapping (SCCG): the paper's PDF refused the
  fetch (403); the key α = 1.03 - 2 / (2 + log10(Y + 1)) (eq. 4.11) and τ_rods 0.4 s, τ_cones 0.1 s (eq. 4.6) read in
  Krawczyk's thesis (2007), whose chapter 4 revises that paper, as its introduction says.
- CIE 146:2002, the general disability glare equation: the standard is paid. Its constants, 10/θ³ + (5/θ² +
  0.1 p/θ)(1 + (A/62.5)⁴) + 0.0025 p, and p = 0, 0.5, 1 for dark, brown, blue-green, read in Bará and Bao-Varela 2023
  (Skyglow inside your eyes, IJSL), which quote it. The code's value 1.2 for light blue eyes is not among them and
  could not be verified elsewhere (hd-063). Vos 2003, On the cause of disability glare and its dependence on glare angle, age and
  ocular pigmentation (Clin. Exp. Optom. 86(6)): record found, not opened.
- Thejll et al. 2014, The colour of the dark side of the Moon (A&A 563, A38): read; "the Moon reddens the Solar spectrum
  by 0.90 - 0.64 = 0.26 mag". The JSDoc said "a quarter", now 0.26.
- Kang et al. 2002, Design of advanced color temperature control system for HDTV applications (J. Korean Phys. Soc.
  41(6)): record found through Wikipedia's Planckian locus, which cites it with Kim et al.'s patent for the cubic spline;
  the paper itself not opened, so which of the two holds the coefficients is not settled.
- ICC.1:2022 Annex E (E.3, linearized Bradford): placed there by a W3C CSS WG thread and Green and Habib 2019; the
  specification's text not opened. Lam 1985, Metamerism and colour constancy (thesis): recalled, not verified.
- Filament `ColorGrading.cpp`: opened; the L, M, S, R vectors are there, "generated by a tool called rgb-to-lmsr", and
  it cites Cao et al. 2008, Kirk and O'Brien 2011, Patry 2021.
- Wanat, Mantiuk 2014 (ACM TOG 33); Kirk, O'Brien 2011 (ACM TOG 30(4)); Cao, Pokorny, Smith, Zele 2008 (Vision Research
  48(26)); Jensen et al. 2000, Night Rendering (UUCS-00-016); Ulichney 1993 (SPIE 1913, 332-343): records found.
- Not looked up this session, titles as known: Larson, Rushmeier, Piatko 1997; Narkowicz 2016; Wrensch, Minimal AgX
  Implementation; Jimenez 2014; Bayer 1973; Gjoel 2016; CIE 159:2004, CIE 191:2010, CIE 15:2018, IEC 61966-2-1, ISO
  12232, ISO 2720. The site's reference list, seen in the screenshot, gives the same titles for Bayer, Jimenez,
  Narkowicz, Wrensch, CIE 191 and CIE 146.

Proposed: **sources `check`**: cited where used, with the unverified items named above for the owner to accept or not.

## 3. Licenses and assets

Tarball (`npm pack --dry-run --json`), 57.0 kB packed, 167.4 kB unpacked, 8 files: `LICENSE` (14.2 kB), `README.md`,
`dist/index.d.ts`, `dist/index.js`, `dist/shaders-*.js`, `dist/wgsl.d.ts`, `dist/wgsl.js`, `package.json`. No data
files: the blue noise is inlined in `dist/index.js` as 5.5 kB of base64.

Third-party pieces that ship and their credit:

| Piece | Where | Terms | Credited |
|---|---|---|---|
| Khronos PBR Neutral | `hdToneMapNeutral*` | Apache-2.0, © 2024 The Khronos Group | `LICENSE`, since f237629; no NOTICE file upstream (checked) |
| Wrensch's minimal AgX | `hdToneMapAgx` | MIT, © 2024 Missing Deadlines | `LICENSE`, since f237629 |
| Filament's `scotopicAdaptation` and its L, M, S, R responses | `hdNightKirkOBrien`, `hdNightWanatMantiuk`, their TS twins | Apache-2.0, © 2020 The Android Open Source Project | **new**: it was cited in the README and the code but missing from `LICENSE`; no NOTICE file upstream (checked) |
| Apache License 2.0 text | `LICENSE` | | **new**: Apache 4(a) asks to give recipients a copy, a link alone did not |
| Narkowicz's fit, Jimenez's noise constants, Bayer's matrix | tone curve, dither | five fitted numbers and formulas from papers and a blog | cited; no notice, judged not copyrightable code (the owner may want a second opinion) |

**as-013, the blue noise.** Origin established: `scripts/bluenoise.mjs` in the package makes it by Ulichney's
void-and-cluster method from the fixed seed 20120315, and rerunning it reproduces `src/bluenoise-data.ts` byte for byte
(checked twice, before and after the header change). Both were added in e4975e4 (2026-11-21); the method's code first
appeared in the site's scene in 5141ed5 (2026-09-27). Nothing is copied from any outside source, so it is the package's
own work under MIT, now said in the data file, the script's output, `LICENSE` and the README. No replacement needed.

Proposed: **license `check`**: every shipped third-party piece credited with its terms and the Apache text included.
**assets `check`**: the one inlined asset is generated by the package's own script, reproducibly, and stated so.

## 4. Docs

README checked against the code: options, defaults, formats, costs, and the export list. What was missing: the exported
types (only in JSDoc) and `BLUE_NOISE_SIZE`; added. Every exported declaration in `src/` has JSDoc (checked by script).
The README's examples: the imports exist in `dist`, and the tone curve example compiles as WGSL under Dawn; both are now
pinned by `tests/readme.spec.ts`, as is "every export named in the README". The quick start's canvas code is not run
(it needs a canvas), only its imports checked. No API reference is generated (the status note says so; that is a site
task, TypeDoc).

Proposed: **docs `check`**: the README matches the code and a test keeps it so.

## 5. Composable

### FRAME.md point by point

| Rule | helldunkel today | Adopted |
|---|---|---|
| R1 units | ENU, cd/m², lux, linear Rec. 709 against D65; public angles in degrees (the veil in WGSL too) | yes; `MeterFocusRadians` deprecated but exported (hd-062) |
| R2 camera | takes the camera's exposure as a `GpuFloat` (byte 96 of `HzCamera`), nothing else of the camera; does not export the `hz` snippet | partly: nothing needs more until the veil (hd-041) |
| R3.1, 3.2 exposure | owns `1 / (1.2 · 2^EV100)` in TS and WGSL; meter and display take the source's `exposure` | yes |
| R3.6 meter | reads the scene divided by `exposure`, strided to 256, the texel moved by `frame` | yes |
| R3.7 auto exposure | `createExposurePass`, on the GPU, no readback in the frame; takes the meter's or dunstkreis' `meteredEV100` | yes, but no `pending` (hd-059) |
| R4 layer | the display pass reads any float format by `textureLoad`, rgba16float included | yes |
| R7.1, 7.2 finish | white balance with night vision in one step, curve with headroom, dither, store; options, off by default | yes, but the veil (step 1) is missing: hd-041 |
| R7.3 outputs | rgba8unorm, rgba16float with extended tone mapping; bgra8unorm only with "bgra8unorm-storage", else it throws | partly: no render pass fallback (hd-061) |
| R7.5 single passes | `hdToneMap`, `hdApplyWhiteBalance`, `hdNightVisionBalanced`, `hdDitherBy`, `hdBlueNoise`, `hdVeil` exported binding-free | yes |
| R8 lights | not read; the exposure pass can follow `meteredEV100` at byte 28 as a `GpuFloat` | yes for exposure; the veil would read the illuminances |
| R11.2 encode | writes a uniform slot per encode in a ring of 64, so two encodes before one submit hold | the intent yes, the letter no (documented in hd-017) |
| R11.3 pending | none | no (hd-059) |
| R12 precise mode | the display pass reads rgba32float, but never exposes: R12.1 has the finish expose cd/m² | no (hd-060) |

### hd-041, the veil in the display pass: not built

DECISIONS.md settles where the veil belongs (the finish, over everything, every bright source; Q-20) and R7.2 its place
in the order (first, `hdVeil` of R8's illuminances times what stands in front, times exposure). Q-67 adds that the list
carries each source's local dimming and night vision judges a pixel by its light before it. What is not settled, and
would freeze with 1.0 once built:

1. **The per-pixel ray.** The pass needs the camera. Recommended: an encode option `camera: GPUBuffer` (`HzCamera`), with
   helldunkel bundling `reisszeug/hz.wgsl` and exporting the `hz` snippet as fam-020 asks of every GPU package.
2. **The sources' form.** CPU values per encode, or the GPU lights buffer, or both. Recommended: both, copied into the
   parameter slot by `copyBufferToBuffer` as the exposure already is, so no binding changes: `veil: { lights?: GPUBuffer
   (HzLights, Sun and Moon), sources?: { direction, illuminance, ... }[] up to 4, age?, pigment?, strength? }`.
3. **What stands in front.** One factor per source, a number or a `GpuFloat`, and helldunkel stays ignorant of who makes
   it. Nobody makes it yet: the clouds' transmittance towards a source is gw-055 (not built), geometry by a depth test
   at the source's pixel has no owner (the composer, recommended), and whether dunstkreis' `sunIlluminance` already
   carries the Moon's cover in an eclipse is not established.
4. **Strength.** The eye's (1) or a camera's (dunstkreis' `LENS_VEIL` 0.005 in display output, unsourced). Daniel asked
   that it behave the same everywhere, so the display pass' default must match dunstkreis'. Recommended: the eye's, 1,
   since the finish models the eye (night vision, adaptation), and dunstkreis' display default follows; owner's call.
5. **Q-67's dimming.** Recommended: each source carries its disc's angular radius and its dimming factor (a number or
   `GpuFloat`); inside the disc, night vision takes the pixel's luminance divided by the dimming for its range share,
   so the disc keeps its color, and the result is scaled back. This is a mechanism Q-67 implies but does not spell out.
6. Settled, no question: the veil is light in the eye, added before white balance and night vision; a point source with
   the cap inside 0.1°, as `hdVeil` has it (folding over the disc stays a later refinement); the cost, a few ALU per
   source and pixel, is no concern next to 0.05 ms for the pass.

Points 3 and 5 depend on producers that do not exist and a mechanism that is my reading of Q-67, so building now would
freeze guesses. Recorded as hd-064 for a Q-number.

### hd-047

helldunkel's floor is 2^-32 cd/m² in `ev100FromLuminance` and `hdEV100FromLuminance`, pinned by `exposure.spec.ts`
(0 and -1 give -29; the GPU twin at 0, 1e-20 and 2^-32 too). Left, outside scope: nachtgestirn's internal copy,
`packages/nachtgestirn/src/orientation.ts:232-233`, `Math.max(luminance, 1e-6)`; it should take 2^-32 or bundle
helldunkel's function. No other package re-derives it (grep).

Proposed: **compose `wip`**: the frame rules are adopted but for the veil (hd-041, P0, design open), `pending`, the
precise mode and the bgra8unorm fallback.

## 6. Scalable

Rerun under the GPU lock, Dawn in Node (`webgpu` 0.6.1), RX 7900 XT, timestamps without quantization, medians of 41
runs after 30 warm-ups, sources in three copies taken in turn; the GPU showed 14 to 16 % load before the runs (other
work on the machine). Script `S/hd-row/bench.mjs`.

| | README | 2026-12-05 |
|---|---|---|
| meter, 1920x1080, every texel | 0.057 | 0.065 |
| meter, 1920x1080 / 3840x2160, `maxSize` 256 | 0.016 / 0.019 | 0.015 / 0.021 |
| meter, 4096x2048 panorama, every texel | 0.106 | **0.17** |
| meter, cube 6 x 512, every texel | 0.058 | 0.062 |
| exposure step | 0.004 | 0.0036 |
| display 1920x1080 / 2560x1440 / 3840x2160, rgba8unorm, dither | 0.046 / 0.078 / 0.177 | 0.048 / 0.083 / 0.181 |

All within the 15 % noise but the panorama. Its 0.17 ms holds for one source or three, for smooth or grainy content, and
a build of 66c6416, where 0.106 was noted, measures the same in one process, interleaved (0.172 against 0.172 ms): the
old number came from the measurement, not the code. README corrected to 0.17. The status note's three numbers (0.016,
0.057, 0.004) hold within noise.

The two tiers, per frame, measured the same way:

| | 1920x1080 | 2560x1440 |
|---|---|---|
| fast: the display pass, curve and dither (white balance costs nothing more) | 0.050 | 0.083 |
| full: + night vision (Wanat and Mantiuk; Kirk and O'Brien 0.006 less) | 0.060 | 0.102 |
| + auto exposure: meter at `maxSize` 256 and the exposure step | +0.020 | +0.023 |

So the whole of helldunkel per frame stays near 0.08 ms at 1080p and 0.125 ms at 1440p, an eighth of the 1 ms budget
at 1440p. The every-texel meter (HDRI, cube) is for occasional readings, documented as such.

Proposed: **scale `check`**: the per-frame costs hold and the two tiers are measured.

## Proposed cell states

| Cell | State | Note |
|---|---|---|
| sota | check | Every finding of 2026-11-29 fixed in the package (aces renamed filmic everywhere, black stays black under dither, the docs' claims honest) or a decided 1.x addition (hd-052); the chapter's stale lines are site work. |
| compose | wip | FRAME adopted but for the veil in the display pass (hd-041, design questions in hd-064), `pending`, the precise mode and the bgra8unorm fallback (hd-059 to hd-061). |
| scale | check | Rechecked 2026-12-05 under Dawn: meter 0.015 to 0.021 ms at 256 cells, exposure step 0.004, finish 0.050 (fast) or 0.060 (night vision) ms at 1080p; the panorama is 0.17, not 0.106. |
| sources | check | Every citation carries author, year and title or standard number; CIE 146's constants checked through a secondary source, pigment 1.2 and Lam 1985 unverified (hd-063). |
| docs | check | README matches the code, every export named, the examples pinned by `tests/readme.spec.ts`. |
| license | check | `LICENSE` credits Khronos, Wrensch and now Filament, with the Apache License's text; the tarball holds only dist, README, LICENSE, package.json. |
| assets | check | The blue noise is the package's own, made by `scripts/bluenoise.mjs` from a fixed seed and reproduced byte for byte; stated in the code, LICENSE and README (as-013, helldunkel's part). |

## Left, outside this scope

- site: `helldunkel.mdx` lines 31, 198, 204, 271, 307, 399, 429 (section 1, row 10); the chapter's references should
  cite Ulichney 1993 for void and cluster.
- nachtgestirn: the 1e-6 floor (hd-047).
- `leitstand/tasks/assets.md` as-013: helldunkel's part can be ticked; sternzeit's ΔT and dunstkreis' spectral tables
  are other rows'.
- `leitstand/REVIEW-QUEUE.md`: a Q-number for hd-064 (veil design) and for hd-062 (`MeterFocusRadians` against the
  freeze).
- Root `pnpm typecheck` fails in `site/src/components/sternzeit/` (another agent's work in progress).
