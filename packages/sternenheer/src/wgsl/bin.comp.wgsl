// Every star of the catalog onto the target: where it shows, lifted by the air, how bright, dimmed by it and
// twinkling, how wide its image is, and into which tiles of the target it reaches, so the compose pass sums only the
// stars near each pixel; and the light beyond a star's knee into the spread grid. Three steps: `shBin` draws each
// star's image and counts the stars per tile, `shTilePrepare` empties the tiles more reach than one holds, and
// `shTilePlace` puts each star into its tiles, a full one keeping its brightest. The deep stars, by the million, go
// into no tile: `shDeepSplat` adds each one's light to the pixels around it. Requires `params.wgsl`, `hz.wgsl`,
// `frame.wgsl`, `air.wgsl` and `seeing.wgsl` (dunstkreis'), `glare.wgsl`, `whitebalance.wgsl` and `vision.wgsl`
// (helldunkel's) and `stars.wgsl`.

@group(0) @binding(0) var<uniform> shParams: ShParams;
@group(0) @binding(1) var<storage, read> shCatalog: array<u32>;
@group(0) @binding(2) var<storage, read_write> shSplats: array<ShSplat>;
// Per tile how many stars reach it, and the stars: their indices where they all fit, else the brightest, brightest
// first, each a key, the star's brightness in the high bits and its index counted down in the low `indexBits`, 0 for
// an empty slot. And per tile how many have been placed.
@group(0) @binding(3) var<storage, read_write> shTileCounts: array<atomic<u32>>;
@group(0) @binding(4) var<storage, read_write> shTileEntries: array<atomic<u32>>;
@group(0) @binding(12) var<storage, read_write> shTilePlaced: array<atomic<u32>>;
// The spread grid's finest level, three floats a texel as bits, summed atomically: `spread.comp.wgsl` spreads it.
@group(0) @binding(5) var<storage, read_write> shSpreadSums: array<atomic<u32>>;
// The faint stars, packed, and the colors of their color indices.
@group(0) @binding(6) var<storage, read> shFaint: array<u32>;
@group(0) @binding(7) var<storage, read> shFaintColors: array<vec4f>;
// The deep stars, in blocks of 64, full or compact as the faint ones; the blocks to draw, those of the cells in view; and the
// target's pixels, three channels each, summed atomically in steps of `SH_DEEP_STEP`: the compose pass reads them.
@group(0) @binding(8) var<uniform> shDeep: ShDeep;
@group(0) @binding(9) var<storage, read> shDeepStars: array<u32>;
@group(0) @binding(10) var<storage, read> shDeepBlocks: array<u32>;
@group(0) @binding(11) var<storage, read_write> shDeepSums: array<atomic<u32>>;
// The air table, dunstkreis' `airTable`, read where the flags say so.
@group(0) @binding(15) var shAir: texture_2d<f32>;
// The frame's camera, and the frame's own points of light, drawn after the stars.
@group(0) @binding(19) var<uniform> shCamera: HzCamera;
@group(0) @binding(20) var<uniform> shPoints: ShPoints;

// Display output with night vision: each star judged by its own light, `shStarSeen`. The model's id, 0 off, its
// strength and range, as helldunkel's `nightVisionParams` fills `HdNightVision`.
override SH_NIGHT_VISION: u32 = 0u;
override SH_NIGHT_STRENGTH: f32 = 1.0;
override SH_NIGHT_LOW_LOG10: f32 = -1.0;
override SH_NIGHT_DECADES: f32 = 2.0;

// The width of the eye's point spread at night, its standard deviation in radians: an arcminute.
const SH_EYE_SIGMA: f32 = 2.908882e-4;

// A star's light in lux as the eye at night sees it, white balanced: judged by the luminance its own light has over
// the eye's point spread, before any knee holds it to display white and whatever the image's zoom or size. So a bright
// star keeps its cones and its color at any exposure, and a faint one goes to the rods.
fn shStarSeen(light: vec3f) -> vec3f {
    let perLux = 1.0 / (2.0 * SH_PI * SH_EYE_SIGMA * SH_EYE_SIGMA);
    let vision = HdNightVision(SH_NIGHT_VISION, SH_NIGHT_STRENGTH, SH_NIGHT_LOW_LOG10, SH_NIGHT_DECADES);
    return hdNightVisionBalanced(light * perLux, shParams.whiteBalance, shDisplayExposure(), vision) / perLux;
}

// Adds to a float kept as bits: exchanged until no other star got in between.
fn shSpreadAdd(at: u32, value: f32) {
    var old = atomicLoad(&shSpreadSums[at]);
    loop {
        let result = atomicCompareExchangeWeak(&shSpreadSums[at], old, bitcast<u32>(bitcast<f32>(old) + value));
        if (result.exchanged) {
            break;
        }
        old = result.old_value;
    }
}

// A star's excess light into the four texels of the finest level around it, by their shares, so its spread light moves
// smoothly.
fn shSpreadSplat(pixel: vec2f, light: vec3f) {
    let size = shSpreadSize();
    let at = (pixel + f32(SH_SPREAD_MARGIN)) / f32(SH_SPREAD_SCALE) - 0.5;
    let base = floor(at);
    let share = at - base;
    for (var k = 0u; k < 4u; k = k + 1u) {
        let offset = vec2f(f32(k & 1u), f32(k >> 1u));
        let texel = vec2i(base + offset);
        if (any(texel < vec2i(0)) || any(texel >= vec2i(size))) {
            continue;
        }
        let weight = mix(1.0 - share.x, share.x, offset.x) * mix(1.0 - share.y, share.y, offset.y);
        let index = (u32(texel.y) * size.x + u32(texel.x)) * 3u;
        for (var c = 0u; c < 3u; c = c + 1u) {
            shSpreadAdd(index + c, light[c] * weight);
        }
    }
}

// A star's image on the target: where it shows, lifted by the air, its light dimmed by it and twinkling, how wide its
// core is and how far it is drawn. The light beyond the knee goes into the spread grid here. `illuminance` is its light
// above the air in lux, `color` its share per channel; `seed` tells the stars apart for the twinkling, which
// `twinkles` leaves out for a planet's disc.
struct ShImage {
    shown: bool,
    pixel: vec2f,
    sigma: f32,
    // The radius in pixels at which the exposed image falls to the threshold, 0 where it never reaches it, and by how
    // many times its peak passes the threshold.
    radius: f32,
    ratio: f32,
    // The core's light in lux per channel and the star's before the knee, the luminance at its center per lux, the
    // pixels a steradian spans there, and the share the knee leaves it; the star's whole light in its brightest
    // channel, before the knee, and as a luminance, and what its spread light shows of it.
    light: vec3f,
    full: vec3f,
    peak: f32,
    pixelsPerSteradian: f32,
    core: f32,
    brightest: f32,
    whole: f32,
    spread: f32,
    // The light of the spread's finest share, which is drawn around the star, in lux per channel, and by how many times
    // its exposed peak passes the threshold.
    spreadLight: vec3f,
    spreadRatio: f32,
}

fn shStarImage(seed: u32, illuminance: f32, trueDirection: vec3f, color: vec3f, twinkles: bool) -> ShImage {
    var image: ShImage;
    image.shown = false;
    var direction = trueDirection;
    // What reaches the eye of the light above the air: a point's is squeezed thinner where the air flattens the sky.
    var through = vec3f(1.0);
    if ((shParams.flags & SH_FLAG_AIR) != 0u) {
        direction = dkAirLifted(shAir, trueDirection);
        let air = dkAirTowards(shAir, direction);
        if (!air.shows) {
            return image;
        }
        through = air.transmittance * air.dilution;
        if (twinkles && (shParams.flags & SH_FLAG_TWINKLE) != 0u) {
            through = through * dkScintillation(shParams.seeing, air, seed, shParams.time);
        }
    }
    if (direction.z < shParams.horizonZ) {
        return image;
    }
    let projected = hzCameraProject(shCamera, direction);
    if (projected.z <= 0.0) {
        return image;
    }
    let pixel = projected.xy;
    // Nothing of a star this far outside the target reaches it, nor its spread light, which the grid's margin bounds.
    let reach = max(shParams.maxRadius, f32(SH_SPREAD_MARGIN + 2u * SH_SPREAD_SCALE));
    if (any(pixel < vec2f(-reach)) || any(pixel > shCamera.size + reach)) {
        return image;
    }
    var light = illuminance * shParams.starLight * color * through;
    let pixelsPerSteradian = shPixelsPerSteradian(direction, pixel);
    // The core's width in pixels: the point spread's, at least a little over half a pixel, so no star falls between
    // pixels. On the sky it narrows as the view zooms in, and the star brightens, as it does in a telescope.
    let sigma = max(shParams.psfPixels, 0.6);
    if (SH_NIGHT_VISION != HD_NIGHT_VISION_OFF) {
        light = shStarSeen(light);
    }
    // Over the solid angle the image covers, so the pixels' luminance times their solid angles adds up to the light.
    let peak = pixelsPerSteradian / (2.0 * SH_PI * sigma * sigma);
    let brightest = max(max(light.r, light.g), light.b);
    // The core stays a point: its exposed peak stops at the knee, and whitens as far as it would pass it, as the eye's
    // or a sensor's channels saturate. The light beyond it, which keeps the star's color, goes into the spread grid, a
    // point of light there that `spread.comp.wgsl` widens into the point spread's profile, its share `spread` of it.
    let displayExposure = shDisplayExposure();
    let exposedPeak = brightest * peak * displayExposure;
    let core = min(1.0, shParams.knee / max(exposedPeak, 1e-30));
    let coreLight = mix(vec3f(brightest), light, core);
    var spread = 0.0;
    var spreadLight = vec3f(0.0);
    var spreadRatio = 0.0;
    if (core < 1.0 && shParams.spread > 0.0) {
        let excess = max(light - coreLight * core, vec3f(0.0)) * shParams.spread;
        spread = dot(excess, SH_LUMINANCE);
        spreadLight = excess * shParams.spreadWeights[0].x;
        let spreadPeak = pixelsPerSteradian / (2.0 * SH_PI * SH_SPREAD_SIGMA * SH_SPREAD_SIGMA);
        spreadRatio = max(spreadLight.r, max(spreadLight.g, spreadLight.b)) * spreadPeak * displayExposure / shParams.threshold;
        // Exposed, over the pixels: the Gaussian's peak times its area, in units of display white times pixels.
        let exposed = excess * (peak * displayExposure * 2.0 * SH_PI * sigma * sigma);
        shSpreadSplat(pixel, exposed / f32(SH_SPREAD_SCALE * SH_SPREAD_SCALE));
    }
    // Cut where the exposed image falls below the threshold: the core's Gaussian radius there.
    let ratio = exposedPeak * core / shParams.threshold;
    var radius = 0.0;
    if (ratio > 1.0) {
        radius = sigma * sqrt(2.0 * log(ratio));
    }
    image.shown = true;
    image.pixel = pixel;
    image.sigma = sigma;
    image.radius = radius;
    image.ratio = ratio;
    image.light = coreLight;
    image.full = light;
    image.peak = peak;
    image.pixelsPerSteradian = pixelsPerSteradian;
    image.core = core;
    image.brightest = brightest;
    image.whole = dot(light, SH_LUMINANCE);
    image.spread = spread;
    image.spreadLight = spreadLight;
    image.spreadRatio = spreadRatio;
    return image;
}

// A star's key in a tile: brighter stars larger, the high bits a float's exponent and the top of its mantissa, and of
// two alike the earlier in the catalog, by the index counted down in the low bits. Never 0, the empty slot's.
fn shTileKey(i: u32, light: f32) -> u32 {
    let mask = (1u << shParams.indexBits) - 1u;
    let brightness = bitcast<u32>(max(light, 1e-37)) >> (shParams.indexBits - 1u);
    return max((brightness << shParams.indexBits) | (mask - i), 1u);
}

// Keeps a full tile's brightest stars, brightest first, whichever order the invocations come in. The slots are sorted
// at every moment, as each one only grows: a star skips the brighter ones by halving, among no more than the stars
// placed before it, then takes its place, and each slot it passes keeps the brighter of the two and hands the other
// on, until one lands in an empty slot or falls off the end. So the tile holds the same stars every time.
fn shTileInsert(tile: u32, key: u32) {
    let base = tile * shParams.capacity;
    var low = 0u;
    var high = min(atomicAdd(&shTilePlaced[tile], 1u), shParams.capacity);
    while (low < high) {
        let middle = (low + high) / 2u;
        if (atomicLoad(&shTileEntries[base + middle]) > key) {
            low = middle + 1u;
        } else {
            high = middle;
        }
    }
    var carried = key;
    for (var slot = low; slot < shParams.capacity; slot = slot + 1u) {
        let old = atomicMax(&shTileEntries[base + slot], carried);
        if (old == 0u) {
            break;
        }
        carried = min(old, carried);
    }
}

// The tiles a star's image reaches: the first and the last column and row.
fn shTilesOf(pixel: vec2f, radius: f32) -> vec4u {
    let tile = f32(shParams.tileSize);
    let tilesY = (shSize().y + shParams.tileSize - 1u) / shParams.tileSize;
    let x0 = u32(clamp(floor((pixel.x - radius) / tile), 0.0, f32(shParams.tilesX - 1u)));
    let x1 = u32(clamp(floor((pixel.x + radius) / tile), 0.0, f32(shParams.tilesX - 1u)));
    let y0 = u32(clamp(floor((pixel.y - radius) / tile), 0.0, f32(tilesY - 1u)));
    let y1 = u32(clamp(floor((pixel.y + radius) / tile), 0.0, f32(tilesY - 1u)));
    return vec4u(x0, x1, y0, y1);
}

// The catalog's stars, the faint ones after them, and the frame's points after those.
fn shStarCount() -> u32 {
    return shCatalogCount() + shParams.faintCount + shParams.pointCount;
}

@compute @workgroup_size(64, 1, 1)
fn shBin(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    if (i >= shStarCount()) {
        return;
    }
    // Not drawn, until it is.
    shSplats[i].radius = 0.0;
    var image: ShImage;
    let points = shStarCount() - shParams.pointCount;
    if (i >= points) {
        let point = shPoints.points[i - points];
        image = shStarImage(i, 1.0, point.direction, point.light, false);
    } else {
        let magnitude = shStarMagnitude(i);
        let limit = shMagnitudeLimit();
        if (magnitude > limit) {
            return;
        }
        image = shStarImage(i, shIlluminance(shFaded(magnitude, limit)), shStarDirection(i), shStarColor(i), true);
    }
    if (!image.shown) {
        return;
    }
    let pixel = image.pixel;
    var radius = image.radius;
    if (image.spreadRatio > 1.0) {
        radius = max(radius, SH_SPREAD_SIGMA * sqrt(2.0 * log(image.spreadRatio)));
    }
    if (shParams.glare > 0.0) {
        // The veil's 10 / θ² in degrees of the viewer's field: where it falls to the threshold.
        let brightest = max(max(image.light.r, image.light.g), image.light.b);
        let degrees = sqrt(10.0 * shParams.glare * brightest * shDisplayExposure() / shParams.threshold);
        radius = max(radius, degrees / shParams.screenDegreesPerPixel);
    }
    if (radius <= 0.0) {
        return;
    }
    radius = min(radius, shParams.maxRadius);
    if (pixel.x + radius < 0.0 || pixel.y + radius < 0.0 || pixel.x - radius > shCamera.size.x || pixel.y - radius > shCamera.size.y) {
        return;
    }
    shSplats[i] = ShSplat(pixel, image.sigma, radius, image.full, image.peak, image.whole, image.core, image.brightest, image.spread);
    let tiles = shTilesOf(pixel, radius);
    for (var y = tiles.z; y <= tiles.w; y = y + 1u) {
        for (var x = tiles.x; x <= tiles.y; x = x + 1u) {
            atomicAdd(&shTileCounts[y * shParams.tilesX + x], 1u);
        }
    }
}

// Empties the tiles more stars reach than one holds: their stars are sorted in, which needs empty slots to end on.
@compute @workgroup_size(64, 1, 1)
fn shTilePrepare(@builtin(global_invocation_id) id: vec3u) {
    let tilesY = (shSize().y + shParams.tileSize - 1u) / shParams.tileSize;
    if (id.x >= shParams.tilesX * tilesY || atomicLoad(&shTileCounts[id.x]) <= shParams.capacity) {
        return;
    }
    for (var slot = 0u; slot < shParams.capacity; slot = slot + 1u) {
        atomicStore(&shTileEntries[id.x * shParams.capacity + slot], 0u);
    }
}

// Every drawn star into the tiles it reaches: where they all fit, in any order, else sorted in by brightness.
@compute @workgroup_size(64, 1, 1)
fn shTilePlace(@builtin(global_invocation_id) id: vec3u) {
    let i = id.x;
    if (i >= shStarCount() || shSplats[i].radius <= 0.0) {
        return;
    }
    let tiles = shTilesOf(shSplats[i].pixel, shSplats[i].radius);
    let key = shTileKey(i, shSplats[i].brightest);
    for (var y = tiles.z; y <= tiles.w; y = y + 1u) {
        for (var x = tiles.x; x <= tiles.y; x = x + 1u) {
            let tile = y * shParams.tilesX + x;
            if (atomicLoad(&shTileCounts[tile]) <= shParams.capacity) {
                atomicStore(&shTileEntries[tile * shParams.capacity + atomicAdd(&shTilePlaced[tile], 1u)], i);
            } else {
                shTileInsert(tile, key);
            }
        }
    }
}

// A deep star's light into a pixel, exposed, in whole steps: what is left over is rounded up as often as it is a
// share of a step, by a number the star and the pixel keep, so the pixels' sum loses no light and does not flicker.
fn shDeepAdd(texel: vec2i, exposed: vec3f, seed: u32) {
    let size = shSize();
    if (any(texel < vec2i(0)) || any(texel >= vec2i(size))) {
        return;
    }
    let at = (u32(texel.y) * size.x + u32(texel.x)) * 3u;
    let steps = vec3u(min(exposed / SH_DEEP_STEP, vec3f(1e9)) + dkHashUniform(seed));
    for (var c = 0u; c < 3u; c = c + 1u) {
        if (steps[c] > 0u) {
            atomicAdd(&shDeepSums[at + c], steps[c]);
        }
    }
}

// A deep star's image into the pixels, `exposed` its core's light over them, a Gaussian `sigma` wide whose peak passes
// the threshold `ratio` times: out to where it falls to an eighth of the threshold, three pixels at most, its weights
// adding up to 1; into the four pixels around it by their shares where it never reaches a third of the threshold, so it
// does not pop as it crosses it. Past the knee with it, in one go, the spread's finest share, `spread` its light and
// `spreadRatio` its peak's, out to four pixels, with `spreadKnee`'s curve pixel by pixel.
fn shDeepImage(pixel: vec2f, exposed: vec3f, sigma: f32, ratio: f32, spread: vec3f, spreadRatio: f32, hash: u32) {
    if (ratio < 1.0 / 3.0 && spreadRatio <= 0.0) {
        let at = pixel - 0.5;
        let base = floor(at);
        let share = at - base;
        for (var k = 0u; k < 4u; k = k + 1u) {
            let offset = vec2f(f32(k & 1u), f32(k >> 1u));
            let weight = mix(1.0 - share.x, share.x, offset.x) * mix(1.0 - share.y, share.y, offset.y);
            shDeepAdd(vec2i(base + offset), exposed * weight, hash + k);
        }
        return;
    }
    let cut = min(sigma * sqrt(2.0 * log(max(8.0 * ratio, 1.0))), f32(SH_DEEP_REACH));
    var spreadCut = 0.0;
    if (spreadRatio > 0.0) {
        spreadCut = clamp(SH_SPREAD_SIGMA * sqrt(2.0 * log(max(8.0 * spreadRatio, 1.0))), 1.0, f32(SH_DEEP_SPREAD_REACH));
    }
    let reach = i32(ceil(max(cut, spreadCut)));
    let center = vec2i(floor(pixel));
    let offset = vec2f(center) + 0.5 - pixel;
    let narrow = -0.5 / (sigma * sigma);
    let wide = -0.5 / (SH_SPREAD_SIGMA * SH_SPREAD_SIGMA);
    var sums = vec2f(0.0);
    for (var y = -reach; y <= reach; y = y + 1) {
        for (var x = -reach; x <= reach; x = x + 1) {
            let d = offset + vec2f(f32(x), f32(y));
            let r2 = dot(d, d);
            sums = sums + select(vec2f(0.0), vec2f(exp(narrow * r2), exp(wide * r2)), vec2f(r2) <= vec2f(cut * cut, spreadCut * spreadCut));
        }
    }
    let knee = shParams.spreadKnee;
    for (var y = -reach; y <= reach; y = y + 1) {
        for (var x = -reach; x <= reach; x = x + 1) {
            let d = offset + vec2f(f32(x), f32(y));
            let r2 = dot(d, d);
            var light = vec3f(0.0);
            if (r2 <= cut * cut) {
                light = exposed * (exp(narrow * r2) / sums.x);
            }
            if (r2 <= spreadCut * spreadCut) {
                var far = spread * (exp(wide * r2) / sums.y);
                let brightest = max(far.r, max(far.g, far.b));
                if (knee > 0.0 && brightest > 0.0) {
                    far = far * (knee * log(1.0 + brightest / knee) / brightest);
                }
                light = light + far;
            }
            if (r2 <= max(cut, spreadCut) * max(cut, spreadCut)) {
                shDeepAdd(center + vec2i(x, y), light, hash + u32((y + reach) * 8 + x + reach));
            }
        }
    }
}

// The deep stars: a block of 64 per group, each star's light spread over the pixels around it and added to them, all
// of it, whether or not the star alone would show: a million stars under the threshold are the glow of the Milky Way.
// Its core as wide as the catalog's stars', and past the knee the spread's finest share around it, `shDeepImage`.
@compute @workgroup_size(64, 1, 1)
fn shDeepSplat(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) local: u32) {
    let block = shDeepBlocks[group.x];
    let i = block * 64u + local;
    var star: ShPacked;
    if (SH_COMPACT_DEEP) {
        let base = block * SH_BLOCK_WORDS;
        star = shCompactStar(shDeepStars[base], shDeepStars[base + 1u + local], shBlockCodes(shDeepStars[base + 65u + local / 2u], local));
    } else {
        star = shFullStar(shDeepStars[i * 2u], shDeepStars[i * 2u + 1u]);
    }
    let limit = min(shMagnitudeLimit(), 99.0);
    if (star.magnitude > limit) {
        return;
    }
    let magnitude = shFaded(star.magnitude, limit);
    let direction = normalize(shParams.skyRotation * star.direction);
    // Outside the cone around the view, with room for the air's lift: before the air is asked.
    if (dot(direction, shDeep.axis) < shDeep.cosCone) {
        return;
    }
    let seed = i + 0x40000000u;
    let image = shStarImage(seed, shIlluminance(magnitude), direction, max(shFaintColors[star.color].rgb, vec3f(0.0)), true);
    if (!image.shown || any(image.pixel < vec2f(-4.0)) || any(image.pixel > shCamera.size + 4.0)) {
        return;
    }
    // A pixel's exposed luminance per lux and share of the star's light, over the pixel's solid angle.
    let perLux = image.pixelsPerSteradian * shDisplayExposure();
    shDeepImage(image.pixel, image.light * (image.core * perLux), image.sigma, image.ratio, image.spreadLight * perLux, image.spreadRatio, dkHash(seed));
}
