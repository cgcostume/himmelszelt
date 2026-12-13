// The layered model's composition: the marched layers, at their share of the frame, and the sheet of high cloud over the
// background, the corona over both, then white balance, exposure and the tone curve. Requires `params`, `camera`,
// `corona`, `whitebalance`, `tonemap` and `cloudOutput`.

@group(0) @binding(0) var<uniform> gwParams: GwParams;
@group(0) @binding(1) var gwLayersLight: texture_2d<f32>;
@group(0) @binding(2) var gwLayersSampler: sampler;
@group(0) @binding(3) var gwHighLight: texture_2d<f32>;
@group(0) @binding(4) var gwBackground: texture_2d<f32>;
// helldunkel's blue noise, read with GW_DITHER.
@group(0) @binding(5) var gwBlueNoise: texture_2d<f32>;
// x the sheet's altitude in km, y and z whether the layers and the sheet are there, w whether the box filter is on.
@group(0) @binding(6) var<uniform> gwLayered: vec4f;
// The layers' depth, z / w what they let through of the sun's light to the ground, and the high sheet's same.
@group(0) @binding(7) var gwLayersDepth: texture_2d<f32>;
@group(0) @binding(8) var gwHighShadow: texture_2d<f32>;
// The caller's scene, `gwSceneAt`'s, drawn into the background: lit through the clouds like the ground, where it is.
@group(0) @binding(9) var gwScene: texture_2d<f32>;
// The scene's light as drawn into the background times its coverage of each pixel, and that coverage, as in compose.
@group(0) @binding(10) var gwSceneLight: texture_2d<f32>;

// Tone map for a display by Neutral (1), AgX (2), Filmic (3) or none (4); 0 writes the exposed luminance, linear.
override GW_TONE_MAP: u32 = 1u;
override GW_HEADROOM: f32 = 1.0;
override GW_DITHER: bool = true;
// Whether a background is bound; without one the clouds alone are written, premultiplied, with their transmittance.
override GW_BACKGROUND: bool = true;
// Whether `encode` was given a scene: without, the composition takes none of the work it asks for.
override GW_SCENE: bool = true;

// The distance at which the air has hidden the ground's shadows to 1/e, in km.
const GW_GROUND_AIR: f32 = 90.0;

// The layers and the sheet along a pixel's ray over `background`, unexposed: their color, and what they let through
// where nothing is composed over. `scene` is the caller's surface along the ray, `gwSceneAt`'s, or zeros; `tile` the
// first texel of the layers' tile.
fn gwLayeredAlong(at: vec2u, uv: vec2f, v: vec3f, background: vec3f, scene: vec4f, tile: vec2i) -> vec4f {
    let scened = scene.x > 0.0;

    // The layers from four taps two thirds of a texel of theirs out: a box three texels wide where a pixel sits on a
    // texel, over which the march's jitter is even by design, so its grain goes. Between texels, as at any share of the
    // frame but all of it, that is no box: it weighs the texels to either side most, and the grain shows as a raster.
    // The box filter takes the box at each of the four texels around the pixel and blends the four. Either only from
    // texels that ended where this pixel's ray does.
    var layers = vec4f(0.0, 0.0, 0.0, 1.0);
    var ground = vec2f(0.0);
    if (gwLayered.y > 0.5) {
        let kind = select(1u, 2u, gwLayered.w > 0.5);
        var read = gwUpsampleFiltered(gwLayersLight, gwLayersDepth, gwLayersSampler, uv, kind);
        if (GW_SCENE) {
            read = gwUpsample(gwLayersLight, gwLayersDepth, gwLayersSampler, 0u, tile, uv, select(GW_SCENE_NONE, scene.x, scened), kind);
        }
        layers = read.a;
        ground = read.b.zw;
    }
    var sunThrough = select(1.0, ground.x / ground.y, ground.y > 1e-3);
    var high = vec4f(0.0, 0.0, 0.0, 1.0);
    let below = gwParams.observerAltitude <= gwLayered.x;
    if (gwLayered.z > 0.5) {
        // From under the sheet a surface in front of it hides it.
        high = select(textureLoad(gwHighLight, vec2i(at), 0), high, scened && below);
        sunThrough = sunThrough * textureLoad(gwHighShadow, vec2i(at), 0).r;
    }
    // Where the ray ends on the ground, the sun's share of its light dimmed once by all the clouds, the sky's kept, the
    // air in front hiding the far ground's shadow as it hides the ground.
    var kept = vec3f(1.0);
    let o = vec3f(0.0, 0.0, gwParams.planetRadius + gwParams.observerAltitude);
    let earth = gwSphere(o, v, gwParams.planetRadius);
    if (scened || (earth.hits && earth.near > 0.0)) {
        let ends = select(earth.near, scene.x, scened);
        let flat = gwSunShareRgb(dot(normalize(gwParams.sunDirection), normalize(o + v * ends)), gwParams.sunIlluminance, gwParams.skyIrradiance);
        kept = mix(vec3f(1.0), gwGroundKept(select(flat, scene.yzw, scened), sunThrough, 1.0), exp(-ends / GW_GROUND_AIR));
    }
    // The sheet lies behind the layers for an observer under it, in front for one above.
    var front = layers;
    var back = high;
    if (!below) {
        front = high;
        back = layers;
    }
    var color = back.rgb * front.a + front.rgb;
    var alpha = back.a * front.a;
    let through = alpha;
    if (GW_BACKGROUND) {
        color = color + background * alpha * kept;
        alpha = 1.0;
    } else {
        alpha = alpha * dot(kept, GW_LAYER_LUMA);
    }
    // The corona of the Sun and of the Moon, where the clouds let some of their light through: not along a ray that
    // ends on the ground, which a Sun under the horizon would shine through.
    let level = gwParams.planetRadius / (gwParams.planetRadius + max(gwParams.observerAltitude, 0.0));
    if (gwParams.coronaRadius > 0.0 && !scened && through < 1.0 && v.z > -sqrt(max(1.0 - level * level, 0.0))) {
        let sun = gwCorona(v, normalize(gwParams.sunDirection), gwParams.sunIlluminance, through, gwParams.coronaRadius, gwParams.coronaSpread);
        let moon = gwCorona(v, normalize(gwParams.moonDirection), gwParams.moonIlluminance, through, gwParams.coronaRadius, gwParams.coronaSpread);
        color = color + sun + moon;
    }
    return vec4f(color, alpha);
}

@compute @workgroup_size(8, 8, 1)
fn gwLayeredCompose(@builtin(global_invocation_id) id: vec3u, @builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) index: u32) {
    let size = gwOutputSize();
    let low = textureDimensions(gwLayersLight);
    if (GW_SCENE && gwLayered.y > 0.5) {
        gwSeenTile(0u, gwScene, group.xy, size, low, index);
    }
    workgroupBarrier();
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
    let ndc = uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
    let v = hzProjectRay(gwParams.inverseViewProjection, ndc, clamp(gwParams.projectionDistance, 0.0, 1.0));
    let scene = gwSceneAt(gwScene, id.xy, size);
    let tile = gwTileFirst(group.xy, size, low);
    var behind = vec3f(0.0);
    if (GW_BACKGROUND) {
        behind = textureLoad(gwBackground, vec2i(id.xy), 0).rgb;
    }

    // Where the scene covers a pixel in part, at an antialiased edge: its share composed as the scene, from its light,
    // the rest of the background as what lies behind it. Without its light, it covers the pixel wholly where it is.
    let given = gwSceneAt(gwSceneLight, id.xy, size);
    let covered = select(select(0.0, 1.0, scene.x > 0.0), saturate(given.a), given.a >= 0.0 && scene.x > 0.0);
    // One part, or at an edge two: those in turn, through one more copy of the code.
    let edge = GW_SCENE && covered > 0.001 && covered < 0.999;
    var composed = vec4f(0.0);
    if (!edge) {
        composed = gwLayeredAlong(id.xy, uv, v, behind, select(vec4f(0.0), scene, covered >= 0.001), tile);
    } else {
        for (var part = 0u; part < 2u; part = part + 1u) {
            let mine = part == 0u;
            let under = select(max(behind - given.rgb, vec3f(0.0)) / (1.0 - covered), given.rgb / covered, mine);
            let weight = select(1.0 - covered, covered, mine);
            composed = composed + weight * gwLayeredAlong(id.xy, uv, v, under, select(vec4f(0.0), scene, mine), tile);
        }
    }

    var color = hdApplyWhiteBalance(composed.rgb, gwParams.whiteBalance) * gwParams.exposure;
    if (GW_TONE_MAP != 0u) {
        color = hdToneMap(color, GW_TONE_MAP, GW_HEADROOM);
        if (GW_DITHER) {
            color = clamp(hdDitherBlue(color, id.xy, 255.0, gwBlueNoise), vec3f(0.0), hdEncodeSrgbExtended(vec3f(GW_HEADROOM), GW_HEADROOM));
        }
    }
    gwOutputStore(id.xy, vec4f(color, composed.a));
}
