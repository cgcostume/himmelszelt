# The sky editor as a desktop tool: three layouts to choose from (2026-12-05)

For Daniel, to decide on (card Q-114). It works from your notes on the editor: full screen, a dock of aspects, a
tracker that is always there, a workflow in steps, export as parts and code. Three mockups show three big ideas; this
note says what each is good at, where your ideas pull against each other, how the measures can be had in a browser, and
what I would build.

**Where.** Work tree `.claude/worktrees/configurator`, branch `work/configurator`, under
`site/src/pages/configurator/mock/`. Run `pnpm -C site exec astro dev --port 4331` there and open
`/configurator/mock/a/`, `/b/`, `/c/`. Pictures: `site/public/leitstand/Q-114/`.

**What is live and what is mocked.** Live: the sky (the configurator's core, the same `createHimmel`), dragging the
view, every control that comes from `fields.ts`, the parts' switches, the aspect that is open, the pages of B and the
states of C's panel, the export text, and six of the tracker's numbers as far as a page can measure them (section 3).
Mocked: the cloud layers (the core holds a weather and a model only, and draws no clouds yet), the target size and
pixel ratio, the presets' buttons, the table by part and the budgets on the Measure pane, baking, the Compose and Bake
pages of B, copy and download. The code's share of "download" is each library's whole entry, gzipped, measured from
`dist` today; the mock measures at the window's size, not at a target's.

## 1. The three variants

### A. The dock (`a-1440-dark.png`, `a-390-dark.png`)

The sky is the whole window and everything else floats over it. One bar at the bottom center, the dock: an item per
aspect, and Export as its last. The open aspect's fields stand in a card over the dock. The tracker is a quiet block
in the top right corner; there are no steps.

- Good at: the picture. It is the closest to your first two sentences, it is the least to build, and it holds up on a
  phone as it is.
- Costs: the cards cover the sky they change, the horizon most of all, where twilight and the Moon's rise happen.
  There is no room for anything bigger than a card: the table by part, budgets, the exported code and a baked cube's
  preview all need a surface the layout does not have, so they become dialogs. Things that are no aspect of a sky
  (quality, export) end up in the dock anyway.

### B. The pages (`b-1440-dark.png`, `b-measure-1440-dark.png`)

A framed application after DaVinci Resolve. The bottom bar is the workflow, a page per step: Compose, Tune, Measure,
Bake, Export. The aspects are an outline on the left, the open one's fields on the right, the sky a viewer between
them that shows the target's frame, 16 to 9, and the tracker a strip under the viewer.

- Good at: room. Every step has a page of its own, so Measure can show scenes, budgets and a table, Bake a cube's
  faces, Export whole files. The viewer shows exactly the frame that is measured.
- Costs: the sky is a third of the window, which is the opposite of what you asked for first. It is the most to
  build and the worst on a phone. And the steps do not hold: Compose and Tune are the same act on the same fields
  (in the mockup the two pages would look alike, which is why only one is built), and "render and review" is no
  step, it is always on. Five tabs for what is really three activities.

### C. The hybrid (`c-1440-dark.png`, `c-clouds-`, `c-measure-`, `c-export-`, `c-390-dark.png`)

The sky fills the window but for one panel and one bar. The bar is the dock of aspects on its left and the tracker on
its right. The panel on the right has three states: Set (the open aspect's fields), Measure, and Bake and export.
That is all the workflow there is. A click on the tracker opens Measure.

- Good at: one bottom bar that answers both of your questions at a glance, what the sky is made of and what it
  costs. The sky is uncovered: what is seen is the frame, nothing floats over the horizon. The panel is big enough
  for the table, the code and a list of cloud layers. On a phone the panel becomes a sheet under the sky.
- Costs: the sky is not the full window, about three quarters of it. The panel should fold away with one key for a
  clean look (as Blender's N or Resolve's full viewer), which the mockup does not show. Less of a showpiece than A.

## 2. Where the ideas conflict, and how I would resolve it

1. **A dock of aspects and a row of steps are two bottom bars.** Aspects are what the sky has, steps are what you do.
   Both at the bottom means two bars or one that changes its meaning. Resolution: the bar belongs to the aspects,
   since they are used all the time; the workflow shrinks to what is truly different work, set, measure, bake and
   export, and lives as states of one panel (C). Model, configure and tweak are one act here: about 35 fields in 8
   aspects, not Resolve's hundreds.
2. **"Always benchmarking" and render on demand.** A loop that never stops heats the laptop, drains a phone and
   breaks the site's rule. Resolution in section 4: measure after every change, then idle.
3. **UI over the sky, and judging the sky.** A translucent card over the picture changes how bright and how blue the
   rest looks, and hides the part most often tuned. Resolution: panels beside the sky, not over it, and one key to
   hide them all.
4. **The window is not the target.** "Resolution and quality are set up" means the frame that counts is the
   application's, 1920x1080 say, not this window. Frame time and GPU memory depend on it. Resolution: a target
   size in Quality; the benchmark renders to an offscreen target of that size, the visible canvas is a preview (B
   letterboxes it; C could offer that as a toggle).
5. **"A default setup of everything" and the cost pillars.** Everything on at first visit fetches the stars, the
   Milky Way and the Moon's maps before the visitor has asked for anything: 2 to 3 MB in the mockups, on the landing
   page. The core today starts with the air and the Sun alone, on purpose. Resolution: start with everything on at
   the smallest data tier, and let the tracker show at once what the first sky costs; or start with a preset and
   show the other parts as off in the dock. Yours to pick (question 3).
6. **The aspects are not the libraries.** Sun and atmosphere are both dunstkreis, time and place belong to the
   application (D9), quality cuts across all. The dock should follow what is seen, not the packages; each
   inspector's head names whose part its fields go to (the mockups do), and the export splits by library.
7. **D9 and the core's one object.** The core in the work tree still has one `HimmelConfig` and exports an import
   from an umbrella package. The mockups' export pane shows the D9 shape instead: a JSON part per library and the
   application's own lines. The editor may keep one object inside; what leaves it must be parts.
8. **Cloud layers.** Adding and removing layers needs a list in gewoelk's part; today the section is a weather and a
   model. The layer list is drawn, not wired, and waits for gewoelk's API.
9. **Six measures were named, not seven.** Download size, heap, GPU memory, download time, init time, render time.
   The mockups add the frame's CPU time as the seventh, apart from its GPU time: on the main thread it is the one an
   embedding application feels first.

## 3. How each measure can be had in a browser

| measure | how | exact or estimate |
|---|---|---|
| download size, gzipped | Data: the files' sizes are known at build time, and `PerformanceResourceTiming.encodedBodySize` gives the bytes as sent. Code: a table made at build time, the gzipped size of each library's entry, or better of a bundle per part made by the bundler with tree shaking. `CompressionStream("gzip")` gzips the exported JSON and code in the page. | Data exact. Code exact for the whole entry, an upper bound for what an application ships after tree shaking. A cached file reports `transferSize` 0, so sizes come from the build's table, not from the wire. GitHub Pages serves gzip, not brotli. |
| download time | Resource Timing: `responseEnd - startTime` per file, here, now. For others: size divided by a few named rates (10, 50 Mbit/s). `navigator.connection.downlink` is Chromium only and coarse. | Exact for this visit on this connection, 0 from cache; an estimate for anyone else. Show the size as the fact and the time as "on 10 Mbit/s". |
| init time | `performance.now()` from creating the passes to the first frame with nothing pending, then `device.queue.onSubmittedWorkDone()`. Split: fetch, decode, pipelines (`createComputePipelineAsync`), tables. | Exact as wall time, but it varies: the browser caches compiled pipelines, so a second visit is several times faster. Report cold and warm apart. |
| render time, GPU | The `timestamp-query` feature, written around every pass (`timeFrames` in `site/src/components/bench.ts` does it). Without it: wall time over N frames ended by `onSubmittedWorkDone`. | Exact where the feature is (Chromium; quantized to 100 µs unless a flag is set, so averaged over a burst). Elsewhere an estimate that includes the queue. |
| frame time, CPU | `performance.now()` around update, encode and submit. | Exact to the clock's 5 to 100 µs, so averaged over a burst. |
| heap | `performance.memory.usedJSHeapSize`, Chromium only, bucketed. `measureUserAgentSpecificMemory()` is more exact but needs cross-origin isolation, which GitHub Pages cannot set headers for. The typed arrays the libraries hold can be summed exactly instead. | An estimate, Chromium only; elsewhere show the summed arrays and say so. |
| GPU memory | No browser tells. Sum what is created: for every texture width x height x layers x bytes per texel, 4/3 with mips; for every buffer its size; less what is destroyed. Either the editor wraps `createTexture` and `createBuffer` on its device (the mockups do, 25 lines, no change to any library), or every library reports its resources. | Exact for what was asked for; the driver's padding, the pipelines and the canvas are not seen. Wrapping the device is enough for the editor; a `resources()` report per pass is worth having only if applications want it too. |

In the mockups: frame GPU, frame CPU, init, heap, GPU memory and the data's share of download are measured in the
page this way; the numbers in the pictures are real for this machine (0.2 to 0.3 ms a frame, 20 to 56 MB of GPU
memory, about 210 ms init on a warm cache). Download is the dev server's unbundled files plus the table of entries, so
read it as a placeholder.

## 4. What "always benchmarking" should mean

Not a loop. Three rules:

1. **After every change, once it has settled** (400 ms without input), a burst: 10 frames to warm up, 60 timed at the
   target size, then nothing. The tracker's numbers dim while it runs and are the last burst's otherwise. The mockups
   do this.
2. **While something moves anyway** (a drag, time running), the frames drawn are timed as they come, at no extra cost.
3. **On request, keep running**: a switch on the Measure pane for a stress run, off by default, off again when the
   page is hidden.

Size, GPU memory and init time change only when a part, a tier or a quality changes, and are taken then. So the
tracker is always there and always current, and the GPU is idle whenever the sky is still.

Budgets make the tracker a tool: each measure has a budget the visitor sets for the use case (a landing page, a game,
a phone), its bar is the share used, and a measure over budget turns the golden hour's color. The Measure pane splits
each by part, which says what to turn down.

## 5. Recommendation

Build C. It keeps the dock, which is your strongest idea, and the tracker in the same bar, so the two pillars are
always side by side. It leaves the sky uncovered, which A cannot, and it does not pretend the tool has five steps,
which B must. The panel's three states carry the workflow, and a key folds the panel away for the full-window sky of
A. From B take the target frame: a toggle that letterboxes the canvas to the target's shape, and the benchmark at the
target's size always.

Order to build: the bar with dock and tracker over the live core, the tracker's seven measures by section 3 with the
burst of section 4, then the panel's Measure state with the table by part, then export as parts, then baking.

## 6. Questions for you

1. Which layout: A, B, C, or a mix (card Q-114)?
2. Seven measures: is the frame's CPU time the seventh, or did you mean another?
3. The first sky: everything on at the smallest data tier (about 2 MB fetched at once), or the air and the Sun alone
   with the other aspects off in the dock?
4. The target frame: a fixed list (window, 1280x720, 1920x1080, 3840x2160) with a pixel ratio, or free numbers?
5. Budgets: named use cases with budgets filled in (landing page, desktop game, phone), or bare numbers to set?
6. The dock's items: is Sun apart from Atmosphere right, and Camera with the display's finish in one? Planets,
   constellations and the environment cube would come as further items or inside Stars and Export.
