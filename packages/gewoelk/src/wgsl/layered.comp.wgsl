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

// Tone map for a display by Neutral (1), AgX (2), Filmic (3) or none (4); 0 writes the exposed luminance, linear.
override GW_TONE_MAP: u32 = 1u;
override GW_HEADROOM: f32 = 1.0;
override GW_DITHER: bool = true;
// Whether a background is bound; without one the clouds alone are written, premultiplied, with their transmittance.
override GW_BACKGROUND: bool = true;

// The distance at which the air has hidden the ground's shadows to 1/e, in km.
const GW_GROUND_AIR: f32 = 90.0;

@compute @workgroup_size(8, 8, 1)
fn gwLayeredCompose(@builtin(global_invocation_id) id: vec3u) {
    let size = gwOutputSize();
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let ndc = (vec2f(id.xy) + 0.5) / vec2f(size) * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
    let v = hzProjectRay(gwParams.inverseViewProjection, ndc, clamp(gwParams.projectionDistance, 0.0, 1.0));
    // The layers from four taps two thirds of a texel of theirs out: a box three texels wide where a pixel sits on a
    // texel, over which the march's jitter is even by design, so its grain goes. Between texels, as at any share of the
    // frame but all of it, that is no box: it weighs the texels to either side most, and the grain shows as a raster.
    // The box filter takes the box at each of the four texels around the pixel and blends the four, in four taps too.
    var layers = vec4f(0.0, 0.0, 0.0, 1.0);
    var ground = vec2f(0.0);
    if (gwLayered.y > 0.5) {
        let uv = (vec2f(id.xy) + 0.5) / vec2f(size);
        let texels = vec2f(textureDimensions(gwLayersLight));
        layers = vec4f(0.0);
        if (gwLayered.w > 0.5) {
            // Along an axis the texels from one before to two after weigh (1 - f) / 3, 1 / 3, 1 / 3 and f / 3: two taps,
            // each between two of them.
            let at = uv * texels - 0.5;
            let f = fract(at);
            let weight = array(2.0 - f, 1.0 + f);
            let tap = array((floor(at) - 0.5 + 1.0 / (2.0 - f)) / texels, (floor(at) + 1.5 + f / (1.0 + f)) / texels);
            for (var k = 0; k < 4; k = k + 1) {
                let a = k & 1;
                let b = k >> 1;
                let w = weight[a].x * weight[b].y / 9.0;
                layers = layers + w * textureSampleLevel(gwLayersLight, gwLayersSampler, vec2f(tap[a].x, tap[b].y), 0.0);
                ground = ground + w * textureSampleLevel(gwLayersDepth, gwLayersSampler, vec2f(tap[a].x, tap[b].y), 0.0).zw;
            }
        } else {
            let apart = 2.0 / 3.0 / texels;
            for (var k = 0; k < 4; k = k + 1) {
                let corner = vec2f(f32(k & 1), f32(k >> 1)) * 2.0 - 1.0;
                layers = layers + 0.25 * textureSampleLevel(gwLayersLight, gwLayersSampler, uv + corner * apart, 0.0);
                ground = ground + 0.25 * textureSampleLevel(gwLayersDepth, gwLayersSampler, uv + corner * apart, 0.0).zw;
            }
        }
    }
    var sunThrough = select(1.0, ground.x / ground.y, ground.y > 1e-3);
    var high = vec4f(0.0, 0.0, 0.0, 1.0);
    if (gwLayered.z > 0.5) {
        high = textureLoad(gwHighLight, vec2i(id.xy), 0);
        sunThrough = sunThrough * textureLoad(gwHighShadow, vec2i(id.xy), 0).r;
    }
    // Where the ray ends on the ground, the sun's share of its light dimmed once by all the clouds, the sky's kept, the
    // air in front hiding the far ground's shadow as it hides the ground.
    var kept = 1.0;
    let o = vec3f(0.0, 0.0, gwParams.planetRadius + gwParams.observerAltitude);
    let earth = gwSphere(o, v, gwParams.planetRadius);
    if (earth.hits && earth.near > 0.0) {
        let share = gwSunShareOf(dot(normalize(gwParams.sunDirection), normalize(o + v * earth.near)), gwParams.sunIlluminance, gwParams.skyIrradiance);
        kept = mix(1.0, gwGroundKept(share, sunThrough, 1.0), exp(-earth.near / GW_GROUND_AIR));
    }
    // The sheet lies behind the layers for an observer under it, in front for one above.
    var front = layers;
    var back = high;
    if (gwParams.observerAltitude > gwLayered.x) {
        front = high;
        back = layers;
    }
    var color = back.rgb * front.a + front.rgb;
    var alpha = back.a * front.a;
    let through = alpha;
    alpha = alpha * kept;
    if (GW_BACKGROUND) {
        color = color + textureLoad(gwBackground, vec2i(id.xy), 0).rgb * alpha;
        alpha = 1.0;
    }
    // The corona of the Sun and of the Moon, where the clouds let some of their light through: not along a ray that
    // ends on the ground, which a Sun under the horizon would shine through.
    let level = gwParams.planetRadius / (gwParams.planetRadius + max(gwParams.observerAltitude, 0.0));
    if (gwParams.coronaRadius > 0.0 && through < 1.0 && v.z > -sqrt(max(1.0 - level * level, 0.0))) {
        let sun = gwCorona(v, normalize(gwParams.sunDirection), gwParams.sunIlluminance, through, gwParams.coronaRadius, gwParams.coronaSpread);
        let moon = gwCorona(v, normalize(gwParams.moonDirection), gwParams.moonIlluminance, through, gwParams.coronaRadius, gwParams.coronaSpread);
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
