# Waiting for Daniel

What only Daniel can decide or review. Claude adds a line the moment a question comes up and refers to it by its
number; a ticked line moves to `DECISIONS.md` with its answer. Each line holds the question, the recommendation and
where the detail stands. Most urgent first. "Q-28 yes" is an answer.

## To read and approve


## Decisions that block M1 and M2

- [ ] **Q-22** Delete the stray `packages/nachtgestirn/src/orientation.d.ts`? A test's build wrote it, it fails lint, and an agent's deletion was refused. Recommended: yes (sz-054).
- [ ] **Q-23** May Claude edit `site/src/components/sternzeit/tables.ts`? The API tables show nothing for the new event functions, which return dates. Blocks the push of sternzeit's second pass and its chapter (sz-040).
- [ ] **Q-24** sternzeit, the observer's frame figure: the altitude and the vector as seen (refracted, as built now) or true, as `sun.direction` returns them? Recommended: true in this one figure, so its vector equals the code's.
- [ ] **Q-25** sternzeit, the Moon calendar at height: it shows the apparent altitude, which is negative in orbit while the Moon is up. Recommended: show the altitude above the visible horizon.
- [ ] **Q-26** sternzeit, twilight at height: at 408 km sunrise comes before civil dawn, as twilight counts from the horizontal. Recommended: keep the definition and say in one sentence that twilights are defined for the ground.
- [ ] **Q-27** sternzeit, the three "try" links now set the height to sea level, where their numbers hold. Recommended: keep.
- [ ] **Q-28** Earth's geometric albedo 0.434 in nachtgestirn too, as in sternzeit? Its earthshine gets 18 % brighter. Recommended: yes (ng-045).
- [ ] **Q-29** The solar eclipse's angle: keep `positionAngle` or rename it `zenithPositionAngle`? Recommended: rename (sz-050).
- [ ] **Q-30** `transit` stays the crossing of the meridian, not the highest point? Recommended: yes (sz-053).
- [ ] **Q-31** Drop the unused `earth.airPressureRatio` and `PRESSURE_SCALE_HEIGHT_M`? Recommended: yes (sz-053).
- [ ] **Q-32** rundbild: multiple scattering in `rbSpecularLight`, so rough metals keep their light? Recommended: yes (rb-040).
- [ ] **Q-33** rundbild: an irradiance cube map as an option beside the nine coefficients? Recommended: yes, opt-in.
- [ ] **Q-34** helldunkel: `FRAME.md` R7.2 and R3.6 reworded as the pass was built: white balance with night vision as one step before the curve, a strided reading jittered per frame? Recommended: yes (hd-048).
- [ ] **Q-35** Stars as additive quads in one render pass? Waits for the check against the 21 reference pictures, started 2026-11-29 (sh-076, `reviews/2026-11-29-stars-quads.md`).
- [ ] **Q-36** Star tiers, four choices of the build: six values of the brightest stars taken from Yale (sh-071), tier 2 drawn as tiles, Yale's original of 574 KB checked in, stars without a known motion placed for 2030. Recommended: all as built (`reviews/2026-11-28-star-tiers-design.md`).
- [ ] **Q-37** Publish the three tier files in the assets repository? The tiers cannot be committed before: CI fetches them. Recommended: yes.
- [ ] **Q-10** The per-package decisions at the end of each file in `tasks/`: some sixty questions in all, each with a recommendation. Claude brings them package by package when its freeze starts, not all at once.


## Decisions that block the release


## Decisions on the site


## Reviews by hand

None yet. A chapter comes here when its figures, benchmarks, text and design are done (M6).

## To do by Daniel

- [x] **Q-17** Remove the empty folder `himmelszelt-planning` from the VS Code workspace; nothing is left in it.
      Done 2026-11-28: the folder is deleted from disk. If VS Code still lists it, remove it there by hand.
