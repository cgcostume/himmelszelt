# The sky editor, round two: layouts B and C under three workflows (2026-12-05)

For Daniel, to decide on (card Q-115). Round one (`2026-12-05-editor-layouts.md`, Q-114) ended with A dismissed. You
asked for variations of B and C with workflows that match what is really to do, and for sets of settings per aspect:
one for fidelity and features, one for resources and assets. The editor has three uses: to explore, to set up one sky
for an application within a budget, and to run a time lapse or a flight and render it.

**Where.** Work tree `.claude/worktrees/configurator`, branch `work/configurator`,
`site/src/pages/configurator/mock/`. Run `pnpm -C site exec astro dev --port 4331` there and open
`/configurator/mock/b1/`, `b2`, `b3`, `c1`, `c2`, `c3`. Pictures: `site/public/leitstand/Q-115/`.

**What is live and what is mocked.** Live: the sky, dragging the view, every control from `fields.ts`, the parts'
switches, the steps, lenses and goals (they filter the real fields and swap the panes and strips), the day's ruler
(it sets the moment), the export text, the tracker's numbers as in round one, H to hide the panels. Mocked: every
price beside a field, the table by part and the budgets, the motion controls, the film's take, rates, keys and render
queue, the play button, baking, the cloud layers, the target size (C draws its frame as a guide only, B letterboxes
the canvas but measures at the canvas' size).

## 1. What is really to do, and what the libraries say

Your coordinator's list holds: moment, place and view; the parts and what each shows; the look; a budget for a
target; optionally motion; delivery. Three corrections from the code:

- **Baking is real for the environment, not for the stars.** dunstkreis has the sky cube pass; rundbild has the
  cube's mips, irradiance, the GGX prefilter, BC6H and Radiance HDR encoding. A cropped star catalog does not exist;
  sternenheer has tiers, which are the honest "crop" for 1.0.
- **A baked sky is one moment.** It belongs to the real-time use only where the sky stands still, and the Sun's disc
  is then baked in or left to the application. The export step should say so.
- **Motion is mostly one number.** Every library is a function of the moment: let time run and the Sun, the Moon,
  the stars and the air's light follow. What moves by itself is only the clouds (wind, and gewoelk's keyframes
  between weathers, whose API is not frozen and which the core does not draw) and the stars' scintillation. A
  camera path is the editor's own, no library has one.

## 2. The three workflows

- **W1, by task.** Five steps in order: Scene, Sky, Look, Budget, Deliver, each with a line that says what to do.
  Each step shows of every aspect only the fields that belong to it.
- **W2, by lens.** No steps. One switch turns every aspect: Look (what it shows), Cost (what it costs), Motion
  (what changes over time), and Ship at the end. This is your "sets of settings per aspect", taken literally.
- **W3, by goal.** The goal comes first: Explore, Real-time or Film. It decides the steps (none; Compose, Fit,
  Export; Compose, Animate, Render) and what the bottom strip holds (the day's ruler; the costs; a timeline).

They are not three alternatives of equal rank. W3's Fit step is W2's Cost lens, and W1's Scene, Sky and Look are
W3's Compose cut in three. So W3 can hold the other two inside it.

## 3. The six pages

Two layouts, each under all three workflows, so workflows can be compared on the same layout. Where the workflow's
controls sit follows from the workflow, so a layout variant and a workflow are not independent; fifteen combinations
would have shown the same six things again.

### B1: pages by task (W1) (`b1-w1-sky.png`, `b1-w1-budget.png`, `b1-w1-deliver.png`)

The framed application of round one. The bottom bar is the five steps, each with its line always in view; the
outline dims the aspects that have nothing in the step; the inspector shows the open aspect's fields of this step.
Good at: it teaches. A newcomer reads the bar once and knows how a sky is made. Costs: the order is not true (a
budget that does not hold sends you back to Sky), the Moon's settings lie in three steps, and the bar says nothing
about film or exploring.

### B2: goal and stepper on top, the strip by goal (W3) (`b2-w3-explore.png`, `b2-w3-realtime-fit.png`, `b2-w3-film-animate.png`)

The goal is a switch in the top bar; its steps stand under it with their lines; the strip along the bottom is the
full window wide: the day's ruler, the costs, or the film's timeline. Good at: each use gets its own tool in the
same place, and the timeline has the width it needs. The workflow is still spelled out. Costs: two bars of chrome
above the sky and one below, the sky is the smallest of all six pages, and the costs are out of sight in Explore
and Film.

### B3: a lens over the outline (W2) (`b3-w2-look.png`, `b3-w2-cost.png`)

The lens switch sits over the outline, since it turns all aspects. Good at: the least to learn in the B frame.
Costs: the frame's room goes unused, there is no described workflow left, which was what you liked in B.

### C1: dock and a lens in the panel (W2) (`c1-w2-look.png`, `c1-w2-cost.png`, `c1-w2-motion.png`, `c1-bare.png`)

Round one's C with the lens at the panel's head and its line under it. Good at: the smallest step from what exists,
the sky large, costs always in the bar. Costs: Motion is a third of the switch and nearly empty; the three uses are
not told apart; nothing says what to do first.

### C2: dock and a goal, the bar by goal (W3) (`c2-w3-explore.png`, `c2-w3-realtime-fit.png`, `c2-w3-film-animate.png`, `c2-w3-film-render.png`)

The goal is a switch at the panel's head, its steps the tabs under it with the open step's line. The bar's right
half is the day's ruler for Explore and the costs for Real-time and Film; the film's timeline is a strip of its own
between the sky and the bar. Good at: the three uses, the dock, a large sky, and the costs in view for the two uses
that have a budget. Costs: the layout moves when the goal changes (the strip comes and goes), and the steps' lines
are one at a time, not all at once as in B.

### C3: dock and five quiet steps (W1) (`c3-w1-sky.png`, `c3-w1-budget.png`)

The five tasks as tabs at the panel's head. Good at: W1's teaching at C's price. Costs: five tabs are the limit of
a 348 px panel, and W1's faults stay.

### Which workflow fits which layout

| | B, the framed application | C, the hybrid |
|---|---|---|
| W1 by task | fits best (B1): the pages have room for their lines | works (C3), at the panel's limit |
| W2 by lens | weak (B3): the frame's bars stand empty | fits best (C1): one switch, nothing else |
| W3 by goal | fits (B2): a full-width strip for the timeline | fits (C2): the bar swaps, the dock stays |

## 4. Where it pulls apart

1. **A field is often both look and cost.** Of the 27 fields, 8 are both: the stars' catalog, the Milky Way, the
   Moon's maps, relief and shadows, the Sun's corona and aureole, the clouds' model. Two more are cost by name but
   change the picture: quality and the deepest tier. A lens or a step that puts each field in one place hides half
   of what it is. The mockups never split them: such a field shows under both, the same control with one value. Where
   the look is set it carries a small golden square (hover: what it costs); where the costs are set its price stands
   under it. Explore and Compose show every field, so nothing is ever more than one click from found. In W1 this
   still reads oddly: the Moon's maps appear in Sky and again in Budget.
2. **W1's order is not the real order.** Budget feeds back into Sky and Look. The steps must stay free to click in
   any order, and then they are lenses with numbers on them.
3. **Motion is thin as a lens.** Four aspects have anything to set, the rest say "it follows the moment". Time
   deserves more than a lens: a ruler that is always there (in B2 and C2 it is).
4. **Is a film timeline honest for 1.0?** In part. Honest now: one track, time, with a take (from, to, rate), played
   in the editor and rendered frame by frame at the target's size, since every library already takes the moment.
   PNG frames in a zip work in every browser; video needs WebCodecs and a muxer, a dependency or a few hundred lines
   of our own. Not honest for 1.0: keys for the camera (a path editor is an application of its own) and for the
   clouds (gewoelk's API is open, the core draws no clouds). The mockups draw both tracks dimmed and marked "later".
   My advice: ship Film as "time lapse to frames", draw nothing of the keys until they exist.
5. **The goal first, before exploring?** Only if switching the goal keeps the sky. A goal is a view on the same
   parts, not a kind of project. Explore is the default and has no steps; its one-tab stepper in the mockups is
   noise and should go.
6. **The tracker was to be always visible.** By goal it gives way to the ruler in Explore (both layouts) and to the
   timeline in B2's Film. C2 keeps it for Film. For Explore I would keep three costs (frame, download, GPU memory)
   beside the ruler; not mocked.
7. **What is no library's part.** The target, the budgets, the take and the goal are the editor's. Under D9 they are
   in no library's JSON. They need a place: the link's hash and an `editor.json` beside the parts, or they are lost
   on export.
8. **The ruler runs over one day.** Season and the Moon's phase need the date as well: a second ruler over the
   year, or a zoom. Not mocked.

## 5. Recommendation

C2: the hybrid by goal, with W2's marks inside it. The goal names your three uses in your words and gives each the
strip it needs. Real-time's Fit step is the cost lens you asked for, with prices on the fields and the golden mark
wherever a look field costs. The dock and the large sky stay, the costs stay in the bar for Real-time and Film.
From B2 take the described steps: show each step's line under its name while the panel is wide enough, and the
full-width timeline if Film grows keys later. Build Explore and Real-time first; Film as time lapse to frames after.

If the spelled-out workflow matters more to you than the size of the sky, B2 is the same idea in the frame.

## 6. Questions for you

1. Which page, or which mix (card Q-115)?
2. Film for 1.0: time lapse to PNG frames only, as advised, or video too, or nothing until keys exist?
3. Fields that are look and cost at once: under both with a mark and a price, as mocked, or one place only?
4. Explore: no steps at all and three costs beside the ruler?
5. The editor's own state (target, budgets, take): an `editor.json` in the export and in the link, or the link only?
6. Time: is one ruler over the day enough for a start, with the date in Time and place?
