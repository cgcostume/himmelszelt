# Data

## Tables

- `nutation.json`: the 63 terms of the IAU 1980 nutation, Meeus table 22.A.
- `moon.json`: the Moon's periodic terms for longitude, distance and latitude, Meeus tables 47.A and 47.B.
- `vsop87.json`: Earth's heliocentric longitude, latitude and radius of VSOP87D (Bretagnon & Francou 1988), the
  terms whose amplitude times 3^α reaches 2e-7: 209 of 2,425, within 0.6" of JPL's Sun from 1900 to 2100 and 0.3" of
  the whole series from -1000 to 3000. Regenerate with `pnpm data:vsop87`, from IMCCE's file or a local copy.
- `deltat.json`: the observed ΔT on January 1 of each year since 1962, from the IERS. Regenerate with
  `pnpm data:deltat`, e.g. once a year.

Each table names its source and columns. All four are cross-checked in `tests/astronomia.spec.ts`.
