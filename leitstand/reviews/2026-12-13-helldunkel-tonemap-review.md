# Tone mapping review (helldunkel and the site's figures), 2026-12-13

Review by an agent; numbers from a scratch script that implements each tone curve and prints 8-bit sRGB codes. Nothing in the repo changed, no pictures rendered.

## Verdict
The pipeline is sound: EV100 metering, a Neutral curve that keeps hue and has an HDR variant, Bradford white balance, night vision before the curve, and blue-noise dither.

The near-black shadows have one main cause: the Khronos toe inside Neutral (packages/helldunkel/src/wgsl/tonemap.wgsl:53-59).
- Below 0.08 it maps x to 6.25 x². That is a log-log slope of 2: every stop more than about 1.2 stops under middle gray becomes two stops on screen.
- It was made for something this project doesn't have. The 0.04 offset (F90) cancels the 4 % Fresnel specular that every PBR dielectric adds under uniform white light (product shots). The spec states its guarantee only "for a shiny dielectric material facing the camera under unitary-white lighting".
- Sunlit Lambertian ground, sky, clouds and boxes have no 4 % specular for the offset to cancel, so the toe only crushes.

A second, smaller cause: the meter sees only the sky (and the Sun's veil), never the ground or the boxes.

## Where the city's shadow lands
Input 0.18 is middle gray after the 1.728 gain. The shadow is about 3.2 stops under sunlit ground near middle gray, so it enters the curve at about 0.02. Values are 8-bit sRGB codes.

| curve | 0.01 | 0.02 (shadow) | 0.04 | 0.08 | 0.18 | shadow to mid gray on screen (scene: 3.17 stops) |
|---|---|---|---|---|---|---|
| clip | 25 | 39 | 56 | 80 | 118 | 3.17 |
| **neutral (current, Khronos toe)** | 2 | **8** | 25 | 56 | 105 | **5.81** |
| neutral, offset 0.01 instead of 0.04 | 8 | 25 | 48 | 75 | 115 | 4.09 |
| neutral, no toe | 25 | 39 | 56 | 80 | 118 | 3.17 |
| filmic (Narkowicz) | 6 | 15 | 31 | 57 | 105 | 4.84 |
| agx (Wrensch) | 25 | 41 | 63 | 91 | 127 | 3.23 |
| Hable / Uncharted 2 | 21 | 33 | 49 | 69 | 100 | 3.07 |
| Reinhard extended (white 4) | 25 | 38 | 55 | 77 | 109 | 2.97 |
| Lottes 2016 | 12 | 27 | 51 | 86 | 141 | 4.57 |
| GT / Uchimura | 12 | 24 | 43 | 72 | 117 | 4.26 |

- Neutral shows the shadow at 8/255 (0.25 % linear), Zone 0 to I. A print shows a shadow 3 stops under middle gray (Zone II) at about 40/255.
- Established curves with a toe keep 15 to 40/255 here; only Narkowicz's ACES fit comes close to Neutral. AgX gives 41/255.
- Neutral reaches 1/255 about 5 stops under middle gray; AgX about 12.5, darktable 6 to 10 or more.

## 1. Pipeline issues
1. **Neutral's toe** (tonemap.wgsl:53-59), as above. It also lowers middle gray from 118 to 105/255 (tonemap.ts:9-10). Its form (scaled by the brightest channel) is good; its strength is the problem.
2. **The meter never sees the foreground.** dunstkreis meter.comp.wgsl:5-11 and :214 read the sky-view table; sternenheer renderer.ts:581-598 exposes the frame from that plus the Sun's view-weighted veil. The cloud heuristic can only darken (gewoelk/lab/weather.ts:66-67, hero/hero.ts:414-423).
3. **Night is darkened twice.** lowLightCompensation (helldunkel/src/exposure.ts:31-34) lowers exposure by up to 2.6 stops into the toe's x² region. NIGHT_EV100 and NIGHT_STOPS were tuned under this toe: any toe change means retuning them.
4. **No gamut mapping.** Negative channels are clamped per channel (tonemap.wgsl:24): hue and lightness shift in saturated zeniths and sunsets. Already pending with Display P3.
5. **Night vision is per pixel** (vision.wgsl:7), not by the eye's adaptation state. Minor.
6. **AgX near black.** Wrensch's fit is encoded with a 2.2 power, treated as sRGB (tonemap.wgsl:85-103, documented). Minor.

**Keep:** the EV100 math, the 1.728 gain, Neutral's scale instead of subtraction, the HDR variant, white balance and night vision before the curve, the dither, the geometric-mean meter with its 10-stop floor and percentiles, the slower adaptation towards dark.

## 2. Tips from the transcripts
Sources: [A] https://www.youtube.com/watch?v=VIt6qsMY24k, [B] https://www.youtube.com/watch?v=AJqrcMXV_wo, [C] https://www.youtube.com/watch?v=8aSuh2JPlPM

| # | Tip (source, time) | Applies here? |
|---|---|---|
| T1 | Set black and white clip points in EV around middle gray first; eye about 15 stops at once, 24 with adaptation (A 19:57-22:20) | **Yes, the key one.** Define the toe as "black point N stops under middle gray" instead of an absolute 0.04 |
| T2 | Contrast and toe pivot on middle gray, which stays put (A 24:49-27:36) | **Yes.** Skies keep their look, only shadows change |
| T3 | Exposure compensation as a curve over metered EV: EV 15 to 12.5, -4 to 0 (A 38:21-41:14) | **Yes.** Our ramp is keyed by sun altitude (dunstkreis/exposureramp.ts:59); keyed by metered EV100 it also covers overcast and cloud shadow |
| T4 | Local exposure reveals shadow detail (C 19:44-20:24) | Later, a helldunkel pass (bilateral grid or blurred log luminance) |
| T5 | Scotopic adaptation mostly whole-frame (A 32:22-35:13) | Yes, issue 5 |
| T6 | Tone map lightness perceptually, chroma apart (A 6:35-8:10; C 38:11-40:41) | Neutral does this already |
| T7 | Highlight burn to white (A 29:34-32:04) | Done by Neutral and AgX |
| T8 | Gamut-safe chroma via a max-chroma table in OKLab (B 2:25-3:45, 6:06-6:35) | **Yes,** for issue 4 and Display P3 |
| T9 | Physically based light for adaptation; Moon warmer than Sun (A 11:08-12:22) | Met already |
| T10 | Levels as a final grade (A 52:21-54:13) | No: lifts blacks to gray without detail |
| T11 | Curve as a LUT (C 4:45-5:34) | No, curves are cheap |
| T12 | Animated scotopic noise (A 35:30-37:15) | Optional; conflicts with render on demand |

## 3. Recommendations, ranked
1. **Soften Neutral's toe:** offset as a dial, default about 0.01, or the toe in stops under middle gray (T1), middle gray fixed (T2). City shadow from 8 to about 25/255 (39 without toe), middle gray 105 to 115-118, cloud bases +15 to 25 codes, sunsets almost unchanged. Night needs retuning or keeps the strong toe. An exact Khronos variant could stay for product-like figures.
2. **Let the meter see the frame when a figure has a foreground** (helldunkel's MeterPass blended with the sky reading), or compensation keyed by metered EV100 (T3, about +0.5 to +1 at EV 15).
3. **Gamut compression instead of the per-channel clamp** (T8).
4. **Night vision against the frame's adaptation** (T5).
5. **A local exposure pass** (T4), later.

**Test:** city at noon with toe 0.04, 0.01, 0 and compensation 0, +0.5, +1 (shadow target 30 to 45/255, AgX as reference); the tone graph and helldunkel curve figures; cumulus bases and the deep layer at noon and low sun; a sunset with ground; night (Milky Way, moonlit landscape, hero twilight to night with night vision); HDR shadows identical to SDR.

## Renders (2026-12-13, an agent with a temporary dial)
The dial: toe offset c (above 2c `x - c`, below `x^2 / (4c)`), middle gray held at 0.14 linear by scaling the input by `(0.14 + c) / 0.18`, plus a compensation in stops. Work tree `.claude/worktrees/tonecurve`, uncommitted. The review's 8/255 does not show: the city's darkest region today is 25 to 26. Holding middle gray dims everything brighter a little as the toe softens.

| City lab, noon | cast shadow street / balcony | shaded wall street / balcony | sunlit ground | sky |
|---|---|---|---|---|
| toe 0.04, +0 (today) | 26 / 25 | 49 / 74 | 152 | 121 |
| toe 0.01, +0 | 40 / 39 | 61 / 79 | 146 | 115 |
| no toe, +0 | 45 / 44 | 64 / 80 | 143 | 113 |
| toe 0.04, +0.5 | 39 / 38 | 68 / 94 | 181 | 144 |
| toe 0.01, +0.5 | 51 / 49 | 74 / 94 | 171 | 136 |
| toe 0.04, +1 | 56 / 54 | 88 / 115 | 214 | 170 |
| AgX, +0 | 58 / 56 | 83 / 102 | 158 | 134 |

| Scene, +0 (toe 0.04 / 0.01 / none) | region | codes |
|---|---|---|
| gw Fig. 1 noon | cloud bases | 164 / 156 / 153 |
| gw Fig. 1 low sun | cloud bases / ground | 145, 139, 137 / 47, 59, 63 |
| towers low sun | darkest cloud / ground | 94, 95, 96 / 27, 43, 50 |
| sunset | orange band / ground | 89, 88, 87 / 29, 44, 49 |
| Milky Way figure | dark sky / Milky Way | 1, 2, 7 / 8, 17, 30 |
| hero dusk | zenith | 5 / 13 / 28 |
| hero night | zenith | 1 / 3 / 10 |
| hero full Moon | sky / ground / cloud | 31, 47, 53 / 16, 31, 41 / 10, 23, 35 |

- Cloud bases sit above the toe: a softer toe does not lift them; the review's +15 to 25 came from not holding middle gray, so from exposure.
- Night: toe 0.01 has today's x^2 shape four times brighter; 0.7 stops less at night restores today's night within 0.1 stop (NIGHT_EV100 -6.5 to about -5.8, NIGHT_STOPS 0.5 to about 1.2). Without a toe no single value restores it: the contrast itself changes (Milky Way to sky 30:7 instead of 8:1).
- HDR not rendered (headless); `hdToneMapNeutralHdr` applies the same toe and equals SDR under 0.76.
