# @himmelszelt/rundbild

Skies as images: cube maps and panoramas, one laid out as the other, and the diffuse image-based lighting from them, on
WebGPU compute. Not a renderer: you hand it a `GPUDevice` and textures you own, and it records into your command encoder.
It takes any cube map as a plain `GPUTexture`, so it depends on no other package; `@himmelszelt/dunstkreis` can write
one, and so can anything else. Every pass is made by an async `create*`, records with `encode` and frees what it holds
on the GPU with `destroy()`.

Directions are ENU (x east, y north, z up). A y-up engine samples a cube map with (x, -z, y).

## Panoramas

`await createPanoramaPass(device, { projection, format })`, then `encode(encoder, cube, texture)` into mip level 0 of a
2D texture, in the units the cube map holds, `samples` lookups per texel.

- `equirectangular`, as HDRIs are shared, 2:1: north at the left edge, east a quarter in, south in the middle, seen from
  inside, the zenith at the top.
- `octahedral`, the whole sphere in a square.
- `fisheye`, the upper hemisphere azimuthal equidistant in the inscribed circle.
- `sphere`, the sphere map, the whole sphere in the inscribed circle as a mirror ball shows it, equal in area, the nadir
  all round the rim.

The last three have the zenith in the middle, north up and east left, as a sky chart held overhead. Beyond the circle,
alpha 0, the fisheye's texels hold the horizon at their azimuth and the sphere map's the nadir, so a filtered lookup at
the rim blends into what lies there; the fisheye's top left corner texel alone holds the nadir, where `rbFisheyeUv` sends
every direction below the horizon. `azimuthOffset` turns each about the zenith, in degrees, 180 for north in the
equirectangular's middle. The mappings both ways are in `wgsl.panorama`, `rbPanoramaUv` and `rbPanoramaDirection`.

## Cube maps

`await createCubeFromPanoramaPass(device, { projection, cubify, samples })`, then `encode(encoder, panorama, cube)`, an
rgba16float panorama into a cube map, with its mip levels if it has them. For a cube map to hold what an equirectangular
of width W holds, its faces need W/π texels.

`await createEnvironmentBlendPass(device)`, then `encode(encoder, a, b, target, { t, scaleA, scaleB })`, fades two cube
maps by their light, each scaled first. Every call keeps its own fade, so several blends, up to 64, can go into one
submit. `mixCoefficients(a, b, t)` does the same for their spherical harmonics coefficients. Both passes check what
they are given and throw on a texture of another format, shape or usage.

`wgsl.cube` holds the layout: `rbCubeDirection` for writing a texel, and, for a cubified cube map, osgHimmel's `cubify`
after Nowell's mapping, `rbSphereFromCube` and `rbCubeFromSphere`. Its largest texel spans 4/3 of the smallest one's solid
angle, not some 5.2 times.

## Diffuse image-based lighting

`await createIrradiancePass(device, { cubified, sourceFormat })`: `encode(encoder, cube)` projects any cube map onto the
nine real spherical harmonics up to order 2 (Ramamoorthi & Hanrahan 2001), in a buffer to bind as a uniform or storage,
and writes an irradiance cube map from them, 32x32 per face. An rgba32float source is read through a nearest sampler
unless the device has "float32-filterable".

## Compression

`await createBc6hPass(device, { quality })`, then `encode(encoder, source, target, { layer, level })`, compresses an
rgba16float or rgba32float image to bc6h-rgb-ufloat on the GPU, after Narkowicz's real-time encoder (MIT): mode 11 with
`quality: "fast"`, and by default also the best of the 32 two-line partitions in modes 2 and 6. Negative light becomes 0.
The device needs "texture-compression-bc", and the target, which the caller makes with `COPY_DST`, a size rounded up to a
multiple of 4. A cube map is encoded face by face, `layer` 0 to 5.

## Files

`encodeRgbe(pixels, width, height)` gives the bytes of a Radiance HDR file, `decodeRgbe(bytes)` the pixels of one.

## Ground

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
ground's API; the snippet's other `rb` names are internal.

The horizon band of the original thesis and specular image-based lighting follow. Exposure, tone
curves and white balance are `@himmelszelt/helldunkel`'s. Every pass here writes light in the units its source holds and
none finishes an image for display, so none takes a white balance: whoever exposes the image balances it, once, with
helldunkel's `hdApplyWhiteBalance`, and the spherical harmonics and the irradiance stay unbalanced, to light with.

`@himmelszelt/rundbild/wgsl` holds the binding-free snippets `cube`, `panorama` and `ground`; the passes' own shaders
stay inside the package. The WGSL is tested by executing it via Dawn in-process: `pnpm test:gpu`, since a CI runner has
no GPU. Every identifier is prefixed `rb`/`RB_`. Part of the [himmelszelt monorepo](https://github.com/cgcostume/himmelszelt).
