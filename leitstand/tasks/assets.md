# assets tasks

The data the libraries and the site use but did not make: what ships in a package, what the asset mirror
`cgcostume/himmelszelt-assets` holds in its releases, what the site fetches. A final check of every file and its
license before 1.0, asked for by Daniel on 2026-11-28. First look of that day, not an audit yet.

## The mirror

- [ ] **as-001** [P0] Commit and push the mirror's `manifest.json`, `LICENSES.md` and `README.md`: 386 changed lines sit uncommitted
      The last commit there still describes "an empty manifest", while nine releases exist. Needs Daniel's word:
      it is a push to a public repository.
- [ ] **as-002** [P0] Check the manifest against the releases: every release asset listed, every listed file present, size and SHA-256 equal
      Seen 2026-11-28: the release `sternwarte-starmap-2026-11-21` exists, the local manifest lists no starmap, and
      `site/assets.json` lists no files.
- [ ] **as-003** [P0] Check that the manifest is the union of the three `assets.json` files: sternenheer's, nachtgestirn's, the site's
- [ ] **as-004** [P1] A script that does as-002 and as-003, run in CI or before a release, so the three lists cannot drift
- [ ] **as-005** [P1] Run `pnpm assets` and `pnpm assets --build` from a clean checkout: mirror first, original source as the fallback, both paths
- [ ] **as-006** [P2] Decide what happens to a release when a source is updated or a file rebuilt: the README says a new release, never a change

## Licenses, once more

- [ ] **as-007** [P0] Read each source's terms again at the source and record the date, the URL and the wording in `LICENSES.md`
      NASA SVS 4720 and 4851, NASA PDS (LOLA roughness), HEASARC's Hipparcos and Tycho-2 (ESA, CC BY-NC 3.0 IGO).
- [ ] **as-008** [P0] The Yale Bright Star Catalogue's derived files are still checked in to the public repository
      Narrowed 2026-12-06: npm and the assets releases are settled by Q-11, the catalog goes out unaltered and is read
      at load (sh-057). Left: `brightstars.csv` and its two bins are tracked in `packages/sternenheer/data`, and the
      Hipparcos and Tycho scripts and the data README read the csv. Take them out of git or decide they may stay.
- [ ] **as-009** [P0] Confirm that no ESA data reaches npm or the published site without its terms: tarballs, `site/dist`, the mirror's notices
      The release audit found no Hipparcos or Tycho-2 data in sternenheer's tarball; the site hosts them with credit.
- [ ] **as-010** [P1] d3-celestial's constellation figures (BSD 3-Clause): the notice ships with the data and is credited on the site
- [ ] **as-011** [P1] Poly Haven's HDRIs (CC0), fetched live: listed in `site/LICENSE.md`, credited in the figures
      The site inventory found them missing from `site/LICENSE.md`.
- [ ] **as-012** [P1] Photographs and images in `site/src/data` and `site/public`: each with source, author, license and permission on file
      The corona of 2023 by Phil Hart, the ISS sunrise by Scott Kelly, the Moon and star photographs in the figures.
- [ ] **as-013** [P1] Data inlined in source: the IERS ΔT table in sternzeit, Bruneton's spectral tables in dunstkreis, blue noise in helldunkel
      Each with its source and terms in a comment and in the package's README.

## What ships in the packages

- [ ] **as-014** [P1] sternenheer: every file in `files` of its package.json is needed, credited in `data/LICENSE.md`, and loads from a bundler and a CDN
- [ ] **as-015** [P1] nachtgestirn: the same for `maps/`; only the 512 and 1K seen maps ship, the rest by command
- [ ] **as-016** [P1] Both data commands (`npx @himmelszelt/sternenheer data`, `npx @himmelszelt/nachtgestirn data`) run from an installed tarball and print each license
- [ ] **as-017** [P2] Sizes: each package's download with its data, stated in its README and chapter
- [ ] **as-018** [P1] For the commercial fallback (sh-057): mirror the Yale catalog's original `catalog.gz` and `ReadMe` (CDS V/50) unaltered as a release, with manifest and license entries
      For sh-057. `pnpm assets` and the data scripts then start from it, not from `brightstars.csv`. Claude's
      sandbox may not download it: Daniel runs the mirror script or allows the download.
- [ ] **as-019** [P0] Mirror Tycho-2's first supplement (`suppl_1.dat`, CDS I/259) as a release, for sh-062: the stars brighter than VT 1.9
      And release the three built tiers once sh-062 makes them. Claude's sandbox cannot download: Daniel runs
      the scripts or allows the downloads.

