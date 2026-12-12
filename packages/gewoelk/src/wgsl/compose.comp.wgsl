// The clouds over the background: the cloudscape's layer, premultiplied luminance and transmittance, at whatever size
// it was rendered, read bilinearly over the target, with the deep layer and under the high sheet where they are there,
// over the background in cd/m² where there is one, then white balanced, exposed and tone mapped like dunstkreis' sky,
// or left linear, with the corona of corona.wgsl where they are thin. Requires `params.wgsl`, `camera.wgsl`,
// `aerial.wgsl`, `ray.wgsl`, `corona.wgsl`, `whitebalance.wgsl`, `tonemap.wgsl` and the output binding.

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

// Tone map for a display by Neutral (1), AgX (2), Filmic (3) or none (4); 0 writes the exposed luminance, linear.
override GW_TONE_MAP: u32 = 1u;
override GW_HEADROOM: f32 = 1.0;
override GW_DITHER: bool = true;
// Whether a background is bound; without one the clouds alone are written, premultiplied, with their transmittance.
override GW_BACKGROUND: bool = true;

// How far apart two layers have to be, as a share of the nearer one's distance, for one to lie wholly in front: no more
// than a mean distance is sure of, or a cloud in front lets the one behind show through it.
const GW_ORDER_APART: f32 = 0.1;
// The distance at which the air has hidden the shade of the deep layer and the high sheet to 1/e, in km.
const GW_GROUND_AIR: f32 = 90.0;

// The mean distance in km of what a layer shows, from its distances summed by their shares of a pixel and those shares:
// far beyond everything where it shows nothing.
fn gwMeanDistance(met: vec4f) -> f32 {
    return select(1e9, met.x / max(met.y, 1e-6), met.y > 1e-3);
}

@compute @workgroup_size(8, 8, 1)
fn gwCompose(@builtin(global_invocation_id) id: vec3u) {
    let size = gwOutputSize();
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
    let low = textureSampleLevel(gwClouds, gwCloudsSampler, uv, 0.0);
    let v = gwPixelRay(vec2f(id.xy) + 0.5, size);
    let o = vec3f(0.0, 0.0, gwParams.planetRadius + gwParams.observerAltitude);
    // The deep layer as its own march wrote it, from four taps two thirds of a texel out, as the layered model composes
    // its march: its jitter's grain goes.
    var deep = vec4f(0.0);
    var met = vec4f(0.0);
    if (gwHighPlaced.z > 0.5) {
        let apart = 2.0 / 3.0 / vec2f(textureDimensions(gwDeepLight));
        for (var k = 0; k < 4; k = k + 1) {
            let tap = uv + (vec2f(f32(k & 1), f32(k >> 1)) * 2.0 - 1.0) * apart;
            deep = deep + 0.25 * textureSampleLevel(gwDeepLight, gwCloudsSampler, tap, 0.0);
            met = met + 0.25 * textureSampleLevel(gwDeepDepth, gwCloudsSampler, tap, 0.0);
        }
    }
    let sun = normalize(gwParams.sunDirection);
    let earth = gwSphere(o, v, gwParams.planetRadius);
    let grounded = earth.hits && earth.near > 0.0;
    // What the ground keeps of its light under all the clouds at once: the optical depths towards the sun add, so what
    // the cloudscape, the deep layer and the high sheet let through of it multiply, and dim the sun's share once.
    var kept = 1.0;
    // The air in front of the ground under the high sheet, which gwAirUnderDeck knows nothing of: as shaded as the ground
    // at the ray's end, as far as the air does not hide that. Under the deep layer only where the ray runs through its
    // shade, as the cloud pass found it along the ray (`z` of its depths): a tower's shadow far off leaves the air lit.
    var airKept = 1.0;
    let cloudsMet = textureSampleLevel(gwCloudsDepth, gwCloudsSampler, uv, 0.0);
    if (grounded) {
        let g = o + v * earth.near;
        let cloudscape = gwGroundShadow(g, sun);
        let deepThrough = select(1.0, met.z / met.w, met.w > 1e-3);
        var sheetThrough = 1.0;
        if (gwHighPlaced.y > 0.5) {
            sheetThrough = textureLoad(gwHighShadow, vec2i(id.xy), 0).r;
        }
        let share = gwSunShare(normalize(g), sun);
        kept = gwGroundKept(share, cloudscape.x * deepThrough * sheetThrough, cloudscape.y);
        airKept = mix(1.0, gwGroundKept(share, sheetThrough, 1.0), exp(-earth.near / GW_GROUND_AIR));
    }
    var behind = vec3f(0.0);
    if (GW_BACKGROUND) {
        behind = textureLoad(gwBackground, vec2i(id.xy), 0).rgb;
        // The ground in the clouds' shadow: what it sends back dimmed, the air in front of it kept.
        // The air under the deck in its shadow, in front of the ground and of the sky alike.
        if (grounded) {
            let air = gwAirAt(uv, earth.near, behind);
            let shaded = gwAirUnderDeck(uv, o, v, earth.near, behind);
            let opaque = 1.0 - dot(shaded.transmittance, vec3f(1.0 / 3.0));
            let veiled = mix(shaded.luminance, gwLayerMurk(gwParams.horizonLuminance) * opaque, cloudsMet.z);
            behind = veiled * airKept + (behind - air.luminance) * kept;
        } else {
            let far = 1e9;
            behind = max(behind - (gwAirAt(uv, far, behind).luminance - gwAirUnderDeck(uv, o, v, far, behind).luminance), vec3f(0.0));
        }
    }
    var sheet = GwLayer(vec3f(0.0), 1.0);
    var above = false;
    if (gwHighPlaced.y > 0.5) {
        let high = textureLoad(gwHighLight, vec2i(id.xy), 0);
        sheet = GwLayer(high.rgb, high.a);
        above = gwParams.observerAltitude > gwHighPlaced.x;
    }
    // The deep layer and the cloudscape, the nearer in front: each has one distance a pixel, so where they reach through
    // one another the order is that of their middles, turned over softly.
    var lower = GwLayer(low.rgb, low.a);
    if (gwHighPlaced.z > 0.5) {
        let near = gwMeanDistance(cloudsMet);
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
    var alpha = clouds.transmittance * select(1.0, mix(1.0, kept, exp(-earth.near / GW_GROUND_AIR)), grounded);
    if (GW_BACKGROUND) {
        color = behind * clouds.transmittance + clouds.luminance;
        alpha = 1.0;
    }
    // The corona of the Sun and of the Moon, where the clouds let some of their light through: not along a ray that
    // ends on the ground, which a Sun under the horizon would shine through.
    let level = gwParams.planetRadius / (gwParams.planetRadius + max(gwParams.observerAltitude, 0.0));
    if (gwParams.coronaRadius > 0.0 && clouds.transmittance < 1.0 && v.z > -sqrt(max(1.0 - level * level, 0.0))) {
        let sun = gwCorona(v, normalize(gwParams.sunDirection), gwParams.sunIlluminance, clouds.transmittance, gwParams.coronaRadius, gwParams.coronaSpread);
        let moon = gwCorona(v, normalize(gwParams.moonDirection), gwParams.moonIlluminance, clouds.transmittance, gwParams.coronaRadius, gwParams.coronaSpread);
        color = color + sun + moon;
    }
    color = hdApplyWhiteBalance(color, gwParams.whiteBalance) * gwParams.exposure;
    if (GW_TONE_MAP != 0u) {
        color = hdToneMap(color, GW_TONE_MAP, GW_HEADROOM);
        if (GW_DITHER) {
            color = clamp(hdDitherBlue(color, id.xy, 255.0, gwBlueNoise), vec3f(0.0), hdEncodeSrgbExtended(vec3f(GW_HEADROOM), GW_HEADROOM));
        }
    }
    gwOutputStore(id.xy, vec4f(color, alpha));
}
