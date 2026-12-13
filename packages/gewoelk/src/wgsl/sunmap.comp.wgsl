// The deep layer's sun map, made when the sun or the layer changed: for each of the sun's rays on the grid of
// `gwSunFrame`, where it first meets the layer's cloud, to a few meters, and where it last leaves it (gwSunMapFind), a
// ray that meets none taking its neighbors' bounds, so that a read between the two finds a cloud's edge at the right
// depth (gwSunMapWiden), and the optical depth from the sun down to each slice between them (gwSunMapSlices). The first
// slice starts on the cloud's face: a lit face reads no cloud in its way, which slices set any earlier would give it. The cloud is the layer's columns
// without the detail noise's billows, `gwLayerInside`. Requires `params.wgsl` and `layerread.wgsl`.

@group(0) @binding(0) var<uniform> gwParams: GwParams;
@group(0) @binding(1) var<uniform> gwLayered: GwLayered;
@group(0) @binding(2) var gwLayerMaps: texture_2d_array<f32>;
@group(0) @binding(3) var gwLayerSampler: sampler;
// The bounds as the step before wrote them: the found ones for the widening, the widened ones for the slices.
@group(0) @binding(4) var gwSunBoundsBefore: texture_2d<f32>;
@group(1) @binding(0) var gwSunBoundsOutput: texture_storage_2d<rgba16float, write>;
@group(1) @binding(1) var gwSunSlicesOutput: texture_storage_2d_array<rgba16float, write>;

// The steps a ray takes at most to find its cloud, and how long one is at least, in km; the halvings that then close in
// on the cloud's face; and the steps between two slices.
override GW_SUN_MAP_FIND: u32 = 128u;
override GW_SUN_MAP_FIND_STEP: f32 = 0.4;
override GW_SUN_MAP_STEPS: u32 = 6u;
const GW_SUN_MAP_HALVINGS: u32 = 6u;
// Bounds of a ray that meets no cloud: it starts behind where it ends.
const GW_SUN_MAP_NONE: vec2f = vec2f(-1e4, 1e4);

// A point on the grid's ray at `id`, where it is nearest the ground point under the observer.
fn gwSunMapRay(f: GwSunFrame, id: vec2u, size: vec2u) -> vec3f {
    let at = gwSunMapAt((vec2f(id) + 0.5) / vec2f(size), f.reach);
    return vec3f(0.0, 0.0, gwParams.planetRadius) + f.right * at.x + f.up * at.y;
}

@compute @workgroup_size(8, 8, 1)
fn gwSunMapFind(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(gwSunBoundsOutput);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let f = gwSunFrame();
    let q = gwSunMapRay(f, id.xy, size);
    let deep = gwLayered.layer[GW_LAYER_DEEP];
    // The ray's stretch under the layer's top, on the sun's side of the planet, as far as anything on the map lies.
    let top = gwSphere(q, f.sun, gwParams.planetRadius + deep.base + deep.depth);
    let earth = gwSphere(q, f.sun, gwParams.planetRadius);
    let far = 1.5 * GW_SUN_MAP_REACH;
    let first = min(top.far, far);
    let last = max(max(top.near, -far), select(-far, earth.far, earth.hits));
    var bounds = GW_SUN_MAP_NONE;
    if (deep.enabled != 0u && top.hits && first > last) {
        let steps = clamp(u32(ceil((first - last) / GW_SUN_MAP_FIND_STEP)), 1u, GW_SUN_MAP_FIND);
        let step = (first - last) / f32(steps);
        for (var i = 0u; i < steps; i = i + 1u) {
            let t = first - (f32(i) + 0.5) * step;
            if (gwLayerInside(GW_LAYER_DEEP, q + f.sun * t) > 0.0) {
                bounds = vec2f(max(bounds.x, t), t - step);
            }
        }
        // The face lies between the first sample in the cloud and the one before it.
        if (bounds.x > bounds.y) {
            var clear = min(bounds.x + step, first);
            for (var i = 0u; i < GW_SUN_MAP_HALVINGS; i = i + 1u) {
                let middle = 0.5 * (bounds.x + clear);
                if (gwLayerInside(GW_LAYER_DEEP, q + f.sun * middle) > 0.0) {
                    bounds.x = middle;
                } else {
                    clear = middle;
                }
            }
            bounds.x = clear;
        }
    }
    textureStore(gwSunBoundsOutput, vec2i(id.xy), vec4f(bounds, 0.0, 0.0));
}

@compute @workgroup_size(8, 8, 1)
fn gwSunMapWiden(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(gwSunBoundsOutput);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    var bounds = textureLoad(gwSunBoundsBefore, vec2i(id.xy), 0).xy;
    if (bounds.x <= bounds.y) {
        for (var y = -1; y <= 1; y = y + 1) {
            for (var x = -1; x <= 1; x = x + 1) {
                let near = textureLoad(gwSunBoundsBefore, clamp(vec2i(id.xy) + vec2i(x, y), vec2i(0), vec2i(size) - 1), 0).xy;
                bounds = vec2f(max(bounds.x, near.x), min(bounds.y, near.y));
            }
        }
    }
    textureStore(gwSunBoundsOutput, vec2i(id.xy), vec4f(bounds, 0.0, 0.0));
}

@compute @workgroup_size(8, 8, 1)
fn gwSunMapSlices(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(gwSunSlicesOutput);
    let layers = textureNumLayers(gwSunSlicesOutput);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let bounds = textureLoad(gwSunBoundsBefore, vec2i(id.xy), 0).xy;
    let f = gwSunFrame();
    let q = gwSunMapRay(f, id.xy, size);
    let step = (bounds.x - bounds.y) / f32(4u * layers * GW_SUN_MAP_STEPS);
    var tau = 0.0;
    var t = bounds.x - 0.5 * step;
    for (var layer = 0u; layer < layers; layer = layer + 1u) {
        var slices = vec4f(0.0);
        if (step > 0.0) {
            for (var c = 0u; c < 4u; c = c + 1u) {
                for (var i = 0u; i < GW_SUN_MAP_STEPS; i = i + 1u) {
                    tau = tau + gwLayerInside(GW_LAYER_DEEP, q + f.sun * t) * step;
                    t = t - step;
                }
                slices[c] = tau;
            }
        }
        textureStore(gwSunSlicesOutput, vec2i(id.xy), i32(layer), slices);
    }
}
