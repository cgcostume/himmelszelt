# @himmelszelt/rundbild

Skies as images on WebGPU compute: cube maps and panoramas, one laid out as the other, environments faded into each
other, an image's ground, Radiance HDR files, and the lighting from an environment, diffuse and specular.

## Install

```sh
pnpm add @himmelszelt/rundbild
```

## Quick start

An HDRI as a cube map, and the light from it for a renderer:

```ts
import {
    createCubeFromPanoramaPass,
    createCubeTexture,
    createIrradiancePass,
    createSpecularPass,
    cubeFaceSizeFor,
    decodeRgbe,
} from "@himmelszelt/rundbild";

const { width, height, pixels } = decodeRgbe(await (await fetch("sky.hdr")).arrayBuffer(), { half: true });
const panorama = device.createTexture({
    size: [width, height],
    format: "rgba16float",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
});
device.queue.writeTexture({ texture: panorama }, pixels, { bytesPerRow: width * 8 }, [width, height]);

const cube = createCubeTexture(device, cubeFaceSizeFor(width));
const toCube = await createCubeFromPanoramaPass(device);
const diffuse = await createIrradiancePass(device);
const specular = await createSpecularPass(device);

const encoder = device.createCommandEncoder();
toCube.encode(encoder, panorama, cube);
diffuse.encode(encoder, cube);
specular.encode(encoder, cube);
device.queue.submit([encoder.finish()]);
// Bind diffuse.sh, specular.prefiltered and specular.splitSum, and shade with wgsl.lighting.
// For an HDRI with the Sun in it, createIrradiancePass(device, { convolve: true }) and bind diffuse.irradiance.
```

Half floats hold at most 65504, and a Sun brighter than that is clipped without a word: Poly Haven's Golden Gate Hills
loses 9 % (1K) and 13 % (4K) of its light on level ground. The cube maps here are rgba16float too, so decode such an
HDRI to floats, scale it under the limit and scale the light back where it is shaded.

## What it does

Not a renderer: you hand it a `GPUDevice` and textures you own, and it records into your command encoder. It takes any
cube map as a plain `GPUTexture`, so it depends on no other package; `@himmelszelt/dunstkreis` writes one of the sky,
and so can anything else.

- **Panoramas.** A cube map laid out as an equirectangular, octahedral, fisheye or sphere map, and the way back.
- **Cube maps.** Made with the right usage and their mip levels, filled from a panorama, given their mip levels, and
  two environments faded into each other by their light.
- **Lighting from an environment.** Diffuse as nine spherical harmonics coefficients (Ramamoorthi & Hanrahan 2001) and
  an irradiance cube map, from them or convolved from the environment; specular as Karis' split sum (2013): a cube map
  prefiltered by GGX, one roughness per mip level, and a table of GGX's reflectance, with or without the light scattered
  more than once (Fdez-Agüera 2019). `wgsl.lighting` shades with both in one family of functions.
- **Compression.** HDR images to BC6H on the GPU, after Narkowicz's real-time encoder.
- **Files.** Radiance HDR read, to floats or half floats ready to upload, and written.
- **Ground.** An image's ground on a plane, so objects stand on it and a camera moves over it, and its horizon lifted.

## Use

Every pass is made by an async `create*Pass(device, options?)`, compiled without blocking, records with `encode`, says
how many bytes it holds on the GPU with `memoryBytes` and frees them with `destroy()`, after which every call but
another `destroy()` throws. Every option is optional. Every
`encode` takes `timestampWrites` in its options, at the beginning of its first compute pass and the end of its last.
Each pass checks what it is given and throws on a texture of another format, shape or usage.

### Panoramas

`await createPanoramaPass(device, { projection, format, samples, azimuthOffset, cubified, sourceFormat })`, then
`encode(encoder, cube, texture)` into mip level 0 of a 2D texture, in the units the cube map holds. Equirectangular and
rgba16float by default, 1 lookup per texel.

- `equirectangular`, as HDRIs are shared, 2:1: north at the left edge, east a quarter in, south in the middle, seen from
  inside, the zenith at the top.
- `octahedral`, the whole sphere in a square.
- `fisheye`, the upper hemisphere azimuthal equidistant in the inscribed circle.
- `sphere`, the sphere map, the whole sphere in the inscribed circle as a mirror ball shows it, equal in area, the nadir
  all round the rim.

The last three have the zenith in the middle, north up and east left, as a sky chart held overhead. Beyond the circle,
alpha 0, the fisheye's texels hold the horizon at their azimuth and the sphere map's the nadir, so a filtered lookup at
the rim blends into what lies there; the fisheye's top left corner texel alone holds the nadir, where `rbFisheyeUv` sends
every direction below the horizon. `azimuthOffset` turns each about the zenith, 180 for north in the equirectangular's
middle. The mappings both ways are in `wgsl.panorama`, `rbPanoramaUv` and `rbPanoramaDirection`.

### Cube maps

`createCubeTexture(device, size, { format, mips, usage })` makes one the passes write and read: six layers,
`STORAGE_BINDING | TEXTURE_BINDING`, sampled as a cube, all mip levels by default. For one to hold what an
equirectangular of width W holds, its faces need W/π texels, `cubeFaceSizeFor(W)`.

`await createCubeMipPass(device, { format })`, then `encode(encoder, cube)`, fills levels 1 and down from level 0, each
texel the mean of what it covers above, four texels or, below an odd level such as `cubeFaceSizeFor`'s, three by three
weighted by their shares, in rgba16float or rgba32float. dunstkreis' sky cube takes its levels from it.

`await createCubeFromPanoramaPass(device, { projection, azimuthOffset, cubify, samples, sourceFormat })`, then
`encode(encoder, panorama, cube)`, writes a panorama, rgba16float or rgba32float, into an rgba16float cube map, with its
mip levels if it has them.

`await createEnvironmentBlendPass(device, { aCubified, bCubified, cubify, sourceFormat })`, then
`encode(encoder, a, b, target, { t, scaleA, scaleB })`, fades two cube maps by their light, each scaled first; a source
larger than the target is read at the mip level of the target's texels, so give it its levels. Every call keeps its own
fade, so several blends, up to 64, can go into one submit. `mixCoefficients(a, b, t)` does the same
for their spherical harmonics coefficients.

`wgsl.cube` holds the layout: `rbCubeDirection` for writing a texel, and, for a cubified cube map, osgHimmel's `cubify`,
`rbSphereFromCube` after Nowell's mapping of the cube onto the sphere and its inverse `rbCubeFromSphere` after
petrocket's. A cubified cube map's
largest texel spans at most 4/3 of the smallest one's solid angle, not some 5.2 times.

### Lighting from an environment

`await createIrradiancePass(device, { size, convolve, cubified, sourceFormat })`: `encode(encoder, cube)` projects any
cube map onto the nine real spherical harmonics up to order 2 into `sh`, 144 bytes to bind as a uniform or storage
buffer, and writes `irradiance`, a cube map in lux of `size`, 32 by default: computed from the coefficients, or with
`convolve: true` convolved from the cube map itself, summed into 32 by 32 cells a face, each weighted by its cosine to
the normal from the direction its light comes from on average. `readSH()` reads the coefficients back, and
`shIrradiance(sh, normal)` gives the irradiance from them on the CPU.

`await createSpecularPass(device, { size, levels, quality, samples, cubified, sourceFormat, splitSumSize })` makes
`prefiltered`, an rgba16float cube map of `size`, 128 by default, as many mip levels as halve it down to 8 texels, the
first the mirror and the last roughness 1, and `splitSum`, a table of GGX's scale and bias to F0 over the cosine to the
eye and the roughness, filled once when the pass is made. Read both only through `rbSpecularLevel`,
`rbPrefilteredLight` and `rbSplitSum`: which roughness a level holds and how the table lays out its axes are details
that may improve in a minor release. Today the levels in between halve the roughness of the next, 0.125, 0.25, 0.5 and
1 for 128, since sharp lobes change fastest. `encode(encoder, cube, { level, face })`
filters a cube map into `prefiltered`: all of it, or one mip level or one face, for a sky that moves and is filtered
again over several frames. Its levels read the source alone, so any order works. Give the source its mip levels: each
sample reads it where its texels are as large as the sample's share of the lobe. `quality`, the family's level, sets `samples`:
16, 32, 64 and 128 from "low" to "ultra" (`SPECULAR_SAMPLES`), "medium" by default; `samples` given by hand wins.

`wgsl.lighting` shades with both, binding-free, the textures and the coefficients passed in, roughness perceptual
(alpha its square), directions ENU:

- `rbSHIrradiance(sh, normal)`, lux, and `rbDiffuseLight(sh, normal, albedo)`, what a Lambertian surface sends back;
  from the irradiance cube map `rbCubeIrradiance(irradiance, sampler, normal)` and
  `rbCubeDiffuseLight(irradiance, sampler, normal, albedo)`.
- `rbSpecularLight(prefiltered, splitSum, sampler, normal, toEye, roughness, f0)`, what a GGX surface sends back, and
  its parts `rbPrefilteredLight`, `rbSplitSum` and `rbSpecularLevel`. Single scattering, so a rough metal loses light:
  in a white furnace, two thirds of it at roughness 1.
- `rbSpecularLightMultiscattered(prefiltered, splitSum, sampler, normal, toEye, roughness, f0, irradiance)` gives that
  light back, from the same two maps, after Fdez-Agüera 2019: the rest of the split sum's energy lit by `irradiance`,
  in lux, from either diffuse function. A white furnace comes back whole; the single-scattering part is
  `rbSpecularLight`'s. For a dielectric the paper also takes from its diffuse light what the specular sends back, its
  section 4, which is left to the caller: without it a rough white dielectric is a few percent too bright.

#### Which diffuse light to pick

The nine coefficients for a sky and any environment whose light is spread wide: nine floats, 0.045 ms, off a brute-force
reference by 0.3 to 0.8 % on average on a clear sky, 5 to 6 % at worst. The convolved cube map for an environment with a
small strong light, the Sun in an HDRI: order 2 cannot hold it and rings, off by 7 to 27 % on average and by half to
twice the light at worst, where the Sun is behind the surface; the cube map stays within 0.1 to 0.6 % on average and
4 to 6 % at worst, at the line where the Sun sets on the surface, for 0.13 ms. The coefficients' cube map holds what
`rbSHIrradiance` gives, for a renderer that would rather sample a texture. The roughest specular level is no stand-in
for either, since GGX at roughness 1 is not a cosine lobe.

### Compression

`await createBc6hPass(device, { quality })`, then `encode(encoder, source, target, { layer, level })`, compresses an
rgba16float or rgba32float image to bc6h-rgb-ufloat on the GPU, after Narkowicz's real-time encoder (MIT): mode 11 with
`quality: "fast"`, or "low", the family's name for it, and by default also the best of the 32 two-line partitions in modes 2 and 6. Negative light becomes 0.
The device needs "texture-compression-bc", and the target, which the caller makes with `COPY_DST`, a size rounded up to a
multiple of 4. A cube map is encoded face by face, `layer` 0 to 5.

### Files

`decodeRgbe(bytes)` gives the pixels of a Radiance HDR file as floats; `decodeRgbe(bytes, { half: true })` as half
float bits in a `Uint16Array`, rounded to the nearest and held at 65504, to upload as rgba16float as they are; a Sun
above that is clipped, see the quick start. It reads flat scanlines, run-length encoded ones and Radiance's older runs
of repeated pixels, and throws on a file that ends early. `encodeRgbe(pixels, width, height)`
gives the bytes of one, rounded down as Radiance's own writer rounds, and throws on a value that is not finite.

### Ground

`wgsl.ground` puts an image's ground on a plane, so objects stand on it and a camera moves over it, and lifts its horizon.
`rbGroundedDirection(eye, direction, captureHeight, reach, radius, meets)` lays the image on one smooth surface about
where it was taken: the plane as far as `reach`, a sphere of `radius` for the sky, as three.js' GroundedSkybox and
Unreal's HDRI Backdrop have it, and in between, in every meridian, a bend that leaves the plane level at the reach and
meets the sphere at its slope `meets` radians up, never under the plane and never beyond the sphere. At its longest
reach, `rbGroundedReach(captureHeight, radius, meets)`, the bend is the circle that touches both; a shorter reach draws
it out into a flatter conic, a rational quadratic Bezier curve. `rbGroundedMeets(captureHeight, radius, soft, horizon)`
gives the height for a bend `soft` of the widest, from 0, a hard corner where the plane meets the sphere, to 1, where the
image's horizon meets it, `horizon` radians up as `rbLiftedHorizonDirection` lifts it: as high as the capture point for
a level horizon. Either can be without end, 1e9: under a dome without end the ground falls away past its reach like a
hilltop and the sky stays at infinity, and both together are the plane without bound.
`rbStretchedLods` gives the mip levels along u and v where the ground stretches an equirectangular image, for a lookup
blurred evenly rather than in streaks, from levels halved more along u than along v. `rbGroundedHit` gives what
`rbGroundedDirection` gives and, in w, how far along the ray it meets the surface, for depth and fog over the ground.
These six functions are the ground's API. `groundedMeets` and `groundedReach` give the two constants on the CPU, once a
frame rather than per pixel, in degrees.

## Units and conventions

Directions are ENU (x east, y north, z up); a y-up engine samples a cube map with (x, -z, y). TypeScript takes angles in
degrees (`azimuthOffset`), WGSL in radians, which each function's comment says. Every pass writes light in the units its
source holds, cd/m² for a sky, and irradiance in lux from cd/m². An rgba16float output holds at most 65504: a texel
whose light would exceed it is scaled down until its largest channel is 65504, its color kept, rather than stored as
infinity or clipped channel by channel. That is the irradiance of an environment above about 20,850 cd/m², or an
rgba32float source or a blend's scale beyond it; an rgba32float panorama keeps the light as it is. None finishes an
image for display, so none takes a white balance: whoever exposes the image balances it, once, with
`@himmelszelt/helldunkel`'s `hdApplyWhiteBalance`, and the lighting from it stays unbalanced. Exposure and tone curves
are helldunkel's.

`@himmelszelt/rundbild/wgsl` holds the binding-free snippets `cube`, `panorama`, `ground` and `lighting`; the passes'
own shaders stay inside. Every identifier is prefixed `rb`/`RB_`, and only the functions and constants the snippets'
docs name are API. Include each snippet once per module.

## Quality and cost

Measured under Dawn (Vulkan) on an RX 7900 XT, timestamps unquantized, medians of 41 runs, interleaved, from a 512 sky
cube with its mips, each refresh on its own after the GPU idled, as when a sky changes now and then. Under a renderer
that keeps the GPU busy it clocks up, and the same work takes about half: see the tiers below.

| Specular refresh | 128 | 256 | 512 |
|---|---|---|---|
| all levels and faces, `samples: 16` | 0.050 ms | 0.097 ms | 0.24 ms |
| all levels and faces, 32, the default | 0.072 ms | 0.20 ms | 0.46 ms |
| one face, 32 | 0.043 ms | 0.058 ms | 0.088 ms |
| all levels and faces, 64 | 0.11 ms | 0.44 ms | 0.93 ms |
| memory, cube map and table | 1.0 MiB | 4.0 MiB | 16 MiB |

A cube map's mip levels from a 512 one cost 0.04 ms. Against a brute-force reference, every source texel weighted by
the lobe, read where the lighting snippet reads it, at roughness 0.06 to 0.9, between levels too: a cube of 128 from
dunstkreis' clear sky with the aureole is off by 0.006 to 0.037 stops on average, an overcast HDRI by 0.007 to 0.05,
five with the Sun in them, half floats from 1K and 2K files, by 0.04 to 0.27 with the default 32 samples and 0.03 to
0.25 with 128. Between two levels, at roughness 0.35 and 0.7, more samples hardly help: there the error is the blend of
two lobes, 0.1 to 0.27 stops. Those are means. The worst texels lie near the Sun, where single samples land on it and
its sharp levels glint with the samples' pattern: within 60° of the Sun of Golden Gate Hills, a 256 cube from the 1K
file prefiltered at 128, up to 1.5 stops at roughness 0.125 with the default 32 samples, 0.9 to 1.0 with 128 and 0.6 to
0.7 with 512, and 0.7, 0.5 and 0.4 at roughness 0.25. More `samples` make the glints fainter, at the cost above; they do
not remove them. Levels spread evenly in roughness were off by about twice the mean below roughness 0.4, 0.26 stops at
0.1; above 0.6, where the lobes are wide and the light smooth, by up to half as much.

The split-sum table of 32 texels, read bilinearly, is within 0.5 % of the integral for cosines to the eye above 0.15,
1.3 % from 0.05 to 0.15 and 10 % below, the outermost quarter percent of a sphere's disc; 64 texels are no better
there.

| Irradiance refresh, from a sky of 128, 256 or 512 | 16 | 32, the default |
|---|---|---|
| from the coefficients | | 0.045 ms |
| convolved | 0.11 ms | 0.13 ms |
| convolved, from 512 without its mip levels | | 0.28 ms |
| memory, `sh` and cube map | 16 KiB | 64 KiB |

`convolve` holds 192 KiB more, its cells. The source's size makes no difference while it has its mip levels. Against
brute force over every texel of the source, mean and worst over 1024 to 4096 normals, at 32:

| Environment | coefficients | convolved |
|---|---|---|
| a clear sky, 64 | 0.29 %, 5.1 % | 0.04 %, 0.35 % |
| dunstkreis' clear sky with the aureole, 512 | 0.82 %, 5.9 % | 0.07 %, 0.2 % |
| a sky with a Sun 2° across 8000 times as bright, 64 | 27 %, 210 % | 0.10 %, 5.9 % |
| a sky with a Sun 0.53° across 30000 times as bright, 512 | 7.0 %, 51 % | 0.19 %, 4.3 % |
| an HDRI with the Sun in it, Golden Gate Hills, 512 | 13 %, 59 % | 0.60 %, 4.2 % |

The convolved cube map's worst lies where the Sun sets on the surface and its texels blend across that line; one of 16
doubles it.

BC6H holds a cube map in an eighth of rgba16float's memory, encoded on the GPU: a 512 prefiltered cube map, all 7
levels and faces, 2.0 MiB against 16 MiB, takes 0.53 ms with `quality: "fast"` and 4.1 ms with "high".

| Tier | What a change of the environment costs | GPU idled before | GPU busy | Memory |
|---|---|---|---|---|
| sparse | the nine coefficients alone | 0.045 ms | 0.021 ms | 64 KiB |
| full | the coefficients, a specular refresh at 512 and its BC6H, "high" | 4.6 ms | 2.5 ms | 18.3 MiB |

In the full tier BC6H takes nine tenths of the time; "fast" brings it to 1.0 ms and 0.58 ms, the default specular size
of 128 without BC6H to 0.11 ms and 0.05 ms. A refresh can be spread over frames by level and face. Measured twice, with
the GPU 11 to 15 % and 1 % busy before the runs: the idled column agreed within 3 %, the busy one within 20 %. The
desktop was in use both times, so they stay provisional until rerun on an idle machine.

## Device requirements

WebGPU's default limits. "float32-filterable" filters rgba32float sources, which are otherwise read through a nearest
sampler; "subgroups" makes the sums over a workgroup cheaper; "texture-compression-bc" is needed for BC6H only.
`rundbildRequirements({ textureSize, bc6h }, adapter)` gives the features and limits to ask `requestDevice` for: the
optional features where the adapter has them, BC6H's when asked, every limit within the defaults up to 8192 texels.

## References

- Ramamoorthi, R., and Hanrahan, P. 2001. An Efficient Representation for Irradiance Environment Maps. SIGGRAPH.
- Fdez-Agüera, C. J. 2019. A Multiple-Scattering Microfacet Model for Real-Time Image-based Lighting. JCGT 8(1).
- Karis, B. 2013. Real Shading in Unreal Engine 4. SIGGRAPH course notes, Physically Based Shading in Theory and
  Practice.
- Colbert, M., and Křivánek, J. 2007. GPU-Based Importance Sampling. GPU Gems 3, chapter 20.
- Walter, B., Marschner, S. R., Li, H., and Torrance, K. E. 2007. Microfacet Models for Refraction through Rough
  Surfaces. Eurographics Symposium on Rendering (GGX).
- Heitz, E. 2014. Understanding the Masking-Shadowing Function in Microfacet-Based BRDFs. JCGT 3(2).
- Schlick, C. 1994. An Inexpensive BRDF Model for Physically-based Rendering. Computer Graphics Forum 13(3).
- Hammersley, J. M. 1960. Monte Carlo Methods for Solving Multivariable Problems. Annals of the New York Academy of
  Sciences 86.
- Burley, B. 2012. Physically-Based Shading at Disney. SIGGRAPH course notes.
- Duff, T., et al. 2017. Building an Orthonormal Basis, Revisited. JCGT 6(1).
- Narkowicz, K. 2015. GPURealTimeBC6H, MIT; and the format as Microsoft's Direct3D 11 documentation specifies it,
  "BC6H Format".
- Nowell, P. 2005. Mapping a Cube to a Sphere. Math Proofs (blog).
- Peterson, A. (petrocket) 2010. Sphere to Cube Mapping. Blog post and Stack Overflow question 2656899.
- Limberger (Müller), D. 2012. osgHimmel.
- Engelhardt, T., and Dachsbacher, C. 2008. Octahedron Environment Maps. Vision, Modeling, and Visualization.
- Miller, G. S., and Hoffman, C. R. 1984. Illumination and Reflection Maps. SIGGRAPH course notes.
- Roberts, M. 2018. The Unreasonable Effectiveness of Quasirandom Sequences (the R2 sequence).
- Vogel, H. 1979. A Better Way to Construct the Sunflower Head. Mathematical Biosciences 44; González, Á. 2010.
  Measurement of Areas on a Sphere Using Fibonacci and Latitude-Longitude Lattices. Mathematical Geosciences 42.
- Driscoll, R. 2012. Cubemap Texel Solid Angle. Blog post.
- W3C. WebGPU, the "cube" texture view dimension: the order and orientation of a cube map's faces.
- Ward, G. 1991. Real Pixels. Graphics Gems II; and Radiance's note "The RADIANCE Picture File Format" and its
  `color.c`, the RGBE encoding and both run-length schemes.
- three.js GroundedSkybox; Unreal Engine HDRI Backdrop.

## License

MIT. The BC6H encoder is after Narkowicz's GPURealTimeBC6H, MIT, its notice in `LICENSE` and in the shader.

## Development

Part of the [himmelszelt monorepo](https://github.com/cgcostume/himmelszelt). `pnpm build`, `pnpm test`; the WGSL is
tested by executing it via Dawn in-process, `pnpm test:gpu`, since a CI runner has no GPU.
