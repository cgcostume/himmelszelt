// The stars and the Milky Way along every pixel's ray, exposed by the frame's camera, over a background where there is
// one: the frame's layer, or finished for a display as helldunkel's display pass finishes a frame. Requires
// `params.wgsl`, `hz.wgsl`, `frame.wgsl`, `air.wgsl` and `seeing.wgsl` (dunstkreis'), `glare.wgsl`, `whitebalance.wgsl`,
// `tonemap.wgsl` and `vision.wgsl` (helldunkel's) and `stars.wgsl`, and an output binding, `starsOutput(format)`.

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
@group(0) @binding(19) var<uniform> shCamera: HzCamera;

// Display output: the finish of the frame, with alpha 1. Off, the frame's layer: light times the camera's exposure,
// linear and nothing else.
override SH_DISPLAY: bool = true;
// The tone curve, helldunkel's ids: 1 neutral, 2 AgX, 3 Filmic, 4 clip; the display's headroom; dithering for an
// 8-bit target.
override SH_TONE_MAP: u32 = 1u;
override SH_HEADROOM: f32 = 1.0;
override SH_DITHER: bool = false;
// The most a channel of the layer stores, its color kept: 65504 for half floats, 0 for no limit.
override SH_CEILING: f32 = 0.0;
// The light as the eye sees it at night, in display output, by `hdNightVisionBalanced`: the model's id, 0 off, its
// strength and range, as helldunkel's `nightVisionParams` fills `HdNightVision`.
override SH_NIGHT_VISION: u32 = 0u;
override SH_NIGHT_STRENGTH: f32 = 1.0;
override SH_NIGHT_LOW_LOG10: f32 = -1.0;
override SH_NIGHT_DECADES: f32 = 2.0;

// The light of the stars binned into the pixel's tile that reaches the pixel, in cd/m²: each star's core, a Gaussian
// whose exposed peak stops at the knee, and the eye's veil around it, CIE's glare equation of a point source; and
// apart, the finest share of the light beyond the knee, a Gaussian as wide as the spread grid's finest level.
struct ShNear {
    stars: vec3f,
    spread: vec3f,
}

fn shStarsAt(pixel: vec2f, tile: u32) -> ShNear {
    let mask = (1u << shParams.indexBits) - 1u;
    let count = shTileCounts[tile];
    var near = ShNear(vec3f(0.0), vec3f(0.0));
    let spreadShare = shParams.spread * shParams.spreadWeights[0].x;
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
        let coreLight = select(mix(vec3f(splat.brightest), splat.light, splat.core), splat.light, splat.core >= 1.0);
        near.stars = near.stars + coreLight * factor;
        if (splat.core < 1.0 && spreadShare > 0.0) {
            // As bin.comp.wgsl splits it, over the spread's Gaussian in place of the core's.
            let excess = max(splat.light - coreLight * splat.core, vec3f(0.0)) * spreadShare;
            let sigma2 = SH_SPREAD_SIGMA * SH_SPREAD_SIGMA;
            near.spread = near.spread + excess * (splat.peak * splat.sigma * splat.sigma / sigma2 * exp(-0.5 * r2 / sigma2));
        }
    }
    return near;
}

// The deep stars' light at a pixel, in cd/m², taken out of the sums: the pass that fills them need not clear them.
fn shDeepTake(pixel: vec2u) -> vec3f {
    let at = (pixel.y * shSize().x + pixel.x) * 3u;
    let steps = vec3u(shDeepSums[at], shDeepSums[at + 1u], shDeepSums[at + 2u]);
    if (all(steps == vec3u(0u))) {
        return vec3f(0.0);
    }
    shDeepSums[at] = 0u;
    shDeepSums[at + 1u] = 0u;
    shDeepSums[at + 2u] = 0u;
    return vec3f(steps) * (SH_DEEP_STEP / shDisplayExposure());
}

// The spread light at a pixel, in cd/m²: every star's light beyond its knee spread into its spread light, all of it,
// the grid's and `near`, in cd/m², drawn around the stars themselves. With a `spreadKnee` it rises only
// logarithmically towards it, its hue kept, so a brighter star's spread grows wider rather than whiter: a display's
// look, which takes light out of the frame.
fn shSpreadAt(pixel: vec2f, near: vec3f) -> vec3f {
    let uv = (pixel + f32(SH_SPREAD_MARGIN)) / vec2f(shSpreadSize() * SH_SPREAD_SCALE);
    let grid = textureSampleLevel(shSpread, shMilkyWaySampler, uv, 0.0).rgb / SH_SPREAD_STORE;
    let light = grid + near * shDisplayExposure();
    let knee = shParams.spreadKnee;
    let brightest = max(light.r, max(light.g, light.b));
    if (knee <= 0.0 || brightest <= 0.0) {
        return light / shDisplayExposure();
    }
    return light * (knee * log(1.0 + brightest / knee) / (brightest * shDisplayExposure()));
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
    let across = distance(hzCameraRay(shCamera, pixel), hzCameraRay(shCamera, pixel + vec2f(1.0, 0.0)));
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

// The light along a pixel's ray in cd/m², the background not yet added: all of it, of which `stars` are the catalog's
// stars with their spread light, each judged by the eye on its own where night vision is on; and whether the pixel
// sees sky.
struct ShSkyLight {
    all: vec3f,
    stars: vec3f,
    sky: bool,
}

fn shSkyLight(pixel: vec2u) -> ShSkyLight {
    let center = vec2f(pixel) + 0.5;
    let view = hzCameraRay(shCamera, center);
    var color = vec3f(0.0);
    var stars = vec3f(0.0);
    var sky = view.z >= shParams.horizonZ;
    var transmittance = vec3f(1.0);
    var direction = view;
    // A surface keeps its luminance where the air squeezes the sky: the Milky Way is dimmed by the transmittance alone.
    if ((shParams.flags & SH_FLAG_AIR) != 0u) {
        let air = dkAirTowards(shAir, view);
        sky = sky && air.shows;
        transmittance = air.transmittance;
        direction = dkAirTurnedUp(view, -air.bend);
    }
    // Also where the ground hides the sky, so no star's light is left in the sums.
    var deep = vec3f(0.0);
    if ((shParams.flags & SH_FLAG_DEEP) != 0u) {
        deep = shDeepTake(pixel);
    }
    if (sky) {
        if ((shParams.flags & SH_FLAG_STARS) != 0u) {
            let near = shStarsAt(center, shTileOf(pixel));
            stars = near.stars;
            color = color + stars + deep;
            if (shParams.spread > 0.0) {
                let spread = shSpreadAt(center, near.spread);
                stars = stars + spread;
                color = color + spread;
            }
        }
        if ((shParams.flags & SH_FLAG_MILKY_WAY) != 0u) {
            color = color + shMilkyWayAt(direction, center) * transmittance;
        }
    }
    return ShSkyLight(color, stars, sky);
}

// A pixel's light in cd/m² written: times the camera's exposure and over the background, the frame's layer; in display
// output finished as helldunkel's display pass does, white balance and night vision in one step, the tone curve with
// its sRGB encoding, the dither. With night vision the catalog's stars were judged one by one, `shStarSeen`, and only
// the rest is judged here, by the pixel's light.
fn shFinish(pixel: vec2u, light: ShSkyLight) {
    let exposure = shCamera.exposure;
    var background = vec3f(0.0);
    if ((shParams.flags & SH_FLAG_BACKGROUND) != 0u) {
        background = textureLoad(shBackground, vec2i(pixel), 0).rgb;
    }
    if (!SH_DISPLAY) {
        var stored = light.all * exposure + background;
        let most = max(stored.r, max(stored.g, stored.b));
        if (SH_CEILING > 0.0 && most > SH_CEILING) {
            stored = stored * (SH_CEILING / most);
        }
        shOutputStore(pixel, vec4f(stored, 1.0));
        return;
    }
    var color: vec3f;
    if (SH_NIGHT_VISION != HD_NIGHT_VISION_OFF) {
        let vision = HdNightVision(SH_NIGHT_VISION, SH_NIGHT_STRENGTH, SH_NIGHT_LOW_LOG10, SH_NIGHT_DECADES);
        let rest = max(light.all - light.stars, vec3f(0.0)) + background / max(exposure, 1e-30);
        color = (light.stars + hdNightVisionBalanced(rest, shParams.whiteBalance, exposure, vision)) * exposure;
    } else {
        color = hdApplyWhiteBalance(light.all, shParams.whiteBalance) * exposure;
        if ((shParams.flags & SH_FLAG_BACKGROUND) != 0u) {
            color = color + hdApplyWhiteBalance(background, shParams.whiteBalance);
        }
    }
    color = hdToneMap(color, SH_TONE_MAP, SH_HEADROOM);
    if (SH_DITHER) {
        color = clamp(hdDitherBlue(color, pixel, 255.0, shBlueNoise), vec3f(0.0), hdEncodeSrgbExtended(vec3f(SH_HEADROOM), SH_HEADROOM));
    }
    shOutputStore(pixel, vec4f(color, 1.0));
}

@compute @workgroup_size(8, 8, 1)
fn shCompose(@builtin(global_invocation_id) id: vec3u) {
    if (any(id.xy >= shSize())) {
        return;
    }
    shFinish(id.xy, shSkyLight(id.xy));
}
