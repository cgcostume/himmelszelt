// The cloudscape along every pixel's ray, written premultiplied with the transmittance behind it, at the size of the
// target, which may be smaller than the frame; the high sheet is composed over it later, at the frame's. It is marched
// as Nubis3 marches its voxel clouds: steps the signed distance long outside the clouds and adaptive inside,
// the density up-rezzed from the dimensional profile by the detail noise, the light summed per voxel beforehand.
// Requires `wgsl.noise`, `params.wgsl`, `camera.wgsl`, `aerial.wgsl`, `airshade.wgsl`, `ray.wgsl`, `layerread.wgsl` and
// the output binding.

@group(0) @binding(0) var<uniform> gwParams: GwParams;
@group(0) @binding(1) var gwMap: texture_2d_array<f32>;
@group(0) @binding(2) var gwVolumeSampler: sampler;
@group(0) @binding(3) var gwModeling: texture_3d<f32>;
@group(0) @binding(4) var gwLight: texture_3d<f32>;
@group(0) @binding(5) var gwDetail: texture_3d<f32>;
@group(0) @binding(6) var<uniform> gwSunlight: GwSunlight;
@group(0) @binding(7) var gwAmbient: texture_3d<f32>;
@group(0) @binding(8) var gwBackground: texture_2d<f32>;
@group(0) @binding(9) var gwAerialLuminance: texture_3d<f32>;
@group(0) @binding(10) var gwAerialTransmittance: texture_3d<f32>;
@group(0) @binding(11) var gwClampSampler: sampler;
@group(0) @binding(12) var<storage, read> gwDeck: array<f32>;
@group(0) @binding(13) var gwDetailSampler: sampler;
// The layered model's deep layer beside the cloudscape, read by `layerread.wgsl` for the shade it casts: off where
// the pass has none.
@group(0) @binding(14) var<uniform> gwLayered: GwLayered;
@group(0) @binding(15) var gwLayerMaps: texture_2d_array<f32>;
@group(0) @binding(16) var gwLayerSampler: sampler;
// The caller's scene, `gwSceneAt`'s: the march ends at its surfaces.
@group(0) @binding(18) var gwScene: texture_2d<f32>;
// How far away what a pixel shows is, for a composition that orders the cloudscape with other clouds: x the distances
// in km summed by their shares of the pixel, y those shares, so that their quotient, the mean distance, can be read
// between pixels.
@group(1) @binding(1) var gwCloudsDepth: texture_storage_2d<rgba16float, write>;
// The air in the clouds' shade along each ray, as the air shade pass wrote it, at its own size (see airshade.wgsl).
@group(0) @binding(17) var gwAirShade: texture_2d<f32>;

// How far forwards the droplets of a deep layer scatter, for what light it lets through to what lies under it, and how
// much of the sky's light on a cloud a deep layer overhead takes with the sun's.
const GW_DEEP_FORWARD: f32 = 0.85;
const GW_DEEP_SKY: f32 = 0.9;
// A front's column values between which the cloudscape under it goes, from all of it to none.
const GW_FRONT_CLOSES: vec2f = vec2f(0.05, 0.3);

// What the deep layer lets through of the sun's light on its way to `p`, all of it without one: by its column where
// that way crosses its base, as the layered model shades the air. x all it lets through, scattered and not, y the beam
// alone: the rest comes down as even light from the deck's base. A sun under the local horizon reaches a base from
// below, along a way that crosses the layer far off, if at all.
fn gwDeepPassed(p: vec3f, sun: vec3f) -> vec2f {
    if (gwLayered.layer[GW_LAYER_DEEP].enabled == 0u) {
        return vec2f(1.0);
    }
    let slant = 1.0 / max(abs(dot(sun, normalize(p))), 0.05);
    let tau = gwLayerOver(GW_LAYER_DEEP, p, sun) * slant;
    return vec2f(gwDiffused(tau, GW_DEEP_FORWARD), exp(-tau));
}

// How much of the cloudscape is left at `p` beside the deep layer, all of it without one: none inside that layer's
// cloud, by its column, where the deep layer's own march draws what is there, and a cloud of the cloudscape wholly
// within would else show through by the order of their distances. It goes as the deep layer's density comes in.
fn gwDeepOutside(p: vec3f) -> f32 {
    let l = gwLayered.layer[GW_LAYER_DEEP];
    let altitude = length(p) - gwParams.planetRadius;
    if (l.enabled == 0u || altitude <= l.base || altitude >= l.base + l.depth) {
        return 1.0;
    }
    let near = gwLayerGround(p);
    let m = gwLayerColumn(GW_LAYER_DEEP, near + gwLayered.observer - gwLayered.shear * (altitude - l.base));
    let thinned = gwLayerCleared(near);
    let value = clamp((m.r - thinned) / max(1.0 - thinned, 1e-3), 0.0, 1.0);
    let span = gwLayerSpan(l.depth, value);
    let h = (altitude - l.base) / l.depth;
    // As that layer's density comes in: its soft edge, reaching out beyond its surface, and the edge's curve.
    let edge = gwLayerEdge(l.depth, l.edgeScale);
    let grow = min(gwSoftGrowth(l.edgeScale) * edge, min(span.y - span.x, min(h, 1.0 - h)) * l.depth);
    let inside = (min(h - span.x, span.y - h) * l.depth + grow) * step(1e-3, value);
    return 1.0 - pow(clamp(inside / edge, 0.0, 1.0), gwSoftCurve(l.edgeScale));
}

// How much of the cloudscape's coverage a front leaves over `p`, all of it without one: none under its closed cloud,
// where its own march draws the ragged base, and a cloud of the cloudscape below would show against it lit as under an
// open sky. The clouds shrink along their domes as its columns fill, as towards a clearing.
fn gwFrontLeaves(p: vec3f) -> f32 {
    let l = gwLayered.layer[GW_LAYER_DEEP];
    if (l.enabled == 0u || l.kind != 3u) {
        return 1.0;
    }
    let near = gwLayerGround(p);
    let thinned = gwLayerCleared(near);
    let value = (gwLayerColumn(GW_LAYER_DEEP, near + gwLayered.observer).r - thinned) / max(1.0 - thinned, 1e-3);
    return 1.0 - smoothstep(GW_FRONT_CLOSES.x, GW_FRONT_CLOSES.y, value);
}

// What the march met along a ray: the distances of its steps, each by its share of the pixel, and those shares.
var<private> gwMet: vec2f;

// Whether a background is bound, the sky in cd/m² the far clouds fade into.
override GW_BACKGROUND: bool = true;

// Steps a ray takes at most through the cloudscape, and detailed density samples towards the sun per step: Nubis3's
// two, whose remaining light comes from the summed grid.
override GW_MAX_STEPS: u32 = 256u;
override GW_NEAR_LIGHT_SAMPLES: u32 = 2u;
// The distance within which the detail noise is read a second time, `GW_NEAR_DETAIL_FINER` times finer, in km, 0 for
// never: detail for an observer among the clouds, where the noise's texels would show, at one more read a sample there.
override GW_NEAR_DETAIL: f32 = 0.0;
const GW_NEAR_DETAIL_FINER: f32 = 5.0;
// Orders of scattering of the sun's light, the first the single scattering, each a `multiScatter` share of the one before.
override GW_SCATTERING_OCTAVES: u32 = 8u;
// Below this transmittance a ray is done.
const GW_MIN_TRANSMITTANCE: f32 = 0.01;

struct GwSample {
    // The up-rezzed density, 0 to 1, and the profile's, for the lighting.
    full: f32,
    profile: f32,
    kind: f32,
    // The share of the volume's clouds the clearing leaves around here, for the light grid, which
    // still holds them all.
    kept: f32,
}

// The sun's illuminance from `row` of the sunlight table at `elevation`, and in alpha the sine of the elevation its
// light arrives at.
fn gwSunAt(row: u32, elevation: f32) -> vec4f {
    let span = gwSunlight.span[row].xy;
    let f = clamp((elevation - span.x) / max(span.y - span.x, 1e-6), 0.0, 1.0) * f32(GW_SUNLIGHT_ENTRIES - 1u);
    let i = min(u32(f), GW_SUNLIGHT_ENTRIES - 2u);
    let at = row * GW_SUNLIGHT_ENTRIES + i;
    return mix(gwSunlight.illuminance[at], gwSunlight.illuminance[at + 1u], f - f32(i));
}

// The modeling data at a unit-cube point, and the signed distance in km it encodes.
fn gwModelingAt(q: vec3f) -> vec4f {
    return textureSampleLevel(gwModeling, gwVolumeSampler, q, 0.0);
}

fn gwSignedDistance(m: vec4f, q: vec3f) -> f32 {
    let volume = gwParams.cloudscape;
    var d = m.a * volume.sdfRange;
    if (m.r > 0.0) {
        d = -m.r * volume.profileDepth;
    }
    // Above or below the slab, the nearest cloud is at least that far away.
    let outside = max(max(-q.z, q.z - 1.0), 0.0) * volume.height;
    return select(d, max(d, outside), outside > 0.0);
}

// How far the clearing thins the clouds out at a point: the share of its profile that stays, and of the volume's
// clouds around, for the light grid, which still holds them all. Changing little within a voxel, it holds for the
// light's near samples too. `q` is the point in the reading asked for, whose map lies over the volume's columns.
fn gwThinning(x: GwPoint, q: vec3f, left: f32) -> vec2f {
    let volume = gwParams.cloudscape;
    // Towards the clearing the map's coverage falls: its threshold rises, so small clouds go first and large ones
    // shrink from their edges in, keeping their density. Read at the point, as the volume repeats but the clearing not.
    var stays = 1.0;
    if (left < 1.0) {
        let column = textureSampleLevel(gwMap, gwVolumeSampler, q.xy, 0, 0.0);
        // The map's value lowered by the threshold, and the cloud it makes as the voxels were made, lower and narrower:
        // a point stays where it lies within that smaller mound, so the cloud shrinks along its own dome, not cut by a
        // plane. The last remnants thin out too, so none ends as a hard little block on the horizon.
        let threshold = 1.0 - left;
        let n = clamp((column.r - threshold) / max(1.0 - threshold, 1e-3), 0.0, 1.0);
        let scale = max(volume.towerScale, 1.0);
        let h = clamp(q.z, 0.0, 1.0) * scale;
        let o = clamp(volume.offset, 0.0, 0.9);
        let reach = mix(0.6, scale, column.a);
        let before = min(h - o * (1.0 - column.r), o + column.r * (1.0 - o) * reach - h);
        let after = min(h - o * (1.0 - n), o + n * (1.0 - o) * reach - h);
        // Measured from where the surface was, so the billows that heap it beyond the mound shrink with it, and
        // nothing changes at a threshold of 0. A remnant fades with what is left of its mound, else it would end as a
        // flat slab with vertical walls.
        let kept = smoothstep(-0.15, 0.0, after - min(before, 0.0)) * smoothstep(0.0, 0.3, n / max(column.r, 1e-3));
        stays = kept * smoothstep(0.0, 0.3, left);
    }
    return vec2f(stays, left);
}

// Nubis3's up-rez: the detail noise read at the point, wispy and billowy composites blended by the type, the profile
// thinned and eroded by the result, scaled and sharpened. `t` is the distance from the eye, for the finer noise near it.
fn gwDensity(m: vec4f, x: GwPoint, thinning: vec2f, t: f32) -> GwSample {
    let volume = gwParams.cloudscape;
    let profile = m.r * thinning.x;
    if (profile <= 0.0) {
        return GwSample(0.0, 0.0, 0.0, 1.0);
    }
    // Read at the height above the base, not above the planet's center: a sampler's fixed-point texel coordinates
    // overflow some ten thousand tiles out.
    let local = vec3f(x.ground - volume.drift, x.height - volume.detailShift);
    // Wrapped here, in full float precision, before the sampler's coarser coordinates see it; the sampler repeats in
    // all three axes, so the filter runs across a tile's edge.
    var noise = textureSampleLevel(gwDetail, gwDetailSampler, fract(local / volume.noiseScale), 0.0);
    if (t < GW_NEAR_DETAIL) {
        // The same noise again, finer and offset, lifting and lowering the first about its mean: it fades in from the
        // far end of its reach, so no ring shows where it begins.
        let finer = textureSampleLevel(gwDetail, gwDetailSampler, fract(local * GW_NEAR_DETAIL_FINER / volume.noiseScale + 0.37), 0.0);
        let far = clamp((t / max(GW_NEAR_DETAIL, 1e-6) - 0.4) / 0.6, 0.0, 1.0);
        noise = noise * mix(0.6 + 0.8 * finer, vec4f(1.0), far * far * (3.0 - 2.0 * far));
    }
    let wispy = mix(noise.r, noise.g, profile);
    let billowy = mix(noise.b * 0.3, noise.a * 0.3, pow(profile, 0.25));
    // Billowy rather than wispy for the most part: the map's type field only shifts the blend.
    let composite = mix(wispy, billowy, 0.35 + 0.65 * m.g) * volume.detail;
    var density = clamp((profile - composite) / max(1.0 - composite, 1e-3), 0.0, 1.0);
    let scale = pow(clamp(m.b, 0.0, 1.0), 4.0);
    density = density * scale;
    // Sharpened less than Nubis3 does, whose voxels are eight times finer: softer edges at this scale.
    density = pow(density, mix(0.65, 0.9, max(1e-3, scale)));
    return GwSample(density, profile * m.b, m.g, thinning.y);
}

// The cloudscape along the ray from `t0` to `t1`, `shade` the air's in the clouds' shade along it (see airshade.wgsl).
fn gwCloudscape(
    o: vec3f, v: vec3f, sun: vec3f, t0: f32, t1: f32, jitter: f32, uv: vec2f, sky: vec3f, shade: vec4f,
) -> GwLayer {
    let volume = gwParams.cloudscape;
    let extinction = volume.extinction;
    let groundShade = gwGroundShade(sun);
    // Each order's lobe, the same all along the ray.
    let cosTheta = dot(v, sun);
    var phases: array<f32, 8>;
    var lobe = 1.0;
    for (var k = 0u; k < min(GW_SCATTERING_OCTAVES, 8u); k = k + 1u) {
        phases[k] = 0.8 * gwHenyeyGreenstein(cosTheta, volume.forwardG * lobe) + 0.2 * gwHenyeyGreenstein(cosTheta, volume.backwardG * lobe);
        lobe = lobe * 0.5;
    }
    let cell = volume.height / f32(textureDimensions(gwModeling).z);
    var layer = GwLayer(vec3f(0.0), 1.0);
    // Jittered by up to a step as long as the first, so the bands a fixed start would draw turn into fine noise: far
    // off, where the steps have grown, by as much more.
    var t = t0 + jitter * gwParams.jitter * max(volume.stepMin, volume.stepGrowth * sqrt(max(t0, 0.0)));
    // Whether the ray got to its end, and if not, whether it was still in the cloud its last step met, and the light
    // that step added per share it covered: see after the march.
    var ended = false;
    var within = false;
    var last = vec3f(0.0);
    // How much longer the last empty step was than a plain one, and the point up to which empty steps stay plain.
    var stretched = 0.0;
    var plainUntil = -1.0;
    for (var i = 0u; i < GW_MAX_STEPS; i = i + 1u) {
        if (t >= t1 || layer.transmittance < GW_MIN_TRANSMITTANCE) {
            ended = true;
            break;
        }
        let p = o + v * t;
        // Beyond the clearing nothing is left. A ray that leaves it only gets farther from it; one that starts outside
        // a clearing centered elsewhere strides on to its edge, as far as it is off over the ground at least.
        let x = gwPointAt(p);
        let left = gwClearingOver(x.ground);
        if (left <= 0.0) {
            let off = x.ground - gwParams.clearingCenter;
            if (dot(off, v.xy) >= 0.0) {
                ended = true;
                break;
            }
            within = false;
            t = t + max(length(off) - gwParams.cloudscape.clearing, max(volume.stepMin, volume.stepGrowth * sqrt(max(t, 0.0))));
            continue;
        }
        let q = gwVolumeCoordinate(x);
        let m = gwModelingAt(q);
        let sdf = gwSignedDistance(m, q);
        // The second reading of the volume, where the pass reads it twice: its distances as much longer as it is larger.
        var q2 = vec3f(0.0);
        var m2 = vec4f(0.0);
        var sdf2 = 1e9;
        if (GW_READINGS > 1u) {
            q2 = gwSecondCoordinate(x);
            m2 = gwModelingAt(q2);
            sdf2 = gwSignedDistance(m2, q2) * GW_SECOND_SCALE;
        }
        let nearest = min(sdf, sdf2);
        let adaptive = max(volume.stepMin, volume.stepGrowth * sqrt(max(t, 0.0)));
        var step = max(nearest, adaptive);
        within = within && nearest < 0.0;
        if (nearest < 0.0) {
            var sample = GwSample(0.0, 0.0, 0.0, 1.0);
            var thinning = vec2f(0.0, 1.0);
            var thinning2 = vec2f(0.0, 1.0);
            let leaves = left * gwFrontLeaves(p);
            if (sdf < 0.0) {
                thinning = gwThinning(x, q, leaves);
                sample = gwDensity(m, x, thinning, t);
            }
            if (sdf2 < 0.0) {
                thinning2 = gwThinning(x, q2, leaves);
                let other = gwDensity(m2, x, thinning2, t);
                let both = sample.full + other.full;
                sample = GwSample(both, max(sample.profile, other.profile), mix(sample.kind, other.kind, other.full / max(both, 1e-6)), min(sample.kept, other.kept));
            }
            if (sample.full > 1e-4) {
                sample.full = sample.full * gwDeepOutside(p);
            }
            // Thinned away by the clearing: the distance field still holds the cloud, but nothing of it is left here.
            // Not within a cloud then. The ray goes on by its own steps, as nothing says how far the next cloud is: a
            // longer stride cut the near faces off the clouds behind.
            if ((sdf >= 0.0 || thinning.x <= 0.0) && (sdf2 >= 0.0 || thinning2.x <= 0.0)) {
                within = false;
            }
            // Where it is empty, a soft edge `edgeScale` times as wide is crossed in as many steps as the crispest:
            // else its eroded fringes use up a far ray's steps, and the ray ends early, its rest drawn as a block.
            if (sample.full <= 1e-4) {
                let plain = step;
                if (t >= plainUntil) {
                    step = max(step, adaptive * volume.edgeScale);
                }
                stretched = step - plain;
            } else if (stretched > 0.0) {
                // A long empty step that landed in cloud goes back to where a plain one would have, and marches on
                // plainly to here: the cloud is entered where the crispest march enters it.
                plainUntil = t;
                t = t - stretched;
                stretched = 0.0;
                continue;
            }
            if (sample.full > 1e-4) {
                // The light grid's slices interpolated at the sun's elevation over this point.
                let up = p / length(p);
                let elevation = gwElevation(sun, up);
                // Read a voxel on towards the sun: the near samples below cover the first one, the grid the rest.
                let beyond = gwVolumeCoordinate(gwPointAt(p + sun * cell));
                // The clouds on the way to the sun thin out towards the clearing as those in sight do: a clearing on the
                // sun's side lets its light in under the deck. The grid holds them all, so its sum counts by the mean
                // of what the clearing leaves along the way through the slab, against what it leaves here.
                let rise = dot(sun, up);
                let run = sqrt(max(1.0 - rise * rise, 1e-6));
                let way = min(select(x.height, volume.height - x.height, rise > 0.0) * run / max(abs(rise), 1e-3), 2.0 * volume.clearing);
                let heading = normalize(sun.xy + vec2f(0.0, 1e-6));
                var towards = 0.0;
                for (var k = 0u; k < 4u; k = k + 1u) {
                    towards = towards + 0.25 * gwClearingOver(x.ground + heading * way * (f32(k) + 0.5) / 4.0);
                }
                let cleared = min(1.0, towards / max(left, 0.05));
                let slices = gwLightSlices(volume.lightElevations, elevation);
                var toSun = sample.kept * cleared * dot(textureSampleLevel(gwLight, gwVolumeSampler, beyond, 0.0), slices);
                if (GW_READINGS > 1u) {
                    // The second reading's sum, from a voxel of its own on: optical depths add. None above its clouds.
                    let beyond2 = gwSecondCoordinate(gwPointAt(p + sun * cell * GW_SECOND_SCALE));
                    if (beyond2.z <= 1.0 || rise < 0.0) {
                        toSun = toSun + GW_SECOND_SCALE * sample.kept * cleared * dot(textureSampleLevel(gwLight, gwVolumeSampler, beyond2, 0.0), slices);
                    }
                }
                // What the thinning leaves of the clouds around lets through more of the sky's and the ground's light.
                // And unscattered, as the grid has them, for whether the point lies in a base's skin.
                let around = textureSampleLevel(gwAmbient, gwVolumeSampler, q, 0.0).rg;
                var open = mix(vec2f(1.0), around, sample.kept);
                var straight = gwUnscattered(around, volume.forwardG);
                if (GW_READINGS > 1u && q2.z <= 1.0) {
                    let other = textureSampleLevel(gwAmbient, gwVolumeSampler, q2, 0.0).rg;
                    open = open * mix(vec2f(1.0), other, sample.kept);
                    straight = straight * gwUnscattered(other, volume.forwardG);
                }
                // Nubis3's two detailed samples towards the sun, within the first voxel: a quarter and three quarters
                // of it on, each standing for half of it.
                var near = 0.0;
                for (var k = 0u; k < GW_NEAR_LIGHT_SAMPLES; k = k + 1u) {
                    let pk = p + sun * (f32(k) + 0.5) * cell / f32(GW_NEAR_LIGHT_SAMPLES);
                    let xk = gwPointAt(pk);
                    near = near + gwDensity(gwModelingAt(gwVolumeCoordinate(xk)), xk, thinning, t).full * cell / f32(GW_NEAR_LIGHT_SAMPLES);
                }
                // The second reading's, within its own first voxel, where its clouds are that near.
                if (sdf2 < cell * GW_SECOND_SCALE) {
                    let reach = cell * GW_SECOND_SCALE / f32(GW_NEAR_LIGHT_SAMPLES);
                    for (var k = 0u; k < GW_NEAR_LIGHT_SAMPLES; k = k + 1u) {
                        let xk = gwPointAt(p + sun * (f32(k) + 0.5) * reach);
                        let qk = gwSecondCoordinate(xk);
                        if (qk.z <= 1.0) {
                            near = near + gwDensity(gwModelingAt(qk), xk, thinning2, t).full * reach;
                        }
                    }
                }
                let tauSun = extinction * (near + toSun);
                // The sun's light scattered once, and the orders after it as octaves (Wrenninge 2013, Hillaire 2016):
                // order k with a^k of the scattering, through b^k of the depth, with c^k of the lobe. Energy is kept
                // for a <= b only, so the depth's factor is never below the share's.
                // A sun that grazes the layer lights a level face of it, a base from below once it has set, through a
                // skin of 1 / sine of its height less depth than the sums along its ray have: far thinner than a voxel,
                // so the grid holds such a face as dark. The same light spread over the depth the grid resolves, the
                // sine of it through the sine of the depth, keeps the face's light: taken where it leaves more. A base lit
                // from below and seen at a cosine `seen`, flat as it is, sends back falls / (falls + seen) of what a face
                // lit head-on would: it glows. That much more light than the spread one's 1 / (1 + seen) lies in the
                // face's skin, whatever the order, and only where the point lies in such a skin (`gwBaseLit`): not in a
                // top or a flank, heaped and lit as the grid has it, nor deep inside, where it would glow through the
                // cloud's sides. What falls on the face comes along the bent ray, at the sun's apparent height, less
                // steeply from below than the straight line to the sun the sums are taken along.
                let sunlight = mix(gwSunAt(0u, elevation), gwSunAt(1u, elevation), clamp(q.z, 0.0, 1.0));
                let level = max(abs(dot(sun, up)), GW_SUN_RADIUS);
                let falls = max(abs(sunlight.a), GW_SUN_RADIUS);
                let seen = max(abs(dot(v, up)), GW_FACE_SEEN);
                let fading = 1.0 - smoothstep(0.1, 0.3, level);
                let glows = gwBaseLit(straight, sunlight.a) * ((1.0 + seen) / (falls + seen) - 1.0) * exp(-tauSun * level);
                var orders = 0.0;
                var faced = 0.0;
                var skin = 0.0;
                var share = 1.0;
                var depth = 1.0;
                let thinning = max(0.5, volume.multiScatter);
                for (var k = 0u; k < min(GW_SCATTERING_OCTAVES, 8u); k = k + 1u) {
                    orders = orders + share * exp(-tauSun * depth) * phases[k];
                    faced = faced + share * exp(-tauSun * level * depth) * phases[k];
                    skin = skin + share * phases[k];
                    share = share * volume.multiScatter;
                    depth = depth * thinning;
                }
                orders = max(orders, falls * fading * (faced + glows * skin));
                // Deep inside, the octaves die out long before the light does: it diffuses, isotropic by then.
                if (volume.multiScatter > 0.0) {
                    let diffused = max(gwDiffused(tauSun, volume.forwardG), falls * fading * gwDiffused(tauSun * level, volume.forwardG));
                    orders = max(orders, volume.multiScatter * diffused / (4.0 * GW_PI));
                }
                let deep = gwDeepPassed(p, sun);
                let passed = deep.x;
                let direct = sunlight.rgb * orders * deep.y;
                // The sky's light from above and the ground's from below, each a hemisphere of even radiance E / pi,
                // half of which an isotropic phase scatters our way, through the clouds around as the ambient grid has
                // it. Not dimmed by the profile as well, as Nubis3's is: that counted the depth twice, and drew the
                // walls between sky-lit tops and ground-lit bases as dark bands.
                // Under a deep layer the sun's light it scatters on its way down comes from its base as from a sky.
                let fromDeck = sunlight.rgb * max(dot(sun, up), 0.0) * (deep.x - deep.y);
                let fromSky = gwParams.skyIrradiance * open.r * mix(1.0, passed, GW_DEEP_SKY) + fromDeck * open.r;
                // The ground's light from below, dimmed where the deck shades the ground, and a deep layer overhead.
                let fromGround = gwParams.groundIrradiance * groundShade * open.g * passed;
                let ambient = (fromSky + fromGround) / (2.0 * GW_PI);
                let sigmaT = extinction * sample.full;
                let sigmaS = sigmaT * volume.albedo;
                let scattered = sigmaS * (direct + ambient);
                let through = exp(-sigmaT * step);
                // Seen through the air between, at this step's own distance, as gwFaded sees a whole layer.
                let air = gwAirShaded(uv, t, sky, shade);
                let covered = layer.transmittance * (1.0 - through);
                last = air.transmittance * scattered / sigmaT + air.luminance;
                within = true;
                layer.luminance = layer.luminance + covered * last;
                gwMet = gwMet + covered * vec2f(t, 1.0);
                layer.transmittance = layer.transmittance * through;
            }
        }
        if (nearest >= 0.0) {
            stretched = 0.0;
        }
        t = t + step;
    }
    // Out of steps within a cloud, e.g. along a deck seen from below: what is left of it is taken as opaque, lit as its
    // last step was, rather than letting the sky behind show through.
    if (!ended && within) {
        gwMet = gwMet + layer.transmittance * vec2f(t, 1.0);
        layer.luminance = layer.luminance + layer.transmittance * last;
        layer.transmittance = 0.0;
    }
    // What the march gave up on below the last percent is opaque, as Nubis3 remaps it: no layer behind shows through.
    layer.transmittance = max(layer.transmittance - GW_MIN_TRANSMITTANCE, 0.0) / (1.0 - GW_MIN_TRANSMITTANCE);
    return layer;
}

@compute @workgroup_size(8, 8, 1)
fn gwClouds(@builtin(global_invocation_id) id: vec3u) {
    let size = gwOutputSize();
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let v = gwPixelRay(vec2f(id.xy) + 0.5, size);
    let o = vec3f(0.0, 0.0, gwParams.planetRadius + gwParams.observerAltitude);
    let sun = normalize(gwParams.sunDirection);
    let volume = gwParams.cloudscape;
    var result = GwLayer(vec3f(0.0), 1.0);
    gwMet = vec2f(0.0);
    let jitter = gwJitter(id.xy, gwParams.frame);
    if (volume.enabled != 0u) {
        let r0 = gwParams.planetRadius + volume.base;
        // A second reading's clouds stand as much taller as they are larger.
        let tall = select(1.0, GW_SECOND_SCALE, GW_READINGS > 1u);
        let shell = gwShell(o, v, r0, r0 + volume.height * tall, gwParams.planetRadius);
        if (shell.hits) {
            // Beyond a few fades nothing shows, nor behind the scene: the march ends there.
            let scene = gwSceneAt(gwScene, id.xy, size).x;
            let t1 = min(min(shell.far, shell.near + 4.0 * gwParams.fade), select(1e9, scene, scene > 0.0));
            var behind = vec3f(0.0);
            if (GW_BACKGROUND) {
                let full = textureDimensions(gwBackground);
                let at = min(vec2u((vec2f(id.xy) + 0.5) / vec2f(size) * vec2f(full)), full - 1u);
                behind = textureLoad(gwBackground, at, 0).rgb;
            }
            // The air's light, which far clouds fade into: the sky's alone, never a deep layer's clouds behind them, whose
            // picture would else show in the air in front of a nearer cloud.
            let sky = gwAirLight(o, v, behind, GW_BACKGROUND);
            let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
            let shade = textureSampleLevel(gwAirShade, gwClampSampler, uv, 0.0);
            if (t1 > shell.near) {
                result = gwCloudscape(o, v, sun, shell.near, t1, jitter, uv, sky, shade);
            }
        }
    }
    gwOutputStore(id.xy, vec4f(result.luminance, result.transmittance));
    textureStore(gwCloudsDepth, vec2i(id.xy), vec4f(gwMet, 0.0, 0.0));
}
