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
```

## What it does

Not a renderer: you hand it a `GPUDevice` and textures you own, and it records into your command encoder. It takes any
cube map as a plain `GPUTexture`, so it depends on no other package; `@himmelszelt/dunstkreis` writes one of the sky,
and so can anything else.

- **Panoramas.** A cube map laid out as an equirectangular, octahedral, fisheye or sphere map, and the way back.
- **Cube maps.** Made with the right usage and their mip levels, filled from a panorama, given their mip levels, and
  two environments faded into each other by their light.
- **Lighting from an environment.** Diffuse as nine spherical harmonics coefficients (Ramamoorthi & Hanrahan 2001) and
  an irradiance cube map; specular as Karis' split sum (2013): a cube map prefiltered by GGX, one roughness per mip
  level, and a table of GGX's reflectance. `wgsl.lighting` shades with both in one family of functions.
- **Compression.** HDR images to BC6H on the GPU, after Narkowicz's real-time encoder.
- **Files.** Radiance HDR read, to floats or half floats ready to upload, and written.
- **Ground.** An image's ground on a plane, so objects stand on it and a camera moves over it, and its horizon lifted.

## Use

Every pass is made by an async `create*Pass(device, options?)`, compiled without blocking, records with `encode`, says
how many bytes it holds on the GPU with `memoryBytes` and frees them with `destroy()`. Every option is optional. Every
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
texel the mean of the four it covers, in rgba16float or rgba32float. dunstkreis' sky cube takes its levels from it.

`await createCubeFromPanoramaPass(device, { projection, azimuthOffset, cubify, samples, sourceFormat })`, then
`encode(encoder, panorama, cube)`, writes a panorama, rgba16float or rgba32float, into an rgba16float cube map, with its
mip levels if it has them.

`await createEnvironmentBlendPass(device, { aCubified, bCubified, cubify, sourceFormat })`, then
`encode(encoder, a, b, target, { t, scaleA, scaleB })`, fades two cube maps by their light, each scaled first. Every
call keeps its own fade, so several blends, up to 64, can go into one submit. `mixCoefficients(a, b, t)` does the same
for their spherical harmonics coefficients.

`wgsl.cube` holds the layout: `rbCubeDirection` for writing a texel, and, for a cubified cube map, osgHimmel's `cubify`,
`rbSphereFromCube` after petrocket's mapping and its inverse `rbCubeFromSphere` after Nowell's. A cubified cube map's
largest texel spans 4/3 of the smallest one's solid angle, not some 5.2 times.

### Lighting from an environment

`await createIrradiancePass(device, { size, cubified, sourceFormat })`: `encode(encoder, cube)` projects any cube map
onto the nine real spherical harmonics up to order 2 into `sh`, 144 bytes to bind as a uniform or storage buffer, and
writes `irradiance`, a cube map in lux of `size`, 32 by default, computed from them. `readSH()` reads the coefficients
back, and `shIrradiance(sh, normal)` gives the irradiance from them on the CPU.

`await createSpecularPass(device, { size, levels, samples, cubified, sourceFormat, splitSumSize })` makes
`prefiltered`, an rgba16float cube map of `size`, 128 by default, whose mip levels hold roughness evenly from 0, the
mirror, to 1, as many as halve it down to 8 texels; and `splitSum`, a table of GGX's scale and bias to F0 over the
cosine to the eye and the roughness, filled once when the pass is made. `encode(encoder, cube, { level, face })`
filters a cube map into `prefiltered`: all of it, or one mip level or one face, for a sky that moves and is filtered
again over several frames. Its levels read the source alone, so any order works. Give the source its mip levels: each
sample reads it where its texels are as large as the sample's share of the lobe.

`wgsl.lighting` shades with both, binding-free, the textures and the coefficients passed in, roughness perceptual
(alpha its square), directions ENU:

- `rbSHIrradiance(sh, normal)`, lux, and `rbDiffuseLight(sh, normal, albedo)`, what a Lambertian surface sends back.
- `rbSpecularLight(prefiltered, splitSum, sampler, normal, toEye, roughness, f0)`, what a GGX surface sends back, and
  its parts `rbPrefilteredLight`, `rbSplitSum` and `rbSpecularLevel`.

An irradiance cube map is not needed beside the coefficients: it holds what `rbSHIrradiance` gives, as a texture for a
renderer that would rather sample one. Its roughest specular level is no stand-in either, since GGX at roughness 1
is not a cosine lobe.

### Compression

`await createBc6hPass(device, { quality })`, then `encode(encoder, source, target, { layer, level })`, compresses an
rgba16float or rgba32float image to bc6h-rgb-ufloat on the GPU, after Narkowicz's real-time encoder (MIT): mode 11 with
`quality: "fast"`, and by default also the best of the 32 two-line partitions in modes 2 and 6. Negative light becomes 0.
The device needs "texture-compression-bc", and the target, which the caller makes with `COPY_DST`, a size rounded up to a
multiple of 4. A cube map is encoded face by face, `layer` 0 to 5.

### Files

`decodeRgbe(bytes)` gives the pixels of a Radiance HDR file as floats; `decodeRgbe(bytes, { half: true })` as half
float bits in a `Uint16Array`, rounded to the nearest and held at 65504, to upload as rgba16float as they are. It throws
on a file that ends early. `encodeRgbe(pixels, width, height)` gives the bytes of one.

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
blurred evenly rather than in streaks, from levels halved more along u than along v. These five functions are the
ground's API.

## Units and conventions

Directions are ENU (x east, y north, z up); a y-up engine samples a cube map with (x, -z, y). TypeScript takes angles in
degrees (`azimuthOffset`), WGSL in radians, which each function's comment says. Every pass writes light in the units its
source holds, cd/m² for a sky, and irradiance in lux from cd/m². None finishes an image for display, so none takes a
white balance: whoever exposes the image balances it, once, with `@himmelszelt/helldunkel`'s `hdApplyWhiteBalance`,
and the lighting from it stays unbalanced. Exposure and tone curves are helldunkel's.

`@himmelszelt/rundbild/wgsl` holds the binding-free snippets `cube`, `panorama`, `ground` and `lighting`; the passes'
own shaders stay inside. Every identifier is prefixed `rb`/`RB_`, and only the functions and constants the snippets'
docs name are API. Include each snippet once per module.

## Quality and cost

Measured under Dawn (Vulkan) on an RX 7900 XT, timestamps unquantized, medians of 41 runs, from a 512 sky cube with
its mips:

| Specular refresh | 128 | 256 | 512 |
|---|---|---|---|
| all levels and faces, `samples: 16` | 0.058 ms | 0.12 ms | 0.35 ms |
| all levels and faces, 32, the default | 0.070 ms | 0.18 ms | 0.50 ms |
| one face, 32 | 0.040 ms | 0.069 ms | 0.15 ms |
| all levels and faces, 64 | 0.11 ms | 0.30 ms | 0.82 ms |
| memory, cube map and table | 1.0 MiB | 4.0 MiB | 16 MiB |

A cube map's mip levels from a 512 one cost 0.04 ms. Against a brute-force reference, every source texel weighted by
the lobe, a 128 cube from dunstkreis' clear sky with the aureole is off by 0.007 to 0.03 stops on average per level, at
most 0.15; an HDRI with the Sun in it by 0.04 to 0.24 stops on average, its sharpest level glinting with the samples'
pattern where the Sun is: more `samples` take that out, at the cost above.

## Device requirements

WebGPU's default limits. "float32-filterable" filters rgba32float sources, which are otherwise read through a nearest
sampler; "subgroups" makes the sums over a workgroup cheaper; "texture-compression-bc" is needed for BC6H only.

## References

- Ramamoorthi, R., and Hanrahan, P. 2001. An Efficient Representation for Irradiance Environment Maps. SIGGRAPH.
- Karis, B. 2013. Real Shading in Unreal Engine 4. SIGGRAPH course notes, Physically Based Shading in Theory and
  Practice.
- Colbert, M., and Křivánek, J. 2007. GPU-Based Importance Sampling. GPU Gems 3, chapter 20.
- Heitz, E. 2014. Understanding the Masking-Shadowing Function in Microfacet-Based BRDFs. JCGT 3(2).
- Burley, B. 2012. Physically-Based Shading at Disney. SIGGRAPH course notes.
- Duff, T., et al. 2017. Building an Orthonormal Basis, Revisited. JCGT 6(1).
- Narkowicz, K. GPURealTimeBC6H, MIT.
- Nowell, P. Mapping a Cube to a Sphere; petrocket, sphere to cube mapping; Limberger (Müller), D. 2012, osgHimmel.
- three.js GroundedSkybox; Unreal Engine HDRI Backdrop.

## License

MIT. The BC6H encoder is after Narkowicz's GPURealTimeBC6H, MIT, its notice in the shader.

## Development

Part of the [himmelszelt monorepo](https://github.com/cgcostume/himmelszelt). `pnpm build`, `pnpm test`; the WGSL is
tested by executing it via Dawn in-process, `pnpm test:gpu`, since a CI runner has no GPU.
