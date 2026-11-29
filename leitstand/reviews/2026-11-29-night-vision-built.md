# Night vision built: three models and off (2026-11-29)

Q-53 and hd-049, after the prototype (`2026-11-29-night-vision-models.md`). Branch `work/hd-night`, two commits: the
packages, then the site and the leitstand.

## The API

One option, `nightVision`, of type `NightVisionOption = boolean | NightVisionModel | NightVision`:

- `false`: off, the default of every pass, as Q-34 and FRAME R7.2 have it (a camera has no rods).
- `true` or `{}`: the default model, `"wanat-mantiuk"`.
- a model by name: `"wanat-mantiuk" | "kirk-obrien" | "jensen"`, the authors' names, as the literature cites them.
- `{ model?, strength?, range? }`: `strength` 0 to 1 (1), `range: [low, high]` in cd/m², each model's own by default
  (`NIGHT_VISION_RANGES`). Both dials mean the same in every model: how much of the change, and across which
  luminances the model goes from the rods' night to the cones' day.

helldunkel exports `nightVision(rgb, option = true, { balance, exposure })` (the CPU twin), `nightVisionParams(option)`
(fills WGSL's `HdNightVision`, throws for an unknown model, a strength outside 0 to 1, a range not rising above 0) and
`NIGHT_VISION_RANGES`. WGSL (`wgsl.vision`): `hdNightVision(rgb, exposure, vision)`, `hdNightVisionBalanced(rgb, balance,
exposure, vision)`, `HdNightVision`, `HD_NIGHT_VISION_*`. Gone without aliases: `darkAdapted`, `darkAdaptedEye`,
`coneShare`, `hdConeShare`, `hdDarkAdaptedEye`, `hdDarkAdaptedEyeBalanced`, `HD_NIGHT_BLUE`, and in the passes
`DK_DARK_ADAPTED`, `SH_DARK_ADAPTED`, `NG_DARK_ADAPTED` (now four overrides each, `*_NIGHT_VISION`, `*_NIGHT_STRENGTH`,
`*_NIGHT_LOW_LOG10`, `*_NIGHT_DECADES`). `coneShare` is gone entirely: only Jensen's model has one, and the one site user
(sh Fig. night-blue) computes Jensen's smoothstep from `NIGHT_VISION_RANGES.jensen`. Exposure is an argument because
Kirk and O'Brien's model follows it; the display pass and every pass already have it.

Following through: dunstkreis `display.nightVision` (sky pass, display output), sternenheer and nachtgestirn
`nightVision` on the pass. Both now throw for night vision without a background (D5: it was silently ignored).

Surface snapshots: only dunstkreis keeps one that shows it (`tests/surface.d.ts.txt`, `DisplayOptions` inlined):

```diff
 type ToneCurve = "neutral" | "agx" | "filmic" | "clip";
+type NightVisionModel = "wanat-mantiuk" | "kirk-obrien" | "jensen";
+interface NightVision {
+  model?: NightVisionModel;
+  strength?: number;
+  range?: readonly [number, number];
+}
+type NightVisionOption = boolean | NightVisionModel | NightVision;
 type DisplayFormat = "rgba8unorm" | "bgra8unorm" | "rgba16float";
 interface DisplayOptions {
@@
   whiteBalance?: WhiteBalance;
-  darkAdapted?: boolean;
+  nightVision?: NightVisionOption;
 }
```

gewoelk's kept declarations do not contain the display options; sternenheer and nachtgestirn have no signature
snapshot (their `dist-types` tests pass). helldunkel's display params grew from 80 to 96 bytes.

## The three models (`vision.wgsl`, `vision.ts`)

| Model | What | Constants and source | Range, photopic bound |
|---|---|---|---|
| "wanat-mantiuk" | rods added to L, M, S (eq. 22), read back by the cones (eq. 24), saturation (c / Y)^(s(Y) / s(100)) Y (eq. 25), s(Y) = Y / (Y + 0.108) (eq. 26) | k1 0, 0.0173, 0.173 and k2 0, 0.0101, 0.357 at 10, 0.62, 0.1 cd/m², Cao et al. 2008 via Wanat and Mantiuk 2014 sec. 6 (read in the paper's PDF this time), linear in Y as the paper says, held below 0.1; LMSR rows Filament's | 0.1 to 10; identity at and above 100 cd/m² (the display the saturation is matched against) |
| "kirk-obrien" | Filament's `scotopicAdaptation` exactly (m, k 0.2/0.2/0.3, K 45, S 10, k3 0.6, rw 0.139, p 0.6189, the 380), on the exposed light, strength times a gate | gate: 1 minus a smoothstep over log10 of the pixel's luminance in cd/m² across the range; default CIE 191:2010's mesopic range 0.005 to 5 cd/m² (CIE not opened, sold; quoted by Gao et al. 2017, and Larson et al. 1997 give 0.0056 to 5.6) | full below 0.005, identity from 5 |
| "jensen" | today's model, code unchanged but for the dials | Jensen et al. 2000 sec. 3.1, Larson et al. 1997 | 0.01 to 10^0.6; within rounding from 10^0.6 |

White balance: in all three the cones' share is balanced, the rods' not (the cones' LMS from the balanced light, the
rods' R from the light as it is). The order is FRAME R7.2's.

Wanat and Mantiuk's `range` moves the paper's scale affinely in log10 (0.1 at `low`, 10 at `high`), table, k3 and the
100 together.

The gate's twilight, built (`built-stars.png`, rows 4 to 7): at a Sun of -4° (metered EV100 8.6) Kirk and O'Brien's
column equals off. The prototype's ungated B1 was deep blue there. At -8° (EV100 2.9) it is a little bluer, at -12°
and -16° deep blue. Wanat and Mantiuk's turns the -12° and -16° bands white-gray.

## Tests

helldunkel `tests/vision.spec.ts`, 8 tests:

- each model unchanged above its bound, to 12 digits (WM, KO) and 3 (Jensen, the XYZ round trip). WM between 10 and
  100 against eq. 25 directly.
- WM against eq. 22, 24, 25 with the paper's table, solved independently in the test (Cramer), at 0.01, 0.1, 0.62, 10
  and at 0.36, halfway, which pins the linear interpolation.
- KO: the gate's ends equal the ungated model; at the geometric middle it equals strength 0.5. A gray at 0.001 cd/m²,
  metered, ends at chromaticity 0.262, 0.258.
- Jensen: (0.25, 0.25), 0.4468 of Larson's scotopic luminance; red darker than green; range and strength.
- all three monotone in luminance from 1e-5 to 1e3 cd/m² in steps of 2.3 %, no channel's share jumping by more than 2 %.
  A gray: WM within 0.001 of D65 at 1e-4, bluer by over 0.01 at 0.3; KO under x 0.27; Jensen 0.25.
- the balance in every model; the option's checks.
- GPU: each model and three with dials against the CPU twin, balanced and not, to 2e-4. The identity balance equals
  `hdNightVision` to the bit.

display pass: the headroom test runs all four settings. Invalid options throw. Results: helldunkel GPU 70 passed;
dunstkreis 145 (its moonlit zenith test now checks all three: camera b/r 3.7, Jensen 2.8, WM 1.04, KO 6.0), sternenheer
70 passed (4 skipped: making references), nachtgestirn 30 (compiles with each model, refuses without background),
gewoelk 93, rundbild 79; `pnpm test` all green (sternzeit 186).

Cost, under the lock, RX 7900 XT, Dawn, a kernel shaped like the display pass (uniform `HdNightVision`, the balanced
dispatcher, a curve, rgba8 store), median of 36 rounds of 50 (`scratchpad/hd-night/bench.cjs`):

| ms | off | wanat-mantiuk | kirk-obrien | jensen |
|---|---|---|---|---|
| 1920x1080 | 0.0162 | 0.0195 | 0.0184 | 0.0186 |
| 2560x1440 | 0.0275 | 0.0309 | 0.0306 | 0.0325 |

The step costs 2 to 5 µs whichever model. The models differ by under 15 %, which is noise.

## The site

- Stars figure (sh) and Moon figure (ng): the "night vision" toggle becomes a `Choice` (combo) of four, from one shared
  `components/nightvision.ts`. Stars starts at "Wanat, Mantiuk" (it started pressed), Moon at "off" (it started
  unpressed). The value goes to the Moon pass' `nightVision`.
- hero: `nightVision: "wanat-mantiuk"` (it had `darkAdapted: true`), so its night moves to the measured gray.
- sh Fig. night-blue: Jensen's model by name, its share computed on the site.
- Every other figure: `darkAdapted: false` became `nightVision: false`.
- Chapters: the helldunkel chapter gains "The eye at night", two paragraphs and a code example, no figure (it has
  none for night vision); also a people sentence. sternenheer, nachtgestirn and dunstkreis texts follow the names and
  name the models.
- Glossary: "Mesopic vision". References: `wanat2014`, `cao2008`, `kirk2011`, `cie2010` (DOIs checked on Crossref).
  FACTS.md: six helldunkel rows; the sternenheer rows that named `coneShare` now name Jensen's share.
- Checks: `pnpm build`, `pnpm typecheck` (site 0 errors) and `pnpm lint` are clean; the remaining warnings are CSS
  files outside this scope. Every chapter, `/` and `/moep` were loaded from port 4335 with real WebGPU: 0 console
  errors on each.

Sheets: `site/public/leitstand/Q-53/built-stars.png` holds the stars figure in the four settings: moonless wide and
Orion at EV100 -9, a full Moon, and twilight at -4°, -8°, -12° and -16°. `built-hero.png` holds the hero by moonlight.
In the hero, Kirk and O'Brien turns the sky deep blue and Jensen a gray-blue. Wanat and Mantiuk is almost the camera's
picture, a shade grayer. The clouds are the same in all four.

## Not done here, and where each still shows

- The Moon's disc (Q-67): nachtgestirn keeps its night vision inside the Moon pass, `discGain` split as before. Only
  the name changed, and it now points at the chosen model. It shows in the stars figure, the Moon figure and the hero.
  helldunkel's display-step night vision is used by none of the site's figures yet.
- The hero's clouds are composed after the Moon pass' night vision and stay as they are in every model (M3's display
  step).
- dunstkreis' and sternenheer's passes keep their order, night vision then balance, unbalanced, not the display pass'
  one step. That is how the references hold.

## Reference pictures

None moved:

- sternenheer's 21: the `figure`, `manual` and `hero` looks now name `nightVision: "jensen"`, `camera` `false`. All 21
  pass. Jensen's code path is unchanged, and its range reaches the shader as override constants -2 and 2.6, the same
  arithmetic as the old literals.
- dunstkreis' 12 and gewoelk's 32 pass. None of them uses night vision, and the default stays off. They were not in
  the work tree: copied from the main tree (`cp -n`), not remade.

If the owner meant night vision on by default (see Q below), dunstkreis' night views in display output (`moonlit`,
`nautical`, not checked one by one) would move, and sternenheer's `camera` look would not.

## Questions

Only the owner:

1. "The default should be the one most correct for human vision": built as the default model when night vision is on.
   The option itself stays off by default, per Q-34 and FRAME R7.2 (a camera's view). Should `nightVision` be on by
   default in every pass instead?
2. The site's hero now shows Wanat and Mantiuk's night (nearly the camera's picture, the clouds unchanged), and the
   stars figure starts on it. Keep, or start the figures on Jensen's blue?

For the caller:

3. CLAUDE.md's status line still says "night vision (Jensen's blue shift) done"; I did not edit CLAUDE.md. It should
   read "night vision in three models (Wanat and Mantiuk by default, Kirk and O'Brien, Jensen)".
4. The stars figure fails to start now and then under Playwright ("status never came", about one load in five here).
   The prototype's logs show the same, so it is not caused by this change. Rerunning helped.
