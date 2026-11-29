# helldunkel against the state of the art

Review for the "state of the art" criterion of `@himmelszelt/helldunkel`, 2026-11-29, after the API freeze pass
(66c6416). Read and report only: no source was changed. Every statement carries its origin: **read** (in the named
source, opened during this work), **computed** (here, from the code or a formula; the script was
`scratchpad/sota/calc.mjs`, which does not survive a reboot), or **recalled** (from memory, not checked).

Verdicts used: **at** the state of the art; **before 1.0** (behind, and a later change would break the API or the
look); **after 1.0** (behind, can be added without a break); **simpler on purpose** (with the reason that holds).

## Ranked findings

| # | Part | Finding | Verdict | Owner's decision |
|---|---|---|---|---|
| 1 | Night vision | Jensen's single blue from 2000, uncalibrated by its own source; engines moved to a rod model after Cao et al. The look and `coneShare` freeze with 1.0 | before 1.0 | yes |
| 2 | Tone curves | "aces" is Narkowicz's fit of 2016, not ACES; ACES 2.0 is a different rendering. The name freezes. "neutral" deviates from Khronos in two places and the docs call it Khronos' | before 1.0 (names and docs only) | yes, the name |
| 3 | Exposure and middle gray | "looks the same in any of them" overstates: the gain of 1.728 puts helldunkel 0.79 stops above an engine that feeds exposed light straight into the same curve. The ISO 12232 claim is off by 0.3 stops | at, docs overstate | no, unless the gain is reopened |
| 4 | Dither | Triangular dither clamped at black lifts black: 12.5 % of black pixels land on code 1. A float target is not dithered at all | before 1.0 is cheapest (pixel values are pinned by tests), no API change | no |
| 5 | Veil | CIE's equation is the right model for the eye. The "two-hundredth for a camera" is an unsourced number stated as fact. The disc is treated as a point | at for the eye, docs overstate | no |
| 6 | Display, HDR, wide gamut | Matches what ships. No browser tells a page its headroom, so a plain `headroom` number is right. Display P3 and gamut mapping can be added, but only as options that are off by default | after 1.0 | no (D8 stands) |
| 7 | White balance | Linear Bradford is what ICC uses; Filament uses CAT16. For the Sun's and the Moon's white the two differ by 0.7 % and 2.0 %; for a tungsten white by 10.7 %, so "within a few percent" holds only near D65 | at | no |
| 8 | Metering and auto exposure | Histogram, percentiles, center, spot, mask, asymmetric adaptation: what Unreal and HDRP do, with finer bins and at 0.02 ms. Low-light curve is empirical by its own authors' word | at | D5 (`lowLight` default) is still open |
| 9 | EV100 | Same formulas as Frostbite, Filament, Unreal | at | no |
| 10 | Chapter draft | Several statements are stale against the frozen code | text work (hd-045) | no |

## 1. Night vision

**What helldunkel does.** `darkAdaptedEye` (`src/vision.ts`), `hdDarkAdaptedEye` and `hdDarkAdaptedEyeBalanced`
(`src/wgsl/vision.wgsl`), `darkAdapted` on the display pass. Per pixel: a cone share by a smoothstep over
log10 of the luminance from 0.01 to 4 cd/m² (`coneShare`, exported), the chromaticity blended towards x 0.25, y 0.25
(`HD_NIGHT_BLUE`, a constant), the luminance blended towards 0.4468 times Larson's scotopic luminance (**read**, the
code). It is Jensen et al. 2000, number by number (**read**, in `reviews/2026-11-28-night-tint-and-metering.md`, which
opened both of Jensen's reports; not opened again here).

**State of the art.**

- Jensen's own report calls the hue uncalibrated and picked the bluest of ten paintings; their mean is x 0.29, y 0.28
  (**read**, the review of 11-28).
- Krawczyk, Myszkowski, Seidel 2005 use a rod sensitivity 0.04 / (0.04 + Y) and a night gray of 1.05, 0.97, 1.27 in
  RGB after Hunt 1995 (**read**, Krawczyk's thesis, eq. 4.7 and 4.15). That gray is x 0.300, y 0.300 (**computed**).
  So of three published night grays, 0.300/0.300, 0.29/0.28 and 0.25/0.25, helldunkel has the bluest.
- Kirk and O'Brien 2011 model the shift as rod input into the cones' opponent channels, fitted to Cao et al. 2008,
  with free scales x = y = 15, z = 5, and write of Durand and Dorsey's and Khan and Pattanaik's approach that
  "blending a linear amount of a single blue color is inconsistent with psychophysical data" (**read**, tech report
  EECS-2011-91, ch. 2 and eq. 5.4 to 5.6). Jensen's blend is of that kind.
- Wanat and Mantiuk 2014 use the same Cao model with rod gains k1, k2 measured at 10, 0.62 and 0.10 cd/m², add a
  saturation s(Y) = Y / (Y + 0.108), and fault Kirk and O'Brien for applying the shift to the whole image, "a bluish
  haze"; theirs applies it "selectively, only in the dark regions", and "the color cast due to Purkinje shift is
  visible, but only at low luminance levels" (**read**, the paper, sec. 5 and 6). They also model loss of acuity and
  contrast.
- Engines: Filament's color grading has a `nightAdaptation` step that converts to cone plus rod responses (LMSR),
  adds the rod contribution and converts back, citing Cao 2008 and Kirk and O'Brien 2011 and crediting Patry's
  SIGGRAPH 2021 talk on Ghost of Tsushima (**read**, `filament/src/details/ColorGrading.cpp`; Patry's slides were not
  opened).

**Gap.** How fast color fades is defensible: helldunkel's cone share is 0.33, 0.60, 0.86 at 0.1, 0.3, 1 cd/m², Wanat
and Mantiuk's s(Y) is 0.48, 0.74, 0.90 (**computed**), and it is applied per pixel, as they ask. The hue is not: one
fixed blue, the strongest on record, where the measured effect is a mild shift that depends on the color. Loss of
acuity and noise are absent, which is fine for a sky library (**simpler on purpose**: a blur is a second pass, and
stars are points drawn by another package).

**Verdict: before 1.0, owner's decision.** What breaks later: the look of every night picture with `darkAdapted` on,
and three names that are Jensen's model and nothing else: `coneShare`, `hdConeShare`, `HD_NIGHT_BLUE`. A rod model
after Cao has no single cone share. Options, cheapest first:

1. Keep Jensen's structure, move the rods' color to a calibrated one (0.29, 0.28 or Hunt's 0.30, 0.30), and say in
   the README that the hue is a painter's convention, not a measurement. No API change. The question has been open
   since sh-065.
2. As 1, and keep `coneShare` out of the public API or document it as "this model's", so a later model need not carry
   it. sternenheer's per-star share (sh-067) is the one known user.
3. The LMSR model as Filament has it: a few 3x3 and 4x3 products per pixel and one strength, no texture. Not verified
   here that it looks better on a sky; Wanat and Mantiuk's remark on Kirk's haze says it must stay selective.

`darkAdapted: boolean` can widen to `boolean | { ... }` after 1.0 without a break, so a second model is addable; the
default's look is what freezes.

**Overstated.** README: "below 4 cd/m² the rods take over, colors fade, and the moonlit night turns blue", stated as
physics. The fade is; the blue of this strength is a choice.

## 2. Tone curves

**What helldunkel does.** `src/wgsl/tonemap.wgsl`: `hdToneMapNeutral` and `hdToneMapNeutralHdr`, `hdToneMapAgx`
(Wrensch's polynomial fit), `hdToneMapAces` (Narkowicz's fit), `hdToneMapClip` and `hdToneMapClipHdr`, `hdToneMap` by
id; `ToneCurve` and `TONE_CURVE_IDS` in `src/tonemap.ts`. Every curve multiplies by 1.728 first and returns
sRGB-encoded values (**read**, the code).

**State of the art.**

- Khronos PBR Neutral: the offset f is taken from the darkest channel and subtracted, compression starts at 0.76,
  desaturation 0.15; "there are no hue shifts", the mapping is "1:1 and analytically invertible", it "only supports
  output to sRGB" and "does not apply any gamut mapping" (**read**, the specification's README). Built for
  e-commerce, to keep base colors; the authors expect to adjust the curve for HDR at the 0.8 threshold (**read**,
  modelviewer.dev's tone mapping article).
- AgX: used in Blender, Godot and three.js; the popular implementation is a LUT and "supports SDR output only", "an
  HDR extension is a work in progress" (**read**, Polyphony Digital's SIGGRAPH 2025 course slides). Filament ships
  AgX with Blender's matrices, Wrensch's curve fit and the looks "golden" and "punchy" (**read**,
  `filament/src/ToneMapper.cpp`).
- ACES: 1.3 maps scene 0.18 to 10 nits of 100; 2.0 is a new rendering in a JMh space after Hellwig 2022, tone scale
  on J alone, then chroma compression and gamut compression, hue kept, one algorithm for every peak luminance, 0.18
  to 10 nits at a peak of 100 and 14.5 at 1,000 (**read**, docs.acescentral.com, rendering overview and tone
  mapping). Filament names the true transform "ACES" and Narkowicz's fit "Filmic" (**read**, `ToneMapper.cpp`).
- Gran Turismo 7 (SIGGRAPH 2025): per-channel curves "cause hue twist"; their curve takes the display's peak as a
  parameter, "HDR as a natural extension of SDR", and blends a per-channel result with a luma and chroma separated
  one in ICtCp; other tone mappers put 0.18 at 18 nits on an SDR display, ACES at 10 (**read**, the slides). Filament
  already ships it as `GT7ToneMapper` (**read**).

**How each treats hue at high luminance** (**read** in the code, judged against the sources above): Neutral scales
towards white along the line to the gray axis, no hue shift, the current direction of the field; AgX is per channel
in rotated primaries, a soft path to white with small twists; the ACES fit is per channel in Rec. 709, the strongest
twist (bright orange to yellow), which ACES 2.0 itself has removed; clip twists hardest.

**What "one middle gray" means here** (**computed**): a metered average shows at 0.140 linear through Neutral and
the ACES fit (code 105), 0.18 through clip (118). True ACES would show it at 0.10. So "one middle gray" is one input
convention, 0.18 into every curve; the output grays differ by design, and the README says so correctly.

**Gaps.**

1. `"aces"` names a ten-year-old luminance fit of ACES 1.0's SDR output, applied per channel. It is not ACES 1.3 or
   2.0 and has neither's color behavior. The README and JSDoc say "Narkowicz's fit", which is honest, but the id is a
   frozen name. A real ACES 2.0 later would need another id beside it.
2. `hdToneMapNeutral` is not Khronos' function in two places: the black offset is applied as a scale by the
   brightest channel, not subtracted by the darkest, and the HDR variant is helldunkel's own (Khronos specifies sRGB
   SDR only). Both are argued in the code's comments and both are improvements for a sky. The README and the chapter
   call the curve "Khronos PBR Neutral" without the word "after".
3. Neutral's toe comes from the 4 % Fresnel reflection of product shots. On the dim end it is steep: an input of
   0.02 of white shows at 0.0025, 8 times darker, 0.01 at 16 times darker; the ACES fit darkens the same inputs 4.1
   and 5.3 times (**computed**). This is a filmic toe like any other and the pictures were judged with it; it is
   named here because it is the default curve of a library that draws nights.
4. AgX's fit is written out as code values directly. Its reference linearizes with a power of 2.2 and lets an sRGB
   target encode: a curve value of 0.05 becomes code 5 there and code 13 here, 0.2 becomes 48 against 51
   (**computed**). Writing it directly treats the display as a pure 2.2 power, which is AgX's own assumption
   (**recalled**); the docs' "about sRGB" covers it. Deep shadows are lighter than through Wrensch's or Filament's
   code.

**Verdict.** The set of curves is **at** the state of the art for a small library: a hue-preserving default, AgX,
a legacy filmic fit, none. ACES 2.0 and GT7 are **simpler on purpose** to leave out: ACES 2.0 needs gamut boundary
tables and a color appearance model, far beyond "a few lines a renderer's last pass runs anyway"; GT7's curve could
be an **after 1.0** addition by a new id. No HDR for AgX is **at** (the field has none yet). **Before 1.0**, the
owner decides the id `"aces"`: keep it (three.js uses "ACES Filmic" for the same fit, **recalled**) or rename to
`"filmic"` as Filament does, which leaves "aces" free. And the docs say "after Khronos" with the two deviations.

## 3. Exposure

**What helldunkel does.** `src/exposure.ts`: `exposureFromEV100` = 1 / (1.2 x 2^EV100), `ev100FromLuminance` =
log2(L x 100 / 12.5), `lowLightCompensation`, `localAdaptation`; twins in `src/wgsl/exposure.wgsl`;
`exposureCompensation` in stops on the exposure pass, subtracted from the EV100.

**State of the art.** Filament's documentation gives the same three: EV100 = log2(L x 100 / 12.5) with K = 12.5,
Lmax = 78 / (S x q) x N² / t with q = 0.65, so 1.2 x 2^EV100, and EV100' = EV100 - EC (**read**, Filament.md.html,
"Physically based camera"). It follows Lagarde and de Rousiers 2014, which was not opened itself. ISO 12232:
S_sat = 78 / H_sat, with 18 % gray at 18 % / sqrt(2) = 12.7 % of saturation, half a stop of headroom; S_sos =
10 / H_sos, H_sos the exposure that gives 118 of 255 (**read**, Wikipedia "Film speed"; the standard itself is paid
and was not opened). Unreal's exposure settings carry a `calibration_constant` of 18 and `apply_physical_camera_exposure`
(**read**, the 5.0 Python API in a search result); that the constant means "the metered average lands at 18 %" is
**recalled**, Epic's 4.25 article refused the fetch.

**Gap: none in the formulas.** Three statements overstate:

1. `exposure.ts:2-3` and the chapter: "a scene exposed at the same EV100 looks the same in any of them". It is
   stored the same. Shown, helldunkel multiplies by 1.728 before every curve, so through the same curve it is 0.79
   stops brighter than Filament or Frostbite, which feed exposed light to the curve as it is (**computed** from
   the code; Filament's own correction is a factor 1 / 0.6 on its legacy ACES only, **read**). The gain is a sound
   answer to a real inconsistency in those engines, and the same end as Unreal's 18 % calibration. It should be
   described as helldunkel's choice.
2. README and `tonemap.wgsl:13-14`: clip shows the metered average "at 18 %, 118 of 255, as ISO 12232's standard
   output sensitivity has a camera do". A K = 12.5 meter exposes at q x K / S = 8.125 / S lux seconds; the standard
   output sensitivity puts 10 / S at 18 %, so the metered average would land at 14.6 %, code 107 (**computed** from
   the formulas read above). 0.3 stops, inside the standard's own tolerance of a third of a stop (**read**), but
   not "as ISO 12232 has it".
3. "1 is the luminance that just saturates" (README, `FRAME.md` R3.2). After the gain, display white through clip is
   0.579 in the stored layer. "Saturates" means the sensor of ISO 12232, not the display; one sentence would say so.

**Verdict: at.** The 1.2 is a lens constant with no meaning in a renderer, and every engine read here keeps it for
compatibility; so should this. The gain was decided on 2026-11-28 (D2). If it is ever to change, that is **before
1.0**: it shifts every picture by a constant and changes where display white lies in the layer.

`lowLightCompensation` is Krawczyk's key, 1.03 - 2 / (2 + log10(Y + 1)), over 0.18 (**read**, thesis eq. 4.11). Its
authors write that "there is no scientifically based experimental data" for it and that they "empirically specify
key values" (**read**). Engines do the same job with an authored curve of compensation over the scene's EV100
(Unreal's exposure bias curve, **read** in the API listing). So: a defensible default, not a law of vision, and
dunstkreis' ramp over the day is the engine way of saying the same. `localAdaptation` is helldunkel's own, with no
literature claimed. Fine as documented.

## 4. Metering and auto exposure

**What helldunkel does.** `src/meter.ts`, `src/wgsl/meter.comp.wgsl`: a log histogram of 2,048 bins, 32 to a stop,
over 64 stops; geometric mean with a floor `rangeStops` below the brightest percent, or between `percentiles`;
`focus` (center-weighted, spot), `mask`; solid-angle weights for cube and panorama; thinned to 256 cells with a
jittered texel; `adapt` by exponential decay in EV, 0.4 s to brighter, 1.5 s to darker. `src/autoexposure.ts`: the
exposure step, compensation, limits, no readback. Costs 0.016 to 0.019 ms and 0.004 ms (README, not measured again).

**State of the art.** Unreal: a histogram of log luminance with 64 bins as the default method, low and high percent
(defaults 10 and 90), speed up 3.0 and speed down 1.0 in stops per second, min and max EV100, a metering mask, a
compensation curve, pre-exposure of the scene color by the last frame's exposure (**read**, Epic's auto exposure
page and the API listing). Unity HDRP: automatic and automatic histogram modes; average, spot, center-weighted,
mask-weighted and procedural-mask metering; progressive or fixed adaptation with separate speeds dark to light and
light to dark; limits; compensation; a target mid gray; curve mapping (**read**, HDRP 17 exposure reference; its
defaults are not on the page). Filament: downsampling or a histogram, spot, center-weighted and matrix metering,
exponential adaptation after Pattanaik et al., and the remark that both meter luminance after albedo (**read**).

**Gap: none.** helldunkel has every mode the two engines have, finer bins (32 against about 5 per stop over
Unreal's default range, **computed** from 64 bins over -8 to 4), correct solid angles, and the cost of a per-frame
meter. The floor by `rangeStops` is helldunkel's own and well argued. Adaptation is faster to brighter than to
darker in all three. Unreal and HDRP speak of stops per second, helldunkel of time constants; Krawczyk et al. give
0.4 s for rods and 0.1 s for cones towards light (**read**, thesis eq. 4.6), so 0.4 s is in the literature and 1.5 s
is a game's compromise, as the JSDoc already says.

**Verdict: at**, and ahead of the engines in resolution. Open and already known: the `lowLight` default (D5,
hd-014). Illuminance-based metering (Lagarde) does not apply to a sky.

## 5. Display: encoding, HDR, wide gamut, gamut mapping

**What helldunkel does.** `hdEncodeSrgb`, `hdEncodeSrgbExtended` (`tonemap.wgsl`); `createDisplayPass` and
`displayCanvasConfiguration` (`src/display.ts`): rgba8unorm, bgra8unorm or rgba16float, `toneMapping: { mode:
"extended" }` above a headroom of 1, `headroom` a plain number per encode. Rec. 709 primaries only; negatives are
clamped per channel.

**State of the art.**

- WebGPU: `format` may be bgra8unorm, rgba8unorm or rgba16float; `colorSpace` "srgb" or "display-p3"; `toneMapping`
  "standard" clamps to [0, 1] "in the color space of the screen", "extended" shows values above 1 up to the
  display's range (**read**, MDN `GPUCanvasContext.configure`). There is no 10-bit canvas format (**read**, same).
- Support: Chrome and Edge from 129 on ChromeOS, macOS and Windows, from 144 also on Linux with Intel Gen12+ GPUs;
  Firefox and Safari "not supported" (**read**, MDN's browser-compat-data, `GPUCanvasContext.json`, main branch).
  A search result says Safari 26 has it with caveats and a WebKit bug of 2025 says the setting is accepted without
  effect on macOS; I could not settle which holds today.
- Learning the headroom: no shipped API gives a page the number. The `dynamic-range: high` media query says yes or
  no (**read**, ColorWeb CG's HDR canvas proposal); a `Screen.colorInfo` and a headroom in `ScreenDetailed` are
  proposals (**read**, same, and the W3C list thread's title); the TAG's review of "HDR on the web" closed in May
  2026 and notes features "abandoned due to security and privacy concerns" (**read**, design review 1194).
- Gamut mapping: CSS Color 4 reduces chroma at constant lightness and hue in OkLCh and calls per-channel clipping
  "the simplest and least acceptable method", which "results in a hue shift" (**read**, css-color-4). Ottosson's
  gamut clipping does it in Oklab without a per-pixel search and notes clipping is still needed after tone mapping
  (**read**, his article). ACES 2.0 compresses in its JMh space (**read**).

**Gap.** None in what ships: the canvas setup is exactly the shipping API, and taking the headroom as a number is
the only honest design while no browser reports one. Display P3 and Rec. 2020 output and a hue-keeping gamut
mapping are absent, as decided (D8). The Neutral curve is the right carrier for both later: it is hue-preserving
and its HDR form keeps everything below 0.76 as in SDR, the same goal the GT7 authors state.

**Verdict: after 1.0**, with one condition that matters now: a gamut mapping added later must be an option that is
off by default, or the default look changes. The curves returning encoded Rec. 709 values (D3) means wide gamut
arrives as new functions and a new `DisplayOptions` field, not as a change to the existing ones; that is additive.
Note for then: an rgba16float canvas in "srgb" already carries wider colors as negative and above-1 values
(**read**, MDN's wording on clamping in the screen's space), so wide gamut needs no new canvas format, only curves
that stop clamping negatives.

## 6. Dither

**What helldunkel does.** `hdDitherBy`, `hdDitherBlue`, `hdBlueNoise`, `hdDither`, `hdBayer` (`tonemap.wgsl`);
64x64 void-and-cluster ranks (`src/bluenoise.ts`); one noise value for all three channels, shaped to a triangular
distribution 2 steps wide, added to encoded values; moved by the golden ratio per frame; the display pass clamps to
[0, white] and dithers 8-bit targets only, with 255 levels.

**State of the art.** Gjoel, "Banding in Games" (2016): dither encoded values with triangular noise 2 LSB wide;
"due to clamping, the boundaries around black/white (0/1) become wrong when using 2LSB triangular dithering", the
remedy "to lerp to a 1LSB uniform-PDF noise at boundaries" (**read**, the slides). Wolfe et al. 2022,
spatiotemporal blue noise: independent masks per frame are white over time; golden-ratio animated blue noise is
"competitive" for a few frames but shows "high-frequency strobing" under motion and loses at 64 frames of
accumulation; an RGB dither "requires three random values per pixel" (**read**, arXiv 2112.09629).

**Gaps.**

1. Black is lifted. With the clamp at 0, a pixel of exactly 0 gets code 1 in 12.5 % of the cases, a mean of 0.125
   code values where it should be 0 (**computed**, a million samples of `hdDitherBy`'s shaping). Gjoel names this
   exact flaw and its remedy. In a night frame with a black ground or an eclipsed disc this is a faint grain on an
   OLED in a dark room. The fix lives inside `hdDitherBy` or the pass and changes no signature.
2. A float target is not dithered ("its steps are far finer than eight bits'", chapter). True for the texture; the
   display behind an HDR canvas still has 8 or 10 bits, and the compositor's rounding is not dithered as far as I
   know (**recalled**, not verified). `dither: true` on rgba16float dithers at 255 levels, too coarse for a 10-bit
   panel. A sky's slow gradients are the test case. An honest default would be dither on for float too, at 1,023
   levels; no API change.
3. One value for three channels keeps the grain gray, which is a defensible choice (no color noise) at the cost of
   a little more visible luminance grain than three decorrelated values. Fine.

**Verdict.** Blue noise with a triangular shape on encoded values is **at** the state of the art for a final
dither. Spatiotemporal masks are **simpler on purpose** to leave out: they pay off under temporal accumulation,
which a final quantization has none of, and the figures render on demand; they would also cost 16 or more times the
4 KB. The black lift should be fixed **before 1.0** only because pixel-exact tests and reference pictures pin
today's values; nothing in the API moves. 10-bit targets need nothing: WebGPU has no 10-bit canvas.

**Citation mismatch.** The README cites Ulichney 1993 (void and cluster), the chapter cites Ulichney 1988
(`ulichney1988`, "Dithering with Blue Noise"). The data is void-and-cluster ranks, so 1993 is the method's source;
the chapter needs both or the right one.

## 7. White balance

**What helldunkel does.** `whiteBalance(white, degree)` (`src/white.ts`), `hdWhiteBalanceMatrix`
(`whitebalance.wgsl`): von Kries gains in Bradford's sharpened space, to D65 at the white's own luminance, each gain
mixed with 1 by `degree`; `adaptationDegree` is CIECAM02's D; whites from chromaticity, the Planckian locus (Kang
et al.) and the daylight locus.

**State of the art.** ICC v4 recommends the linear Bradford transform (**read**, a search summary of Green and
Habib's comparison; the paper itself could not be opened, nor ICC.1 Annex E). Filament adapts "following the von
Kries method, using the CIECAT16 transform" (**read**, `ColorGrading.cpp`). CAT16 was proposed to repair CAT02's
failures and has itself been criticized (Smet and Ma) (**read**, search summary of colorjs.io's notes; not opened).
One global white for the frame is what engines offer (**read**, Filament's single `whiteBalance`).

**Gap: none that matters.** Both transforms map the white exactly to D65. Over seven test colors they differ by at
most 0.7 % of the largest channel for `SUN_WHITE`, 2.0 % for `MOON_WHITE`, and 10.7 % for illuminant A
(**computed**; the CAT16 matrix is **recalled**). So the chapter's "CAT16 gives the white the same and other colors
within a few percent" holds for the whites of a sky and not for a tungsten lamp; it should say "for whites near
daylight". The partial adaptation is CIECAM02's form. Its value for the night, about two thirds (0.659,
**computed**), extrapolates a formula fitted to surface colors in lit rooms down to moonlight; it is the best
available number, and the JSDoc could say it is an extrapolation.

**Verdict: at.** Mixed lighting (several whites in one frame) is **simpler on purpose**: local white balance is a
research topic for photographs, not a sky library's job. A choice of transform would be an optional argument later.

## 8. Veiling glare

**What helldunkel does.** `veilingGlare`, `meanVeilingGlare` (`src/glare.ts`), `hdVeilingGlare`, `hdVeil`
(`glare.wgsl`): 10/θ³ + (5/θ² + 0.1 p/θ)(1 + (age/62.5)⁴) + 0.0025 p, cd/m² per lux, 0.1° to 100°, with a rounded
cap of helldunkel's own inside 0.1°. Not yet drawn by the display pass (hd-041).

**State of the art.** CIE 146:2002, after Vos and van den Berg: the general disability glare equation covers 0.1°
to 100° and adds age and ocular pigmentation; the simpler age-adjusted Stiles-Holladay form, 10 (1 + (age/70)⁴) /
θ², holds from 1° to 30° (**read**, the TNO abstract of Vos 2003 and CIE's page). The general equation's terms as
coded match my memory of it (**recalled**; the report is paid and no open source with the full formula could be
fetched, so its constants are not verified by this review). Spencer, Shirley, Zimmerman, Greenberg 1995 add what
the CIE veil leaves out, the colored lenticular halo and the ciliary corona's streaks, and weight them by
adaptation (**recalled**, not opened). Engines stand in for all of it with bloom, a blurred image mixed back in.

**Gap.** For the eye, none: the CIE equation is the measured standard and an analytic veil per known source is
better than bloom for a sky, as the chapter argues. Three limits to state:

1. "At a two-hundredth of its strength it is a camera lens's" (README) is given as a fact. No source is cited, and
   lens veiling glare is measured differently (a veiling glare index per lens, **recalled**). The chapter's wording,
   "stands in for it", is the honest one.
2. A point source: for the Sun's disc of 0.53° the veil inside about 1° should be the equation folded over the
   disc. The code's cap inside 0.1° is cosmetic. Small, since the disc and aureole outshine it there.
3. No halo or streaks, dropped on 2026-11-22 by decision. **Simpler on purpose.**

**Verdict: at** for the eye's veil. The veil in the display pass (hd-041) is an addition to `DisplayOptions` and
does not break; its order relative to night vision and white balance (FRAME.md R7.2) is already fixed.

## 9. The chapter draft against the frozen code

Outside the criterion, but each is a claim that no longer holds (**read**, `helldunkel.mdx` against `src/`):

- "a small WebGPU pass, a light meter": three passes now.
- The meter example uses `innerAngle`, `outerAngle` in radians; the API is `innerRadius`, `outerRadius` in degrees.
- "histograms of red, green, blue and luminance": luminance alone by default, five with `histograms: "all"`.
- "The exposure follows a camera's convention ... where ACES expects it; Neutral and AgX ... are lifted by the
  difference": since D2 every curve takes the gain.
- "the Sun above the air is about 1.12, 1, 0.98 ... the Moon about 1.35, 1, 0.78": the code has 1.091, 0.977, 0.959
  and 1.2765, 0.9448, 0.7325, which are 1.12 : 1 : 0.98 and 1.35 : 1 : 0.78 only after dividing by green
  (**computed**); say "relative to green" or use the code's numbers.
- Costs: "0.02 ms" for the display pass and "0.4 ms" for a cube against the README's 0.046 and 0.058 ms.
- "keeps colors exactly as they are up to three quarters of white": chromaticity yes; brightness no, the toe takes
  0.04 off (0.18 shows at 0.14).

## What could not be read or verified

- CIE 146:2002 and Vos 2003 in full: paid. The general equation's constants are recalled, not read.
- ISO 12232 and ISO 2720 themselves: paid; read through Wikipedia.
- Lagarde and de Rousiers 2014: not opened; read through Filament's documentation, which follows it.
- Epic's article on auto exposure in 4.25 (HTTP 403): the meaning of the calibration constant is recalled.
- Krawczyk et al.'s 2005 paper (HTTP 403): read in Krawczyk's thesis, chapter 4, which reprints it.
- Blender's manual (HTTP 403), Patry's 2021 slides, Spencer et al. 1995, Green and Habib's comparison, ICC.1:2022
  Annex E, Jensen's two reports (taken from the review of 11-28): not opened.
- Safari's state of `toneMapping: extended`: two sources disagree.
- Whether browsers dither a float canvas down to the panel's bits: not found.
- No GPU run, no picture: every statement about the look is from the code and arithmetic.

## Sources opened

- Google, Filament documentation, "Physically based camera": https://google.github.io/filament/Filament.md.html
- Google, Filament source, `ColorGrading.cpp` and `ToneMapper.cpp`: https://github.com/google/filament
- Wikipedia, "Film speed", ISO 12232: https://en.wikipedia.org/wiki/Film_speed
- Epic Games, "Auto Exposure in Unreal Engine": https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-exposure-in-unreal-engine
- Unity, HDRP 17 exposure override reference: https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/reference-override-exposure.html
- Khronos Group 2024, PBR Neutral specification: https://github.com/KhronosGroup/ToneMapping/tree/main/PBR_Neutral
- model-viewer, "Tone Mapping Considerations for Physically-Based Rendering": https://modelviewer.dev/examples/tone-mapping.html
- ACES 2.0 documentation, rendering overview and tone mapping: https://docs.acescentral.com/system-components/output-transforms/technical-details/rendering-overview/
- Yasutomi, Suzuki, Uchimura 2025, "Driving Toward Reality: Physically Based Tone Mapping and Perceptual Fidelity in Gran Turismo 7", SIGGRAPH course slides: https://blog.selfshadow.com/publications/s2025-shading-course/
- MDN, `GPUCanvasContext.configure()`: https://developer.mozilla.org/en-US/docs/Web/API/GPUCanvasContext/configure
- MDN browser-compat-data, `api/GPUCanvasContext.json`: https://github.com/mdn/browser-compat-data
- Chrome for Developers, "What's New in WebGPU (Chrome 129)": https://developer.chrome.com/blog/new-in-webgpu-129
- W3C ColorWeb CG, "HDR support for HTML Canvas": https://github.com/w3c/ColorWeb-CG/blob/main/hdr_html_canvas_element.md
- W3C TAG design review 1194, "HDR on the web": https://tag-github-bot.w3.org/gh/w3ctag/design-reviews/1194
- W3C, CSS Color Module Level 4, gamut mapping: https://www.w3.org/TR/css-color-4/
- Ottosson 2021, "sRGB gamut clipping": https://bottosson.github.io/posts/gamutclipping/
- Gjoel 2016, "Banding in Games": https://loopit.dk/banding_in_games.pdf
- Wolfe, Morrical, Akenine-Möller, Ramamoorthi 2022, "Spatiotemporal Blue Noise Masks": https://arxiv.org/abs/2112.09629
- Kirk, O'Brien 2011, "Perceptually Based Tone Mapping for Low-Light Conditions": https://www2.eecs.berkeley.edu/Pubs/TechRpts/2011/EECS-2011-91.pdf
- Wanat, Mantiuk 2014, "Simulating and compensating changes in appearance between day and night vision": https://www.cl.cam.ac.uk/~rkm38/pdfs/wanat14lum_retargeting.pdf
- Krawczyk 2007, "Perceptual Effects in Real-time Tone Mapping", in his thesis, chapter 4: https://people.mpi-inf.mpg.de/alumni/d4/2014/krawczyk/phd/krawczyk07phd_final.pdf
- Vos 2003, "On the cause of disability glare and its dependence on glare angle, age and ocular pigmentation", abstract: https://repository.tno.nl/SingleDoc?docId=8955
