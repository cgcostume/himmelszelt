// The deep layer's sun map as whoever is shaded by that layer reads it: the optical depth between a point and the sun,
// from a grid of the sun's rays (see `gwSunFrame` in layerread.wgsl). Along each ray the depth is kept at slices that
// start where the ray first meets cloud and end where it last leaves it, as Yuksel and Keyser's deep opacity maps place
// theirs behind a depth map: slices at fixed depths draw every cloud's lit face in layers. A point in front of the
// first cloud has none in its way, one behind the last all of it. Between rays the bounds turn evenly with the slices. Binding-free: requires `params.wgsl` and
// `layerread.wgsl`, and from the pass `gwSunBounds`, x where each ray's slices start and y where they end, in km
// towards the sun, `gwSunSlices`, the optical depth at four slices a layer, and `gwSunSampler`, which clamps and filters.

// The deep layer's optical depth between `p` and the sun: none without the layer, or beyond the map.
fn gwSunMapDepth(f: GwSunFrame, p: vec3f) -> f32 {
    if (gwLayered.layer[GW_LAYER_DEEP].enabled == 0u) {
        return 0.0;
    }
    let l = p - vec3f(0.0, 0.0, gwParams.planetRadius);
    let at = vec2f(dot(l, f.right), dot(l, f.up));
    if (abs(at.x) >= f.reach.x || abs(at.y) >= f.reach.y) {
        return 0.0;
    }
    let uv = gwSunMapUv(at, f.reach);
    let bounds = textureSampleLevel(gwSunBounds, gwSunSampler, uv, 0.0).xy;
    if (bounds.x <= bounds.y) {
        return 0.0;
    }
    let slices = 4u * textureNumLayers(gwSunSlices);
    let s = clamp((bounds.x - dot(l, f.sun)) / (bounds.x - bounds.y), 0.0, 1.0) * f32(slices);
    let k = min(u32(s), slices - 1u);
    let upper = textureSampleLevel(gwSunSlices, gwSunSampler, uv, i32(k / 4u), 0.0);
    var lower = 0.0;
    if (k % 4u != 0u) {
        lower = upper[k % 4u - 1u];
    } else if (k > 0u) {
        lower = textureSampleLevel(gwSunSlices, gwSunSampler, uv, i32(k / 4u) - 1, 0.0).a;
    }
    return mix(lower, upper[k % 4u], s - f32(k));
}

// The layers' optical depth between `p` and the sun: the flat layers' by their columns, as much more as the sun is low,
// the deep layer's from its sun map.
fn gwLayersSunDepth(f: GwSunFrame, p: vec3f) -> f32 {
    let slant = 1.0 / max(abs(dot(f.sun, p)) / length(p), 0.05);
    return (gwLayerOver(0u, p, f.sun) + gwLayerOver(2u, p, f.sun)) * slant + gwSunMapDepth(f, p);
}

// What the layers let through of the sun's light to `p`.
fn gwLayersThrough(f: GwSunFrame, p: vec3f) -> f32 {
    return gwDiffused(gwLayersSunDepth(f, p), GW_LAYER_FORWARD);
}

// How much of the sun's light the layers take on its way to `p`: the flat layers by their columns, the deep layer by
// its sun map.
fn gwLayerShade(f: GwSunFrame, p: vec3f) -> f32 {
    let tau = gwLayerOver(0u, p, f.sun) + gwLayerOver(2u, p, f.sun) + gwSunMapDepth(f, p);
    return 1.0 - gwDiffused(tau, GW_LAYER_FORWARD);
}

// How much of the air along the ray from `o` towards `v` lies in the layers' shade, as a share of its light a full
// shade takes: asked where the air's light comes from, more of it near and low, `lit` the share of the air's light
// that comes from before the ray ends, and `within` where a sample falls within its stretch. The layered model's own
// pass shades its air so; a cloud pass with an air shade pass reads that instead (see airshade.wgsl).
fn gwLayerAirShaded(f: GwSunFrame, o: vec3f, v: vec3f, lit: f32, within: f32) -> f32 {
    let fade = max(gwLayered.fade, 1e-3);
    var shade = vec2f(0.0);
    for (var k = 0u; k < GW_LAYER_AIR_STEPS; k = k + 1u) {
        let part = (f32(k) + within) / f32(GW_LAYER_AIR_STEPS);
        let p = o + v * (-fade * log(1.0 - part * lit));
        let thin = exp(-max(length(p) - gwParams.planetRadius, 0.0) / 8.0);
        shade = shade + thin * vec2f(gwLayerShade(f, p), 1.0);
    }
    return GW_LAYER_AIR_SHADED * shade.x / max(shade.y, 1e-6);
}
