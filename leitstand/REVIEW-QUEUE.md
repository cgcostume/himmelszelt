# Waiting for Daniel

What only Daniel can decide or review. Claude adds a line and asks; a ticked line moves to `DECISIONS.md` with its
answer. Each line names where the full question and the recommendation stand. Most urgent first.

## Decisions that block M1 and M2

- [ ] **Q-01** The roadmap's order (`ROADMAP.md`): measure and agree, freeze the APIs, compose, weather, harden, chapters, release. Recommended: as written.
- [ ] **Q-02** An umbrella package `@himmelszelt/himmelszelt` with `createSky`, the only one with cross dependencies? Recommended: yes. (`tasks/compositing.md`, decision 1)
- [ ] **Q-03** The frame format: pre-exposed scene-linear rgba16float, no rgba32float in a frame? Recommended: yes. (compositing, decision 2)
- [ ] **Q-04** `output: "display" | "scene"` on every pass, and one `display` option group in place of `toneMap`, `headroom`, `dither`, `whiteBalance`? Recommended: yes. (compositing, decision 6)
- [ ] **Q-05** What "under 1 ms at 1440p" includes. Recommended: steady state at a clock's speed, GPU time, tables amortized; not time lapse. (compositing, decision 4)
- [ ] **Q-06** The fast cloud path: the layered model's look with a cheaper march, not a third model? Recommended: yes. (compositing, decision 5)
- [ ] **Q-07** The family rules of `tasks/family.md`, above all: `./wgsl` exports binding-free snippets only, uniform layouts internal, one set of option names and defaults. Recommended: all as written; `API.md` follows.
- [ ] **Q-08** Constellations (B-001): move the lines out of the star compose pass into a separate optional pass after tone mapping? They cost almost nothing at run time, but they are a display overlay passing through white balance and the tone curve. Recommended: yes, breaking, so before 1.0. (`tasks/sternenheer.md`)
- [ ] **Q-09** gewoelk: delete the old sheets, adaptive stride and (likely) god rays, and move to one `createClouds` with `update` and `encode`? Recommended: yes. (`tasks/gewoelk.md`)
- [ ] **Q-10** The per-package decisions at the end of each file in `tasks/`: some sixty questions in all, each with a recommendation. Claude brings them package by package when its freeze starts, not all at once.

## Decisions that block the release

- [ ] **Q-11** The Yale Bright Star Catalogue's terms ask for unaltered redistribution, and sternenheer ships derived files. Needs a careful reading before publishing. (`tasks/release.md`)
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
