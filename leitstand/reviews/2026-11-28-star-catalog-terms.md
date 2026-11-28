# Star catalog terms: what may an MIT npm package ship?

Fact check of 2026-11-28 against the distributors' own pages, read that day with web fetches and the Internet Archive.
Quotes are exact and short. "Secondary" marks what I saw only through a third party. "Not found" means I looked and
found nothing, not that nothing exists. Nothing in the repo was changed. Not legal advice.

Access problems that day: the Gaia Archive (`gea.esac.esa.int`, and its `archives.esac.esa.int` mirror) answered only
"The Gaia Science Archive is temporarily unavailable due to preparations for DR4", so the Gaia documentation was read
from Internet Archive snapshots. CDS (`cdsarc.cds.unistra.fr`, `vizier.cds.unistra.fr`) returned 404 or empty bodies, so
CDS ReadMe files were read from the CDS mirror at `vizier.cfa.harvard.edu/ftp/cats/`, which carries the same files.

## 0. Summary

- **ESA's CC BY-NC 3.0 IGO claim is right, and newer than it looks.** It is on ESA's Hipparcos page, in ESA's archive
  terms, and in the CDS ReadMe files of the Hipparcos and Tycho-2 catalogues, so it travels with the CDS copies. The
  line on the Hipparcos page first shows in a snapshot of 2025-05-26 and is missing from one of 2025-02-12. Before that,
  ESA's pages gave no data licence, only an "All rights reserved" footer.
- **Gaia DR3 is no way out.** Its licence page changed between 2024-12-13 and 2025-03-26. It used to say "The Gaia data are
  open and free to use, provided credit is given to 'ESA/Gaia/DPAC'". It now says "Gaia data are distributed under the
  CC BY-NC 3.0 IGO license". The DR3 documentation of 2023 still carries the old open sentence.
- **ESA does allow commercial use, by asking.** Its terms say: "Prior to any commercial use ... a detailed request for
  authorisation/licence shall be made by the User by sending email to data.licences@esa.int". So one written permission
  from ESA would settle the whole question.
- **No catalog to magnitude 8 or 9 with V and B-V is free of ESA data.** SKY2000 takes its V from Tycho for 265,641 of its
  299,460 stars. UCAC4 and NOMAD fill their bright end from Hipparcos and Tycho-2. The USNO Bright Star Catalog takes its
  magnitudes and B-V from Hipparcos, and it lacks Sirius, alpha Centauri and Polaris. HYG and AT-HYG are compiled from
  Hipparcos, Tycho-2 and Gaia.
- **The Yale BSC's status is murkier than the Debian note suggests.** The old ADC policy itself said "All ADC data are
  public domain unless otherwise stated in the 'ReadMe' file", and the BSC ReadMe states nothing. HEASARC now writes that
  Yale or the authors may still hold the copyright. The Debian "no altered copies" rule is a packager's reading of an
  email from the ADC, not a licence text.

## 1. Hipparcos (ESA 1997), Tycho-2 (Høg et al. 2000), Hipparcos New Reduction (van Leeuwen 2007)

**Terms.**
- ESA, the Hipparcos catalogues page (https://www.cosmos.esa.int/web/hipparcos/catalogues): "The Hipparcos and Tycho
  Catalogues are distributed under the CC BY-NC 3.0 IGO licence and the Terms and Conditions for the use of these data
  require users to acknowledge ESA using “Credit: ESA”."
- When that line appeared, from Internet Archive snapshots of the same page: it is absent from the 2024-12-03 and
  2025-02-12 snapshots and present in the 2025-05-26 one. Snapshots from 2015 to 2024 show only "All rights reserved.
  Copyright ... © European Space Agency" in the footer, and no data licence.
- ESA's archive terms (https://www.cosmos.esa.int/web/esdc/terms-and-conditions), the current text:
  - "Data hosted in the ESA Space Science Archives are distributed under the CC BY-NC 3.0 IGO licence."
  - The data and derived products "are open and free to use by the User subject to proper acknowledgment".
  - "Prior to any commercial use by the User of any Data or Data Product, including any use or application that
    directly or indirectly generates a financial gain, a detailed request for authorisation/licence shall be made by the
    User by sending email to data.licences@esa.int".
  - "Access to, and use of, these data constitute acceptance by you". In other words, it is framed as a contract as well
    as a licence.
  - The credit table gives "Hipparcos Credit: ESA" and "Gaia All Credit: ESA, Gaia DPAC".
  - The same CC BY-NC sentence is in the oldest snapshot of this page, from 2024-09-21. At that point commercial requests
    went to "the ESA Legal Services Department" by phone.
- CDS, in the catalogue ReadMe files:
  - I/239, Hipparcos and Tycho, ends with "License: CC-BY-NC-3.0 IGO" (https://vizier.cfa.harvard.edu/ftp/cats/1/239/ReadMe,
    a mirror of cdsarc I/239).
  - I/259, Tycho-2, also ends with "License: CC-BY-NC-3.0 IGO" (https://vizier.cfa.harvard.edu/ftp/cats/1/259/ReadMe).
  - So the licence applies to the CDS copies too.
- CDS's general VizieR terms: not read, because the pages were unreachable. A search snippet (secondary) of VizieR's
  "Rules of usage" says "generally a free access to the data contained therein, essentially dedicated to a scientific
  usage".
- NASA HEASARC:
  - Its general policy (https://heasarc.gsfc.nasa.gov/docs/heasarc/data_policy.html): "HEASARC materials are all
    available freely for your use."
  - Its Hipparcos and Tycho-2 table pages (`W3Browse/star-catalog/hipparcos.html`, `tycho2.html`) carry no licensing
    note.
  - data.gov lists HEASARC's Hipparcos and Tycho-2 tables with "license https://www.usa.gov/government-works", for
    example https://catalog.data.gov/dataset/tycho-2-catalog-of-the-2-5-million-brightest-stars. data.nasa.gov lists the
    same Tycho-2 entry as "other-license-specified".
  - The usa.gov label is evidently blanket metadata for every HEASARC table. It is the same label HEASARC's own BSC page
    contradicts (section 5), and a mirror's metadata cannot relicense ESA's data. Do not rely on it.
- Hipparcos New Reduction, I/311:
  - Its ReadMe (https://vizier.cfa.harvard.edu/ftp/cats/1/311/ReadMe) has no licence line.
  - ESA's Hipparcos-2 page (https://www.cosmos.esa.int/web/hipparcos/hipparcos-2) has no licence line either.
  - ESA's archive hosts it (namespace `hipparcos2_dvd`), so the archive terms above cover that copy.
  - The first version was published on a DVD with the Springer book (ASSL 350). That DVD's terms: not found.
- Did ESA ever state different terms for the data as such, as opposed to its web pages?
  - Not found on ESA's pages. The catalogue volume 1 PDF (`vol1_all.pdf`, text searched in full) contains no copyright or
    licence statement.
  - The only other terms are the old ADC policy (section 5) for the ADC's copies.
  - KStars' notes say of Hipparcos: "There doesn't seem to be any license associated with this data". That was true of
    ESA's pages until 2024 or 2025.

**Content.**
- Hipparcos, I/239 `hip_main.dat`:
  - 118,218 entries, 117,955 of them with astrometry. "Limiting magnitude V ~ 12.4 mag" and "Completeness Up to V = 7.3
    to 9.0 mag" (ESA vol. 1 table).
  - The "survey" is complete to V ≤ 7.9 + 1.1 |sin b| for spectral types up to G5, and V ≤ 7.3 + 1.1 |sin b| for later
    ones.
  - Columns: ICRS position at epoch J1991.25, proper motion, parallax, Johnson V (`Vmag`), Johnson B-V and V-I.
  - Bright end: complete. It is a pointed mission and includes Sirius and Canopus.
  - Size: 451-byte records, about 53 MB uncompressed (computed from the ReadMe).
- Tycho-2, I/259:
  - 2,539,913 stars, "Completeness to 99 per cent V ~ 11.0 mag". Positions are ICRS at J2000 plus mean epochs, with
    proper motions.
  - Photometry is BT and VT only, so V and B-V need the standard conversion.
  - Bright end: VT spans "[1.905,15.193]", so the very brightest stars are missing. The 17,588-star Supplement-1 "lists
    stars from the Hipparcos and Tycho-1 Catalogues which are not in Tycho-2".
  - Size: 207-byte records, about 526 MB uncompressed in 20 files (computed).
- Hipparcos New Reduction, I/311 `hip2.dat`:
  - 117,955 stars, astrometry ICRS at J1991.25.
  - Photometry is Hp, B-V and V-I, with no V column.
  - About 33 MB (computed).
- Bulk downloads: CDS FTP (`cdsarc.cds.unistra.fr/ftp/I/239`, `I/259`, `I/311`) and its mirrors, or ESA's ESASky legacy
  TAP service.

**Verdict:** (a) redistribution yes, (b) altered copies yes, (c) commercial use no, except with ESA's written
authorisation. Credit "Credit: ESA". The licence is CC BY-NC 3.0 IGO plus the ESDC terms.

## 2. Gaia DR3 (ESA/Gaia/DPAC)

**Terms.**
- The licence page now (https://www.cosmos.esa.int/web/gaia-users/license): "Gaia data are distributed under the CC BY-NC
  3.0 IGO license. For details and guidelines concerning commercial use of the Gaia data, please see the Terms and
  Conditions for the use of data in the ESA space science archives."
- The same page in every snapshot from 2021-04-21 to 2024-12-13: "Use of the Gaia data comes with the following
  license: "The Gaia data are open and free to use, provided credit is given to 'ESA/Gaia/DPAC'. ..."". The first
  snapshot with the CC BY-NC text is 2025-03-26.
- DR3 documentation, "Credit and citation instructions" (snapshot of
  https://gea.esac.esa.int/archive/documentation/GDR3/Miscellaneous/sec_credit_and_citation_instructions/, generated
  2023-07-15): still "The Gaia data are open and free to use, provided credit is given to ‘ESA/Gaia/DPAC’."
  - It asks for the acknowledgement "This work has made use of data from the European Space Agency (ESA) mission Gaia
    ... processed by the Gaia Data Processing and Analysis Consortium (DPAC ...)".
- So DR3 was released under open terms and relabelled non-commercial about two and a half years later. Whether copies
  taken before 2025 keep the old terms is a legal question I cannot answer.
- The CDS copy, I/355: its ReadMe has no licence line and points to https://www.cosmos.esa.int/web/gaia-users/credits.

**Content.**
- Bright limit:
  - The EDR3 validation (Fabricius et al. 2021, A&A 649, A5, arXiv:2012.06242, section 2.2): "For bright sources,
    detection efficiency starts to drop at G ∼ 3 mag due to saturation that is too strong ... 20% of the stars brighter
    than magnitude 3 do not have an entry in Gaia EDR3. A few bright stars ..., such as Polaris, are also missing".
  - DR3 reuses the EDR3 source list and astrometry.
  - The USNO Bright Star Catalog paper counts "68 stars missing in Gaia EDR3 and another 114 stars without Gaia
    parallaxes or proper motions" among the 1,423 brightest (section 4).
  - BP and RP also saturate: a secondary search snippet says BP from about 4.5, RP from about 3.
  - Which named stars brighter than G = 3 are missing: no list found, beyond Polaris.
- A G < 9 or G < 10 extract:
  - Gaia is otherwise complete far below 10, so such a cut is complete from about G = 3 down. The bright end must come
    from elsewhere.
  - Stars from 3 to about 6 are present, with poorer astrometry and saturation-corrected photometry.
  - Star counts for those cuts: not obtained, because the archive was offline.
  - DR3 gives the ICRS position at epoch J2016.0, proper motion and parallax, G, BP and RP.
- Converting to V and B-V. Riello et al. 2021 (A&A 649, A3, arXiv:2012.01916), Table C.2, valid for -0.5 < BP-RP < 5.0
  (Table C.1):
  - With x = BP-RP: G - V = -0.02704 + 0.01424 x - 0.2156 x² + 0.01426 x³, σ = 0.03017.
  - G - V as a function of B-V: -0.04749 - 0.0124 (B-V) - 0.2901 (B-V)² + 0.02008 (B-V)³, σ = 0.04772, valid for
    -0.4 < B-V < 3.3, and "For B − V > 1.3 this is only valid for M giants".
  - There is no direct B-V(BP-RP) polynomial. B-V follows by equating the two G-V relations, or from DR3's synthetic
    Johnson photometry from the XP spectra. Stellarium does the latter (section 7).
  - The DR3 documentation's own relations page was unreachable, so this was read in the paper.
- Bulk download: the archive's `gaia_source` files, or an ADQL query. Its size: not checked. Gaia DR4 is due, and its
  terms will presumably be the same CC BY-NC.

**Verdict:** (a) redistribution yes, (b) altered copies yes, (c) commercial use no, except with ESA's authorisation. Credit
"ESA/Gaia/DPAC", or in the terms table "Credit: ESA, Gaia DPAC".

## 3. SKY2000 Master Catalog, version 5 (Myers et al., GSFC Flight Dynamics)

**Terms.**
- The ReadMe of V/145 (https://vizier.cfa.harvard.edu/ftp/cats/5/145/ReadMe) has no licence or copyright statement.
  Its credit line is "<Goddard Space Flight Center, Flight Dynamics Division (2006)>".
- HEASARC table page: not found.
- A NASA terms statement: not found.
- Whether it is a U.S. Government work: the authors are listed without affiliations. W. H. Warren Jr. is the same
  co-author as the BSC, and the BSC ReadMe gives his address as "ST Systems Corporation", a contractor.
  - Under 17 U.S.C. §105, "Copyright protection under this title is not available for any work of the United States
    Government" (https://www.copyright.gov/title17/92chap1.html). That covers works by federal employees, not
    contractors.
  - Public domain status is therefore unproven.
- Its merged sources keep their own terms. Its `refs.dat` and `notes.txt`:
  - Positions: 95,332 from Hipparcos (code 66) and 178,231 from the ACT (code 65, USNO, itself from Tycho-1).
  - Johnson V: 265,641 from "The Tycho Catalogue (ESA 1997)" (code 68), out of 299,460.
  - So it is mostly ESA data.

**Content.**
- 299,460 stars, "almost 300000 stars brighter than 8.0mag".
- J2000 positions, proper motion, parallax, observed V, derived V, B, B-V, U-B, R, I, MK and HD spectral types.
- Bright end: present. V ranges "[-1.5/13]".
- `sky2kv5.dat.gz` is 31.6 MB at `vizier.cfa.harvard.edu/ftp/cats/5/145/`.

**Verdict:** terms not found. The content is largely ESA's Hipparcos and Tycho.

## 4. U.S. Naval Observatory catalogs

**Terms.**
- USNO's old site notice (2004 snapshot, https://webharvest.gov/peth04/20041014225723/http://www.usno.navy.mil/privacy.shtml):
  "All information presented on these pages is considered public domain and may be distributed or copied unless
  otherwise specified. Use of appropriate byline/photo/image credits is requested."
- The current USNO pages (`cnmoc.usff.navy.mil`) link a "Public Use of Limitations" page. Its text: not found. The site
  returned 403, and the archived copies did not include it.
- Norbert Zacharias on UCAC and NOMAD, as quoted in Stellarium's `CREDITS.md` (secondary, a private email): "There are no
  fees, both UCAC and NOMAD are freely available with the only requirement that the source of the data (U.S. Naval
  Observatory) and original product name need to be provided with any distribution, as well as a description about any
  changes made to the data, if at all."
- The CDS ReadMe files of UCAC4 (I/322A), UCAC5 (I/340), URAT1 (I/329) and NOMAD (I/297) carry no licence. They only ask
  for a citation, for example "The paper (Zacharias et al., 2013, AJ, 145, 44) should be cited whenever UCAC4 data is
  utilized."
- These are plausibly U.S. Government works under §105, since the authors are USNO staff. But they merge non-USNO
  sources: Hipparcos, Tycho-2, 2MASS and APASS in UCAC4, and Gaia DR1 in UCAC5.

**Content.**
- USNO Bright Star Catalog, UBSC (Zacharias et al. 2022, AJ 164, 36, arXiv:2204.09080, CDS J/AJ/164/36):
  - "1423 brightest stars covering the entire sky", "nearly complete to V=3 mag except for three stellar systems". The
    three are Sirius, alpha Centauri A and B, and Polaris.
  - Astrometry is ICRS at J1991.25.
  - Its photometry is Hp, with "B-V color (from HIP)", that is, ESA's.
  - A good bright-end astrometry patch, but not a source of magnitudes free of ESA data.
- UCAC4:
  - About 113 million stars, "mainly the 8 to 16 magnitude range in a single bandpass between V and R".
  - It has APASS B and V "for over 50 million stars".
  - "All bright stars not observed with the astrograph have been added to UCAC4 from a set of Hipparcos and Tycho-2
    stars", so it is complete "from the brightest stars to about R=16".
- UCAC5: about 107 million stars, R from 11 to 15 and beyond, proper motions on Gaia DR1. It is no use at the bright end.
- URAT1: "magnitude range 3 to 18.5 in R-band", northern sky and down to -24.8 degrees only. It is no use for the whole
  sky.
- NOMAD:
  - "over 1 billion stars derived from the Hipparcos (I/239), Tycho-2 (I/259), UCAC2 (I/289), and USNO-B1.0 (I/284)",
    with 2MASS.
  - CDS holds only a sample. The bulk came from USNO on request.

**Verdict:** the USNO's own parts are likely free to use, with credit and a description of changes. Every one of these
catalogs takes its bright-end magnitudes or colors from Hipparcos and Tycho-2.

## 5. Yale Bright Star Catalogue, 5th revised edition (Hoffleit and Warren 1991)

**Terms.**
- HEASARC's bsc5p page (https://heasarc.gsfc.nasa.gov/W3Browse/star-catalog/bsc5p.html), "A Note on Licensing":
  - "The HEASARC provides this catalog as a resource to the astronomical community solely for the purposes of scientific
    research. The HEASARC does not own the copyright and, therefore, does not control the licensing for commercial
    usage".
  - "The last printed version of the Yale Bright Star Catalog was the 4th edition, and it is copyright by Yale University
    Observatory."
  - "It is possible that Yale University Observatory and/or the authors ... still retain the copyright and intellectual
    property rights on this 5th edition."
- NASA's data catalog listing (https://catalog.data.gov/dataset/bright-star-catalog) states "license
  https://www.usa.gov/government-works", with publisher HEASARC. This contradicts HEASARC's own note. As in section 1,
  it is blanket metadata.
- The old ADC policy (archived, http://web.archive.org/web/20060908091808/http://adc.astro.umd.edu/adc/questions_feedback.html):
  "All ADC data are public domain unless otherwise stated in the "ReadMe" file. The data are for scientific use only and
  have no commercial value."
- The V/50 ReadMe (https://vizier.cfa.harvard.edu/ftp/cats/5/50/ReadMe) states no restriction. It says the preliminary
  5th edition "has been made available only for dissemination on the Astronomical Data Center CD ROM".
- Debian's `yale` package is in non-free
  (https://metadata-backend.ftp-master.debian.org/changelogs/non-free/y/yale/stable_copyright). It quotes the ADC as
  "Yes, you are free to distribute the files with your program. Although, we do ask that you acknowledge, your source
  (the ADC) and the original authors."
  - The packager concludes "the data files must NOT be altered in any way (without permission of the original
    authors)".
  - That conclusion is the packager's own reading, "confirmed ... with the ADC". It is not a licence text.
- A statement by Yale itself: not found. A CDS statement: not found.

**Content.**
- 9,110 objects, 9,096 of them stars, "brighter than magnitude 6.5".
- J2000 position, proper motion, V, B-V, U-B, R-I and spectral types.
- The bright end is complete.
- `catalog.gz` is 561 KB.

**Verdict:** murky. It is public domain by the ADC's own policy, possibly still copyrighted by HEASARC's account, and
"no altered copies" by Debian's reading.

## 6. Compilations: HYG and AT-HYG

- AT-HYG (https://codeberg.org/astronexus/athyg, README):
  - "licensed under a Creative Commons Attribution-ShareAlike 4.0 International License. This license applies to
    versions v3.0 and later. Older versions (prior to v3.0) are licensed under CC BY-SA 2.5."
  - Sources: "Tycho-2 ... Gaia Data Release 3 ... The Hipparcos Catalog ... The Yale Bright Star Catalog".
  - "over 2.5 million stars". The current version is v4.0. A "HYGLike" subset and brighter-cut subsets exist.
- HYG (https://codeberg.org/astronexus/hyg, README):
  - "Versions since v4.0 are licensed as above (CC-BY-SA 4.0). Earlier versions use the CC-BY-SA v2.5 license."
  - It combines "the HIPPARCOS, Yale Bright Star, and Gliese (nearby star) catalogs".
  - About 120,000 stars. The current version is v4.4.
- Can the licence be relied on? Only for what the compiler added: names, cross-identifications, the arrangement. A
  compiler cannot grant more than its sources allow, and the sources are ESA's CC BY-NC data and the murky BSC. Neither
  README addresses the upstream terms.
- Other compiled bright-star sets with clear open terms of their own: not found. Every candidate seen derives from
  Hipparcos, Tycho or Gaia.

**Verdict:** CC BY-SA 4.0 on the compilation. It does not cure the upstream NC. It would also put share-alike on whatever
ships it.

## 7. Other open source sky renderers

**Stellarium.**
- The application is GPL. Its star catalogs are now "generated from the Hipparcos and Gaia DR3 catalogs"
  (https://github.com/Stellarium/stellarium_star_catalogs, README).
  - The README credits "This work made use of data from the Hipparcos mission".
  - It computes B-V from Gaia DR3 XP spectra ("synthetic photometry (mainly `B-V` color for visual purposes) from Gaia
    DR3 continuous spectra").
  - The repository licence is "GNU General Public License v3.0".
- The main repository's `CREDITS.md` lists:
  - "3.1 The Hipparcos star catalog From ESA (European Space Agency) and the Hipparcos mission".
  - Tycho-2.
  - NOMAD, with the Zacharias quote from section 4.
- Nowhere does it name a licence for the ESA data, and it does not mention CC BY-NC. Stellarium ships ESA-derived binary
  catalogs under a GPL program and relies on credit alone.

**Celestia.**
- The content repository uses REUSE and labels the star file explicitly. `data/stars.dat.license`
  (https://github.com/CelestiaProject/CelestiaContent) reads: "SPDX-FileCopyrightText: 1997-2020 ESA ...
  SPDX-License-Identifier: LicenseRef-CC-BY-NC-3.0-IGO".
- Its Gaia-based star database (https://github.com/ajtribick/celestia-gaia-stardb) says "The data files in the release
  may be used under a CC-BY-NC-3.0-IGO license".
- Celestia accepts NC data inside a GPL program and says so.

**KStars.**
- Its catalogue licence notes, as republished with Siril (https://free-astro.org/download/kstars-siril-catalogues/LICENSES.txt):
  - Hipparcos: "There doesn't seem to be any license associated with this data, many software use them and it seems to
    be public domain. The following notice should anyway appear: This application makes use of the Hipparcos and Tycho
    catalogues (ESA, 1997)".
  - Tycho-2, downloaded from the ADC: "All ADC data are public domain unless otherwise stated in the "ReadMe" file."
  - NOMAD: the USNO public-domain notice from section 4, and "There is no explicit indication to the contrary on the
    NOMAD page."
- These notes predate ESA's CC BY-NC statements, and they rest on the ADC and USNO wording.

**d3-celestial.**
- The data readme (https://github.com/ofrohn/d3-celestial, `data/readme.md`) describes `stars.6.json`, `stars.8.json` and
  `stars.14.json`, keyed by "Hipparcos number", with "mag" and "bv".
- The main readme cites "XHIP: An Extended Hipparcos Compilation; Anderson E., Francis C. (2012)" and ends with
  "Released under [BSD License](LICENSE)".
- There is no separate licence note for the data. It ships Hipparcos-derived files under BSD.

## 8. Background: catalogs of facts in U.S. and EU law (not legal advice)

- **United States.** Feist Publications v. Rural Telephone Service, 499 U.S. 340 (1991)
  (https://www.law.cornell.edu/supremecourt/text/499/340):
  - "facts are not copyrightable; the other, that compilations of facts generally are".
  - A compilation's copyright covers only original selection and arrangement, and the court rejected the "sweat of the
    brow" test.
  - Star positions and magnitudes are facts. A reformatted subset taken from a catalog is likely not a copy of protected
    expression in the U.S.
  - That leaves contract: ESA's terms say access and use "constitute acceptance".
  - Separately, 17 U.S.C. §105 places works of federal employees outside copyright.
- **European Union.** Directive 96/9/EC (text: https://www.legislation.gov.uk/eudr/1996/9/contents, original version):
  - Article 7(1) gives the maker of a database a right "to prevent extraction and/or re-utilization of the whole or of a
    substantial part" where there was "a substantial investment in either the obtaining, verification or presentation of
    the contents". The right exists whether or not the database is copyrightable.
  - Article 10: it "shall expire fifteen years from the first of January of the year following the date of completion"
    or of first publication. A "substantial change" that amounts to "a substantial new investment" starts a new term.
  - Article 11: it applies to makers who are "nationals of a Member State or who have their habitual residence in the
    territory of the Community", and to companies formed and based there.
- Read naively:
  - A database right in Hipparcos (1997) would have run out at the end of 2012, and one in Tycho-2 (2000) at the end of
    2015. Gaia DR3 (2022) would be covered until the end of 2037.
  - ESA is an intergovernmental organisation, not a national or a company of a member state, so whether Article 11
    reaches it is unclear.
  - The CC BY-NC 3.0 IGO legal code treats a database as a "Work" only where its "selection and arrangement" make it "an
    intellectual creation". It does not mention the sui generis right.
- All of this needs a lawyer before anything relies on it.

## 9. Comparison

| Catalog | Stars | Limit / completeness | Redistribute | Alter | Commercial | Credit | V and B-V? | Bright end? |
|---|---|---|---|---|---|---|---|---|
| Hipparcos (ESA 1997) | 118,218 | V ~ 12.4 / complete to 7.3 to 9.0 | yes | yes | ask ESA | "Credit: ESA" | yes | yes |
| Hipparcos-2 (2007) | 117,955 | as Hipparcos | yes (ESA copy) | yes | ask ESA | ESA, cite paper | Hp, B-V, V-I (no V) | yes |
| Tycho-2 (2000) | 2,539,913 | 99 % to V ~ 11.0 | yes | yes | ask ESA | "Credit: ESA" | BT, VT (convert) | no, VT ≥ 1.9 (Suppl-1 has them) |
| Gaia DR3 (2022) | 1.8 billion | complete from G ~ 3 down | yes | yes | ask ESA (open until 2024) | "ESA/Gaia/DPAC" | G, BP, RP (convert) | no, ~20 % of G < 3 missing |
| SKY2000 v5 | 299,460 | V < 8.0 | not found | not found | not found | GSFC; sources | yes | yes |
| USNO UBSC (2022) | 1,423 | nearly complete to V = 3 | likely (USNO) | likely | likely | USNO, paper | Hp, B-V from HIP | no Sirius, alpha Cen, Polaris |
| UCAC4 | ~113 million | complete to R ~ 16 | likely (USNO) | likely, describe changes | likely | USNO, paper | APASS B, V (faint); bright from HIP/Tycho-2 | via HIP/Tycho-2 |
| NOMAD | > 1 billion | merged | likely (USNO) | likely, describe changes | likely | USNO, product name | B, V, R (mixed) | via HIP/Tycho-2 |
| Yale BSC5 (1991) | 9,110 | V < 6.5 | yes (ADC) | disputed | disputed | ADC, authors | yes | yes |
| HYG v4.4 | ~120,000 | as Hipparcos | CC BY-SA 4.0 | yes, share-alike | upstream NC | astronexus | yes | yes |
| AT-HYG v4.0 | > 2.5 million | as Tycho-2 | CC BY-SA 4.0 | yes, share-alike | upstream NC | astronexus | yes | yes |

"Likely" means a U.S. Government work and the 2004 USNO notice, with no current statement found. The ESA-derived parts
inside the USNO catalogs keep ESA's terms. "Upstream NC" means the compiler's licence cannot lift ESA's.

## 10. Strategies that would satisfy the question

1. **Ask ESA in writing (the clean route).** Email data.licences@esa.int, as the ESDC terms prescribe, describing:
   - a reformatted subset of Hipparcos, Tycho-2 and/or Gaia DR3 (position, proper motion, V, B-V), about N stars and
     X MB;
   - shipped inside an MIT npm package and the static website;
   - credited "Credit: ESA" or "ESA/Gaia/DPAC";
   - and request permission for downstream commercial use by whoever embeds the package.

   With that, the current Hipparcos plus Tycho-2 pipeline stays as it is. It still needs that permission, and a record of
   it in `site/LICENSE.md` and the package README. If ESA declines, nothing is lost.
2. **Ship the converter, not the catalog.**
   - The npm package carries the binary format, the loader and a script that downloads Hipparcos and Tycho-2, or Gaia
     DR3 to G < 10 plus Hipparcos for G < 3, from CDS or ESA, and builds the binary on the user's machine.
   - Each embedder then accepts ESA's terms, or obtains ESA's permission, themselves.
   - The website, which is non-commercial, can keep shipping a prebuilt file under CC BY-NC 3.0 IGO with "Credit: ESA".
   - What it still needs: the script (a `data:*` script already exists in spirit), a clear README note that the data is
     NC unless ESA permits, and a separation so that the published package contains no ESA-derived file.
   - For Gaia it also needs the Riello et al. G-V(BP-RP) polynomial and a B-V route: inverted G-V(B-V), or the DR3 XP
     synthetic photometry.
3. **Rely on facts and expired rights (a legal opinion first).** A subset of positions, proper motions and magnitudes is
   factual data.
   - In the U.S. it is likely uncopyrightable under Feist. A possible EU database right in Hipparcos (1997) and Tycho-2
     (2000) would have expired by 2013 and 2016.
   - That leaves ESA's contractual terms ("Access to, and use of, these data constitute acceptance") and the CC labels.
     They bind whoever downloads from ESA or CDS today.
   - A copy taken under the older ADC terms ("public domain unless otherwise stated in the ReadMe") would be the
     strongest footing.
   - What it still needs: a lawyer's opinion, a provenance record for the copy used, and ESA credit kept regardless.
   - It does not work for Gaia DR3, whose possible database right runs to 2037.

The BSC is no fix on its own: it covers only V < 6.5 and its status is disputed (section 5). The USNO catalogs are no fix
either: their bright-end photometry is Hipparcos' (section 4).

## 11. What contradicts the assumptions

- **"ESA's Hipparcos and Tycho-2 are CC BY-NC 3.0 IGO."** Confirmed, and it applies to the CDS copies too: the ReadMe
  files say so.
  - But the statement is recent. It is in the ESDC terms by September 2024 and on the Hipparcos page from 2025. Earlier
    ESA pages named no data licence at all.
  - The NC clause comes with a stated route to commercial permission. Commercial use is not simply forbidden.
- **Gaia was open and is no longer.** Gaia was "open and free to use, provided credit is given" until December 2024, and
  has been CC BY-NC 3.0 IGO since early 2025. Gaia DR3 is therefore not a more permissive alternative.
- **Yale BSC, "no altered copies".** That comes from a Debian packager's conclusion, not from a licence.
  - The ADC's own policy page said "All ADC data are public domain unless otherwise stated in the "ReadMe" file", and the
    BSC ReadMe states nothing.
  - HEASARC, in turn, now says Yale or the authors "still retain the copyright" possibly, and that it serves the BSC
    "solely for the purposes of scientific research".
  - NASA's data catalog's "government-works" label for bsc5p contradicts HEASARC's own note.
- **"Better more stars."** No source to magnitude 8 or 9 with V and B-V is free of ESA content. Even SKY2000 and the USNO
  catalogs take their bright-end magnitudes from Hipparcos and Tycho.
