# Star tiers: one catalog, one layout, three files

Design for sh-062 and sh-057, 2026-11-28. No source file was changed and no GPU was used. Every number carries its
origin: **C** counted from the catalogues on this machine, **M** measured earlier (source named), **E** estimated.

The counting scripts are `parse.mjs`, `counts.mjs`, `build.mjs`, `extra.mjs`, `yaleparse.mjs` in
`/tmp/claude-1000/-mnt-data-Development-himmel/92ab6b5c-abcd-40c7-be5f-af93432703b6/scratchpad/tiers/`. That folder
does not survive a reboot. The build script of section 3 prints the same tables, so nothing depends on it.

Sources read: Tycho-2 main as HEASARC serves it (`heasarc_tycho2.tdat.gz`), supplement 1 from the CDS (`suppl_1.dat.gz`
of I/259), the Hipparcos table already in the cache (`heasarc_hipparcos.tdat.gz`), Yale's original `catalog.gz` (V/50).

## 0. The bar, and the short answer

The owner's bar (sh-063): today's stars with the Milky Way are the reference. Faster is welcome, worse is not.

- The cuts 9.0 and 10.5 fit the counts: 131,085, 586,700 and 2,557,763 stars cumulative (C).
- The plan as decided has seven flaws, all fixable (section 1.7). The largest: Tycho-2 and its supplement alone give
  Sirius, Vega, Arcturus, Capella, Procyon and Alpha Centauri no color and a magnitude up to 0.35 off, give 351
  naked-eye stars (Polaris among them) no proper motion, and lack four naked-eye stars altogether. The Hipparcos
  catalogue is needed as a third build input. It is ESA's too, so the license does not change.
- One layout serves all tiers: stars in 384 cells, brightest first, blocks of 64. A tier file is a run of whole blocks
  per cell, so the three files concatenate to one order and no star is twice. The leading blocks of tier 1 carry
  proper motions and today's full precision.
- Default look unchanged: tier 1 goes through today's tile path, as the Hipparcos stars do now, tiers 2 and 3 through
  today's sum path. The saving comes from listing only the blocks that show, never from a cheaper image.
- The Milky Way's calibration has a baked assumption that breaks with tiers (section 5.2), and its anchor is lower
  than Tycho-2's own light in the band. This needs the owner before step 3.

## 1. The catalog

### 1.1 What the files hold

| Fact | Number | Origin |
|---|---|---|
| Rows of HEASARC's table | 2,539,913 | C. Equal to the ReadMe's count for `tyc2.dat`: the table is the main catalogue only, no supplement |
| Supplement 1 | 17,588 | C. 4,506 flagged H (from Hipparcos, with proper motion), 13,082 flagged T (Tycho-1, none) |
| Main, no mean position and no proper motion (`pflag` X) | 109,445 | C. 4.3 %. Their place is the one observed around 1991.5 |
| Main, photocentre of a pair (`pflag` P) | 13,098, in 6,541 pairs | C. Both entries of a pair carry one identical mean position |
| Main, BT missing / VT missing | 91 / 20 | C |
| Main entries with a Hipparcos number | 119,740 | C |
| Supplement, both bands / B only / V only / Hp in place of VT | 14,032 / 5 / 263 / 3,288 | C. Hp only means no color at all |
| Hipparcos numbers used by more than one entry | 6,232 | C. Resolved components of doubles |
| Hipparcos numbers in both main and supplement | 3,274 | C |
| Same TYC identifier in main and supplement | 254 | C. The fainter component of a Hipparcos double reuses the id |
| Supplement stars within 1" / 2" / 5" of a main star | 270 / 1,008 / 2,837 | C, positions of 1991.25 against the observed ones |
| Hipparcos entries in neither file | 263 | C. The entries without astrometry. 4 are V 6.5 or brighter, 55 are V 9 or brighter |
| Main stars brighter than VT 1.9 | 0 | C. All 39 stars to V 1.9 but two come from the supplement, as the ReadMe says |

The near pairs between main and supplement that were inspected are companions two to four magnitudes fainter than
their main star, not duplicates. How many are near-equal pairs was not counted: the build should list every pair
within 1" and 0.5 magnitudes.

### 1.2 V and B-V

The ReadMe of I/259, note 7, gives the transformation, and points to ESA SP-1200 (1997), volume 1, section 1.3:

```
V   = VT - 0.090 (BT - VT)
B-V = 0.850 (BT - VT)
```

Checked against Hipparcos' own V and B-V for the entries with one Hipparcos number and both bands (C):

| Hipparcos B-V | Stars | V, median / 5 % / 95 % | B-V, median / 5 % / 95 % |
|---|---|---|---|
| under 0 | 6,463 | -0.013 / -0.043 / +0.018 | +0.007 / -0.015 / +0.035 |
| 0 to 0.5 | 36,141 | 0.000 / -0.041 / +0.047 | -0.027 / -0.081 / +0.017 |
| 0.5 to 1 | 32,339 | +0.006 / -0.053 / +0.069 | -0.037 / -0.115 / +0.031 |
| 1 to 1.5 | 27,587 | +0.003 / -0.043 / +0.070 | +0.005 / -0.075 / +0.082 |
| 1.5 to 2 | 7,515 | +0.018 / -0.043 / +0.112 | +0.026 / -0.175 / +0.110 |
| over 2 | 312 | +0.049 / -0.293 / +0.571 | +0.078 / -1.102 / +1.702 |

So the linear formula is good to a few hundredths up to B-V 1.5 and fails for the reddest stars. For the stars
brighter than V 3 it is off by up to 0.35 magnitudes (154 stars, 95 % within +0.08, C): Tycho's photometry of the
very bright is poor.

Proposed rule, called policy B below. Policy A is the plan as decided, the formula alone.

1. An entry whose Hipparcos number no other entry shares takes Hipparcos' V and B-V: 110,814 stars (C). These are the
   values today's `hipparcos.csv` holds, so those stars keep their look exactly.
2. A supplement entry with Hp only takes B-V from its Hipparcos system and V = Hp - (Hp - V) of the system: 2,418
   stars (C).
3. Another entry with one band and a Hipparcos number takes Hipparcos' B-V: 4 stars (C).
4. An entry with one band and no Hipparcos number takes B-V 0.65, as today: 788 stars (C).
5. Everything else: the formula.

### 1.3 Counts per tier

Policy B, with the 262 Hipparcos entries that Tycho-2 and its supplement lack added back (C):

| V up to | All | Main | Supplement | Hipparcos only | Without proper motion |
|---|---|---|---|---|---|
| 6.5 | 8,882 | 8,782 | 96 | 4 | 4 |
| 7.0 | 15,609 | 15,492 | 110 | 7 | 8 |
| 7.5 | 26,843 | 26,700 | 133 | 10 | 12 |
| 8.0 | 45,968 | 45,786 | 165 | 17 | 29 |
| 8.5 | 78,146 | 77,871 | 248 | 27 | 67 |
| **9.0** | **131,085** | 130,657 | 373 | 55 | 162 |
| 9.5 | 218,068 | 217,295 | 687 | 86 | 426 |
| 10.0 | 357,479 | 355,567 | 1,792 | 120 | 1,461 |
| **10.5** | **586,700** | 582,317 | 4,237 | 146 | 4,191 |
| 11.0 | 946,209 | 936,941 | 9,091 | 177 | 13,102 |
| 11.5 | 1,500,622 | 1,486,550 | 13,869 | 203 | 40,207 |
| 12.0 | 2,083,780 | 2,067,554 | 16,007 | 219 | 83,866 |
| **all** | **2,557,763** | 2,539,913 | 17,588 | 262 | 121,592 |

Policy A gives 130,723, 586,534 and 2,557,501 at the three cuts (C): the cuts do not depend on the policy.

### 1.4 Are 9.0 and 10.5 the right cuts?

By count, yes. Tier 1 at 9.0 has 131 thousand stars, inside the wish of 100 to 300 thousand. 8.5 gives 78 thousand,
too few. 9.5 gives 218 thousand, also inside.

The claim "tier 1 is enough for 40 degrees and wider on 4K" does not hold by the pass's own cut-off. The faintest
star the pass draws follows from the exposure and the pixels a radian spans (M, `site/FACTS.md`: magnitude 12.46 at
EV100 -9 and 363.7 pixels a radian; a factor two in pixels a radian is 1.5 magnitudes, a stop is 0.75). At the
site's darkest metered exposure, EV100 -2.5 (`DARKEST_EV100` in the site's renderer), for a perspective view (E, from
those numbers; it reproduces the chapter's "half of the Hipparcos stars at 87 degrees"):

| View height | 1080 px | 1440 px | 2160 px |
|---|---|---|---|
| 120° | 7.2 | 7.8 | 8.7 |
| 90° | 8.4 | 9.1 | 9.9 |
| 60° | 9.6 | 10.2 | 11.1 |
| 40° | 10.6 | 11.2 | 12.1 |
| 20° | 12.2 | 12.8 | 13.7 |

That is the limit at 1/2048 of display white, the last step that shows at all. A star that counts in the picture is
two magnitudes or so brighter. Read that way the plan's table is about right: tier 1 for 60 degrees and wider at 4K,
tier 2 down to 30 or 40 degrees, all below. Read strictly, tier 1 covers 4K only from 115 degrees up.

Recommendation: keep 9.0 and 10.5. Do not hard-code fields of view. The pass knows the limit of each frame, so a
helper names the tier a view needs (section 4), and the reference pictures at 40 degrees decide whether 9.0 or 9.5 is
the default. Moving tier 1 to 9.5 costs 0.44 MB more to download and two thirds more stars to bin.

### 1.5 The twenty brightest, policy B (C)

| Star | RA J2000 | Dec J2000 | V | B-V | pm RA, Dec (mas/yr) | Known V, B-V | Verdict |
|---|---|---|---|---|---|---|---|
| Sirius | 101.2872 | -16.7161 | -1.44 | 0.01 | -546.0, -1223.1 | -1.46, 0.00 | ok |
| Canopus | 95.9880 | -52.6957 | -0.62 | 0.16 | 20.0, 23.7 | -0.74, 0.15 | V 0.1 faint, Hipparcos' value |
| Alpha Cen A | 219.9021 | -60.8340 | -0.01 | 0.71 | -3678.2, 481.8 | -0.01, 0.71 | ok |
| Arcturus | 213.9153 | 19.1824 | -0.00 | 1.24 | -1093.4, -1999.4 | -0.05, 1.23 | ok |
| Vega | 279.2347 | 38.7837 | 0.03 | -0.00 | 201.0, 287.5 | 0.03, 0.00 | ok |
| Capella | 79.1723 | 45.9980 | 0.08 | 0.80 | 75.5, -427.1 | 0.08, 0.80 | ok |
| Rigel | 78.6345 | -8.2016 | 0.18 | -0.03 | 1.9, -0.6 | 0.13, -0.03 | ok |
| Procyon | 114.8255 | 5.2250 | 0.40 | 0.43 | -716.6, -1034.6 | 0.37, 0.42 | ok |
| Betelgeuse | 88.7929 | 7.4071 | 0.45 | 1.50 | 27.3, 10.9 | 0.5 variable, 1.85 | B-V 0.35 too blue, Hipparcos' value |
| Achernar | 24.4285 | -57.2368 | 0.45 | -0.16 | 88.0, -40.1 | 0.46, -0.16 | ok |
| Hadar | 210.9559 | -60.3730 | 0.66 | -0.23 | -34.0, -25.1 | 0.61, -0.23 | ok |
| Altair | 297.6958 | 8.8683 | 0.76 | 0.22 | 536.8, 385.5 | 0.77, 0.22 | ok |
| Aldebaran | 68.9802 | 16.5093 | 0.87 | 1.54 | 62.8, -189.4 | 0.86, 1.54 | ok |
| Spica | 201.2982 | -11.1613 | 0.98 | -0.23 | -42.5, -31.7 | 0.97, -0.23 | ok |
| Antares | 247.3519 | -26.4320 | 1.06 | 1.86 | -10.2, -23.2 | 0.96 variable, 1.83 | ok |
| Pollux | 116.3290 | 28.0262 | 1.16 | 0.99 | -625.7, -46.0 | 1.14, 1.00 | ok |
| Fomalhaut | 344.4127 | -29.6222 | 1.17 | 0.14 | 329.2, -164.2 | 1.16, 0.09 | ok |
| Deneb | 310.3580 | 45.2803 | 1.25 | 0.09 | 1.6, 1.5 | 1.25, 0.09 | ok |
| Mimosa | 191.9303 | -59.6888 | 1.25 | -0.24 | -48.2, -12.8 | 1.25, -0.23 | ok |
| Acrux A | 186.6496 | -63.0991 | 1.26 | -0.16 | -35.4, -14.7 | 1.33, -0.24 | pair 1.26 and 1.56, sums to 0.65 against 0.77 |

The "known" column is from memory of the literature and Yale's file (Sirius there: -1.46, 0.00, -553, -1205). The
build's check should compare against Yale's original record by record.

The same table by policy A, the plan as decided (C): Sirius V -1.09 with B-V 0.65, Vega 0.09 and 0.65, Alpha Cen A
0.14 and 0.65, Arcturus 0.16 and 0.65, Capella 0.24 and 0.65, Procyon 0.46 and 0.65, Hadar 0.58 and 0.65, Altair
0.93, Aldebaran 1.00, Betelgeuse 0.58 with B-V 1.77. The six brightest white and orange stars would all be drawn in
the Sun's color and a quarter magnitude faint.

### 1.6 What looks different from today, and whether that is equal or better

Today's default is Yale (9,093 stars) plus the Hipparcos file (108,883), 117,976 stars. Tier 1 is 131,085.

| Up to V | Today, stars | Today, light | New, stars | New, light | Light, new over today |
|---|---|---|---|---|---|
| 2 | 50 | 22.44 | 49 | 21.98 | 0.979 |
| 6.5 | 8,953 | 96.05 | 8,882 | 95.56 | 0.995 |
| 7.0 | 15,631 | 109.17 | 15,609 | 108.77 | 0.996 |
| 8.0 | 41,464 | 134.13 | 45,968 | 137.67 | 1.026 |
| 9.0 | 83,377 | 151.16 | 131,085 | 170.14 | 1.126 |
| 10.5 | 112,577 | 155.89 | 586,700 | 222.70 | 1.429 |
| all | 117,976 | 156.10 | 2,557,763 | 275.51 | 1.765 |

Light in units of one star of magnitude 0, whole sky (C).

| Difference | Numbers | Equal or better? |
|---|---|---|
| The naked-eye sky | to V 6.5 the summed light is 0.5 % lower, 71 entries fewer (C) | Equal. The loss is Yale's novae and variables at maximum, see below |
| Stars between V 8 and 9 | 85,117 where today has 41,913 (C) | Better: complete, where today thins out unevenly |
| Stars fainter than 9 with tier 1 alone | none, where today has 34,599 scattered ones to V 12 (C) | **Worse in a deep wide exposure unless tier 2 is loaded.** Those 34,599 are Hipparcos' survey picks, uneven on the sky. The default must fetch tier 2 when a view shows past 9, or tier 1 moves to 9.5 |
| Colors of the Hipparcos stars | 110,814 keep Hipparcos' B-V (C) | Equal, the same numbers as today |
| Colors against Yale's | new minus Yale: median +0.001, 5 % -0.043, 95 % +0.032 (C) | Equal. Yale's 310 stars without B-V get a measured one in place of a typical one: better |
| Colors of stars not in Hipparcos | from BT and VT; outside -0.3 to 2.0: 0.3 % from V 6.5 to 9, 0.8 % to 10.5, 2.6 % beyond (C) | Equal: today's Tycho-2 stars have the same colors. The noise is in the faint tiers only |
| Brightest stars' places | Hipparcos' at the milliarcsecond, where Yale rounds to 1.5" | Better |
| Brightest stars' magnitudes | light within 2' of each Yale star, new minus Yale: median 0.000, 5 % -0.08, 95 % +0.04 magnitudes (C) | Equal for all but 131 stars beyond 0.3 magnitudes, 27 beyond 1 (C) |
| Variables and novae | Yale lists them at maximum: T CrB at 2.0, Mira at 3.04, Chi Cyg at 4.23. New: T CrB near 10, Mira 6.47 | T CrB better: a nova at maximum every night is wrong. Mira and its like: the owner's call |
| Betelgeuse, Canopus, Acrux | B-V 1.50 against Yale's 1.85; V -0.62 against -0.72; pair 0.12 bright | **Slightly worse** without a correction: see flaw 6 |
| Proper motions | Hipparcos' in place of FK5's | Better. Yale stars fainter than 6.5 outside the leading blocks lose theirs (at most 690, C from Yale's count to 6.5) |
| Close doubles | Tycho-2 resolves pairs down to 0.8" | Equal at any view the site shows |

### 1.7 Flaws in the decided plan, and the fixes

1. **The supplement has no colors for 3,288 stars**, 26 of them V 6.5 or brighter, the brightest stars of the sky
   among them (Hp only, C). Fix: policy B, with the Hipparcos catalogue as a build input.
2. **351 naked-eye stars have no proper motion** in Tycho-2 (C): all are `pflag` X entries with a Hipparcos number,
   Polaris, Hamal, Mirach, Kochab, Eltanin among them. Fix: Hipparcos' proper motion and place for X entries with a
   Hipparcos number, 1,197 stars (C). After it 4 stars to V 6.5 and 162 to V 9 remain without.
3. **Four naked-eye stars are in neither file** (C): Xi UMa (HIP 55203, V 3.79), Xi Sco (HIP 78727, 4.16), HIP 115125
   (5.19), HIP 31067 (6.18); 55 to V 9. They are multiple systems for which Hipparcos has no astrometry either, only
   a magnitude and the place in its identifier. Fix: add the 262 from Hipparcos, and give the four a proper motion
   from a checked-in list of four rows.
4. **"One source" and "the Hipparcos file leaves" cannot both be taken literally.** The shipped Hipparcos star file
   leaves. The Hipparcos table stays as a build input, 15 MB, already on the mirror.
5. **6,541 pairs share one mean position** (C). Drawn as decided, both stars of a pair land on one point. Fix: for P
   entries take the observed place, moved by the pair's proper motion to 2000. The observed separation is 1.3" in
   the median, 5.5" at most (C).
6. **Hipparcos' V and B-V are off for a handful of the very brightest** (table 1.5). Fix: a checked-in list of
   overrides for the stars brighter than V 1.5, each value with its source, MIT. Twenty rows to verify by hand.
7. **Tycho-2 beyond V 11.5 overlaps NASA's map**, which holds Gaia's stars from 11.5 on (M, `site/FACTS.md`, SVS
   4851). 1,057,141 stars, 7 % of the anchor's light in the band, are counted twice once tier 3 is drawn in full (C).
   See section 5.2 and question 1.

Not flaws, but to know: magnitudes above 13.875 clip in the 8-bit code (356 stars, C); B-V outside -0.5 to 2.05 clips
(5,591 and 31,193 stars, C), as in today's deep file.

## 2. One runtime layout

### 2.1 The order

All stars, in one order:

- by cell: the six faces of a cube cut 8 by 8, 384 cells, as today (`cellOf` in `scripts/common.mjs`);
- within a cell brightest first, ties by TYC identifier;
- in blocks of 64.

A tier is a run of whole blocks per cell. Tier 1 holds, for each cell, the blocks up to the one that contains the
cell's last star of V 9.0. Tier 2 goes on from there to the block with the last star of V 10.5. Tier 3 holds the
rest. Only a cell's very last block is filled up with empty stars. So the three files concatenate to the one order:
a tier adds blocks to cells, no star is twice, and nothing is padded between tiers.

A consequence to state in the header: tier 1 holds 142,848 stars, not 131,085, because the last block of a cell runs
past the cut, in thin cells as far as V 9.5 (C). The header carries `completeTo` (9.0). The pass draws a tier's stars
only up to the limit of what is loaded and complete, so depth is even across the sky, and the surplus shows once the
next tier arrives.

The cell's cone no longer comes from the stars. It is the cell's own geometry on the cube, the same for every tier,
so appending a tier never changes it.

### 2.2 The record

As today's compact deep stars, 6 bytes: the place in the cell in 16 bits across and 16 up (0.79" a step at most), the
magnitude in sixteenths from -2, B-V in hundredths from -0.5. On the GPU a block is 97 words as today: the cell, 64
places, 32 words of codes.

The leading blocks of tier 1, level 0, are the blocks that hold a cell's stars to V 6.5: 391 blocks, 25,024 stars,
reaching to V 8.79 in the thinnest cell (C). Each of their stars has a side record of 8 bytes: the two proper motions
as Int16 in milliarcseconds a year, V in hundredths and B-V in hundredths as Int16. That is the precision of today's
compact Yale file, so the bright stars lose nothing: magnitudes, colors and motions as listed, only the place goes
from 0.31" to 0.79", both under Yale's own rounding of 1.5". No motion clips: the largest component is 10,277 mas a
year (C, Barnard's star).

### 2.3 Proper motion: who carries it

| Choice | Bytes | Download, gzip | Verdict |
|---|---|---|---|
| Level 0 only, Int16 pairs | 4 a star for 25,024 stars | 55,608 (C) | **Proposed.** Covers every star to V 6.5 and all of the constellations' 757 |
| All of tier 1, Int16 pairs | 4 a star | +291,053 (C) | 40 % more download for motions under a pixel |
| All of tier 1, Int8 pairs in steps of 4 mas | 2 a star | +190,690 (C) | The same, cheaper |
| Tier 2 too, Int8 pairs | 2 a star | +534,033 (C) | No |

Why level 0 is enough: of the stars from V 6.5 to 9, 8,056 move more than 0.1" a year and 275 more than 0.5" (C). In
2026 the 275 stand 13" or more from their place of 2000, a fifth of a pixel at 40 degrees on 4K and four fifths at 10
degrees. Today's Hipparcos stars carry no motion either, so nothing gets worse.

A cheap improvement to decide (question 5): store the stars without a motion at their place of 2030, equinox J2000.
The error from 2000 to 2060 halves and costs no byte.

### 2.4 Sizes

Packed with the real stars, gzip level 9 over byte planes (C):

| Tier | Stars in the file | Blocks | Stars per cell, least / median / most | Download | Bytes a star | GPU, blocks |
|---|---|---|---|---|---|---|
| 1, to V 9.0 | 142,848 | 2,232 | 128 / 320 / 1,344 | 729,870 + 55,608 motions + some 25,000 fine V and B-V (E) = 0.81 MB | 5.11 | 0.83 MiB + 0.19 MiB side records |
| 2, to V 10.5 | 456,128 | 7,127 | 256 / 960 / 5,184 | 2,265,371 = 2.27 MB | 4.97 | 2.64 MiB |
| 3, the rest | 1,958,787 | 30,800 | 1,007 / 3,680 / 26,574 | 9,722,506 = 9.72 MB | 4.96 | 11.40 MiB |
| all | 2,557,763 | 40,159 | | 12.8 MB | | 14.9 MiB |

The estimate of 5 bytes a star in sh-062 holds. Besides the blocks the tile path holds a splat of 48 bytes for every
slot it may bin: 142,848 slots, 6.5 MiB, against 5.9 MiB today (9,093 + 120,512 slots, M, `site/FACTS.md`).

Other cuts, for the choice in 1.4 (C): 8.5 gives tier 1 90,752 stars and 0.47 MB; 9.5 gives 230,784 stars and 1.17 MB.

### 2.5 How the pass reads it

Two paths exist today and both stay, unchanged in what they draw:

- **The tile path** (`shBin`, `shTilePrepare`, `shTilePlace`, then compose): a full image per star, with its motion,
  twinkle, glare and halo. Today: Yale and the Hipparcos stars.
- **The sum path** (`shDeepSplat`): a block of 64 a workgroup, light added to the pixels. Today: Tycho-2.

New assignment, which keeps the default look:

- Tier 1 goes through the tile path. All of it, as the Hipparcos stars do today.
- Tiers 2 and 3 go through the sum path, each from its own buffer with its own dispatch. A tier that arrives later is
  one more buffer and one more bind group: nothing is copied or rebuilt.

What changes is how many stars each path is handed. The tile path takes a list of blocks, as the sum path does
today (`deepStarBlocks`): the blocks of the cells that reach into the view's cone and above the horizon, as deep as
the frame shows. The depth comes from the exposure and the pixels a radian spans, by the test `deepBlocks` already
makes, with a margin of half a magnitude for twinkle. A star the list leaves out is one `shStarImage` would have
dropped as not shown, so the picture is the same.

The tile key keeps the star's slot in the buffer, not its place in the list, so the stars a full tile keeps are the
same every frame. It needs 18 index bits where today has 17.

### 2.6 What binning costs

Measured (M, `site/FACTS.md` of 2026-11-21, `bench.json`, the compositing review; RX 7900 XT, 1080p):

| Case | Time |
|---|---|
| Yale alone, no halo, whole stars pass | 0.044 ms |
| Bin step with Yale and Hipparcos, 129,605 slots, view 120°, EV100 -9 | 0.028 ms |
| The same step in another run with all three catalogs loaded | 0.047 to 0.051 ms at 120°, 0.058 to 0.063 ms at 20° |
| Yale with halos / with the Hipparcos stars added | 0.089 / 0.123 ms, so +0.034 ms |
| Sum path, 2.42 million stars | 0.47 ms at 120°, 0.20 ms at 20° |

Binning is three dispatches over every slot, whether the star shows or not. That is 0.2 to 0.4 ns a slot.

**By today's design, tier 1 binned every frame costs 0.03 to 0.05 ms** on top of the catalog's 0.044 ms (E, scaled
from 129,605 slots to 142,848), so a sparse sky takes some 0.08 ms at 1080p. The budget of 0.05 ms at 2560x1440
is missed by half or more before a pixel is composed. The same holds at midday, when no star shows at all.

**With block lists** (E):

| View | Blocks binned | Slots | Bin step | Whole pass at 1080p |
|---|---|---|---|---|
| Day, or no star reaches the cut-off | 0 | 0 | 0 | compose only |
| Wide and dim, the limit near V 6.5 | level 0 of the cells in view, some 200 to 391 | 13,000 to 25,000 | 0.003 to 0.008 ms | 0.045 to 0.05 ms, today's Yale case |
| Wide, long exposure, all of tier 1 in the cone | some 1,300 of 2,232 | 85,000 | 0.02 to 0.03 ms | as today's Yale plus Hipparcos |
| 20°, all of tier 1 in the cone | some 250 | 16,000 | 0.005 ms | below today's |

So the sparse sky stays at today's 0.044 ms within a few thousandths, and the default look pays for tier 1 only when
tier 1 shows. Whether 0.05 ms holds at 2560x1440 is then the compose step's matter, which grows with the pixels (the
compositing review estimates 0.07 ms there for Yale alone, E). That is outside this design.

For tiers 2 and 3 the sum path's cost follows the stars in the cone (E, from 0.47 ms for 2.42 million): tier 2 alone
some 0.09 ms at 120° and EV100 -9, all tiers as today.

### 2.7 The lower tier is a choice, not the default

A cheaper sparse path exists and is offered as `quality: "low"`, never applied silently: level 0 through the tile
path, and the rest of tier 1 through the sum path, which draws a star's light without its halo and twinkle. It caps
the tile path at 25,024 slots whatever the exposure. The default, "medium", is the assignment of 2.5.

## 3. The build

One script, `scripts/stars.mjs`, replaces `catalog.mjs`, `hipparcos.mjs` and `tycho.mjs`.

**Inputs**, fetched through the mirror and checked by SHA-256, as today:

| File | From | Size | On the mirror |
|---|---|---|---|
| `heasarc_tycho2.tdat.gz` | NASA HEASARC | 200.7 MB | yes |
| `suppl_1.dat.gz` and its `ReadMe` | CDS I/259 | 0.67 MB | to add |
| `heasarc_hipparcos.tdat.gz` | NASA HEASARC | 14.8 MB | yes |
| `scripts/star-overrides.csv` | checked in, MIT | 24 rows or so | flaws 3 and 6 |

**Steps**: read the three tables; places at J2000 (mean place; observed place moved by the motion for P and X
entries and the supplement, which is at 1991.25); V and B-V by policy B; overrides; sort by cell, V code and TYC
identifier; cut into tiers by whole blocks; write.

**Deterministic**: integer codes before sorting, a total order, no dates in the files. Node writes gzip with a zero
time stamp, but the header's system byte differs between platforms, so the manifest keeps the SHA-256 of the
unpacked bytes too and the check compares that one.

**Outputs**:

| File | Content |
|---|---|
| `stars-1.bin.gz`, `stars-2.bin.gz`, `stars-3.bin.gz` | header, cell table, blocks as byte planes; tier 1 with the side records of level 0 |
| `stars.json` | per tier: stars, blocks, `completeTo`, bytes, both hashes; the band light per quarter magnitude for the Milky Way (section 5.2); the counts of section 1.3; the inputs' hashes |
| `stars-LICENSE.txt` | the notice below |

The header (64 bytes): the tag, a version, the tier, grid 8, block 64, cells, stars, blocks, the magnitudes the tier
runs from and is complete to, the epoch of the places. Then per cell its blocks in this file and how many of them
have side records. A loader refuses a tier whose `from` is not the `completeTo` of what it holds.

**The notice**, in `stars-LICENSE.txt`, printed by the script and repeated in `data/LICENSE.md` and the README:

- the work: the Tycho-2 Catalogue (Høg et al. 2000, A&A 355, L27) with its supplement 1, and the Hipparcos Catalogue
  (ESA 1997, SP-1200);
- credit: ESA;
- the license with its link: CC BY-NC 3.0 IGO, non-commercial use only;
- the changes: a selection of columns; V and B-V derived as section 1.2 says; places moved to epoch 2000; places
  rounded to 0.8", magnitudes to a sixteenth, colors to a hundredth; sorted into cells; a named list of overrides;
- that the himmelszelt project made the changes and ESA endorses none of it.

**The assets releases**: the supplement as a source, the three star files and `stars.json` as built files, one tag.
`assets.json` and the mirror's `manifest.json` list them with license and credit. `hipparcos*.bin.gz`,
`tycho*.bin.gz` leave the manifest.

**The `data` command**:

```
npx @himmelszelt/sternenheer data stars              # tier 1 from the mirror, 0.8 MB
npx @himmelszelt/sternenheer data stars --tier 2     # tiers 1 and 2
npx @himmelszelt/sternenheer data stars --tier all
npx @himmelszelt/sternenheer data stars --build      # from the catalogues, 216 MB of downloads
npx @himmelszelt/sternenheer data yale               # the unaltered Yale file and its ReadMe
```

Each prints the notice. `pnpm assets` fetches all three. A browser cannot fetch a release asset from GitHub directly
(no cross-origin headers on the redirect, E, to verify), so the files are served by the application, as today.

## 4. The loader

One loader, by the verbs of `leitstand/API.md` B1 and the argument types of sh-009:

```ts
type StarTier = 1 | 2 | 3;

/** Stars as the pass takes them: tiers that add up, or a catalog read into the same layout. */
interface Stars {
    readonly source: "tycho2" | "yale" | "custom";
    readonly tiers: readonly StarTier[];
    readonly completeTo: number;      // magnitude
    readonly count: number;
    /** A copy with another tier appended. Throws if the tier does not continue this one. */
    with(next: Stars): Stars;
}

loadStars(options?: {
    tier?: StarTier;                               // 1 by default: that tier alone
    catalog?: "tycho2" | "yale";                   // "tycho2" by default
    from?: string | URL | ArrayBuffer | Response;  // a file in place of the default one
}): Promise<Stars>;

starsFromList(stars: readonly Star[]): Stars;      // an own catalog into the same layout

/** The tier a frame needs: the faintest star it shows, against each tier's limit. */
starTierFor(view: { ev100: number; pixelsPerRadian: number }): StarTier;
```

In use:

```ts
const pass = await createStarsPass(device, { stars: await loadStars() });
// later, while running:
if (starTierFor(view) > 1) pass.addStars(await loadStars({ tier: 2 }));
```

`addStars` uploads one buffer and makes one bind group. `loadCatalog`, `loadFaintStars`, `loadDeepStars`,
`BRIGHT_STARS`, `HIPPARCOS`, `TYCHO`, `StarCatalog`, `PackedStars`, `DeepStars`, `CatalogVariant` and the two layouts
of every file leave. The options `catalog`, `faintStars`, `deepStars` of the pass become `stars`.

API.md B1 says a `load` also uploads. Today's star loaders return data and the pass uploads, and this design keeps
that, since tiers are appended to a running pass. To settle with the API review.

**Quality**, by F1:

| Level | Stars | Paths |
|---|---|---|
| "low" | what is loaded | level 0 by tiles, everything else by sums (section 2.7) |
| "medium", default | what is loaded | tier 1 by tiles, tiers 2 and 3 by sums: today's look |
| "high", "ultra" | what is loaded | as medium; the levels differ in the pass's other dials |

The level never fetches. Which tiers to load is the application's choice, with `starTierFor` as the hint.

**The commercial user** calls the same loader:

```ts
const stars = await loadStars({ catalog: "yale", from: "/data/yale/catalog.gz" });
```

It reads the unaltered file of V/50 and builds the layout in memory. Nothing derived is written or shipped. The parse,
1-based byte columns from the catalog's ReadMe:

| Bytes | Field | Use |
|---|---|---|
| 1-4 | HR | the star's number, kept for lookups |
| 76-77, 78-79, 80-83 | RAh, RAm, RAs, J2000 | right ascension. Blank for the 14 removed entries: skip those |
| 84, 85-86, 87-88, 89-90 | sign, DEd, DEm, DEs | declination |
| 103-107 | Vmag | magnitude |
| 110-114 | B-V | color. Blank for 310 stars: the typical one of the spectral type |
| 128-147 | SpType | only for those 310 |
| 149-154, 155-160 | pmRA, pmDE, arcseconds a year | motions, the one in right ascension already times cos δ |

Lines are 160 to 197 bytes long, trailing blanks cut (C), so every line reaches byte 160 and no parse may assume
197. Counted: 9,110 records, 9,096 stars with a place, faintest V 7.96, 8,404 to V 6.5 (C). Today's `brightstars.csv`
has 9,093 rows: three stars differ, to find in step 6.

Cost in Node on this machine (C): 4.7 ms to unpack 573,921 bytes to 1,704,879, and 3.7 ms to parse. Sorting 9,096
stars into cells adds under a millisecond (E). All of Yale becomes level 0: every star has its side record.

## 5. What else depends on the catalog

### 5.1 The constellations

`data/constellations.csv` joins rows of `brightstars.csv`: 743 lines over 757 distinct stars, the faintest V 5.89 (C).
The CSV leaves, so the rows mean nothing afterwards.

Proposal: the lines name places, not rows. `constellations.csv` holds d3-celestial's own coordinates of the two ends,
BSD, with nothing of Yale's in it. At load each end is matched to the brightest star of level 0 within one
arcminute, of whichever catalog is loaded. All 757 are in level 0 by their magnitude.

Tried against the new catalog (C): 757 of 757 found by "the brightest within 60 arcseconds"; the distance is 0.46" in
the median, 0.97" at 95 %, 6.5" at most; 22 ends have a second star within a magnitude and an arcminute, where the
brightest decides. A rule that also asks for Yale's magnitude within one fails once, at Mira, which Hipparcos lists
at 6.47 against Yale's 3.04. So match by place and brightness rank, not by magnitude.

The same rule serves the Yale fallback. This also settles sh-029: lines no longer pair with a catalog they were not
made for.

### 5.2 The Milky Way's calibration

**What is baked in today** (`scripts/milkyway.mjs`, lines 191 to 210):

```
luminance of a texel of 1 = (starlight - band(brightstars.csv) - band(hipparcos.csv)) / band(map)
```

over declination 35 to 45 degrees, with `starlight` the integrated starlight of Masana et al. 2021 for the zenith of
40° N, 23.2 magnitudes a square arcsecond, 5.745e-5 cd/m². So the map stands for all the light that those two files
do not hold. There is no magnitude limit in it: it is tied to two files, both of which leave. And the Tycho-2 stars
are not in it at all: drawn today, they come on top.

**The numbers in the band** (C, shares of the anchor):

| Stars drawn | Their share | Left for the map | Map's scale against today's |
|---|---|---|---|
| today: Yale + Hipparcos | 32.8 % + 23.0 % | 44.2 % | 1.000 |
| today with all of Tycho-2 | 101.5 % | 44.2 %, unchanged | 1.000: the sky holds 146 % of the anchor |
| to V 6.5 | 32.5 % | 67.5 % | 1.527 |
| to V 8.0 | 48.6 % | 51.4 % | 1.162 |
| tier 1, to V 9.0 | 61.0 % | 39.0 % | 0.882 |
| to V 9.5 | 67.6 % | 32.4 % | 0.732 |
| tier 2, to V 10.5 | 81.1 % | 18.9 % | 0.427 |
| to V 11.5 | 94.6 % | 5.4 % | 0.122 |
| all tiers | 101.5 % | -1.5 % | none left |

**The design**, to keep the sky's total light with every tier combination: the map's scale is not one number in
`milkyway.json` but follows the stars drawn.

- `stars.json` holds the band light of the stars per quarter magnitude, from the build.
- `milkyway.json` holds the anchor and the map's own band mean.
- Each frame the pass takes the magnitude it draws to, `m`: the lesser of what is loaded and complete and what the
  frame's depth shows. The map's scale is `(anchor - light(m)) / band(map)`, read between the table's steps and not
  below zero.

Then stars plus map give the anchor in the band whatever is loaded: tier 1 alone, tiers 1 and 2, all three, or Yale.
A star left out for being under the cut-off hands its light to the map. The Yale fallback uses the same rule with its
own table, made at load.

**The flaw this exposes**, which is the owner's to decide (questions 1 and 2):

1. Tycho-2 alone exceeds the anchor in the band. Under the rule the map fades to an eighth with the stars to 11.5
   and to nothing with all tiers. But NASA's map holds real light: Gaia's stars from 11.5 on. Either the anchor is
   too low for this band, which holds Vega and the Milky Way through Cygnus and Perseus, or the band stands badly
   for the zenith's yearly mean. The anchor implies that all stars fainter than 11.5 give 5.4 % of the starlight,
   which looks too little. This needs a fact check before step 3.
2. Today's picture with Tycho-2 loaded is not light-conserving: 146 % of the anchor in the band. "Looks as today"
   and "keeps the total" contradict each other for the zoomed views. With tier 1 alone they agree: the total is
   today's, the stars carry 5 points more of it and the map 12 % less.
3. Tycho-2's stars beyond 11.5 are in NASA's map as well (flaw 7).

Recommended: the rule above with `m` capped at 11.5, tier 3 cut at 11.5, and the anchor checked.

### 5.3 The rest

- **Planets**: none in the package. sh-012 reserves a per-frame `points` param: no tie to the catalog.
- **Star names**: none in the library. The site's star picker and its `starmap.json` are made by `site/scripts`
  from `brightstars.csv`.
- **Scripts on the site that read the old files**: `site/scripts/star-colors.mjs`, `site/scripts/stars-fit.mjs`.
- **Site code that names the loaders or files**: `site/src/components/sternenheer/renderer.ts` (`loadCatalog`,
  `loadFaintStars`, `deepStarsOnce`, the `faintStars` and `deepStars` switches), `hero/hero.ts` (`FAINT_UNDER` 100°,
  `DEEP_UNDER` 30°), and in `sternenheer/`: `starred.ts`, `budget-bench.ts`, `stargroups.ts`, `passes.ts`,
  `filmstars.ts`, `NightBlue.astro`, `Loupe.astro`, `OneStar.astro`; `dunstkreis/grading.ts`. Another agent is
  editing `renderer.ts` now.
- **The chapter**, `site/src/content/chapters/sternenheer.mdx`, places that name the three catalogs or their numbers
  (to rewrite by the owner's voice, not here): lines 54, 146, 163 to 164, 183 to 184 (the code example), 207, 236 to
  238 (the color histogram's 9,093, 116,837 and 2.5 million), 488, 519 to 522 (a third, a quarter, the rest), 541
  (the light by magnitude bars), 574 (the catalog buttons), 729 to 737 (costs), 756 to 787 (the data and its
  scripts), 813 to 827 (the commands), 849 to 851 (which file a view needs), 870 to 872 (the people).
- **Figures that show the three catalogs as three**: the stars figure's catalog buttons, the color histogram
  (`ColorHistogram.astro`), the star groups and light-by-magnitude bars (`StarGroups.astro`), the sizes table
  (`Sizes.astro`), the costs and budget figures (`Costs.astro`, `budget-rows.ts`, `cost-rows.ts`, `bench.json`).
- **Tests**, `packages/sternenheer/tests`: `catalog.spec.ts` (the layouts against the CSVs: rewritten),
  `variants.spec.ts` (compact against full: leaves with the variants), `deep.spec.ts` and `passes.spec.ts` (the two
  paths: adapted), `lines.spec.ts` (the lines' stars), `milkyway.spec.ts` (the calibration), `spread.spec.ts`,
  `dist-types.spec.ts` (the public names).
- **Docs**: `packages/sternenheer/README.md`, `data/README.md`, `data/LICENSE.md`, `site/LICENSE.md`,
  `site/FACTS.md` (every row that cites a catalog's count, size or time), `assets.json`, `package.json` (`data:*`
  scripts and `files`), the root `CLAUDE.md` table.

## 6. Migration

Each step leaves the package and the site working. Nothing is committed without the owner.

**Step 0. Reference pictures (sh-063).** Before anything changes.
- Views: 120°, 40°, 10°; with and without the air; a moonless night, a twilight, a moonlit night; EV100 fixed at the
  site's night value and at -9; 1920x1080 and 3840x2160.
- Star sets: Yale alone; Yale and Hipparcos (the default); all three; each with and without the Milky Way.
- Kept: the linear float target and a display PNG, the pass's report (stars shown, times), the band's total light.
- Comparison as a test: per picture the total light, the light in a grid of 16 by 9 fields, and the count and summed
  light of local maxima above a level. A pixel difference alone is useless once stars move by a fraction of a pixel.

**Step 1. The build.** `scripts/stars.mjs`, the three files, `stars.json`, the notice. No runtime change.
- Checks: the counts of 1.3 to the star; the twenty brightest of 1.5 against Yale's records; every Yale star has a
  counterpart (done here: none is without one within 60", C); two runs give the same unpacked hashes; the list of
  near-equal pairs within 1".

**Step 2. The loader, over the old pass.** `loadStars` decodes the new files and hands the pass what it takes today:
level 0 as a compact catalog, the rest of tier 1 as compact faint stars in cells, tiers 2 and 3 as deep stars. The
data changes, the pass does not.
- Checks against step 0, default set. Expected and wanted: more stars between V 8 and 9; no stars beyond 9 until
  tier 2; T CrB and the novae gone; Mira fainter; the six brightest unchanged in color and within 0.05 magnitudes
  (after the overrides). Tolerance: total light of the stars to V 6.5 within 1 %; each of the 16 by 9 fields within
  5 % at 120° once the listed stars are set aside; the stars figure's times within 15 %.

**Step 3. The Milky Way.** The scale by the stars drawn (5.2), after the owner's answers to questions 1 and 2.
- Checks: the band's total equals the anchor within 1 % for tier 1, tiers 1 and 2, all, and Yale, at both
  exposures; the default set's total light per field within 2 % of step 0; the map's scale for tier 1 is 0.882 of
  today's (C). Expected: the map 12 % dimmer in the default set, the stars carry the difference.

**Step 4. The pass takes the layout.** Block lists for the tile path, one buffer and dispatch per tier for the sum
path, the cell's geometric cone, depth by exposure for tier 1.
- Checks: the same stars are drawn as in step 3, so the pictures match tightly: every pixel within one display step,
  but for tiles that overflow. Times per pass against step 0: the sparse sky within 0.005 ms of Yale alone; the
  default set no slower than today.

**Step 5. Tiers while running.** `addStars`, `starTierFor`; the site's renderer and the hero ask for tiers by the
view in place of `FAINT_UNDER` and `DEEP_UNDER`. Coordinate with whoever edits `renderer.ts`.
- Checks: appending tier 2 to a running pass gives the picture of a pass made with both; no stall over a frame on
  upload; the hero's pictures against step 0.

**Step 6. Yale as the fallback, and the lines.** `loadStars({ catalog: "yale" })`, `data yale`, the constellations
by place.
- Checks: the Yale-only pictures of step 0 match within the tolerance of step 4, as the side records keep today's
  precision; the three stars the original has more than the CSV are named; the 743 lines join the same stars as
  today on Yale, and stars within 7" of the same places on Tycho-2.

**Step 7. The old leaves.** The three loaders and their types, the six old files, three scripts, `brightstars.csv`,
`hipparcos.csv`; the docs, the license tables, the tests of 5.3; then the chapter and its figures by the owner.
- Checks: `pnpm test`, `pnpm test:gpu`, `pnpm build`; the tarball holds no star file and no altered Yale data; the
  public surface report shows only the intended names gone.

## 7. Open questions for the owner

1. **Tier 3: all 2.56 million, or cut at V 11.5 (1.50 million, 4.5 MB)?** Beyond 11.5 Tycho-2 is incomplete and its
   stars are in NASA's map already. The decision said "all".
2. **The Milky Way's anchor.** Tycho-2 alone gives 101.5 % of Masana's starlight in the band. Should the map fade to
   keep the total, down to nothing at full depth, or should the anchor be checked first (a fact check, on the strong
   model)? And which is the bar for the zoomed views: today's picture, 46 % over the anchor, or the total?
3. **Hipparcos as a build input**, against the wording "one source". Without it: flaws 1 to 3.
4. **Overrides for the brightest stars and the four missing ones**: a checked-in list of some 24 rows, each with its
   source. And the variables: Mira at Hipparcos' 6.47, or at a chosen magnitude?
5. **Places of the stars without a motion at epoch 2030** in place of 2000?
6. **Tier 1 at 9.0 or 9.5**, after the reference pictures at 40 to 60 degrees on 4K. And the default when a view
   shows past the loaded tier: fetch the next one by itself, or leave it to the application?
7. **Tier 1 by tiles as the default** costs what the Hipparcos stars cost today when they show. Is "low" (level 0 by
   tiles, the rest by sums) acceptable as the sparse tier of F1, given that it changes the look of the stars from
   V 6.5 to 9 (no halo, no twinkle)?
8. **Does `loadStars` upload** (API.md B1), or return data for the pass, as proposed?
9. **File names and where they are served from**: `stars-1.bin.gz` and so on in the package's data directory, as
   today's made files, until the npm data package of sh-061.
