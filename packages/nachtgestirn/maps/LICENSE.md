# Licenses of the maps

The package's code is MIT (`../LICENSE`). The maps in this folder are made from others' data and keep its terms, which
the MIT license does not cover. The scripts that make each file say where its source comes from.

| Files | Source | Terms | Credit |
|---|---|---|---|
| `moon-color-*.webp`, seen and whole | The color map of NASA's [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720) (SVS 4720, December 2025), from the Lunar Reconnaissance Orbiter Camera's wide angle Hapke-normalized mosaic; resized, the seen maps faded past what Earth ever sees | public domain, as NASA's Scientific Visualization Studio releases its media ([NASA's media usage guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)), credit requested | "NASA's Scientific Visualization Studio"; the mosaic "NASA/GSFC/Arizona State University" |
| `moon-height-*.webp`, seen and whole | The CGI Moon Kit's displacement map, from the Lunar Orbiter Laser Altimeter's elevation map at 64 pixels per degree (LOLA, Smith et al. 2010); resized, packed as 16-bit half meters in two channels | public domain, as above | "NASA's Scientific Visualization Studio"; the elevations "NASA/GSFC/LOLA" |
| `moon-roughness-*.webp`, seen and whole (made on request, not shipped) | The median absolute slope at 57 m and the Hurst exponent of Rosenburg et al. (2011), "Global surface slopes and roughness of the Moon from the Lunar Orbiter Laser Altimeter", JGR 116, E02001; LRO LOLA RDR, `extras/fractal`, NASA PDS Geosciences Node | public domain (NASA PDS) | "Rosenburg, M. A. et al. 2011, JGR 116, E02001; NASA PDS Geosciences Node" |

The package ships `moon-color-seen-512.webp`, `moon-color-seen-1k.webp`, `moon-height-seen-512.webp` and
`moon-height-seen-1k.webp`. Every other map is made where the package is installed, by `npx @himmelszelt/nachtgestirn
data`, from the same sources or fetched built from the project's asset mirror.
