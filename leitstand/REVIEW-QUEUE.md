# Waiting for Daniel

What only Daniel can decide or review. Claude adds a line and asks; a ticked line moves to `DECISIONS.md` with its
answer. Each line names where the full question and the recommendation stand. Most urgent first.

## To read and approve

- [ ] **Q-18** `FRAME.md`, the frame contract. Decided 2026-11-28: camera and lights public, the disc's ceiling, `discAlpha` dropped. Left: the camera's owner (recommended: neither dunstkreis nor a core package, a neutral shared source in `reisszeug` under the prefix `hz`, inlined), and auto exposure (recommended: on the GPU from the start, dunstkreis' analytic meter as the default source, helldunkel's image meter on a downsampled frame as the option, a 4-byte copy into the camera, the CPU only gets a late hint).
- [ ] **Q-19** `API.md`, the family's conventions (draft, 353 lines): rules A to G and a freeze checklist. Its open choices 1, 2, 4 and 9 need an answer: internals not exported at all, no re-exports of another package's WGSL, `update(params, encoder?)`, light as RGB lux everywhere.

## Decisions that block M1 and M2

- [ ] **Q-10** The per-package decisions at the end of each file in `tasks/`: some sixty questions in all, each with a recommendation. Claude brings them package by package when its freeze starts, not all at once.

## Decisions that block the release

- [ ] **Q-12** Versions. Daniel leans to majors together and minors and patches per package, or even one library. Claude recommends one version for all seven, as deck.gl and Babylon do: code inlined at build time makes a fix in one package a release of four, and nobody tests mixed versions. One library with subpaths is the cleanest technically; the umbrella package gives it beside the seven.

## Decisions on the site

- [ ] **Q-14** sternzeit, the blueprint, has no "What it costs" section and no end showcase, and its content is frozen. Add both, or state that the blueprint needs neither?

## Reviews by hand

None yet. A chapter comes here when its figures, benchmarks, text and design are done (M6).

## To do by Daniel

- [ ] **Q-16** Say when the GPU is idle (tabs closed), so the hero can be measured whole (co-001) and the provisional benchmarks of 2026-11-21 rerun.
- [ ] **Q-17** Remove the empty folder `himmelszelt-planning` from the VS Code workspace; nothing is left in it.
