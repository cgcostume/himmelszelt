# Waiting for Daniel

What only Daniel can decide or review. Claude adds a line and asks; a ticked line moves to `DECISIONS.md` with its
answer. Each line names where the full question and the recommendation stand. Most urgent first.

## To read and approve

- [ ] **Q-18** `FRAME.md`, the frame contract (draft, 396 lines): twelve rules and what breaks per package. Its open choices 4 and 13 to 16 need an answer before the freeze: `DkCamera` and `DkLights` as the two public uniform layouts, who owns the camera struct, auto exposure on the CPU first, the Sun disc's ceiling, dropping `discAlpha`.
- [ ] **Q-19** `API.md`, the family's conventions (draft, 353 lines): rules A to G and a freeze checklist. Its open choices 1, 2, 4 and 9 need an answer: internals not exported at all, no re-exports of another package's WGSL, `update(params, encoder?)`, light as RGB lux everywhere.

## Decisions that block M1 and M2

- [ ] **Q-07** The report (fam-018), decided in the main: one report, pass-owned time queries, off by default, one helper. Left: does a benchmark runner (warm-up, N frames, median and spread per stage) ship in each package, or stay on the site over `report()`? Recommended: on the site and in the tests, the packages only report. And whether figure-only options bloat the shaders is being audited (`reviews/2026-11-28-illustration-only-features.md`).
- [ ] **Q-09** gewoelk, what is left of the cleanup: adaptive stride out (no gain, 3 to 12 % slower), god rays keep or remove, and one `createClouds` with `update` and `encode` for both models. Recommended: stride out, god rays out, `createClouds` yes. The old sheets are decided: they go. (`tasks/gewoelk.md`)
- [ ] **Q-20** Extras, after the audit (`reviews/2026-11-28-gewoelk-extras-cost.md`): rework contrails as a trail map inside the high sheet (3 to 5 days, estimated 0.02 ms on, nothing off), or cut them from 1.0? Corona kept, rainbows kept with shipped tables, god rays cut. Recommended: rework, but after the sheet's own performance work, and cut if it misses the budget.
- [ ] **Q-10** The per-package decisions at the end of each file in `tasks/`: some sixty questions in all, each with a recommendation. Claude brings them package by package when its freeze starts, not all at once.

## Decisions that block the release

- [ ] **Q-11** The Yale Bright Star Catalogue. Checked 2026-11-28: the only written reading of the terms is Debian's (its `yale` package is non-free): the original files may be distributed with a program, credit kept, unaltered; converted files must not be redistributed, so Debian converts at install time. The original beside the derived binary does not cure that. Options: (a) ship the original `catalog.gz` and its ReadMe unaltered and parse it at load, the compact binaries made locally by `data bright` as for ESA's catalogs; (b) keep shipping derived files on the ground that star data are facts and NASA lists its copy as a government work; (c) ask Yale for permission, alongside either. Recommended: (a) plus (c). (`tasks/release.md`, rel-001)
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
