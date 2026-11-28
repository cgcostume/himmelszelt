# Decisions

Decided by Daniel, newest first, with the date and the reason. A lasting rule moves on into `CLAUDE.md`.

## 2026-11-28

- **`output: "display" | "scene"` on every pass, and one `display` option group** in place of `toneMap`, `headroom`,
  `dither`, `whiteBalance` (Q-04). The default is "display", for now: one package alone then draws a finished
  picture; whoever composes sets "scene", and the entry point does so itself. Daniel may revisit the default.

- **No third cloud model** (Q-06): the two models cover more weather scenarios, and each weather or kind of cloud
  may bring its own sampling, the resolution of its maps and its march: a dense deck needs other sampling than small
  puffs. The fast tier is then a quality level and the kinds' own sampling, not a separate path. Daniel was not
  sure of the details; to be worked out in gewoelk's freeze (gw-086).

- **One consolidated, simple entry point for everything the libraries do** (Q-02): something like an environment
  pass, a sky pass or a himmelszelt renderer, so that a composite package can follow later. Its design is worked out
  on the moep page first; its name and whether and how it is published are decided later. Note for the naming:
  dunstkreis already has `createSkyPass`.

- **16-bit floats inside a frame** (Q-03): layers between passes are pre-exposed scene-linear rgba16float, the final
  output rgba8 or a float canvas for HDR. Resource awareness is a goal in itself. A precise mode (rgba32float,
  unexposed) may stay as an option where it makes a visible or measurable difference, as precise and approximate
  do elsewhere. Smaller formats were asked about: none below 16 bits is a storage format for compute passes in
  core WebGPU, see co-027.

- **The roadmap's order stands as written** (Q-01): measure and agree, freeze the APIs, compose, weather, harden,
  chapters, release.

- **The leitstand lives in the repo**, as `leitstand/`, not in a folder beside it: one place, tasks next to the code,
  and the overview page reads only repo files. Named after an observatory's control room.
- **The overview is the page `/leitstand`** of `pnpm dev`, never built or published.
- **Claude may commit changes that touch only `leitstand/`** without asking. Everything else still needs approval in
  the moment.
- **`PLAN.md` and `himmelszelt.todo.md` are retired** into the task files.
- **Agents**: Opus 5.5 at medium effort by default; Fable 5.2 at medium for hard problems and state of the art checks.
- **Scope of 1.0**: every `@himmelszelt/*` library at 1.0.0 and every chapter published, each against the eighteen
  criteria in `README.md`, the last of them Daniel's own peer review of each chapter.
- **Two reference integrations** with all basics on, one ray marched and one rasterized, on the moep page for now; the
  landing page is redesigned later and moep removed.
- **The libraries scale both ways**: a sparse tier (air, one cloud layer plus cirrus, stars, a small Moon) hoped for
  under a millisecond at 1440p, and a full simulation from the same packages.
