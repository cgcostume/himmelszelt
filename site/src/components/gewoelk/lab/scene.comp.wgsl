// The test scene's debug views: what the cloud pass' march of the cloudscape and its march of the deep layer each wrote,
// and what the cloudscape receives of the Sun through the deep layer, exposed for the figure's display. Requires
// `hz.wgsl`, gewoelk's `params.wgsl` and `layerread.wgsl`.

struct SceneView {
    // 1 the cloudscape, 2 the deep layer, 3 their opacity, 4 their mean distances, 5 which compose puts in front, 6 the
    // Sun's beam at the cloudscape's clouds; and the exposure of cd/m², the false colors' white at 1.
    mode: u32,
    exposure: f32,
}

@group(0) @binding(0) var<uniform> gwParams: GwParams;
@group(0) @binding(1) var<uniform> view: SceneView;
@group(0) @binding(2) var background: texture_2d<f32>;
@group(0) @binding(3) var cloudscape: texture_2d<f32>;
@group(0) @binding(4) var cloudscapeDepth: texture_2d<f32>;
@group(0) @binding(5) var deep: texture_2d<f32>;
@group(0) @binding(6) var deepDepth: texture_2d<f32>;
@group(0) @binding(7) var filtered: sampler;
@group(0) @binding(8) var<uniform> gwLayered: GwLayered;
@group(0) @binding(9) var gwLayerMaps: texture_2d_array<f32>;
@group(0) @binding(10) var gwLayerSampler: sampler;
@group(0) @binding(11) var out: texture_storage_2d<rgba16float, write>;

// The scale of the distances view, in km: white at this distance.
const FAR_KM: f32 = 30.0;

fn meanDistance(met: vec4f) -> f32 {
    return select(-1.0, met.x / max(met.y, 1e-6), met.y > 1e-3);
}

// What the cloudscape's march takes of the deep layer for the Sun at `p`: clouds.comp.wgsl's gwDeepPassed, the beam.
fn received(p: vec3f, sun: vec3f) -> f32 {
    let up = normalize(p);
    let towards = normalize(sun + up * 2.0 * max(0.1 - dot(sun, up), 0.0));
    let slant = 1.0 / max(dot(towards, up), 0.05);
    return exp(-gwLayerOver(GW_LAYER_DEEP, p, towards, slant) * slant);
}

// What the deep layer's columns let through of the beam on its way from `p` to the Sun, marched up to the layer's top:
// each sample inside a column's span counts at full density.
fn expected(p: vec3f, sun: vec3f) -> f32 {
    let l = gwLayered.layer[GW_LAYER_DEEP];
    let rise = max(dot(sun, normalize(p)), 0.02);
    let reach = max(l.base + l.depth - (length(p) - gwParams.planetRadius), 0.0) / rise;
    let ds = max(reach, 1e-3) / 128.0;
    var tau = 0.0;
    for (var s = 0.5 * ds; s < reach; s = s + ds) {
        let q = p + sun * s;
        let altitude = length(q) - gwParams.planetRadius;
        let near = gwLayerGround(q);
        let m = gwLayerColumn(GW_LAYER_DEEP, near + gwLayered.observer - gwLayered.shear * (altitude - l.base));
        let thinned = gwLayerCleared(near);
        let value = clamp((m.r - thinned) / max(1.0 - thinned, 1e-3), 0.0, 1.0);
        let span = l.base + gwLayerSpan(l.depth, value) * l.depth;
        tau = tau + l.extinction * ds * step(1e-3, value) * step(span.x, altitude) * step(altitude, span.y);
    }
    return exp(-tau);
}

@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(out);
    if (any(id.xy >= size)) {
        return;
    }
    let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
    let behind = textureLoad(background, id.xy, 0).rgb;
    let low = textureSampleLevel(cloudscape, filtered, uv, 0.0);
    let high = textureSampleLevel(deep, filtered, uv, 0.0);
    let near = meanDistance(textureSampleLevel(cloudscapeDepth, filtered, uv, 0.0));
    let far = meanDistance(textureSampleLevel(deepDepth, filtered, uv, 0.0));
    let shown = vec2f(1.0 - low.a, 1.0 - high.a);
    var color = vec3f(0.0);
    switch view.mode {
        case 1u: {
            color = (behind * low.a + low.rgb) * view.exposure;
        }
        case 2u: {
            color = (behind * high.a + high.rgb) * view.exposure;
        }
        case 3u: {
            color = vec3f(shown, 0.0);
        }
        case 4u: {
            color = vec3f(max(vec2f(near, far), vec2f(0.0)) / FAR_KM, 0.0);
        }
        case 5u: {
            // compose.comp.wgsl's order: the nearer mean distance in front, turned over within a tenth of it.
            let front = smoothstep(-0.1, 0.1, (far - near) / max(min(far, near), 1e-3));
            let both = min(shown.x, shown.y);
            color = (mix(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), front) * both + 0.25 * (max(shown.x, shown.y) - both));
        }
        default: {
            let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
            let v = hzProjectRay(gwParams.inverseViewProjection, ndc, gwParams.projectionDistance);
            let p = vec3f(0.0, 0.0, gwParams.planetRadius + gwParams.observerAltitude) + v * max(near, 0.0);
            let sun = normalize(gwParams.sunDirection);
            var share = vec3f(0.1 * dot(behind, vec3f(0.2126, 0.7152, 0.0722)) * view.exposure);
            if (near > 0.0 && shown.x > 0.02) {
                share = vec3f(received(p, sun), expected(p, sun), 0.0);
            }
            color = share;
        }
    }
    textureStore(out, id.xy, vec4f(color, 1.0));
}
