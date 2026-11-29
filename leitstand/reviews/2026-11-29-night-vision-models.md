# Night vision: Jensen's blend against two rod models (2026-11-29)

Prototype and pictures for Q-53 (task hd-049), after finding 1 of `2026-11-29-helldunkel-sota.md` and B1 of
`2026-11-29-nachtgestirn-freeze-plan.md`. No source in the repo changed. Every picture comes from the owner's dev server,
loaded read-only by Playwright. The browser swapped five modules on their way in and nothing on disk changed:
helldunkel's `vision.wgsl` (the two models appended), `display.comp.wgsl` (the model chosen by the `darkAdapted` word),
`display.ts` (that word), the site's `sternenheer/renderer.ts` (Moon pass night vision on or off, the disc's dimming
on or off, the display's `exposure`) and `sternenheer/stars.ts` (the camera and a fixed EV100). Prototype files:
`scratchpad/night/` (`models.wgsl`, `display.proto.wgsl`, `render.cjs`, `compose.py`, `bench-dawn.cjs`, `cpu.mjs`). They
are lost on a reboot.

## The models

**A, today's** (`hdDarkAdaptedEye`): Jensen et al. 2000. A cone share by a smoothstep over log10 Y from 0.01 to 4
cd/m²; the rods' share takes chromaticity (0.25, 0.25) and 0.4468 times Larson's scotopic luminance. Knobs a user would
have: strength (today fixed at 1) and the range (0.01 to 4 cd/m²).

**B1, Kirk and O'Brien 2011 after Cao et al. 2008, as Filament ships it** (`ColorGrading.cpp`, `scotopicAdaptation`,
read 2026-11-29). Linear Rec. 709 to LMSR by Filament's 4x3 matrix: the receptors' curves integrated over D65 and the
Rec. 709 primaries. Cao's gain `g = (1 + 0.33 (q + k r) / m)^-1/2`, with m = 0.63721, 0.39242, 1.6064 (Cao, Table 1) and
k1 0.33, k2 0.5 (Cao, after Miyahara, Smith and Pokorny 1993). The rods' signal goes into the opponent channels through
Cao's KC pathway: K 45, S 10, k3 0.6, rw 0.139, p 0.6189 (Cao, Table 1). Rod input k = 0.2, 0.2, 0.3: Filament's own
tuning. Kirk uses 0.25, 0.25, 0.4 with scales x = y = 15, z = 5, all free parameters. Back to RGB by the cones alone.
It works on the exposed value times 380, which is Patry's +11.4 EV after Rezagholizadeh and Clark 2013. So the
transition follows the exposure, not cd/m². Knobs: strength (Filament's `nightAdaptation`, 0 to 1) and the 380.

**B2, Wanat and Mantiuk 2014, sec. 6**, on cd/m². The rods add to the cones' signals (their eq. 22) with Cao's gains,
interpolated linearly in Y between the measurements: k1 = 0, 0.0173, 0.173 and k2 = 0, 0.0101, 0.357 at 10, 0.62 and
0.10 cd/m². The cones alone read the result back, as a bright display shows it (eq. 24). Then saturation falls by
`(c / Y)^(s(Y) / s(Y_display)) Y` per channel (eq. 25), with s(Y) = Y / (Y + 0.108) (eq. 26). Assumptions of mine:
the LMSR matrix is Filament's (the paper uses normalized Smith and Pokorny fundamentals and V', on the same basis);
below 0.1 cd/m² the gains hold at 0.1's, since the paper gives no lower point; the display counts as 100 cd/m²; Y is the
pixel's own, as the review reads them ("only in the dark regions"). Knobs: strength (scales the gains and the loss) and
the range (scales the table's luminances and the 0.108).

On the CPU (`cpu.mjs`), with a white, a reddish and a bluish light at 1e-4 to 10 cd/m²: A goes to (0.25, 0.25) for all
three below 0.01. B1 at EV100 -6 passes A's blue at the darkest end (0.21, 0.19), keeps some hue in a red star down to
0.001, and doubles the luminance there, since the rods add light. B2 turns every color neutral gray below about 0.01,
leans blue only between 0.03 and 0.6 cd/m², and changes luminance by a few percent at most. Of the three, only A dims
red against blue in brightness (red 0.74, blue 1.33): that is the Purkinje shift in brightness.

## The pictures

In `site/public/leitstand/Q-53/`, 2400 px wide. Each sheet also has an "off" column, the frame with no night vision
and no white balance, as a reference. Every column of a row has the same exposure. In sheets 1 to 4 each model runs
once over the composed frame in the display step, as FRAME R7 has it (Moon pass night vision off).

1. `1-stars-moonless.png`: moonless, EV100 -9 (the look with the Milky Way), wide and Orion at 26°, and Betelgeuse and
   Rigel at 4x. **A**: every star and the Milky Way the same pale blue, and Betelgeuse as blue as Rigel. **B1**: the
   sky and the Milky Way lifted and blue-violet, Betelgeuse keeps a trace of pink. **B2**: neutral gray, Betelgeuse
   white; a photograph with the saturation turned down.
2. `2-stars-moonlit.png`: the full Moon 30° up (metered EV100 -0.3) and the quarter Moon 30° up (-3.7). **A**: a
   gray-blue moonlit night, close to today's look. **B1**: a saturated deep blue sky, the ground blue too. **B2**: gray
   with a faint warm horizon.
3. `3-twilight.png`: the Sun at -4°, -8°, -12°, -16° (metered 8.6, 2.9, -2.7, -6.5). **A**: nothing at -4° (the sky
   is photopic), smooth after that. But at -12° and -16° the bright orange horizon band turns lilac-blue over a pink
   rim, the one place where the single blue looks wrong. **B1**: already strongly blue at -4°, because it follows the
   exposure and not cd/m²: as shipped it is a dial for the night, not a model of the transition. **B2**: nothing at
   -4°, smooth, the band drains to white-gray by -12°, no blue anywhere.
4. `4-hero-moonlit.png`: the hero, full Moon about 25° up, clouds (as `hd-adopt/compare-hero-moonlit.png`).
   **Today**: the sky blue, the clouds golden, since they are composed after the Moon pass' night vision. **A over the
   whole frame**: clouds and sky in one blue, consistent. **B1**: deep blue, bright. **B2**: black and white.
5. `5-moon-disc.png`: the disc three ways, model A and model B2. Hero, gibbous Moon 27° up, 3x around the disc (the disc
   is only a few pixels in the hero, so the zoomed rows are the ones to judge). Quarter Moon zoomed to 1.6° through the
   stars figure's renderer (the same Moon pass and composition), at the wide view's metered EV100 -3.3. **(i) today**:
   the disc keeps its warm color in both models. **(ii) display step with the dimming**: under A the disc turns clearly
   blue (it arrives some stops darker and reads as mesopic); under B2 it turns a pale pinkish gray. **(iii) without the
   dimming**: the disc keeps its color but blows out to white, since nothing dims it any more. With either model, a
   display-step night vision needs the disc's gain to come after the step. That is option (i)'s result with the
   display step's placement. It needs a per-pixel gain or a separate Moon layer, and the frame contract has neither.
   ng Fig. 15 itself was not rendered: its own renderer (`nachtgestirn/renderer.ts`) was not patched.

For the owner's page: the card `questions/Q-53.json` has no `pictures` entries yet. This review did not edit it.
Not shown: the knobs off their defaults. Every picture is at strength 1 and the published ranges.

## Answers

**Names tied to model A today** (helldunkel): `coneShare`, `hdConeShare` (a smoothstep share exists only in A; B1 and
B2 have none), `HD_NIGHT_BLUE` (not exported as a TS name, but public in `wgsl.vision`), and the doc text of
`darkAdaptedEye`, `hdDarkAdaptedEye` and `hdDarkAdaptedEyeBalanced` ("blue shift", "(0.25, 0.25)"). The `darkAdapted`
option name itself is model-neutral. Proposal, no change: `nightVision(rgb, options?)` and `hdNightVision`,
`hdNightVisionBalanced` for the step; the option `nightVision: boolean | { strength?, range? }` on the display pass
(and the same in dk, sh, ng); `coneShare` removed from the public API, or renamed `photopicShare` and documented as
"this model's". sternenheer's per-star use (sh-067) and the site's NightBlue figure are its users. `HD_NIGHT_BLUE`
becomes internal. The knobs should be named for what they do, not for Jensen: `strength` 0 to 1 and
`range: [lowCdM2, highCdM2]`. Both map onto A (the smoothstep's ends) and onto B2 (the table and k3 scaled).

**GPU cost**, under the lock, RX 7900 XT (RADV), the step alone in a pass shaped like the display's (load
rgba16float, the step, a curve, store rgba8unorm), random night light from 1e-5 to 10 cd/m², median of 36 rounds of 50 dispatches, under Dawn in Node with timestamp
quantization off (`bench-dawn.cjs`):

| ms per frame | no step | A | B1 | B2 |
|---|---|---|---|---|
| 1920x1080 | 0.0119 | 0.0141 | 0.0130 | 0.0150 |
| 2560x1440 | 0.0204 | 0.0226 | 0.0207 | 0.0242 |

The pass is bound by memory. The step adds 1 to 4 µs whichever model it is, and B against A differs by less than 10 %,
which is noise. Cost does not decide the question.

**What B needs that the display step lacks.** No spectrum: both B models run on Rec. 709 RGB through a 4x3 LMSR matrix.
It is ambiguous for metamers, which a sky does not care about. B1 needs only the exposed value, which the step has.
B2 needs cd/m² before exposure, which the step gets as `stored / exposure`. FRAME R3 and R7 give it: one
`camera.exposure`, a number or a GPU float, and R7.2 already puts night vision "on cd/m²" in the display pass. Two gaps
in the contract, true of A as much as B: (1) a frame drawn darker than exposed (the hero's `stops`) passes that gain in
the white balance matrix. With night vision on, helldunkel applies the balance to the cones' share only, so the rods'
share would not be dimmed. The gain belongs in `exposure` or after the step (the prototype applies it after).
(2) The disc's local adaptation gain (B1 of the freeze plan, sheet 5) is applied before the display, so the step sees a
dimmed disc. Keeping the Moon's colors needs the step to see the disc's real light and the gain after it. That takes
the gain per pixel (an alpha-like channel in the scene layer) or the Moon outside the layer, and R4 and R7 have neither.

## Recommendation (the owner decides)

Neither published rod model is a drop-in. B1 as shipped follows the exposure, so it colors twilight and the moonlit sky
deep blue: it needs an absolute luminance gate that Filament does not have. B2 is the best grounded of the three, with
Cao's measured gains and a measured saturation curve. It is cheap, smooth and selective, but it removes the night's blue
almost entirely: the moonlit hero turns black and white. That is closer to the psychophysics ("the color cast is visible,
but only at low luminance levels") than to the painters' night the site shows today. The questions for the look:
gray night (B2), today's blue (A, perhaps with a less saturated rods' white, 0.29/0.28 or 0.30/0.30), or something
between them (B2's fade with a small fixed rod tint, which is no longer a published model). Either way, the names
should go model-neutral before 1.0, and for the disc the display step needs the gain after it.
