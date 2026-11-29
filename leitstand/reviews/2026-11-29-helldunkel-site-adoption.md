# helldunkel adopted by the site, 2026-11-29

Tasks hd-045, hd-046, hd-050, hd-053 and sh-066. Nothing committed. Pictures in
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/hd-adopt/` (S below).

## What changed

**hd-050, "aces" is "filmic".** `ToneCurve` and `TONE_CURVE_IDS` (id 3 kept), `hdToneMapFilmic`, `HD_TONE_FILMIC`,
the tests' reference `curves.filmic`, README, JSDoc and WGSL comments: Narkowicz's fit of ACES 1.0's SDR output, per
channel, "Filmic" as Filament names it, neither ACES 1.3 nor 2.0. No alias. Neutral is "after Khronos PBR Neutral" in
the WGSL comment, the JSDoc, the README and the chapter, with its two departures (the offset as a scale by the brightest
channel, the HDR variant). The string value also renamed in the docs of dunstkreis, gewoelk, sternenheer and
nachtgestirn, and on the site: settings (a stored "aces" falls back to "neutral"), the option lists of the rail and of
dk, sh, ng and hd figures, the type aliases, the tone graph, the stages figure. helldunkel has no surface snapshot test;
the rename touched these test lines only: `tests/curves.ts` (`aces` to `filmic`), `tests/tonemap.spec.ts`
(`HD_TONE_FILMIC`, `hdToneMapFilmic`, `peak("filmic")`, one test title), `tests/display.spec.ts` (`["filmic", ...]`,
`toneMap: "filmic"`).

**hd-053.** `MeterPass.encode` throws on `focus` with a "2d" source and on `mask` with a "cube"; one GPU test for both
(`tests/passes.spec.ts`, "a focus on a 2d source throws, and so does a mask on a cube"). JSDoc and README say so.

**hd-046.** dunstkreis, gewoelk and sternenheer no longer export helldunkel's snippets from `./wgsl`; the line moved
to each package's `wgsl/internal.ts`, as nachtgestirn did in 66c6416, so the passes still inline them. READMEs and the
`./wgsl` doc comments say they come from helldunkel; dunstkreis' "with `wgsl.tonemap` if it likes" now names
helldunkel's. dunstkreis' README also claimed rundbild's `cube` on its `./wgsl`, which it never exported: dropped from
the same sentence. The five site files (`scene/scene.ts`, `dunstkreis/stages.ts`, `dunstkreis/refraction.ts`,
`gewoelk/lab/lab.ts`, `gewoelk/rainbow/bowview.ts`) import `tonemap` and `glare` from `@himmelszelt/helldunkel/wgsl`.
No package has a test of its export list beyond `dist-types`, which passes.

**hd-045.**
- HDRI meter focus by `meterFocusFromFov` (environment/hdri.ts), the hand-made radians and `FRAME_CORNER` gone.
- Clip markers by the new gray: the HDRI's white and black marks and hd Fig. range's outputs are divided by
  `MIDDLE_GRAY_GAIN`, so white is 0.79 stops under saturation as clip draws it. The tone graph's axis is "stops from
  where it saturates", not "from white". The rail's and four figures' tooltips no longer say clip cuts off "where it
  saturates".
- Eclipse photos on clip (ng, `eclipsephotos.ts`): checked by rendering the tiles and the photographs apart and
  comparing the same pixels. With the new clip the renders stood +0.88, +1.44, +1.41, +0.72 stops over the photographs;
  the raw frames show the sensor's saturation as white, so the tiles are now exposed `log2(MIDDLE_GRAY_GAIN)` darker:
  -0.01, +0.56, +0.61, -0.07 stops (medians; quartiles within about ±0.5 of them). The chapter's "within half a stop"
  holds for two of four by this measure, as before the freeze; not reworded (nachtgestirn's text).
- The display pass in place of the site's own finishing shaders: the stars renderer (stars figure, photos figure,
  hero, voxel and weather labs) finishes through `createDisplayPass`, one per device and format
  (`site/src/components/display.ts`, 19 lines). Removed: the Moon pass as finisher, `voxelTone`, the tone curve and the
  dimming in `weatherCompose`, the hero's finishing pass, the costs bench's own tone shader (it now times the display
  pass). Kept on purpose: the finish inline in a figure's own shader where it is one line at the end of a figure
  specific pass (scene.comp.wgsl, refraction, rainbow, projections, the labs' cirrus and formation, storedark), and the
  HDRI's show pass, which draws the clip markers over the curve. Moving those would add a texture and a pass each.
- Chapter text (hd): three passes, not one; the meter's histogram of luminance by default; the meter example in
  degrees by `meterFocusFromFov`; the Sun's and the Moon's whites "relative to green"; Neutral "after Khronos" with
  its departures and hue and saturation, not "exactly as they are"; Filmic named and explained; the paragraph on the
  camera's convention rewritten for one middle gray (105, 127, 118 of 255, clip 0.79 stops under saturation); "looks
  the same under it" dropped; costs from a fresh bench; a paragraph and example for `createDisplayPass`. FACTS rows
  updated and added.
- Costs bench rerun (`pnpm bench helldunkel --write`, GPU 0 to 4 % busy): display pass 0.022 ms at 1080p, 0.149 at
  2160p; meter over a 512 cube 0.026 ms, over a 4K HDRI 0.073 ms; 29.9 KB of code gzipped.

**sh-066.** The stars renderer has the Moon pass write linear, exposed light into an rgba16float texture, with the
eye's night vision when asked and no white balance; helldunkel's display pass then applies the white balance and the
tone curve. With night vision on, the balance is none: the tint is the eye's shift alone, once, as decided. Night
vision stays in the Moon pass, not the display pass, because the Moon's disc is drawn many stops darker than its light
(local adaptation): judged as drawn, at some 0.015 cd/m², the display pass would turn the full Moon rod blue. The Moon
pass judges the disc by its own light. A frame drawn darker than exposed (the clouds' `darker`) is a gain in the
display's balance matrix; `over` now returns the light to show and those stops.

Pictures, before | after (S/compare-*.png, S/before-*.png, S/after-*.png), Berlin, the Sun 22° down:

| | blue over red in the sky, before | after |
|---|---|---|
| stars figure, moonless 2026-08-12 22:00Z | 3.99 | 2.24 |
| stars figure, full Moon 2026-08-28 22:00Z | 3.09 | 1.96 |
| hero, moonless | 2.17 | 2.17, pixel for pixel |
| hero, full Moon | 1.36 | 1.36 |

The stars figure now matches the hero's blue (2.24 against 2.17). The stars themselves are unchanged in place and
brightness. The hero never passed a white balance, so its picture is identical: whatever looks "old" there is not the
doubled blue (see the questions).

## Left for dunstkreis' freeze

Figures that finish inside dunstkreis' own pass options (`toneMap`, `whiteBalance`, `darkAdapted`, `dither`,
`headroom`), untouched but for the rename: `dunstkreis/sky.ts` (dk sky figure), `dunstkreis/grading.ts`,
`dunstkreis/wavelengths.ts`, `dunstkreis/clocks.ts`, `dunstkreis/generator.ts`, `dunstkreis/tables.ts`,
`dunstkreis/bench.ts`, `sternenheer/passes.ts` (its sky pass with `toneMap: curve`), and `rundbild/lighting.ts`. Also
finishing inside a library pass, not dunstkreis': nachtgestirn's figures through `nachtgestirn/renderer.ts` and
`gewoelk/clouds.ts`. dunstkreis' README still says "mapped by Khronos PBR Neutral" without "after".

## sternenheer's references

Not regenerated. `tests/reference.ts` LOOKS `figure` and `manual` (pictures 01 to 07 and 11 to 18) render night
vision with the white balance on the Moon's white, the doubled blue the site no longer shows. They should become
`{ darkAdapted: true, whiteBalance: false }`, the hero's look, when the owner agrees. Today `01-figure-default120`
fails with one pixel 412 darker; that comes from sternzeit's uncommitted precision change to `stars.horizontalMatrix`
(another agent), not from this work, which changes no number in the stars pass.

## Verification

helldunkel: 67 tests with the GPU, all passed (build included). dunstkreis 49, gewoelk 26, sternenheer 33, nachtgestirn 20
CPU tests passed; sternenheer with the GPU 52 passed, the one reference above failed. `pnpm typecheck` clean; `pnpm lint`
clean but for sternzeit's tests (another agent). Loaded helldunkel, sternenheer, dunstkreis, gewoelk, nachtgestirn and
/moep under the lock: no console errors, every figure drawn; the cloud labs looked at (S/labs.png).

## Questions

For the caller, by recommendation:
1. The sternenheer references' `figure` and `manual` looks as the hero's: recommended, it is the decided look.

For the owner:
2. In the hero, clouds are composed after the Moon pass' night vision, so moonlit clouds keep a warm, golden color the
   eye would not see (S/after-hero-moonlit.png). That is likely the "old" night vision noticed today. Moving the eye
   to the display pass would cover the clouds but turn the Moon's disc blue, as above. A fix needs the disc's own
   light known to the eye step, for one a mask or a second exposure the Moon pass hands on. Which way?
