# compositing tasks

From `reviews/2026-11-28-compositing.md`: the build order of its section 7, the frame contract of section 6. The
per-package changes the contract asks for are tasks in each package's file; these are the steps across packages.

## Measure and clear the ground

- [x] **co-001** [P0] Measure the hero whole: per-stage GPU timestamps and CPU time in its status line, a bench row at 2560x1440
      No whole-frame measurement exists; every budget in the study is a sum of estimates. Needs an idle GPU.
      Done 2026-11-28, uncommitted: `pnpm bench:hero`, marks between the stages, GPU and CPU time in the status
      line; report `reviews/2026-11-28-hero-whole.md`. At 2560x1440: day with voxel clouds 9.82 ms, clear night
      at 30 degrees 8.19 ms, the sparse night without clouds 2.14 ms, layered clouds 4.52 ms, layered at the
      lowest 3.72 ms; CPU 1.7 to 1.8 ms. Sparse by stage: air tables 0.27, sky 0.45, stars 0.52, Moon 0.25,
      meter 0.67. GPU load 5 to 12 % from idle desktop browsers.
- [x] **co-002** [P0] Remove the per-frame CPU ray traces: cache `skyAt`'s air terms and the Moon's refraction table until inputs move
      Done 2026-11-28 (f29b3dc): `skyAt` reads bend and transmittance from the air table by `airAt`, one table per
      model and height shared with the stars pass' texture (`site/src/components/sternenheer/renderer.ts`). Measured
      in Chromium at five moments: the traces 1.7 to 2.1 ms and the Moon's table 2.3 ms before, 0.07 to 0.17 ms and
      0.04 to 0.12 ms after, some 4 ms a frame down to 0.1 to 0.3. Values agree within 4e-4 relative. Not compared
      as rendered pictures.
- [ ] **co-029** [P1] The air table is rebuilt for every new height, 8.8 ms: a flight rebuilds it every frame
      `airFor` in the stars renderer, before and after co-002. Step the height (the air changes slowly with it), or
      build the table on the GPU as the study proposes for dunstkreis.
- [ ] **co-030** [P2] The Moon chapter's renderer still traces: `refractionTable` with traced `bend` and `through` on every draw
      `site/src/components/nachtgestirn/renderer.ts:647`, 2.3 ms a draw; its figures draw on demand, so less urgent.
      Check that the table's bends are fine enough for the Rising figure before switching.
- [ ] **co-031** [P1] A budget per part of the sparse sky, measured in steady state after a warm-up at 2560x1440, in the bench and on moep
      Orientation from Daniel, 2026-11-28: 1 ms for the whole, some 0.05 ms for a Moon of 8 pixels or for the stars.
      Today: a small Moon 0.057 ms at 1080p while its pass covers the whole target (co-012 fixes that); the bright
      catalog without halo 0.044 ms at 1080p, an estimated 0.07 ms at 1440p, so the stars' 0.05 ms is not met yet.
- [x] **co-032** [P0] The voxel cloudscape is rebuilt every frame while the hero plays: 4.1 ms by day, 3.7 by night
      Measured 2026-11-28, the largest single cost of the frame. Probably the light's key moving with the Sun
      (fam-012); find the cause inside gewoelk. Found: it is the light alone, keyed by the Sun's exact floats; the
      shape is not rebuilt. Fix: gw-063.
- [ ] **co-033** [P1] The night sky pass takes 2.1 ms at a field of 30 degrees against 0.45 ms at 85: find out why
- [ ] **co-034** [P1] The sparse sky is 2.14 ms against 1 ms. What today's decisions take off: the meter 0.67 (analytic exposure), the air tables 0.27 a frame (rebuild past a tolerance), the Moon over its box about 0.2 (co-012); the stars' 0.52 against 0.05 stay
      The Milky Way's switch only scales its light: the compose pass still reads the map (0.29 ms with it).
- [x] **co-035** [P0] A setting Moon turned white from one second to the next: its light at the eye went out when its center met the horizon
      Reported by Daniel on 2026-11-28 with the moment (2045-09-22 00:21:07 to :08 UTC, 51.77 N 15.09 E, 42 m).
      `skyAt` took a body's light through the air along its center alone, and none once the ground hid the
      center: 7.8e-4 lux to 0 within a second with half the disc still up, so the exposure jumped. Fixed 2026-11-28,
      uncommitted (`site/src/components/sternenheer/renderer.ts`): the disc in 32 strips by height, each through
      its own air, the strip at the horizon by its part above it; the Sun the same. Second by second the largest
      step is now 0.005 stops for the disc's air and 0.025 for the Sun at sunset. Older than today's changes.
- [ ] **co-036** [P1] The same step in the Moon chapter's own renderer? It still traces its air (co-030); check a setting Moon there
- [ ] **co-003** [P1] Light the hero's clouds from dunstkreis as the gewoelk chapter does, replacing the hand-tuned stand-in
      Check: the hero and the chapter figure agree at one moment. Needs decision D11.
      Daniel, 2026-11-29, on the hero by night: with the Moon up he expects moonshine on the ground and a little
      light on the clouds from below. He likes that the clouds show at night.

## The contract

- [x] **co-004** [P0] Write `FRAME.md`: camera struct, pre-exposed scene-linear rgba16float, alpha as transmittance, order, depth, one finish
      The breaking part, so it decides what 1.0 means. No code. Drafted 2026-11-28 by a Fable agent: twelve rules
      and sixteen open choices in `FRAME.md`. Its choices for the freeze were decided on 2026-11-28; choices 6 to 10
      (reuse over time, compute only, the engine's world, the environment, GPU features) are decided with M3.
- [x] **co-005** [P0] Write `API.md`: the family's conventions for options, defaults, lifecycle, units, names and what `/wgsl` exports
      See `family.md`. Drafted 2026-11-28 by an Opus agent: rules A to G, eleven open choices and a freeze checklist
      in `API.md`. Every open choice was answered on 2026-11-28.
- [ ] **co-006** [P0] helldunkel `createDisplayPass`: pre-exposed scene-linear in, canvas out; the hero uses it for its finish
      Check: picture unchanged, the site's `voxelTone` and `weatherCompose` shaders gone.
- [ ] **co-007** [P0] Adopt the contract in dunstkreis: `output: "scene" | "display"`, shared camera buffer, veil out of scene output
- [ ] **co-008** [P0] Adopt the contract in sternenheer: `output`, frame exposure with a derived cutoff, alpha 1 means nothing in front
- [ ] **co-009** [P0] Adopt the contract in nachtgestirn: `output`, alpha as transmittance, no whole-frame finish, dunstkreis' air texture
- [ ] **co-010** [P0] Adopt the contract in gewoelk: one `update`, one `quality`, alpha is cloud transmittance only, lights as one group
      Each of co-007 to co-010 checks: chapter figures unchanged, GPU tests green, no rgba32float left in a frame.
- [ ] **co-027** [P2] Check smaller frame formats once the fused pass exists: `rg11b10ufloat` for the opaque sky layer, 4 bytes a pixel
      No alpha, so not for layers; 5 and 6 bit mantissas, so smooth sky gradients need dither before the store; as a
      storage format it needs an optional feature (`texture-formats-tier1`, to verify). Measure memory and banding
      first: with the fused pass the fast tier has no full-size intermediate left to shrink.
- [ ] **co-028** [P2] A precise mode for reference and export: unexposed rgba32float through the frame, as an option of the composing layer

## Example 1: the whole sky, ray marched

- [ ] **co-011** [P0] The one entry point, as code under the moep page first: create, `update`, `encode`, chaining today's passes
      Moves `skyAt`, the exposure policy and `createStarsRenderer`'s lifecycle out of the site. Check: the hero file
      under 200 lines, picture unchanged. Decided 2026-11-28: design on moep, name and publishing later.
- [ ] **co-012** [P1] The Moon dispatched over its bounding box only; stars rebinned only on camera, time or catalog change
- [ ] **co-013** [P1] Parts and the fused final pass without clouds: sky, air, stars, Moon and display in one pass
      Check: under 0.5 ms at 2560x1440, within a small difference of the chained picture. Tier "fast", clear or night.
- [ ] **co-014** [P1] Cirrus with baked light as a part, with the high sheet's F2, F4 and F5
      Check: 0.1 ms or less added.
- [ ] **co-015** [P1] The one-layer cloud part: a quarter-size march with baked light and a careful up-rez
      Check: the sparse tier's total against 1 ms. Decide here whether reuse over time is needed (decision D3).

## Example 2: a scene under the sky, rasterized

- [ ] **co-016** [P0] A small depth-buffered scene on moep: terrain of a few km with hills, a few objects, rgba16float and depth32float
- [ ] **co-017** [P0] Sun and Moon as directional lights from dunstkreis' light buffer, IBL from rundbild's cube and SH
- [ ] **co-018** [P0] Sky fill where depth is clear, then aerial perspective by the existing apply pass
- [ ] **co-019** [P0] Clouds against depth: a depth input in the layered march, a depth-aware up-rez, then the voxel model
      Check: a hill top stands in front of a cloud and inside one without halos.
- [ ] **co-020** [P1] Cloud shadows on the terrain: a transmittance texture towards the Sun and a `gwCloudShadow` snippet
- [ ] **co-021** [P1] Clouds in the environment cube, a face a frame
- [ ] **co-022** [P1] Both examples on moep side by side, with tier switches and a cost readout; the fast tier's numbers into `FACTS.md`

- [x] **co-037** [P0] A benchmark of the rasterized setting: a pinhole camera and a faked depth buffer of terrain, every pass as a renderer would run it, against the site's whole-frame setting
      Asked for by Daniel on 2026-11-29: the site's use is unusual, most scenes are rasterized and sample the sky
      more evenly. The measuring half of Example 2; it also says which passes cannot skip covered pixels yet.
      Done 2026-11-29: `pnpm bench:raster` in `site/` (359 cases, 2.5 minutes, Dawn in node). Report: `reviews/2026-11-29-raster-benchmark.md`.
      At 2560x1440 the library passes take 0.9 to 1.7 ms by day in the rasterized frame against 1.2 to 1.5 on the site, 0.3 to 0.9 by night against 0.3 to 0.45.
      To rerun on an idle GPU before any number is quoted.
- [ ] **co-038** [P0] A depth input for the sky, stars, Moon and cloud passes, skipped by dispatch over tiles that hold sky, and the clouds' rays ended at the scene
      Measured with early returns: 11 to 18 % of the library frame, up to 0.29 ms of the sky pass and 0.28 of the clouds. An early return costs 3 to 28 % where nothing is covered.
- [ ] **co-039** [P0] The aureole's march around the Sun and the Moon grows with the focal length: 0.18 / 0.34 / 0.57 ms at 90 / 60 / 45 deg, 1.28 at 4K; a table instead (dunstkreis)
      Very likely the cause of co-033. With it: 0.10 to 0.13 ms of the night sky pass in covered pixels of the valley view, unexplained.
- [ ] **co-040** [P1] The aerial volume is rebuilt on every camera move, 0.09 to 0.12 ms: hold it past a tolerance of the turn, or lay it over directions
- [ ] **co-041** [P1] The stars pass is 0.11 ms in this bench and 0.33 ms in the stars study at the same size: find what differs (the map's size, the catalog, the clears) before either is quoted
- [ ] **co-042** [P1] What the harness had to hand over by hand, for the contract: the camera to five passes, the height in three forms, `ev100` to four, three alpha conventions, two light readbacks

## Engine samples, later

Asked for by Daniel on 2026-11-28 (B-009), after 1.0 unless one comes cheap. Each is the rasterized example ported:
the engine owns color and depth, the composing layer gives lights, environment and the sky over the scene.

- [ ] **co-023** [P3] A sample integration with three.js (its WebGPU renderer)
- [ ] **co-024** [P3] A sample integration with Babylon.js (its WebGPU engine)
- [ ] **co-025** [P3] A sample integration with CesiumJS: check first what its renderer allows, it is WebGL today
- [ ] **co-026** [P3] A sample integration with Autodesk's Viewer SDK: check first what its renderer allows

## Decisions for Daniel

The study's twelve questions, with its recommended answers.

1. Is the umbrella package wanted, and under which name? Recommended: yes, `@himmelszelt/himmelszelt`, the only package
   with cross dependencies and the one a newcomer installs.
2. Pre-exposed rgba16float as the frame format, dropping rgba32float? Recommended: yes; it halves the frame's memory.
3. May the fast tier reuse rays over time (a history texture, a still view converging over a few frames)? Recommended:
   as an option of the cloud part only; decide after co-015.
4. What does "under 1 ms" include? Recommended: steady state at a clock's speed at 2560x1440, GPU time of the passes,
   tables amortized; not time lapse, not the frame a weather changes.
5. Is the fast cloud path a third model, or the layered model at low dials? Recommended: the layered model's maps and
   look with a different march, no third model.
6. One finish pass in helldunkel, and `toneMap` off the other passes' options? Recommended: `output: "display"` stays
   the default on every pass for the single-package user, "scene" for composition; one `display` option group, the
   same object in every package, replaces `toneMap`, `headroom`, `dither`, `whiteBalance`.
7. Compute only, also for the rasterized example's sky? Recommended: yes; only the finish may end in a render pass.
8. The rasterized scene's world: units and origin? Recommended: meters, ENU, origin on the ground under the camera's
   start, `metersPerUnit` and an origin offset in the camera struct.
9. Stars, Moon and clouds in the IBL cube? Recommended: clouds yes, the Moon as a light only, stars no.
10. Engine adapters (three.js, Babylon) before 1.0? Daniel, 2026-11-28: samples for three.js, Cesium, Babylon and
    Autodesk's Viewer are wanted, but late (co-023 to co-026). The raster example in plain WebGPU is the reference.
11. Is the hero's stand-in cloud light a deliberate look? Recommended: one physically lit path; tune the library.
12. Which GPU features may the fast tier require? Recommended: core WebGPU with rgba16float; the rest optional.
- [x] **co-043** [P1] The night sky lights the ground and the clouds: starlight's irradiance from sternenheer and airglow's from dunstkreis into the lights, about 1 mlx on a moonless night (Q-57)
      Daniel asked 2026-11-29. Without it a moonless ground is black at the exposure that shows the Milky Way; at EV100 -6.5 a ground of albedo 0.2 under 1 mlx would show as a dark gray, a third of the sky's luminance. The numbers are recalled, to be read from a source first. With the Moon's light on the ground (co-003).
      Dropped 2026-11-29 (Q-57): not needed at that scale; the application's to add.
- [ ] **co-044** [P0] A fill light for the night, an artist's dial: light in lux with a color, from all around, that the clouds and the scene take and the sky does not; 0 by default. Where it lives in the contract (the lights have 4 spare bytes, a color needs 12), and gewoelk's part
      Daniel, 2026-11-29, on a game's night picture: the ground and the clouds lit by an ambient night light while the sky stays as it is. The libraries stay accurate out of the box; adjustment is by named dials. In place today: exposure compensation in stops (frame, Moon, stars, Milky Way), tone curve, white balance, night vision's model and strength, the Moon's illuminance as an input. Missing: this light, since gewoelk lights its clouds inside and an application cannot add to them. With gewoelk's pass 5 and M3's Example 2; pictures of the hero's night at three strengths before a default look is shown anywhere.
- [ ] **co-045** [P1] The hero and gw Fig. 1 draw the same sky differently, and gw Fig. 1 looks the more correct (Daniel, 2026-11-29): one wiring for both, the hero's taken from the figure's where they differ; the list of differences comes from gw-128's hunt. Named by him as right in the figure and not in the hero: the air's scattering under the clouds, the aerial perspective. The figure's exposure and tone mapping too: they are the look to keep. Later, with the editor's core (Q-95)
- [ ] **co-046** [P0] Configured in parts (`API.md` D9): per frozen package, the config's type as plain data, its exported defaults, names for built-in values, `null` for no limit; the frame object's shared names (D8) settled with Q-106
      Daniel, 2026-12-05 (Q-95): part of the API, so early. No library imports a family-wide type: each takes its own section.
- [x] **co-047** [P0] The frozen packages take their part as plain data (Q-104, 2026-12-05): dunstkreis' sky pass makes its own tables from `model` and `aerosols` or the defaults, aerosols by name or values, the aureole as a partial object; `null` for no limit in sternenheer (`magnitudeLimit`, `spreadKnee`) and nachtgestirn (`shadowsFrom`, `displacementFrom`, `softShadowsFrom`); the stars' horizon by `observerHeightM`; each with a test through JSON. Dropped: first values at creation, tiers in one call, the display pass's options at creation; gewoelk takes the rule in with its freeze
- [ ] **co-048** [P2] The editor bakes a star catalog cropped to the chosen limit as one asset, in place of the ready-made tiers (Daniel's idea, 2026-12-05); ESA's terms go with the file, so the export must carry them
- [ ] **co-049** [P2] After Q-104's pass: the site still computes `horizonZ` by hand (sternenheer `renderer.ts`, `passes.ts`, dunstkreis `grading.ts`) and from dunstkreis' ground radius of 6360 km, where the stars' `observerHeightM` takes 6371; nachtgestirn's configurator emits `Infinity` where `null` now reads from JSON; API.md D8 proposes `observerHeightM` 1 by default, the stars keep null so the whole sphere stays the default
- [ ] **co-050** [P1] The hero on `/moep/` shows blue-grey blocky stripes at the horizon at dusk and its clouds stay dark over the orange band (Daniel, 2026-12-06): it binds no aerial volume, so far clouds fade towards a fixed pale blue (`hero.ts:411`, `lit(PALE, luminance)`), and its voxel pass has no `atmosphere` nor `readLights` (`hero.ts:246`). Small: the horizon's light from the SH environment, some 10 lines. Whole: co-003 and co-045, 60 to 80 lines, changes the clouds' brightness everywhere. Decide by Q-128 (`reviews/2026-12-06-gewoelk-figures-compositing.md`)
