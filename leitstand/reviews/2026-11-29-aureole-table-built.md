# The aureole from a table, built (2026-11-29)

Q-40 as answered: the Sun's aureole comes from a table, always; the march stays inside for solar eclipses and as the
tests' reference. dk-035 and co-039, on the branch `work/dk-aureole`. S below is the session's scratchpad,
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad`.

**Marks.** [measured] under the GPU lock, RX 7900 XT, Dawn/Vulkan in Node unless said; [tested] pinned by a test that
passes; [seen] looked at.

## 1. What was built

- `dkPrecomputeAureole`, a second entry point of `skyview.comp.wgsl`: `dkRaymarchAerosol` per texel in the sky-view
  layout, 32 by 512 rgba16float, times the light's share and the table's scale as the sky view is. One texture of two
  layers, the Sun's and, with `moonlight`, the Moon's (`DK_MOON_VIEW`), bound once to the sky pass (binding 11, a
  `texture_2d_array`). No eclipse in it.
- Rebuilt in the sky view's own compute pass by the same rule: the Sun's whenever the sky view is (the
  `rebuildTolerance` key, so the two can never disagree), the Moon's with the Moon's sky view; nothing from space,
  nothing without an aureole (a 1x1 texture in its place then).
- `sky.comp.wgsl`: `dkAureoleOf` reads the table and keeps Henyey and Greenstein's lobe exact per pixel; it marches
  when the internal override `DK_AUREOLE_MARCH` is set or in a solar eclipse, `dkAureoleEclipsed`: the Moon's disc
  within 0.1° of touching the Sun's or on it (0.1° is the Moon's shift seen from air some 600 km off, so beyond it the
  march's eclipse factor is 1 everywhere it reaches).
- No new export, option or parameter: the surface snapshot passes unchanged [tested]. The tests reach the march
  through `SkyPassInternals.aureoleMarch` of `createSkyPassWith`, which `tests/internals.ts` bundles from `src/sky.ts`
  with the package's own `.wgsl` plugin. `skyRequirements` names 12 bindings and 6 sampled textures in the sky pass'
  first group (were 11 and 5), both far inside WebGPU's defaults; `lifecycle.spec.ts` follows.
- The cube map reads the same table: nothing to add.

## 2. The two cases beyond one display step: the march's own error, fixed

The prototype's two failing cases (hazy, Sun 0°, 45° and 10°) and a worse one this run found (hazy, Sun 0°, 2° field:
11 steps, 19.5 % of a pixel, 1,386 pixels at 640x360) [measured] all came from the reference, not from the table.
`dkRaymarchAerosol` laid its 24 steps quadratically only for rays with mu >= 0 and evenly for the rest. A ray between
the bent horizon and the horizontal (mu slightly below 0, about 0.03° from 1 m) still leaves the air, over a thousand
km, and 24 even steps of 40 km sampled its haze, which lies within a few km, far too coarsely. Profile through the Sun,
hazy, Sun 0°, 2° field, aureole in cd/m² [measured, `S/dk-aureole/bench/probe.mjs`]:

| row | 24 steps, old | 2048 steps (truth) | 24 steps, quadratic for every ray leaving the air |
|---|---|---|---|
| just above the horizontal | 852 | 823 | 852 |
| just below it, above the horizon | 1103 | 810 | 838 |
| first ground row | 59.6 | 59.6 | 59.6 |

The old march jumped by 30 % at the horizontal and stood 36 % above the truth below it; the table, filtering across
that jump, could not follow it. Fixed in `raymarch.wgsl`: `quadratic = !hitsGround`. The march is now continuous and
some 3 to 4 % above the truth on both sides, as it was above the horizontal before; the table matches it to 0.07 %
there. `dkRaymarchAerosol` is a public snippet: its signature is unchanged, its numbers move in that band.

**Seen on the way, not changed (out of scope):** the sky's own march, `dkRaymarchSegment`, has the same switch at mu
>= 0. In the profile above the sky's luminance rises by some 10 % across the same band of rays (405 to 449 cd/m²)
before the ground. It would move every reference picture. A task for the caller: try `!hitsGround` there too, with
pictures.

## 3. Table against march [tested, measured]

`tests/aureole.spec.ts`, three tests. 121 cases, each drawn by both in display output (the neutral curve, metered with
the site's photo ramp, the lens' veil, no dither, rgba16float read as 8-bit codes) and in linear light: the Sun at
90°, 60°, 20°, 5°, 0°, -2°, -6°; fields 120°, 90°, 45°, 10°, 2°; the Sun at the frame's edge; heights 0 m (held at 1
m), 1 m, 10 km, 100 km, 408 km; clear and 20 times the default aerosols; without the disc; a sunset in 13 frames; the
Moon's aureole (Moon at 40°, 5°, 0°, clear and hazy, 45° and 10°). Bound per case: at most 1 display step anywhere and
1 % of any pixel's light, and the aureole's light in the frame kept within 1 % where it is at least 2 % of the frame.
At 1280x720 (`DUNSTKREIS_AUREOLE_SIZE`; the test runs at 640x360, 11 s):

| group (cases) | max steps | max share of a pixel | aureole's light kept |
|---|---|---|---|
| A, altitudes x fields (35) | 1 | 0.80 % | 0.9995 to 0.9998 |
| B, Sun at the edge (5) | 1 | 0.30 % | |
| C, hazy (24) | 1 | 0.42 % | 0.9993 to 0.9998 |
| D, heights (22, 2 hazy) | 1 | 0.18 % | |
| E, no disc (10) | 1 | 0.53 % | 0.9995 to 0.9996 |
| F, sunset (13) | 1 | 0.46 % | 0.9995 to 0.9996 |
| M, the Moon's aureole (12) | 1 | 0.66 % | 0.9993 to 0.9996 |

No pixel 2 steps apart in any case. The largest shares sit on the horizon row in 2° and 10° fields. From 100 km the
aureole is a sliver, from 408 km none (in space, both zero). Numbers per case: `S/dk-aureole/cases1280/results.json`,
pictures there (`<case>-march.png`, `-table.png`, `-steps-x32.png`, `-share-1pc-white.png`); the old horizon cases on
one sheet, `S/dk-aureole/sheet-horizon.png`.

**The cube map** (128 per face, 4 samples, scene output, clear and hazy, Sun 60°, 5°, 0°, -2°): within 0.09 % of any
texel's light (0.052 to 0.085 %). Kept on the table.

**The Moon**: its table is built and tested (group M). Kept on the table.

**The eclipse.** Hazy, Sun 20°, 10° field, the Moon coming in along the almucantar: table and march frames differ by 1
step at 0.46°, 0.2° and 0.101° from first contact, and are identical from 0.099° in (marched) [tested]. So the switch
shows at most the table's one step. Sheet: `S/dk-aureole/eclipse-sheet.png`.

## 4. Cost [measured]

Sky pass, display output rgba8unorm, metered, the Sun in view at 1° or 35°, camera centered on it; medians of 21
interleaved rounds of 24 frames, before (HEAD's dist), after, after with `aureole: false`, in one process
(`S/dk-aureole/bench/time.mjs`, `S/dk-aureole/timing.txt`, `timing-moon.txt`):

| target, field | before, Sun 1° / 35° | after | `aureole: false` |
|---|---|---|---|
| 1920x1080, 90° | 0.22 / 0.13 ms | 0.15 / 0.13 | 0.14 / 0.14 |
| 1920x1080, 45° | 0.53 / 0.36 | 0.15 / 0.13 | 0.14 / 0.14 |
| 1920x1080, 10° | 1.02 / 0.91 | 0.18 / 0.17 | 0.16 / 0.16 |
| 2560x1440, 90° | 0.21 / 0.20 | 0.21 / 0.20 | 0.22 / 0.20 |
| 2560x1440, 45° | 0.62 / 0.59 | 0.21 / 0.20 | 0.21 / 0.19 |
| 2560x1440, 10° | 1.61 / 1.54 | 0.26 / 0.25 | 0.24 / 0.23 |

With moonlight on, the Moon 3° above the Sun: 2560x1440 at 10° from 2.93 to 0.34 ms, at 45° from 1.10 to 0.27 ms;
1920x1080 at 10° from 1.76 to 0.22 ms. The aureole now costs what no aureole costs, within the 15 % that is noise, at
every field; the march was two thirds of the pass at 45° and five sixths at 10°.

The table's build, in a fork that gives it a pass of its own: 0.035 ms a rebuild (0.030 to 0.038). The sky view's
rebuild with it: 0.25 ms against 0.23 before. Memory: 128 KiB a light (32 x 512 x 8 bytes), 256 KiB with moonlight; 8
bytes without an aureole.

**`pnpm bench:raster`**, 1920x1080 and 2560x1440, 251 cases, 3 rounds, before and after in two runs
(`S/dk-aureole/bench-raster-before.txt`, `-after.txt`, compared by `bench/raster-compare.mjs`): the sky stage's median
after over before 0.95 (0.20 to 1.47). The stages that did not change came out 5 to 23 % slower in the second run
(aerial 1.20, display 1.23, clouds 1.12): the two runs are not comparable to better than that. Where the aureole is in
view the sky stage falls three to five times: valley 45° by moonlight at 1440p 0.62 to 0.13 ms (the frame 1.05 to 0.60),
horizon 45° at sunset 0.58 to 0.12, up 45° by day 0.36 to 0.12; co-039's growth with the focal length is gone.

## 5. Reference pictures [tested]

Not remade. Largest step per picture, after against the references copied from the main tree (they held bit for bit
with HEAD's dist first):

- dunstkreis, 12: civil, nautical, limb, orbit, limb-scene identical; noon, morning, sunset, moonlit, noon-scene,
  sunset-scene, moonlit-scene 1 step, in 4 to 67 pixels of 129,600.
- gewoelk, 32: 8 identical (noon-towering-layered, noon-overcast-layered, fullMoon-towering-layered,
  fullMoon-overcast-layered, both linear, noon-showers-layered, noon-frontAhead-layered); the other 24 at most 1 step,
  means 1e-6 to 2e-5 of a step.
- sternenheer, 21: all pass; at most 1 step in single pixels, the same before and after (run-to-run noise of its own:
  the pattern moves between runs of the same dist).

## 6. Q-48, words

The JSDoc of `quality` and the README's "Quality and cost" now say plainly: below orbit the four levels give nearly
the same picture at nearly the same cost (0.20, 0.22, 0.22, 0.22 ms at noon, 1080p; "low" a seventh of a step from
"medium" on average, rougher on the horizon's and the disc's pixels; "medium" and "high" the same), and they differ
from 408 km (0.64, 0.92, 0.92, 1.79 ms), the freeze report's numbers.

## 7. Text

- README: the aureole's bullet (the table, its size and build, the bound against the march, the eclipse, the Moon and
  the cube map), the eclipse bullet (when the aureole is marched), Quality and cost.
- Chapter: the aureole paragraph (the haze in a small table, the lobe exact per pixel), "What to compute when" (the
  table rebuilt with the sky view), "What it costs" (see section 8). Read against `site/WRITING.md`.
- `site/FACTS.md`: a new row for the table's claim; the cost row (section 8).

## 8. The chapter's cost paragraph and the site's bench

`pnpm bench dunstkreis --write` against this tree's own server (port 4333), Chromium 153, Vulkan, 9 rounds of 1,000
frames [measured]: the sky pass at 1920x1080 0.082 ms (0.175 on 2026-11-22), at 3840x2160 0.287 (0.670), without the
aureole 0.073 (0.061): the aureole now inside the noise. The sky view's rebuild 0.257 ms, its memory 0.43 MiB (0.30
before: the table's 128 KiB). The GPU was 6 to 29 % busy before the run (other agents), so the FACTS row stays open as
before. The code size reads 123,414 bytes gzipped against 106,391 a week ago; this change adds about a kilobyte, the
rest came with other work since. `bench.json` is rewritten; the paragraph now says 0.08 ms, three and a half times at
4K, the aureole next to nothing, the sky view a quarter of a millisecond, two thirds of a MiB, some 120 KiB of code.

**dk Fig. 1 before and after** [measured, seen], Potsdam, June 21, 2026, noon (61°), the Sun at 5° (18:45:38 UTC) and
at 0° (19:26:32 UTC), from this tree's server with HEAD's dunstkreis source and with the new one:
`S/dk-aureole/fig1/<moment>-before.png`, `-after.png`, `sheet.png` (before, after, 32 times the difference). At most 1
step, in 26, 20 and 37 pixels of 600,624. (The owner's server on 4321 drew the figure black under the GPU queue at the
time, `*-before-4321-black.png`; not used.)

## 9. Verification

`pnpm build` (packages and the site's production build), `pnpm typecheck`, `pnpm lint` (23 CSS warnings, none new):
clean. With the GPU, under the lock: dunstkreis 136 passed, its noon reference failed by one step as section 5 says
(the rest of the serial reference set not run); helldunkel 67, rundbild 79, nachtgestirn 30, sternenheer 70 (4
skipped) with its 21 references; gewoelk 61 passed, its first reference failed by one step (section 5). `/dunstkreis/`
and `/moep` from this tree's server, scrolled through: no console error. The reference PNGs of dunstkreis and gewoelk
were copied into this tree from the main tree (git-ignored); the tests' `.now.png`/`.diff.png` side files removed.

## 10. Left, and questions

- The sky's own march has the same step switch (section 2): a task, with pictures.
- The table does not model an eclipse; the pass marches through one. Folding the eclipse in would need the sky view's
  mirrored eclipse, which the README already names as its limit.
- For the caller: remake dunstkreis' and gewoelk's references after landing (all moved by at most one step).
