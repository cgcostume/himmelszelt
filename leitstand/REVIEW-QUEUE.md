# Waiting for Daniel

What only Daniel can decide or review. Claude adds a line the moment a question comes up and refers to it by its
number; a ticked line moves to `DECISIONS.md` with its answer. Each line holds the question, the recommendation and
where the detail stands; a figure by its chapter's abbreviation and number. Most urgent first. "Q-28 yes" is an answer. A question about how something looks is marked "to look at" and comes with
pictures or the figure and steps to see it; Daniel answers here or in the chat, Claude keeps this list in step.

## To read and approve


## Decisions that block M1 and M2

**dunstkreis' freeze** (`reviews/2026-11-29-dunstkreis-freeze-plan.md`; "Q-40 to Q-50 as recommended" is an answer):

- [ ] **Q-40** To look at, pictures coming: dunstkreis, the Sun's aureole from a table by default and by the exact march for "ultra" only? The march grows with focal length, 0.18 to 0.57 ms from a 90° to a 45° field at 1440p, 1.28 ms at 4K. A prototype with side-by-side pictures is in work (`reviews/2026-11-29-aureole-table.md`). Today's aureole shows in dk Fig. 1 (its `aureole` switch) and dk Fig. 13 (the Sun's parts apart).
- [ ] **Q-41** dunstkreis stays compute only, and takes a depth input later (M3, additive), skipping tiles without sky; the freeze only reserves the inputs for it? Recommended: yes. The old "raster is P2" no longer holds: depth is P0 for the rasterized example (co-038).
- [ ] **Q-42** Bruneton's table as a later filler: reserve no name now, since an option can be added without breaking? Recommended: yes, drop dk-021.
- [ ] **Q-43** The meter behind the lights' metered EV100: move the site's view-weighted meter, which the hero uses, into dunstkreis on the GPU? It writes the raw reading; compensation, limits and adaptation stay in helldunkel's exposure pass. Recommended: yes.
- [ ] **Q-44** Exposure on a single sky pass: (a) the camera's EV100 only, as "a single pass keeps a fixed exposure" says strictly, or (b) `autoExposure` kept for display output, with compensation and a range? Recommended: (b); the ramp's keys and tints leave the pass either way.
- [ ] **Q-45** dunstkreis' camera input: `update({ camera })` takes the frame contract's `Camera` object in place of the four plain fields, plus an optional shared GPU buffer at creation? Touches 20 callers. Recommended: yes.
- [ ] **Q-46** One shimmer pass: keep dunstkreis' and drop nachtgestirn's copy, after checking both give the same picture? Recommended: yes.
- [ ] **Q-47** Figure-only things leave dunstkreis' public API: the ground grid, the debug overlay, `scattering`, the research helpers, a few constants, `apparentHorizon`, `clampObserverHeight`, `skyViewTexture` and its scale, and the osgHimmel and RGB atmosphere models? The site keeps them by source path. Recommended: yes; the osgHimmel model is yours to veto.
- [ ] **Q-48** To look at, after Q-40: quality levels low, medium, high, ultra as the plan maps them? Pictures per level come with the freeze pass.
- [ ] **Q-49** The aerial volume keeps its screen froxels and `uv` lookup for 1.0; a lookup by direction comes later as a second one? Recommended: yes.
- [ ] **Q-50** `moonIlluminance` stays one number, a stated exception to "light as RGB"? Recommended: yes.

- [ ] **Q-37** Publish the three tier files in the assets repository? The tiers can be seen under `pnpm dev` since 2026-11-29, on `/moep/` and in the stars figure on `/sternenheer/` (the dev server needs a restart first). Not before Q-51 is settled: the Milky Way's core is too dark with them.
- [ ] **Q-51** The Milky Way under the deeper tiers: its map is scaled down as a whole by the stars' share drawn, 0.19 at night where today it is 0.44, and the galactic center loses its core and lanes (33 to 71 % of the light at EV100 -9). Options: (a) subtract per direction the light of the stars drawn, from a small table built with the tiers; (b) keep the map at today's scale and accept some light counted twice; (c) as built. Recommended: (a), the physically right one.
- [ ] **Q-55** The deep stars summed per 8 by 8 tile in workgroup memory instead of by global atomics: 32 to 55 % off their passes at wide fields and long exposures (the hero at 85°, 1440p: 0.56 to 0.38 ms), even at 120° and 1080p, slower at 10°; the picture equal; 80 to 155 MB more GPU memory and four passes for one. Adopt? Recommended: not for 1.0 as measured; the memory is out of proportion to 0.18 ms. Kept as a prototype (`reviews/2026-11-29-deep-stars.md`).
- [ ] **Q-56** rundbild's additions as built: (1) roughness levels that halve towards the mirror, better at low roughness (0.12 against 0.26 stops at 0.1) and a little worse above 0.6 (0.09 against 0.04); (2) `samples` now scales with each level's lobe; (3) no roughness-dependent Fresnel and no dielectric term from the paper, so single scattering stays as it was; (4) the name `rbSpecularLightMultiscattered`; (5) the irradiance cube's lower mips averaged, not convolved. Recommended: yes to all.
- [ ] **Q-57** The night sky lighting the ground and the clouds: add starlight and airglow, about 1 mlx on a moonless night, to the lights, so the ground is not black at the exposure that shows the Milky Way? Airglow would also be new in the sky itself. Recommended: yes, as one number each at first, in M3 with the Moon's light on the ground (co-043).
- [ ] **Q-53** helldunkel's night vision is Jensen's blend towards one blue, the bluest of the published night grays; newer work (Kirk and O'Brien 2011, Wanat and Mantiuk 2014, Filament) models the rods. Make the public names model-neutral before 1.0 (`coneShare`, `hdConeShare`, `HD_NIGHT_BLUE` leave or are renamed), then compare both models on the night reference pictures and choose? Recommended: yes (`reviews/2026-11-29-helldunkel-sota.md`, finding 1).
- [ ] **Q-54** The tone curve called `"aces"` is Narkowicz's fit of 2016, not ACES 1.3 or 2.0; Filament names the same fit "Filmic". Rename it `"filmic"` before 1.0? Recommended: yes (finding 2).


## Decisions that block the release


## Decisions on the site


## Reviews by hand

None yet. A chapter comes here when its figures, benchmarks, text and design are done (M6).

## To do by Daniel

- [x] **Q-17** Remove the empty folder `himmelszelt-planning` from the VS Code workspace; nothing is left in it.
      Done 2026-11-28: the folder is deleted from disk. If VS Code still lists it, remove it there by hand.
