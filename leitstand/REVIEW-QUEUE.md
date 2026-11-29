# Waiting for Daniel

What only Daniel can decide or review. Claude adds a line the moment a question comes up and refers to it by its
number; a ticked line moves to `DECISIONS.md` with its answer. Each line holds the question, the recommendation and
where the detail stands; a figure by its chapter's abbreviation and number. Most urgent first. "Q-28 yes" is an answer.

## To read and approve


## Decisions that block M1 and M2

- [ ] **Q-32** rundbild: multiple scattering in `rbSpecularLight`, so rough metals keep their light? Recommended: yes (rb-040).
- [ ] **Q-33** rundbild: an irradiance cube map as an option beside the nine coefficients? Recommended: yes, opt-in.
- [ ] **Q-34** helldunkel: may `FRAME.md` R7.2 and R3.6 follow the pass as built? Nothing is set in stone by it: white balance and night vision stay options of the pass, only their order is fixed (the other order doubles the rods' blue), and a renderer that wants another order calls the exported snippets itself. Recommended: yes, as a description of the default (hd-048).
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
