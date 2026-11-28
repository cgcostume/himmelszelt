# Waiting for Daniel

What only Daniel can decide or review. Claude adds a line and asks; a ticked line moves to `DECISIONS.md` with its
answer. Each line names where the full question and the recommendation stand. Most urgent first.

## To read and approve

- [ ] **Q-18** `FRAME.md`, the frame contract (draft, 396 lines): twelve rules and what breaks per package. Its open choices 4 and 13 to 16 need an answer before the freeze: `DkCamera` and `DkLights` as the two public uniform layouts, who owns the camera struct, auto exposure on the CPU first, the Sun disc's ceiling, dropping `discAlpha`.
- [ ] **Q-19** `API.md`, the family's conventions (draft, 353 lines): rules A to G and a freeze checklist. Its open choices 1, 2, 4 and 9 need an answer: internals not exported at all, no re-exports of another package's WGSL, `update(params, encoder?)`, light as RGB lux everywhere.

## Decisions that block M1 and M2

- [ ] **Q-10** The per-package decisions at the end of each file in `tasks/`: some sixty questions in all, each with a recommendation. Claude brings them package by package when its freeze starts, not all at once.

## Decisions that block the release

- [ ] **Q-11** Stars. Checked 2026-11-28 (`reviews/2026-11-28-star-catalog-terms.md`): no open catalog has Hipparcos' stars without ESA's data, and Gaia is non-commercial too since 2025; Yale's "no altered copies" is a Debian packager's reading, the old ADC policy said public domain unless the ReadMe says otherwise, and it says nothing. To decide: (a) Claude drafts letters to ESA (data.licences@esa.int) and to Yale; (b) meanwhile Hipparcos as a data package of its own under CC BY-NC, one install; (c) Yale stays the MIT package's base, parsed at load from the unaltered file, or shipped derived as today on the ADC policy. Recommended: a yes, b yes, c parsed at load.
- [ ] **Q-12** Versioning and publishing: which tool (changesets or by hand), all packages at one version or each its own? (`tasks/release.md`)
- [ ] **Q-13** The API reference: TypeDoc pages on the site, or a table per chapter? (`tasks/release.md`)

## Decisions on the site

- [ ] **Q-14** sternzeit, the blueprint, has no "What it costs" section and no end showcase, and its content is frozen. Add both, or state that the blueprint needs neither?
- [ ] **Q-15** Is the hero's hand-tuned cloud light a look to keep, or does one physically lit path replace it? Recommended: one path. (compositing, decision 11)

## Reviews by hand

None yet. A chapter comes here when its figures, benchmarks, text and design are done (M6).

## To do by Daniel

- [ ] **Q-16** Say when the GPU is idle (tabs closed), so the hero can be measured whole (co-001) and the provisional benchmarks of 2026-11-21 rerun.
- [ ] **Q-17** Remove the empty folder `himmelszelt-planning` from the VS Code workspace; nothing is left in it.
