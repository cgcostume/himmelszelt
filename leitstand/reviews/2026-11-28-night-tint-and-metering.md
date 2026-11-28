# The eye's night blue and a night metering by the view

Review for sh-065 (part 1) and sh-064 (part 2), 2026-11-28 and 29. Part 1 changed no source; part 2 changed the site's
renderer only. Every claim carries its origin: **V** verified in the named source, read during this work; **C** computed
here from the code or a formula, with the script named; **R** recalled, not checked. Scripts lie in
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/night/`, which does not
survive a reboot (the first set of them was lost to one on 2026-11-29; the numbers below were made before it).

## Short answer

- The blue is Jensen et al.'s, exactly as they wrote it, and it is a choice at its strongest, not a measurement. Their
  own report says it is a free parameter put "where the bluest paintings lie".
- Two things make it stronger and wrong in places. The figure balances the frame on the Moon's white after the eye,
  which doubles the blue. And a star's core is capped at the display's white before the eye sees it, so the exposure,
  not the star, decides whether it keeps its color: at EV100 -9 Betelgeuse is as blue as the faintest star.
- The air reddens low stars correctly, from 5,900 K at the zenith to 3,400 K at 5° and 1,800 K at 0.5°. The eye then
  turns every one of them the rods' blue. The owner's "more orange at the horizon" is right; the eye's model erases it.
- The new meter weights the view's center, counts the Moon by its distance from it and its light, has no step at the
  frame's edge or the horizon, and ends a moonless night at `NIGHT_EV100`, proposed -6.5. The sheets show the Milky Way
  reading best at -7.5 to -8.5; the owner picks.

## Part 1: the dark-adapted eye's tint

### 1. What the night vision does

The code (`packages/helldunkel/src/wgsl/vision.wgsl`, `src/vision.ts`) is the blue shift of Jensen, Premoze, Shirley,
Thompson, Ferwerda and Stark, "Night Rendering", University of Utah tech report UUCS-00-016 (2000), §3.1, which their
SIGGRAPH 2001 paper "A Physically-Based Night Sky Model" names as its tone mapping's blue shift ("We use the technique
for XYZV images as described in [17]") (**V**, both PDFs read). Number by number, the code matches the report (**V**):

- The rods' share: s = smoothstep over (log10 Y + 2) / 2.6, so the rods alone below 0.01 cd/m², the cones alone above
  10^0.6 = 3.98 cd/m². The report gives the same cubic and calls 0.01 to 4 cd/m² mesopic "for our purposes".
- The rods' color: x = 0.25, y = 0.25, blended with the pixel's own chromaticity by s.
- The brightness: Y' = 0.4468 (1 - s) V + s Y, V the scotopic luminance by Larson, Rushmeier and Piatko (1997),
  V = Y (1.33 (1 + (Y + Z) / X) - 1.68); 0.4468 is "the ratio of Y to V for a uniform white field" (**V** for the factor
  and its meaning, **R** for Larson's formula, which the code and the chapter cite).

Where it sits in the chain. The site's stars figure and hero do not set `darkAdapted` on the stars pass; nachtgestirn's
Moon pass applies it (`ngFinish` in `moon.comp.wgsl`) to the composed frame per pixel, on its luminance in cd/m², before
the white balance, the exposure and the tone curve (**C**, read in the code). The Moon's disc is shifted by the light
as it is, then scaled by its gain.

How the report chose the color (**V**): ten realist night paintings averaged x 0.29, y 0.28 with a spread of 0.03; the
authors picked 0.25, 0.25 "as this seems to be where the bluest paintings lie and we wished to allow for the
uncertainties of the printing process", having said that "there has not been enough quantitative study of this
blue-rod effect to calibrate how we set hue". They also cite film's blue filters and painters' practice.

The perceptual side. Kirk and O'Brien, "Perceptually Based Tone Mapping for Low-Light Conditions" (SIGGRAPH 2011; tech
report EECS-2011-91), base their color shift on Cao, Pokorny, Smith and Zele (2008) and write of Durand and Dorsey's
and Khan and Pattanaik's single blue that "blending a linear amount of a single blue color is inconsistent with
psychophysical data" (**V**). They also map low-light images to a reduced display range, as cinema does with neutral
density or short exposures (**V**). That rods feed the short-wavelength pathway and give a mild bluish cast at mesopic
levels (Trezona, Cao et al., Khan and Pattanaik 2004) and that at scotopic levels mostly color is lost, with no strong
hue (Thompson, Shirley and Ferwerda 2002 add noise and loss of acuity instead) I recall and did not check (**R**).

The strength, as a neutral gray of D65's chromaticity (`p1.mjs`, **C**):

| Luminance, cd/m² | Cone share | Gray as the eye shows it, x, y | CCT | Linear RGB | With the Moon's white after it |
|---|---|---|---|---|---|
| 4 and up | 1 | 0.3127, 0.3290 | 6,500 K | 1 : 1 : 1 | 0.54 : 0.78 : 1 |
| 1 | 0.87 | 0.304, 0.318 | 7,100 K | 0.88 : 0.91 : 1 | 0.47 : 0.71 : 1 |
| 0.3 | 0.60 | 0.288, 0.298 | 8,800 K | 0.68 : 0.75 : 1 | 0.36 : 0.59 : 1 |
| 0.1 | 0.33 | 0.271, 0.276 | 11,900 K | 0.52 : 0.63 : 1 | 0.27 : 0.49 : 1 |
| 0.03 | 0.09 | 0.256, 0.257 | 17,500 K | 0.40 : 0.53 : 1 | 0.20 : 0.42 : 1 |
| 0.01 and below | 0 | 0.250, 0.250 | 20,900 K | 0.36 : 0.50 : 1 | 0.17 : 0.40 : 1 |

The paintings' mean, x 0.29, y 0.28, lies at about 9,300 K (**C**, McCamy's formula). A white field at full rods comes
out 1.15 times as bright as it went in (**C**).

The white balance. The figure passes `skyWhite(sunDirection)`, the Moon's white (about 4,750 K) once the Sun is 12°
down; the hero passes none (**C**, read in `stars.ts`, `hero.ts`, `white.ts`). Applied after the eye, it treats the
eye's already perceived color as a camera's raw one and adds a second blue: the gray goes from 0.36 : 0.50 : 1 to
0.17 : 0.40 : 1, x 0.22, y 0.22. A dark-adapted eye has no chromatic adaptation to undo here; the balance belongs on
the physical light before the eye, or nowhere with night vision on. This is an error, not a choice.

### 2. Do bright stars keep their color?

No, and the exposure decides it. The shift runs per pixel on the pixel's luminance, nothing blurred or global (**C**).
For a star that pixel is its core, and `bin.comp.wgsl` caps the core's exposed peak at the knee: at most
knee x 1.2 x 2^EV100 cd/m², 0.21 at -2.5 and 0.0023 at -9, the rest going into the spread light, which is also
compressed relative to the display's exposure (**C**, read in the code). So the eye judges a value that follows the
exposure, not the star.

Measured on the stars pass under Dawn, the figure's pixel scale (60° over 1080 pixels), Betelgeuse-like (V 0.45,
B-V 1.85) and a faint orange star (V 5.0, B-V 1.5) (`strip.mjs`, **C**):

| EV100 | Star at 30° | Core, cd/m² | Cone share | Color with the eye on |
|---|---|---|---|---|
| -2.5 | bright | 0.16 | 0.43 | x 0.285, y 0.283, 9,700 K |
| -2.5 | faint | 0.0041 | 0 | the rods' blue |
| -6 | bright | 0.023 | 0.05 | x 0.252, y 0.252 |
| -9 | bright | 0.0036 | 0 | the rods' blue |

Physically Betelgeuse's core at this scale would be about 0.58 cd/m² (1.7e-6 lux over a Gaussian of 0.7 pixels),
cone share 0.68 (**C**). The chapter already says the per-pixel rule is a stand-in that depends on the zoom; it does not
say that it also depends on the exposure, which is why the manual figure at -9 shows every star blue.

That the naked eye sees color in stars brighter than about magnitude 1 to 2 (Betelgeuse, Antares, Aldebaran orange,
Rigel and Vega blue-white), and that a star's color is a matter of its illuminance on the cones rather than of a
luminance, I recall (**R**); popular sources agree qualitatively, none gave a number I could check.

The fix I recommend, for sternenheer (not made): decide each star's cone share from its own light at the eye, before the
knee, in the bin pass, and shift that star's light with it; keep the per-pixel shift for the sky, the Milky Way and
the Moon's surroundings. One way to set the scale: the star's illuminance over a cone spot some 7 arcminutes across,
which puts half the color at magnitude 1.5 overhead (a free parameter tuned to the recalled threshold). Betelgeuse
overhead then keeps 0.68 of its color, at 5° up, dimmed by the air to about magnitude 2, 0.35 (**C**). The second row
of `night-tint.png` shows it stood in.

### 3. The horizon

The air table's transmittance (`dunstkreis` `airTable`, the default model, observer 1 m up), the spectrum of sunlight
through the air in linear sRGB relative to sunlight above it, and a D65 star's color through it (`p1.mjs`, **C**):

| Apparent altitude | Airmass | Transmittance r, g, b | Green loss | A white star shows at |
|---|---|---|---|---|
| 90° | 1.00 | 0.905, 0.868, 0.770 | 0.15 mag | 5,900 K |
| 30° | 1.99 | 0.822, 0.754, 0.593 | 0.31 mag | 5,440 K |
| 10° | 5.57 | 0.590, 0.455, 0.231 | 0.86 mag | 4,290 K |
| 5° | 10.3 | 0.397, 0.239, 0.063 | 1.55 mag | 3,400 K |
| 2° | 19.4 | 0.197, 0.074, 0.0001 | 2.83 mag | 2,410 K |
| 0.5° | 31.7 | 0.074, 0.015, 0 | 4.54 mag | 1,790 K |

- At the zenith green loses 0.15 mag, blue 0.28 and red 0.11 per airmass (**C**). Rayleigh alone at 550 nm is about
  0.11 mag at sea level and ozone some 0.03 in V (**R**); the model's aerosol is β 3.3e-3/km over 1.2 km, an optical
  depth of 0.004 (**C**, read in `DEFAULT_ATMOSPHERE_MODEL`), where a typical sea-level sky has 0.05 to 0.2 (**R**). So
  the reddening per airmass is right for very clean air and on the weak side for an ordinary night.
- The airmass at the horizon, 39, matches Kasten and Young's 38 at sea level as I recall it (**R**).
- Below about 2° the blue channel is 0 not by extinction but because `sunlightThrough` clamps the negative blue of a
  spectrum outside sRGB's gamut (**C**).
- The faint orange star of the strip, unsaturated, goes from 3,460 K at 30° to 2,970 K at 10°, 2,480 K at 5°,
  1,880 K at 2° and 1,620 K at 0.5° with the eye off (**C**). With the eye on it is the rods' blue at every altitude
  and exposure, and Betelgeuse too, but for 9,700 to 13,300 K at -2.5 where its capped core still has a few cones.
- A bright star's core, past the knee, whitens towards its brightest channel by design, so its reddening shows in the
  glow around it rather than in the core (**C**).

Dispersion. The air spreads the colors by `AIR_DISPERSION` = 0.0114 of the bend between the red and blue channels
(dunstkreis `shimmer.ts`, `air.wgsl`) (**C**, read). Edlén's formula as I recall it gives 1.1% between 465 and 620 nm,
consistent (**R** for the formula, **C** for the number). Times the bend and the squeeze that is 3.5" at 10°, 6.5" at
5°, 11.6" at 2° and 20" at the horizon (**C**). For stars sternenheer uses it only to decorrelate the twinkle's colors
(`dkScintillation`); a star has no vertical color fringe (**C**). A pixel of the figure's 60° view spans 200", so a
fringe would need a view of a few degrees to show. Not worth modeling for the figures; a per-channel offset of the
splat would be the cheap way for a zoomed view.

### 4. Evidence

- The strip of an orange first-magnitude and a faint star at 30, 10, 5, 2 and 0.5° at EV100 -2.5, -6 and -9, eye on
  and off, linear values and display, was made with `strip.mjs`; its numbers are those above. The picture and the
  script were lost with the scratch folder on 2026-11-29; the second row of `night-tint.png` shows the same effect.
- `packages/sternenheer/tests/reference/night-tint.png` (git-ignored, beside the references), made with `tint.ts`: the
  frame linear from the site's passes under Dawn, the eye applied on the CPU by a copy of `darkAdaptedEye` with the
  rods' color as a parameter, then white balance, exposure and the neutral curve by the Moon pass with no Moon in it.
  The CPU eye matches the Moon pass' own to 3e-7 of display white (**C**). At EV100 -7.5:
  - First row, the moonless summer zenith at 100°: (a) today's figure, the eye then the Moon's white, a saturated blue
    band in a blue-black sky; (b) the eye alone, as the hero, a paler blue; (c) the rods at the paintings' mean, x 0.29,
    y 0.28, without a white balance, a gray band with a faint violet cast, the stars nearly white; (d) night vision off
    with the Moon's white, nearly neutral, the band faintly greenish.
  - Second row, Betelgeuse 5.1° up, the figure's pixel scale, the middle 480 by 270 pixels: its display color summed
    over its core, red : green : blue, (a) 0.70 : 1 : 1.51, blue; (b) 0.86 : 1 : 1.36, blue; (c) the fix, its cone share
    0.39 from its own lux (0.72 overhead), 1.25 : 1 : 1.09, a pale orange, its whitened core showing through;
    (d) night vision off, 1.60 : 1 : 0.45, orange. The fix is stood in for this one star: it is rendered alone, shifted
    with its own cone share, and added to the rest of the frame shifted per pixel as today. The core keeps today's
    whitening by the knee, so the fix shows less orange than a full version that also kept the core's color would.

### Verdict on the tint

The blue is a choice, the strongest the source considered, and Jensen's own report says it is not calibrated. Of the
three things the owner sees, two are errors and one is the choice:

1. The white balance after the eye doubles the blue in the figure. Fix: balance before the eye, or not at all with
   night vision on. Effect: the night gray goes from 0.17 : 0.40 : 1 to 0.36 : 0.50 : 1, the figure as blue as the hero.
2. Star colors follow the exposure through the knee. Fix: each star's cone share from its own illuminance. Effect: the
   brightest stars keep their color and their orange near the horizon at any exposure and zoom, the faint ones go blue.
3. The rods' color itself: keep 0.25, 0.25, or move it towards the paintings' mean 0.29, 0.28, or make it a parameter.
   The owner's call.

## Part 2: the meter

### The model

In `site/src/components/sternenheer/meter.ts`, a pure function the renderer calls each frame:

- A lobe of weight around the view's center, w(α) = exp(κ (cos α - 1)), κ = 1 / σ², σ = `CENTER_WEIGHT` x reach,
  reach the angle from the center to the frame's corner (through dunstkreis' bent projection for wide views),
  `CENTER_WEIGHT` = 0.5. About 40% of the weight lies within σ, as a camera's center-weighted meter puts most on the
  middle; a wider view spreads it over more sky.
- The sky: the weighted geometric mean of the sky pass' 4,096 meter samples above the horizon, the lobe no narrower
  than 6°, as the samples lie some 2° apart: L_sky = 2^(Σ w_i log2 L_i / Σ w_i). Until they are read, the whole sky's
  mean. The ground counts not at all, as the old meter left black out.
- The Moon's sky, which the sky pass' meter does not read: L_moon = E_moon,above x f(h), f the whole sky's geometric
  mean per lux of a body above the air at true altitude h, measured once from dunstkreis' sun-lit sky under Dawn
  (`SKY_PER_LUX`, 4.5e-2 overhead, 3.15e-3 at the horizon, 1.8e-5 at -6°), as dunstkreis' moon table is its sun table
  at the Moon's share. A full Moon 45° up lends 0.0076 cd/m² (**C**); Puschnig et al. measured some 0.004 for a full
  Moon's sky (the chapter's citation, **R**).
- The veils: each body, Sun and Moon, adds E_eye x V̄(δ), E_eye its light at the eye from `skyAt` (strip by strip
  through the air, so a setting body fades smoothly) and V̄ CIE's general disability glare (helldunkel `veilingGlare`)
  averaged under the lobe, for the body δ from the center. The azimuth about the body is summed in closed form by the
  Bessel function I0, the angle from it by Simpson's rule in log angle, finer within six σ of the center. The disc
  itself veils nothing; it is drawn adapted by the Moon pass' `localAdaptation`, as before.
- L = L_sky + L_moon + Σ E_eye V̄, and EV100 = clamp(log2(L x 100 / 12.5) - lowLightCompensation(L), `NIGHT_EV100`, 20).

The sky counts as a camera meters it, by its geometric mean; the veils add linearly, as scattered light in the eye adds
to what it adapts to. Counting the Moon's disc by its own light instead, as a plain averaging meter would, exposes a
centered full Moon at about EV100 +3 and leaves no stars; leaving the veil out lets the Moon change nothing.

### Its inputs, for the GPU later

The view's direction, the angle to its corner (from the projection and the field of view), the sky's luminance by
direction (on the GPU the sky-view table itself, or the meter's samples), the whole sky's mean as a fallback, the Moon's
light above the air and its true altitude, and per body its apparent direction, angular diameter and light at the eye.

### The private layout it reads

`skySamplesFrom` reads bytes of the sky pass' `lightBuffer` that `SkyPass` does not document (it documents bytes 0 to 63):

- bytes 64 to 67, float 16: the cosine of the visible horizon's zenith angle, `DkMetering.horizon.x`;
- bytes 80 to 32,847, floats 20 to 8,211: 4,096 pairs (vec2f) of log2 luminance in cd/m², above and below the horizon,
  `DkMetering.samples`, floored at log2(1e-10);
- sample j above the horizon lies at μ = 1 - (1 - horizon.x) (j + 0.5) / 4096, azimuth `dkGoldenAzimuth(j)` =
  (j x 1640531527 mod 2^32) x 2π / 2^32 - π, measured from the Sun's azimuth (east of north turning towards east), at the
  Sun's direction the table was built for.

What dunstkreis would have to export so this is not a private layout: the sample count and the offsets as constants
(`METER_SAMPLES`, the byte offsets of `horizon` and `samples`), and either a documented helper giving sample j's
direction for a Sun and a horizon, or better a method `meterSamples()` that reads them back with their directions; on
the GPU, the same as a WGSL function next to `wgsl.atmosphere`. Nothing in dunstkreis was changed.

### The level of a moonless night

`NIGHT_EV100` = -6.5, proposed. Reasons:

- A natural dark sky of about 2e-4 cd/m² (22 mag per square arcsecond) metered (log2(L x 100 / 12.5) = -9.3) and lowered
  by helldunkel's `lowLightCompensation` (Krawczyk, Myszkowski and Seidel's key 1.03 - 2 / (2 + log10(L + 1)) over 0.18,
  -2.58 stops at night) gives -6.7 (**C**; the key's formula **V** in `exposure.ts`, its origin **R**).
- The owner's eye brackets it: at least 1 to 2 stops brighter than -2.5, and darker than -9.
- Engines: Unreal's auto exposure meters a histogram in EV100 with a center weight or a metering mask, clamps it
  between a minimum and maximum EV100 and offers an exposure compensation curve over the scene's EV100; Frostbite works
  in EV100 too (Lagarde and de Rousiers 2014). A fixed floor for night, as here, is that minimum clamp (**R**, not
  checked).

What each level shows in `night-levels.png` (the summer zenith at 100° and the galactic center at 60°, moonless, the
site's passes under Dawn), as I see the sheet: at -2.5 and -3.5 black with a few points; at -4.5 the brightest stars
only; at -5.5 the first trace of the band; at -6.5, the proposal, the band visible but dim, the frame dark; at -7.5 the
band reads well with its dust lanes, the sky still night; at -8.5 bright and full of stars; at -9, the manual figure's
start, the brightest, the sky turning blue-gray. The coordinator reads it the same way: -6.5 dim, -7.5 to -8.5 best.
So -7.5 is the value the pictures argue for, a stop brighter than the key's -6.7; -6.5 is what the key argues for.

### Continuity

Of the meter's goal, before the renderer's adaptation smooths it further (`m2.ts`, `m3.ts`, **C**):

| Case | Largest change |
|---|---|
| Moonset (phase angle 50°), the view on it, 5° up, 60° field, an hour in steps of a second | 0.0040 stops per second, -3.1 to -6.5 |
| The same moonset, the zenith | 0.0014 stops per second |
| Sunset to night, 2026-08-12, the view at the Sun, the zenith and away from it, steps of 20 s on the sky pass' own samples | at most 0.0042 stops per second, from EV100 15.4, 12.7 and 13.8 to -6.5 |
| Pan at 5° per second across a gibbous Moon 31° up, 60° field | 0.14 stops per second, frame steps of 0.0024 |
| The same pan, 30° field | 0.42 stops per second |
| The same pan, 10° field | 1.6 stops per second, frame steps of 0.027 |

The old meter added the Moon's veil only while it lay inside the frame's corner angle: for this Moon in a 60° view a
step of 1.4 stops at the edge, eased only by the adaptation (**C**).

### The Moon

From `night-moon-meter.png` and `m1.ts` (**C**), the Moon at its altitude, the view turned in azimuth until it lies at the
named angle from the center, 60° field:

| Moon | 0° | 15° | 30° | 60° | 90° |
|---|---|---|---|---|---|
| full, 0.295 lux, 36° up | 0.32 | 0.17 | -0.23 | -1.13 | -1.41 |
| quarter, 0.035 lux, 35° up | -2.50 | -2.67 | -3.14 | -4.11 | -4.41 |

A full Moon in the middle sets the exposure some 1.7 stops above the Moon out of the frame, in a 30° view 2.6 stops,
in a 10° view 4.6. The sheet shows it: the centered Moon a small bright disc in a dark sky with few stars, out of the
frame a brighter blue moonlit sky with more.

### Daylight

By day and at dusk the meter replaces the frame's histogram. For the hero's opening view (azimuth 205°, 20° up, 85°
field), Berlin on 2026-06-21, both meters on the same sky pass frame under Dawn, the old one with its in-frame veil
and its -2.5 floor (`daycmp.ts`, **C**; positive is a darker picture now):

| Moment | Sun | Old EV100 | New EV100 | New less old |
|---|---|---|---|---|
| 11:00 UT | 61° | 16.11 | 15.74 | -0.38 |
| sunset | 0° | 10.87 | 11.69 | +0.82 |
| | -3° | 8.07 | 8.80 | +0.72 |
| civil twilight's end | -6° | 3.29 | 3.78 | +0.49 |
| nautical | -10° | -1.69 | -1.28 | +0.41 |
| | -14° | -2.50 | -6.50 | -4.00, the night's level |

At noon the Sun stands some 42° from the view's center, inside the old meter's frame, so the old one added its full
frame-averaged veil; the new one weights it down by distance, 0.9 stops of veil instead (14.80 without veils). At dusk
the new meter reads half a stop to 0.8 stops darker: it takes the sky's geometric mean under the lobe, the old one the
histogram's metered mean, which leans to the brighter parts. The browser shows the same: the hero at 15.7, 11.9 and
4.3, the stars figure at 15.9, 11.6 and 4.1 (**C**, read off the pages). I made no screenshots with the old code; the
comparison is the computed one above.

Screenshots from the dev server, the hero on `/moep/` (where the hero lives now, not `/`) and the stars figure on
`/sternenheer/`, Berlin, at noon, sunset, civil twilight, a moonless night (2026-01-18, 22:00 UT) and a night with a
gibbous Moon 27° up some 17° from the hero's center, are in `packages/sternenheer/tests/reference/browser/` and on one
sheet, `night-browser.png`. The meter gave the hero 15.7, 11.9, 4.3, -6.5 and -2.0, the figure 15.9, 11.6, 4.1, -6.5
and -2.3. No page errors.

### The reference set

`reference.ts` reproduces the site's metered night for the "figure" and "hero" looks; it now meters at -6.5, and I
remade the set (`pnpm --filter @himmelszelt/sternenheer reference --force`). The totals did change, against the brief's
expectation: the linear planes are written with `displayEV100` set, and the knee, the cut-off and the spread follow it.

| Pictures | EV100 | Stars' total | Milky Way's total |
|---|---|---|---|
| 01 to 07, figure | -2.5 to -6.5 | +15% (01) to -51% (05, Orion at 10°) | under 0.005% |
| 08 to 10, hero | -2.5 to -6.5 | -5% to -29% | under 0.01% |
| 11 to 21, unchanged EV | same | at most 0.2% | at most 0.02% |

The last row is drift from other changes in the build at the time (sternzeit was being changed), not from this work
(**C**, `totals.mjs` against the manifest before). The new `contact.png` shows 01 to 10 with the band faintly visible
where it was black, 11 to 18 as before; the old sheet is kept as `contact-before-meter.png`.

### What changed

- `site/src/components/sternenheer/meter.ts`, new: the meter, `NIGHT_EV100`, `CENTER_WEIGHT`, `SKY_PER_LUX`,
  `viewCone`, `skySamplesFrom`.
- `site/src/components/sternenheer/renderer.ts`: the frame's histogram meter, its readback, `DARKEST_EV100` and the
  in-frame veil removed; the sky's samples read once whenever the sky changes (32 KB); the goal from `meteredEV100`.
  The figure's metered button, its slider and the page's exposure compensation work as before, and the adaptation over
  time is unchanged.
- `packages/sternenheer/tests/reference.ts`: meters at -6.5, and takes `equatorialToVector` from sternzeit's top level,
  where it moved.

## Sheets

All in `packages/sternenheer/tests/reference/`, git-ignored:

- `night-levels.png`: (a), the moonless levels.
- `night-moon-meter.png`: (b), the Moon full and at a quarter by its distance from the center.
- `night-tint.png`: the blue four ways, and Betelgeuse with the fix.
- `night-browser.png` and `browser/`: the hero and the stars figure from the dev server at five moments.
- `contact.png`, remade; `contact-before-meter.png`, the set before.

## Verification

- `pnpm test:gpu` in `packages/sternenheer`, under the GPU lock: 70 passed, 1 skipped, the 21 references among them
  against the remade set.
- `pnpm test:browser` in `site/`, under the lock, against the running dev server: 19 passed.
- `pnpm typecheck` in `site/`: 0 errors. Biome on `meter.ts`, `renderer.ts` and the three `reference*` files: clean.
  `pnpm lint` at the root still reports errors in other agents' files (sternzeit), none in these.
- Looked at: `night-levels.png`, `night-moon-meter.png`, `night-tint.png`, the remade `contact.png` and
  `night-browser.png`.

## For the owner

1. The level of a moonless night: -6.5 as the key argues, or -7.5 as the pictures do, or another.
2. How much the Moon in the middle should darken the frame: `CENTER_WEIGHT` 0.5 gives 1.7 stops for a full Moon in a 60°
   view; smaller is stronger.
3. The white balance after the eye: move it before, or drop it with night vision on.
4. Each star's cone share from its own light: a change to sternenheer's bin and compose passes.
5. The rods' color: 0.25, 0.25 as now, the paintings' 0.29, 0.28, or a parameter.
6. Whether dunstkreis should export its meter samples, so the meter does not read a private layout.
