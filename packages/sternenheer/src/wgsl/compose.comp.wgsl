// The stars and the Milky Way along every pixel's ray, over a background in cd/m² where there is one, then exposed and
// tone mapped like dunstkreis' sky, or left linear. Requires `params.wgsl`, `camera.wgsl`, `air.wgsl` and
// `seeing.wgsl` (dunstkreis'), `glare.wgsl`, `whitebalance.wgsl`, `tonemap.wgsl` and `vision.wgsl` (helldunkel's) and
// `stars.wgsl`, and an output binding, `starsOutput(format)`.

@group(0) @binding(0) var<uniform> shParams: ShParams;
@group(0) @binding(1) var<storage, read> shCatalog: array<u32>;
@group(0) @binding(2) var<storage, read> shSplats: array<ShSplat>;
// Per tile how many stars reach it, and the stars: their indices where they all fit, else the brightest, keyed.
@group(0) @binding(3) var<storage, read> shTileCounts: array<u32>;
@group(0) @binding(4) var<storage, read> shTileEntries: array<u32>;
@group(0) @binding(5) var shMilkyWay: texture_2d<f32>;
@group(0) @binding(6) var shMilkyWaySampler: sampler;
@group(0) @binding(7) var shBackground: texture_2d<f32>;
// The spread light, the finest level of their grid added up, `spread.comp.wgsl`.
@group(0) @binding(8) var shSpread: texture_2d<f32>;
// Named by `stars.wgsl`, read by the other passes only.
@group(0) @binding(12) var<storage, read> shFaint: array<u32>;
@group(0) @binding(13) var<storage, read> shFaintColors: array<vec4f>;
// The deep stars' light per pixel, exposed, three channels in steps of `SH_DEEP_STEP`: `shDeepSplat` sums them, and
// reading them here empties them for the next frame.
@group(0) @binding(14) var<storage, read_write> shDeepSums: array<u32>;
// The air table, dunstkreis' `airTable`, read where the flags say so.
@group(0) @binding(15) var shAir: texture_2d<f32>;
// helldunkel's blue noise, read with SH_DITHER.
@group(0) @binding(16) var shBlueNoise: texture_2d<f32>;
// What the Milky Way's map is multiplied by per cell of the sky, `cells.comp.wgsl`, with a border of one cell; a
// single texel of 1 where the map is drawn as it is.
@group(0) @binding(18) var shMilkyWayFactors: texture_2d<f32>;

// The tone curve, as dunstkreis' sky pass numbers them: 0 none, the exposed luminance linear, 1 neutral, 2 AgX,
// 3 Filmic, 4 clip; the display's headroom; dithering for an 8-bit target.
override SH_TONE_MAP: u32 = 1u;
override SH_HEADROOM: f32 = 1.0;
override SH_DITHER: bool = true;
// Whether a background is bound; without one the stars' light alone is written, to add.
override SH_BACKGROUND: bool = true;
// The composed light as the eye sees it at night, with a background, by `hdNightVision`: the model's id, 0 off, its
// strength and range, as helldunkel's `nightVisionParams` fills `HdNightVision`.
override SH_NIGHT_VISION: u32 = 0u;
override SH_NIGHT_STRENGTH: f32 = 1.0;
override SH_NIGHT_LOW_LOG10: f32 = -1.0;
override SH_NIGHT_DECADES: f32 = 2.0;

// The light of the stars binned into the pixel's tile that reaches the pixel, in cd/m²: each star's core, a Gaussian
// whose exposed peak stops at the knee, and the eye's veil around it, CIE's glare equation of a point source.
fn shStarsAt(pixel: vec2f, tile: u32) -> vec3f {
    let mask = (1u << shParams.indexBits) - 1u;
    let count = shTileCounts[tile];
    var sum = vec3f(0.0);
    for (var k = 0u; k < min(count, shParams.capacity); k = k + 1u) {
        let entry = shTileEntries[tile * shParams.capacity + k];
        let splat = shSplats[select(entry, mask - (entry & mask), count > shParams.capacity)];
        let d = pixel - splat.pixel;
        let r2 = dot(d, d);
        if (r2 > splat.radius * splat.radius) {
            continue;
        }
        var factor = splat.core * splat.peak * exp(-0.5 * r2 / (splat.sigma * splat.sigma));
        if (shParams.glare > 0.0) {
            factor = factor + shParams.glare * hdVeilingGlare(sqrt(r2) * shParams.screenDegreesPerPixel, 30.0, 1.0);
        }
        sum = sum + splat.light * factor;
    }
    return sum;
}

// The deep stars' light at a pixel, in cd/m², taken out of the sums: the pass that fills them need not clear them.
fn shDeepTake(pixel: vec2u) -> vec3f {
    let at = (pixel.y * shParams.width + pixel.x) * 3u;
    let steps = vec3u(shDeepSums[at], shDeepSums[at + 1u], shDeepSums[at + 2u]);
    if (all(steps == vec3u(0u))) {
        return vec3f(0.0);
    }
    shDeepSums[at] = 0u;
    shDeepSums[at + 1u] = 0u;
    shDeepSums[at + 2u] = 0u;
    return vec3f(steps) * (SH_DEEP_STEP / shParams.displayExposure);
}

// The spread light at a pixel, in cd/m²: every star's light beyond its knee spread into its spread light, shown rising only
// logarithmically towards the spread's knee, its hue kept, so a brighter star's spread grows wider rather than whiter.
fn shSpreadAt(pixel: vec2f) -> vec3f {
    let uv = (pixel + f32(SH_SPREAD_MARGIN)) / vec2f(shSpreadSize() * SH_SPREAD_SCALE);
    let light = textureSampleLevel(shSpread, shMilkyWaySampler, uv, 0.0).rgb;
    let brightest = max(light.r, max(light.g, light.b));
    if (brightest <= 0.0) {
        return vec3f(0.0);
    }
    return light * (SH_SPREAD_KNEE * log(1.0 + brightest / SH_SPREAD_KNEE) / (brightest * shParams.displayExposure));
}

// Where a J2000 equatorial unit vector lies in pbrt's octahedral equal-area square, 0 to 1: EqualAreaSphereToSquare.
fn shEqualArea(d: vec3f) -> vec2f {
    let a = abs(d);
    let r = sqrt(max(1.0 - a.z, 0.0));
    let big = max(a.x, a.y);
    var phi = select(atan(min(a.x, a.y) / big) * (2.0 / SH_PI), 0.0, big == 0.0);
    if (a.x < a.y) {
        phi = 1.0 - phi;
    }
    var uv = vec2f(r - phi * r, phi * r);
    if (d.z < 0.0) {
        uv = 1.0 - uv.yx;
    }
    return select(uv, -uv, d.xy < vec2f(0.0)) * 0.5 + 0.5;
}

// The Milky Way's light along a true direction: the map, in J2000 equatorial coordinates with right ascension
// increasing to the left, as NASA's Deep Star Maps lay it out, times what a texel stands for and the factor of its cell
// of the sky. Read from the mipmap level whose texels span what the pixel does along the meridians, where plate carrée
// keeps its scale.
fn shMilkyWayAt(direction: vec3f, pixel: vec2f) -> vec3f {
    let equatorial = transpose(shParams.skyRotation) * direction;
    let rightAscension = atan2(equatorial.y, equatorial.x);
    let declination = asin(clamp(equatorial.z, -1.0, 1.0));
    let uv = vec2f(fract(0.5 - rightAscension / (2.0 * SH_PI)), (0.5 * SH_PI - declination) / SH_PI);
    let across = distance(shPixelRay(pixel), shPixelRay(pixel + vec2f(1.0, 0.0)));
    let level = log2(max(across * f32(textureDimensions(shMilkyWay).y) / SH_PI, 1e-6));
    var light = textureSampleLevel(shMilkyWay, shMilkyWaySampler, uv, level).rgb;
    if (shParams.milkyWayStops > 0.0) {
        // Each channel's logarithm, read between the texels in stops; the darkest step is black.
        light = select(exp2((light - 1.0) * shParams.milkyWayStops), vec3f(0.0), light <= vec3f(0.0));
    }
    let cells = f32(textureDimensions(shMilkyWayFactors).x);
    let at = (shEqualArea(equatorial) * (cells - 2.0) + 1.0) / cells;
    let factor = textureSampleLevel(shMilkyWayFactors, shMilkyWaySampler, at, 0.0).r;
    return light * (shParams.milkyWayLuminance * shParams.milkyWay * factor);
}

// The tile a pixel's stars are binned into.
fn shTileOf(pixel: vec2u) -> u32 {
    return (pixel.y / shParams.tileSize) * shParams.tilesX + pixel.x / shParams.tileSize;
}

// The light along a pixel's ray in cd/m², the background not yet added, and 1 where the pixel sees sky, else 0.
fn shSkyLight(pixel: vec2u) -> vec4f {
    let center = vec2f(pixel) + 0.5;
    let view = shPixelRay(center);
    var color = vec3f(0.0);
    var sky = view.z >= shParams.horizonZ && dot(view, shParams.occluder.xyz) < shParams.occluder.w;
    var transmittance = vec3f(1.0);
    var direction = view;
    // A surface keeps its luminance where the air squeezes the sky: the Milky Way is dimmed by the transmittance alone.
    if ((shParams.flags & SH_FLAG_AIR) != 0u) {
        let air = dkAirTowards(shAir, view);
        sky = sky && air.shows;
        transmittance = air.transmittance;
        direction = dkAirTurnedUp(view, -air.bend);
    }
    // Also where the ground or the Moon hides the sky, so no star's light is left in the sums.
    var deep = vec3f(0.0);
    if ((shParams.flags & SH_FLAG_DEEP) != 0u) {
        deep = shDeepTake(pixel);
    }
    if (sky) {
        if ((shParams.flags & SH_FLAG_STARS) != 0u) {
            color = color + shStarsAt(center, shTileOf(pixel)) + deep;
            if (shParams.spread > 0.0) {
                color = color + shSpreadAt(center);
            }
        }
        if ((shParams.flags & SH_FLAG_MILKY_WAY) != 0u) {
            color = color + shMilkyWayAt(direction, center) * transmittance;
        }
    }
    return vec4f(color, select(0.0, 1.0, sky));
}

// The background under `color`, then the eye at night, the white balance, the exposure and the tone curve, written.
fn shFinish(pixel: vec2u, light: vec3f) {
    var color = light;
    var alpha = 0.0;
    if (SH_BACKGROUND) {
        color = color + textureLoad(shBackground, vec2i(pixel), 0).rgb;
        alpha = 1.0;
        if (SH_NIGHT_VISION != HD_NIGHT_VISION_OFF) {
            let vision = HdNightVision(SH_NIGHT_VISION, SH_NIGHT_STRENGTH, SH_NIGHT_LOW_LOG10, SH_NIGHT_DECADES);
            color = hdNightVision(color, shParams.exposure, vision);
        }
    }
    color = hdApplyWhiteBalance(color, shParams.whiteBalance) * shParams.exposure;
    if (SH_TONE_MAP != 0u) {
        color = hdToneMap(color, SH_TONE_MAP, SH_HEADROOM);
        if (SH_DITHER) {
            color = clamp(hdDitherBlue(color, pixel, 255.0, shBlueNoise), vec3f(0.0), hdEncodeSrgbExtended(vec3f(SH_HEADROOM), SH_HEADROOM));
        }
    }
    shOutputStore(pixel, vec4f(color, alpha));
}

@compute @workgroup_size(8, 8, 1)
fn shCompose(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= shParams.width || id.y >= shParams.height) {
        return;
    }
    shFinish(id.xy, shSkyLight(id.xy).rgb);
}
