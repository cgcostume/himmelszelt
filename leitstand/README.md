# leitstand

The control room: the road to 1.0.0 of every `@himmelszelt/*` library and to publishing every chapter of the site.
What is done, what is left, what waits for whom, kept next to the code so that it survives sessions and days.
Started 2026-11-28. Nothing here is published: not to npm, and not on the site.

The overview is a page of `pnpm dev` alone, http://localhost:4321/leitstand, which reads this folder on every load
(`site/src/pages/leitstand/[...view].astro`, `site/src/lib/leitstand.ts`). Files marked (planned) do not exist yet.

## Files

| File | What it holds | Who writes |
|---|---|---|
| `README.md` | This: how the system works | Claude, on Daniel's decisions |
| `BRAINDUMP.md` | Loose thoughts and questions, an inbox | Daniel dumps, Claude triages |
| `status.json` (planned) | The matrix: every package and site area against every release criterion, one state per cell. The one source for the overview | Claude, after each piece of work |
| `ROADMAP.md` (planned) | Milestones to 1.0 in order, and what is in work now | Claude, Daniel approves |
| `tasks/<area>.md` (planned) | Concrete tasks, one file per package, plus `site.md`, `compositing.md`, `release.md`. A task is a line `- [ ] **dk-012** [P1] What to do`, which the page counts | Claude |
| `DECISIONS.md` (planned) | Decisions with date and reason; lasting ones move on into the repo's `CLAUDE.md` | Claude, on Daniel's word |
| `REVIEW-QUEUE.md` (planned) | What waits for Daniel's own eyes: chapters to peer review, decisions to make | Claude asks, Daniel answers |
| `LOG.md` (planned) | One short paragraph per session: what was done, what is next | Claude |
| `reviews/` | Dated reports by review agents, the evidence behind tasks | Agents |

## Cell states in the matrix

`todo`, `wip`, `check` (done, waits for a check or for Daniel), `ok`, `n/a`. A cell may carry a note and task IDs.
A cell only turns `ok` with evidence: a passing test, a measured number, a review report, or Daniel's sign-off.

## Release criteria (the matrix's columns, draft)

Per library:

1. **API**: reviewed for scope, consistency, simplicity and defaults; frozen.
2. **Quality**: code reviewed and tidied, no dead code, lint and types clean.
3. **State of the art**: checked against the current literature and the best implementations.
4. **Correctness**: one more independent check of the physics and the math.
5. **Composable**: runs in both reference integrations, ray marched and rasterized.
6. **Scalable**: a sparse tier and a full tier, both measured.
7. **Tests**: cover what matters, and would catch a real regression.
8. **Sources**: papers and data cited in the source code.
9. **Docs**: README and API reference match the code.
10. **Licenses**: code, data and third-party pieces credited where they ship.
11. **npm**: package.json, tarball, dist, changelog, publish dry run.

Per chapter:

12. **Figures**: all built, no planned boxes left.
13. **Benchmarks**: measured on an idle GPU, shown on the page.
14. **Text**: follows `site/WRITING.md`, helps both audiences, every fact logged in `FACTS.md`.
15. **Design**: UI, style and controls consistent with the redesign; logos and credits placed.
16. **Downloads**: figures and data downloadable where it helps.
17. **Peer review by Daniel**: read by hand, signed off. Claude requests it; nothing publishes without it.

Cross-cutting rows: the two reference integrations, weather presets, the landing page, the API reference, the release
process (versions, changelogs, publish workflow), the site in the light theme, on a phone and without WebGPU.

## How a session runs

- **Start**: read `ROADMAP.md` (what is in work), `LOG.md` (last entry), triage `BRAINDUMP.md`'s inbox.
- **During**: work the tasks in order; a finding that is not today's work becomes a task, not a detour.
- **End**: update `status.json`, tick tasks, add to `REVIEW-QUEUE.md` what needs Daniel, write the `LOG.md` paragraph.
- **Agents**: Opus 5.5 at medium effort by default; Fable 5.2 at medium only for hard design questions and
  state of the art checks. Agents write reports into `reviews/`, never straight into the libraries without a task.

## Sources folded in

- `PLAN.md` at the repo root and `himmelszelt.todo.md` beside the repo: older to-do notes, to be migrated into
  `tasks/` and then removed.
- Claude's memory notes of earlier sessions (chapter review, rail, gewoelk plan): the open items go into `tasks/`.
