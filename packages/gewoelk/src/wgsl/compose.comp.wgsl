// The clouds over the background: the cloudscape's layer, premultiplied luminance and transmittance, at whatever size
// it was rendered, read bilinearly over the target as far as the scene agrees (`gwUpsample`), with the deep layer and
// under the high sheet where they are there, over the background in cd/m² where there is one, then white balanced,
// exposed and tone mapped like dunstkreis' sky, or left linear, with the corona of corona.wgsl where they are thin.
// Requires `params.wgsl`, `camera.wgsl`, `aerial.wgsl`, `airshade.wgsl`, `ray.wgsl`, `corona.wgsl`, `whitebalance.wgsl`,
// `tonemap.wgsl` and the output binding.

@group(0) @binding(0) var<uniform> gwParams: GwParams;
@group(0) @binding(1) var gwClouds: texture_2d<f32>;
@group(0) @binding(2) var gwCloudsSampler: sampler;
@group(0) @binding(3) var gwBackground: texture_2d<f32>;
@group(0) @binding(5) var gwVolumeSampler: sampler;
@group(0) @binding(7) var gwAerialLuminance: texture_3d<f32>;
@group(0) @binding(8) var gwAerialTransmittance: texture_3d<f32>;
@group(0) @binding(9) var gwClampSampler: sampler;
@group(0) @binding(10) var gwLight: texture_3d<f32>;
@group(0) @binding(11) var<storage, read> gwDeck: array<f32>;
// helldunkel's blue noise, read with GW_DITHER.
@group(0) @binding(12) var gwBlueNoise: texture_2d<f32>;
// The layered model's sheet of high cloud as its own pass read it, the target's size: its light in cd/m² and what it
// lets through. Then x its altitude in km, y whether it is there, and z whether the deep layer is.
@group(0) @binding(13) var gwHighLight: texture_2d<f32>;
@group(0) @binding(14) var<uniform> gwHighPlaced: vec4f;
// The layered model's deep layer as its own march wrote it, at its own size: its light and what it lets through, how
// far away what it shows is, in km, and the same for the cloudscape, at the cloudscape's size.
@group(0) @binding(15) var gwDeepLight: texture_2d<f32>;
@group(0) @binding(16) var gwDeepDepth: texture_2d<f32>;
@group(0) @binding(17) var gwCloudsDepth: texture_2d<f32>;
// What the high sheet lets through of the sun's light to the ground, where a pixel's ray ends there.
@group(0) @binding(18) var gwHighShadow: texture_2d<f32>;
// The air in the clouds' shade along each ray, as the air shade pass wrote it, at its own size (see airshade.wgsl).
@group(0) @binding(19) var gwAirShade: texture_2d<f32>;
// The caller's scene, `gwSceneAt`'s, drawn into the background: lit through the clouds like the ground, where it is.
@group(0) @binding(20) var gwScene: texture_2d<f32>;
// The scene's light as drawn into the background, the same units, times its coverage of each pixel, and that coverage:
// at an antialiased edge less than 1. A negative coverage where the caller gave none.
@group(0) @binding(21) var gwSceneLight: texture_2d<f32>;

// Tone map for a display by Neutral (1), AgX (2), Filmic (3) or none (4); 0 writes the exposed luminance, linear.
override GW_TONE_MAP: u32 = 1u;
override GW_HEADROOM: f32 = 1.0;
override GW_DITHER: bool = true;
// Whether a background is bound; without one the clouds alone are written, premultiplied, with their transmittance.
override GW_BACKGROUND: bool = true;
// Whether `encode` was given a scene: without, the composition takes none of the work it asks for.
override GW_SCENE: bool = true;

// How far apart two layers have to be, as a share of the nearer one's distance, for one to lie wholly in front: no more
// than a mean distance is sure of, or a cloud in front lets the one behind show through it.
const GW_ORDER_APART: f32 = 0.1;
// The distance at which the air has hidden the clouds' shadow on the ground to 1/e, in km, where the clouds are
// written alone, without a background.
const GW_GROUND_AIR: f32 = 90.0;

// The mean distance in km of what a layer shows, from its distances summed by their shares of a pixel and those shares:
// far beyond everything where it shows nothing.
fn gwMeanDistance(met: vec4f) -> f32 {
    return select(1e9, met.x / max(met.y, 1e-6), met.y > 1e-3);
}

// The clouds along a pixel's ray over `background`, what lies behind them there, unexposed: their color, and what they
// let through where nothing is composed over. `scene` is the caller's surface along the ray, `gwSceneAt`'s, or zeros;
// `tiles` the first texels of the cloudscape's tile and the deep layer's.
fn gwComposeAlong(at: vec2u, uv: vec2f, v: vec3f, background: vec3f, scene: vec4f, tiles: vec4i) -> vec4f {
    let o = vec3f(0.0, 0.0, gwParams.planetRadius + gwParams.observerAltitude);
    let scened = scene.x > 0.0;
    let d = select(GW_SCENE_NONE, scene.x, scened);

    // The cloudscape and its distances, bilinearly. The deep layer as its own march wrote it, from four taps two thirds
    // of a texel out, as the layered model composes its march: its jitter's grain goes. Both only from texels that ended
    // where this pixel's ray does.
    var cloudscape = gwUpsampleFiltered(gwClouds, gwCloudsDepth, gwCloudsSampler, uv, 0u);
    if (GW_SCENE) {
        cloudscape = gwUpsample(gwClouds, gwCloudsDepth, gwCloudsSampler, 0u, tiles.xy, uv, d, 0u);
    }
    let low = cloudscape.a;
    let cloudsMet = cloudscape.b;
    var deep = vec4f(0.0);
    var met = vec4f(0.0);
    if (gwHighPlaced.z > 0.5) {
        var layer = gwUpsampleFiltered(gwDeepLight, gwDeepDepth, gwCloudsSampler, uv, 1u);
        if (GW_SCENE) {
            layer = gwUpsample(gwDeepLight, gwDeepDepth, gwCloudsSampler, 1u, tiles.zw, uv, d, 1u);
        }
        deep = layer.a;
        met = layer.b;
    }
    let sun = normalize(gwParams.sunDirection);
    let ground = gwGroundAlong(o, v, gwParams.planetRadius, gwParams.horizon);
    let grounded = scened || ground > 0.0;
    // Where the ray ends: on the scene in front of the ground, or on the ground.
    let ends = select(ground, scene.x, scened);
    // What the ground keeps of its light under all the clouds at once: the optical depths towards the sun add, so what
    // the cloudscape, the deep layer and the high sheet let through of it multiply, and dim the sun's share once.
    var kept = vec3f(1.0);
    if (grounded) {
        let g = o + v * ends;
        // A surface in or over the cloudscape counts as in the sun: its light grid holds no shadow for it.
        var cloudscape = gwGroundShadow(g, sun);
        if (scened && length(g) - gwParams.planetRadius >= gwParams.cloudscape.base) {
            cloudscape = vec2f(1.0);
        }
        let deepThrough = select(1.0, met.z / met.w, met.w > 1e-3);
        var sheetThrough = 1.0;
        if (gwHighPlaced.y > 0.5) {
            sheetThrough = textureLoad(gwHighShadow, vec2i(at), 0).r;
        }
        let share = select(gwSunShareColor(normalize(g), sun), scene.yzw, scened);
        kept = gwGroundKept(share, cloudscape.x * deepThrough * sheetThrough, cloudscape.y);
    }
    var behind = background;
    if (GW_BACKGROUND) {
        // The ground in the clouds' shadow: what it sends back dimmed. The air in front of the ground and of the sky in
        // their shade alike: the share of its light the shade takes goes, of the light from as far as the shade was
        // asked. What comes from beyond is no cloud's to take: at dusk, all but a little of the glow along the horizon.
        let shade = textureSampleLevel(gwAirShade, gwCloudsSampler, uv, 0.0);
        let far = select(1e9, ends, grounded);
        let asked = GW_AIR_FADES * max(gwParams.fade, 1e-3);
        let air = gwAirAt(uv, far, behind);
        var within = air.luminance;
        if (far > asked) {
            within = gwAirAt(uv, asked, behind).luminance;
        }
        let lost = within * gwAirShadeAt(shade, far, gwParams.fade);
        if (grounded) {
            behind = air.luminance - lost + (behind - air.luminance) * kept;
        } else {
            behind = max(behind - lost, vec3f(0.0));
        }
    }
    var sheet = GwLayer(vec3f(0.0), 1.0);
    var above = false;
    if (gwHighPlaced.y > 0.5) {
        let high = textureLoad(gwHighLight, vec2i(at), 0);
        sheet = GwLayer(high.rgb, high.a);
        above = gwParams.observerAltitude > gwHighPlaced.x;
        // From under the sheet a surface in front of it hides it.
        if (scened && !above) {
            sheet = GwLayer(vec3f(0.0), 1.0);
        }
    }
    // The deep layer and the cloudscape, the nearer in front: each has one distance a pixel, so where they reach through
    // one another the order is that of their middles, turned over softly.
    var lower = GwLayer(low.rgb, low.a);
    if (gwHighPlaced.z > 0.5) {
        let near = gwMeanDistance(textureSampleLevel(gwCloudsDepth, gwCloudsSampler, uv, 0.0));
        let far = gwMeanDistance(met);
        let inFront = smoothstep(-GW_ORDER_APART, GW_ORDER_APART, (far - near) / max(min(far, near), 1e-3));
        let before = gwOver(lower, GwLayer(deep.rgb, deep.a));
        let after = gwOver(GwLayer(deep.rgb, deep.a), lower);
        lower = GwLayer(mix(after.luminance, before.luminance, inFront), before.transmittance);
    }
    // The high sheet lies above the cloudscape, unless the observer is above it too.
    var clouds = gwOver(lower, sheet);
    if (above) {
        clouds = gwOver(sheet, lower);
    }
    var color = clouds.luminance;
    // Without a background the ground's shadow goes into what the clouds let through, faded by the air in front.
    var alpha = clouds.transmittance * select(1.0, mix(1.0, dot(kept, GW_LAYER_LUMA), exp(-ends / GW_GROUND_AIR)), grounded);
    if (GW_BACKGROUND) {
        color = behind * clouds.transmittance + clouds.luminance;
        alpha = 1.0;
    }
    // The corona of the Sun and of the Moon, where the clouds let some of their light through: not along a ray that
    // ends on the ground, which a Sun under the horizon would shine through.
    if (gwParams.coronaRadius > 0.0 && !scened && clouds.transmittance < 1.0 && ground <= 0.0) {
        let sun = gwCorona(v, normalize(gwParams.sunDirection), gwParams.sunIlluminance, clouds.transmittance, gwParams.coronaRadius, gwParams.coronaSpread);
        let moon = gwCorona(v, normalize(gwParams.moonDirection), gwParams.moonIlluminance, clouds.transmittance, gwParams.coronaRadius, gwParams.coronaSpread);
        color = color + sun + moon;
    }
    return vec4f(color, alpha);
}

@compute @workgroup_size(8, 8, 1)
fn gwCompose(@builtin(global_invocation_id) id: vec3u, @builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) index: u32) {
    let size = gwOutputSize();
    let clouds = textureDimensions(gwClouds);
    let deep = textureDimensions(gwDeepLight);
    if (GW_SCENE) {
        gwSeenTile(0u, gwScene, group.xy, size, clouds, index);
    }
    if (GW_SCENE && gwHighPlaced.z > 0.5) {
        gwSeenTile(1u, gwScene, group.xy, size, deep, index);
    }
    workgroupBarrier();
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let tiles = vec4i(gwTileFirst(group.xy, size, clouds), gwTileFirst(group.xy, size, deep));
    let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
    let v = gwPixelRay(vec2f(id.xy) + 0.5, size);
    let scene = gwSceneAt(gwScene, id.xy, size);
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
        composed = gwComposeAlong(id.xy, uv, v, behind, select(vec4f(0.0), scene, covered >= 0.001), tiles);
    } else {
        for (var part = 0u; part < 2u; part = part + 1u) {
            let mine = part == 0u;
            let under = select(max(behind - given.rgb, vec3f(0.0)) / (1.0 - covered), given.rgb / covered, mine);
            let weight = select(1.0 - covered, covered, mine);
            composed = composed + weight * gwComposeAlong(id.xy, uv, v, under, select(vec4f(0.0), scene, mine), tiles);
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
