# Waiting for Daniel

What only Daniel can decide or review. Claude adds a line the moment a question comes up and refers to it by its
number; a ticked line moves to `DECISIONS.md` with its answer. Each line holds the question, the recommendation and
where the detail stands; a figure by its chapter's abbreviation and number. Most urgent first. "Q-28 yes" is an answer.

## To read and approve


## Decisions that block M1 and M2

**dunstkreis' freeze** (`reviews/2026-11-29-dunstkreis-freeze-plan.md`; "Q-40 to Q-50 as recommended" is an answer):

- [ ] **Q-40** dunstkreis, the Sun's aureole: read it from a table by default and keep the exact march for "ultra" only? The march grows with focal length, 0.18 to 0.57 ms from a 90° to a 45° field at 1440p, 1.28 ms at 4K. The table's error is measured first. Recommended: yes.
- [ ] **Q-41** dunstkreis stays compute only, and takes a depth input later (M3, additive), skipping tiles without sky; the freeze only reserves the inputs for it? Recommended: yes. The old "raster is P2" no longer holds: depth is P0 for the rasterized example (co-038).
- [ ] **Q-42** Bruneton's table as a later filler: reserve no name now, since an option can be added without breaking? Recommended: yes, drop dk-021.
- [ ] **Q-43** The meter behind the lights' metered EV100: move the site's view-weighted meter, which the hero uses, into dunstkreis on the GPU? It writes the raw reading; compensation, limits and adaptation stay in helldunkel's exposure pass. Recommended: yes.
- [ ] **Q-44** Exposure on a single sky pass: (a) the camera's EV100 only, as "a single pass keeps a fixed exposure" says strictly, or (b) `autoExposure` kept for display output, with compensation and a range? Recommended: (b); the ramp's keys and tints leave the pass either way.
- [ ] **Q-45** dunstkreis' camera input: `update({ camera })` takes the frame contract's `Camera` object in place of the four plain fields, plus an optional shared GPU buffer at creation? Touches 20 callers. Recommended: yes.
- [ ] **Q-46** One shimmer pass: keep dunstkreis' and drop nachtgestirn's copy, after checking both give the same picture? Recommended: yes.
- [ ] **Q-47** Figure-only things leave dunstkreis' public API: the ground grid, the debug overlay, `scattering`, the research helpers, a few constants, `apparentHorizon`, `clampObserverHeight`, `skyViewTexture` and its scale, and the osgHimmel and RGB atmosphere models? The site keeps them by source path. Recommended: yes; the osgHimmel model is yours to veto.
- [ ] **Q-48** Quality levels low, medium, high, ultra as the plan maps them (filled in by Q-40)? Recommended: yes.
- [ ] **Q-49** The aerial volume keeps its screen froxels and `uv` lookup for 1.0; a lookup by direction comes later as a second one? Recommended: yes.
- [ ] **Q-50** `moonIlluminance` stays one number, a stated exception to "light as RGB"? Recommended: yes.

- [ ] **Q-37** Publish the three tier files in the assets repository? Not yet: Daniel looks at the tiers on the site first, and at the next tier loading by itself. Claude says when they can be seen (sh-069, sh-073).


## Decisions that block the release


## Decisions on the site


## Reviews by hand

None yet. A chapter comes here when its figures, benchmarks, text and design are done (M6).

## To do by Daniel

- [x] **Q-17** Remove the empty folder `himmelszelt-planning` from the VS Code workspace; nothing is left in it.
      Done 2026-11-28: the folder is deleted from disk. If VS Code still lists it, remove it there by hand.
