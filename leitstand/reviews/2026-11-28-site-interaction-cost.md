# Site interaction cost, 2026-11-28 (site-034)

What the page's own main thread spends per input event while a figure is dragged or its slider stepped, and while the
rail's settings and the moment controls are used: every chapter, the landing page's hero (on moep) and the rail.
Viewport 2200x1300, so the rail shows. Nothing here is committed.

## How it was measured

- Headless Chromium on the real GPU (Vulkan), driven by Playwright: a 2 s drag over the figure's largest canvas or svg,
  40 arrow key presses on its first visible slider. For the rail: 30 clicks on the Julian Day's "+", 3 s of the running
  animation (about 90 steps), 40 key presses on the exposure slider, 12 clicks through the tone curves.
- Headless runs at 60 Hz and Playwright's moves arrive about one per frame, so "per input" is close to "per frame".
- **Every number here is measured under tracing** (`toplevel` and `devtools.timeline`), which inflates times
  several-fold: compare them with each other, not with the 4.2 ms of a 240 Hz frame. Script, style, layout and paint
  are main thread self times per input in ms; "recalc" and "layouts" are counts per input; "elements" the median count
  one style recalculation touched. Script includes the figure's own WebGPU encoding and any CPU work it does.
- `mapAsync` round trips are counted by wrapping `GPUBuffer.prototype.mapAsync`.
- The harness is in the session scratchpad, `audit/` (`sweep.mjs`, `rail.mjs`, `profile.mjs`, `shot.mjs`). A first
  harness and its before numbers for the later chapters were lost to a restart of the session; before numbers exist for
  moep, helldunkel, rundbild and sternzeit's first five figures, after numbers for every page.
- The tree changed under the measurement: other agents renamed sternzeit's API, and edited helldunkel's and rundbild's
  shaders, while it ran. Pages that failed to load were waited for and measured again; a few runs (noted) caught one.

## What changed, by effect

| File | Pattern | Measured effect (per input, under tracing) |
|---|---|---|
| `site/src/components/code.ts` | `showCode` rebuilt a highlighted code block (Shiki, then `innerHTML`, thousands of spans) every time a figure redrew, with the same code. Now it returns when the element already shows that code. | rundbild projections slider: script 4.59 to 0.51, style 1.38 to 0.23, elements 317 max to 41 max. grounded slider: 3.66 to 0.41 script, 317 to 13 elements. projection-errors alike. |
| `site/src/components/rundbild/harmonics.ts` | The whole-sky irradiance ran a `forEach` with array destructuring over 2,048 samples for every point of four shapes and the plot; now an indexed loop with the same sums. A new sky no longer redraws the nine basis shapes, which do not depend on it. | harmonics slider: script 31.9 to 6.1 (the run after the last fix caught a page error and is not counted). CPU profile over 40 steps: 2,600 ms to 950 ms. |
| `site/src/components/sternzeit/localframe.ts` | `placeLabels` read each label's `offsetWidth` after the frame had moved the one before it: a layout per label. Sizes are read once at the start of the frame. | sternzeit local frame drag: 13.7 layouts to 1.0, layout 1.05 to 0.15 ms. |
| `site/src/components/sternzeit/scene.ts` | The same for the armillary sphere's annotations, the panels' boxes and the observer's label position. | armillary drag: 13 recalcs and 12.7 layouts to 1.0 and 1.0, layout 0.95 to 0.19 ms. |
| `site/src/components/rundbild/groundgeometry.ts` | Each label was moved to up to six offsets and asked for its box after each: a layout per try. Sizes and the layer's origin are read once; each box is worked out. | rundbild ground geometry drag: 7.7 layouts to 2.0, layout 0.75 to 0.40 ms. |
| `site/src/components/sternzeit/deltat.ts` | Hovering rebuilt the whole plot (grid, three polylines from 5,000 ΔT evaluations, labels) on every move. The plot is kept while its size stays; only the marks are written, into a `<g data-marks>`. Remeasured once the font is in. | ΔT hover: script 4.45 to 0.18, layout 1.00 to 0.05, elements 64 to 6. |
| `site/src/components/sternzeit/zone.ts` | `clock()` formatted with `toLocaleString`, which makes a new `Intl.DateTimeFormat` on every call; now one per set of options, the same text. | moon calendar slider: script 12.6 to 6.9. Also the moment's summary line on every page. |
| `site/src/components/sternzeit/figure.ts` | `drawSvg` (48 callers on five chapters) wrote `innerHTML` and `--units-per-px` even when unchanged; an unchanged drawing now stays. No caller appends to its target after drawing. | Every svg figure redrawn for a change that does not touch it. |
| `site/src/components/dunstkreis/sky.ts` | `render` read `canvas.clientWidth` twice a draw, once after writing the Sun's note; the size now comes from a `ResizeObserver`. The note, the timing line, the EV reading, the slider and the compass labels are written only where they differ. | dunstkreis sky drag: 2.0 recalcs and 1.9 layouts; helldunkel's sky before: 3.1 and 3. |
| `site/src/components/sternzeit/controls.ts`, `offset.ts`, `latitude.ts`, `timeofday.ts`, `site/src/components/dunstkreis/skyframe.ts` | The moment controls and every time, offset and latitude slider wrote values, `aria-pressed`, the summary and their readouts on every change of the moment, changed or not. Only what differs is written now. | Part of the rail rows below; not measured on their own. |

Checks: `pnpm lint` at the root, 0 errors. `pnpm typecheck` in `site/`, 0 errors with these changes; a later run shows 26
errors, all from the sternzeit agent's renames in progress (`sun.angularDiameter`, `earthshineRatio`,
`altitudeAboveVisibleHorizon` and others), none in a line changed here. `pnpm test:browser`: 18 of 19; the
failing one, rundbild's "lighting: atmosphere", failed first by a page reload in the middle of the test, then (with "sky
map") by `Entry point "rbCubeMip" doesn't exist in the shader module` while helldunkel's WGSL was being edited by
another agent. No change here touches a shader. Screenshots after a drag: armillary sphere, local frame, ΔT, ground
geometry, harmonics, all as before.

## Per chapter, after

Per input, ms under tracing. Figures that cost under 0.3 ms of script, style and layout together are left out.

### moep (the hero, not editable here)

| Figure | Interaction | Script | Style | Layout | Recalc | Layouts | mapAsync |
|---|---|---|---|---|---|---|---|
| sky | drag | 1.42 | 0.13 | 0.21 | 11.2 | 6.1 | 136 in 2 s, `helldunkel:meterReadback` |
| sky | slider | 2.02 | 0.06 | 0.34 | 3.1 | 1.6 | 40, up to 18 ms |

### helldunkel

| Figure | Interaction | Script | Style | Layout | Recalc | Layouts | Notes |
|---|---|---|---|---|---|---|---|
| hdri | drag | 0.61 | 0.01 | 0.16 | 1 | 1 | |
| range | drag | 0.83 | 0.06 | 0.22 | 2 | 1 | |
| tones | drag | 0.57 | 0 | 0 | 0 | 0 | |
| rail | JD step | 1.38 | 0.11 | 0.34 | 3.4 | 2.0 | one `mapAsync` per step |

### rundbild

| Figure | Interaction | Before script / style / layout | After script / style / layout | Elements after |
|---|---|---|---|---|
| harmonics | slider | 31.9 / 1.34 / 1.86 | 6.10 / 0.44 / 0.73 | 16 |
| projections | slider | 4.59 / 1.38 / 1.04 | 0.51 / 0.23 / 0.31 | 13 |
| projection-errors | slider | 4.63 / 1.49 / 1.20 | 0.51 / 0.23 / 0.31 | 13 |
| grounded | slider | 3.66 / 1.04 / 0.69 | 0.41 / 0.23 / 0.26 | 13 |
| ground-geometry | drag | (not in the first sweep) 2.72 / 0.33 / 0.75, 7.7 layouts | 2.88 / 0.33 / 0.40, 2.0 layouts | 38 |
| lighting | slider | 1.36 / 0.33 / 0.95 | 0.52 / 0.06 / 0.57 | 10 |
| storage | slider | 0.91 / 1.16 / 0.70 | 0.88 / 1.19 / 0.66 | 304 |
| rail | JD step | | 1.56 / 0.13 / 0.48, 4.4 recalcs, 3 layouts, 28.7 ms busy | |
| rail | animation | | 0.72 / 0.12 / 0.47, 23.2 ms busy per step | |

The rail's busy time on rundbild is the environment rebuilt on every step: cube map, irradiance, then three readbacks.

### sternzeit

| Figure | Interaction | Before script / style / layout | After script / style / layout | Recalc, layouts after |
|---|---|---|---|---|
| armillary-sphere | drag | 2.14 / 0.43 / 0.95 | 1.71 / 0.26 / 0.19 | 1.0, 1.0 (were 13, 12.7) |
| delta-t | hover | 4.45 / 0.49 / 1.00 | 0.18 / 0.05 / 0.05 | 1, 1 |
| local-frame | drag | 0.65 / 0.25 / 1.05 | 0.58 / 0.21 / 0.15 | 1.0, 1.0 (were 13.7) |
| moon-calendar | slider | 12.6 / 0.54 / 4.25 | 6.91 / 0.70 / 4.08 | 3.5, 1.6 |
| orbits | drag | 1.54 / 0.35 / 0.45 | 1.12 / 0.27 / 0.24 | 1, 1 |
| sun-path | drag | | 3.90 / 2.36 / 0.36 | 1, 1; 409 elements |
| sun-path | slider | | 12.8 / 1.79 / 1.21 | |
| daylight | hover | | 3.39 / 0.14 / 0.32 | |
| rail | JD step | | 6.48 / 0.49 / 1.64 | 4.5, 3.0 |
| rail | animation | | 5.44 / 0.87 / 1.73 per step | 3.3, 3.1 |

sun-path's drag is Zdog emptying and refilling its svg each frame (409 elements restyled); its slider and the rail's
steps are the astronomy of every figure on screen.

### dunstkreis

| Figure | Interaction | Script | Style | Layout | Recalc | Layouts | Notes |
|---|---|---|---|---|---|---|---|
| sky | drag | 0.31 | 0.07 | 0.31 | 2.0 | 1.9 | one `mapAsync` per draw, for the EV label |
| wavelengths | marker drag | 6.78 | 0.36 | 0.67 | 3.7 | 2.8 | the fit itself, once a frame |
| shimmer, flicker | drag | 5.6 | 0.02 | 0.3 | 1.1 | 1.1 | four submits per input |
| lookup | slider | 3.43 | 0.96 | 1.01 | 3.6 | 3.6 | |
| air-table | drag | 2.12 | 0.18 | 0.67 | 1.8 | 2.75 | |
| rail | JD step | 1.80 | 0.19 | 0.72 | 5.4 | 4.0 | |

### nachtgestirn

| Figure | Interaction | Script | Style | Layout | Recalc | Layouts | Notes |
|---|---|---|---|---|---|---|---|
| surface | drag | 4.05 | 1.21 | 0.46 | 1 | 2 | 497 elements: the Tycho profile's svg rebuilt each frame, and a CPU march (`tycho.ts`) |
| moon | drag | 4.49 | 0.27 | 0.59 | 3.2 | 3.1 | |
| lobes | drag | 0.91 | 0.63 | 0.73 | 4 | 4 | |
| laws | drag | 2.77 | 0.01 | 0.17 | 1 | 1 | 22 submits per input, one per tile |
| globe, configurator | drag | 1.5 to 1.7 | 0 | 0 | 0.1 | 0 | four submits per input |
| rail | JD step | 3.76 | 1.40 | 0.45 | 2.5 | 1.0 | |

### sternenheer

| Figure | Interaction | Script | Style | Layout | Recalc | Layouts | Notes |
|---|---|---|---|---|---|---|---|
| stars | drag | 4.13 | 0.24 | 0.34 | 2.1 | 2.0 | `renderer.ts`, not editable here |
| night-blue | drag | 4.17 | 3.84 | 0.74 | 3.0 | 3.0 | up to 813 elements per recalculation |
| loupe | slider | 5.94 | 1.80 | 1.17 | 4.0 | 5.7 | one `mapAsync` per step, up to 53 ms |
| colorindex | drag | 0.94 | 0.59 | 0.86 | 3.4 | 5.4 | |
| rail | JD step | 10.2 | 0.67 | 0.72 | 6.6 | 3.1 | two `mapAsync` per step |
| rail | animation | 11.2 | 1.06 | 1.58 | 5.4 | 3.1 | per step |

### gewoelk

| Figure | Interaction | Script | Style | Layout | Recalc | Layouts | Notes |
|---|---|---|---|---|---|---|---|
| design-* (six designers) | drag | 9.5 to 10.4 | 0.4 to 0.9 | 0.7 to 1.0 | 3.1 | 3.1 | 3 `mapAsync` per input; see below |
| formation-lab, cirrus-lab | drag | 0.55 | 0.7 to 1.2 | 1.3 | 9.0 | 5.0 | |
| weather-lab | drag | 1.34 | 0.45 | 1.11 | 9.2 | 5.8 | |
| clouds, clouds-change | drag | 0.6 | 0.5 | 0.8 | 3.0 | 3.0 | one `mapAsync` per draw |
| rain-phase | slider | 9.41 | 0.35 | 0.37 | 1.4 | 1.4 | |
| rail | JD step | 2.57 | 1.01 | 1.77 | 8.5 | 7.0 | 7 `mapAsync` per step |

## Where the budget is not reached

The budget, about 1.5 ms of the page's own script, style and layout per frame apart from the figure's GPU encoding,
holds after these changes for the drags and sliders of helldunkel, rundbild (but harmonics and storage), most of
dunstkreis and nachtgestirn, and sternzeit's armillary sphere, ΔT, orbits and local frame, allowing for the tracing's
inflation. It is not reached where:

- **gewoelk's designers**: a profile of a drag shows 1,030 ms of 1,300 in `skyAt` in `sternenheer/renderer.ts`, which
  rebuilds the air table (`airTable` in `packages/*/src/air.ts`: `trace` in `refraction.ts`, `turbulenceAlong` in
  `seeing.ts`) on every frame, though only the view changes. Caching it by moment and height would take about
  8 ms a frame (under the profiler) off every figure using that renderer. Not editable here (`renderer.ts`, `packages/`).
- **sternenheer's stars and the rail's steps there**: also `renderer.ts`.
- **harmonics**: the irradiance integral and its software renderer, about 6 ms a sky, only while near the view.
- **sternzeit sun-path and moon calendar**: Zdog's full svg rebuild per frame; the moon calendar's astronomy per day
  cell, and 4 ms of layout per step not yet traced to a cause.
- **wavelengths, shimmer, flicker, rain-phase, loupe, surface**: the figures' own CPU work (fits, marches, tiles).
- **The rail's moment steps**: every figure on screen recomputes; on rundbild the environment rebuild and its readbacks
  make 23 to 29 ms busy per step.

## Open findings, not fixed

- **Air table per frame** (`sternenheer/renderer.ts` `skyAt` and `airTableFor`): rebuilt on every draw of every figure
  using that renderer, gewoelk's designers, the stars and the hero among them. The largest single cost found.
- **Hero** (`hero/hero.ts`, not editable here): 11 style recalculations and 6 layouts per drag input; a meter readback
  (`helldunkel:meterReadback`) about once a frame and `lab.timer.read()` each draw; the names placed by reading
  `canvas.clientWidth`/`clientHeight` after writes (line 345); a bind group made per draw for the aircraft and the
  finishing pass.
- **dunstkreis sky**: `meteredEV100()` maps a buffer after every metered draw, for the EV label and the slider. After the
  picture, not before it.
- **Environment chain** (`buildEnvironment` in `dunstkreis/atmosphere.ts`): every moment change rebuilds the sky cube and
  the irradiance, then reads back the coefficients, the sunlight and the metered EV before lighting, harmonics or the
  clocks can draw: a readback between the input and their picture, up to 150 ms under tracing. harmonics adds its own
  readback of a cube mip.
- **gewoelk labs** (formation, cirrus, weather): 9 recalculations and 5 layouts per drag input, and the clouds figures
  one `mapAsync` per draw; not traced to their sources.
- **nachtgestirn surface**: the Tycho profile's svg (500 elements) rebuilt each frame of a drag, plus a CPU march.
- **nachtgestirn laws**: 22 queue submits per input, one per tile; could be one.
- **sternenheer night-blue**: up to 813 elements restyled per recalculation during a drag.
- **rundbild storage**: rebuilds its 300-element grid on every input event, synchronously.
- **sternzeit**: Zdog empties and refills each svg every frame (armillary, sun path, local frame), which re-asks a
  `:has()` rule per inserted path; the tables (`tables.ts`) rebuild `innerHTML` on every moment change while on screen.
- **Rail progress** (`rail.ts`, on scroll): writes the percent and `aria-current` every frame, changed or not.
