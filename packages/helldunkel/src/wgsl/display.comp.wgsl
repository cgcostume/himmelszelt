// The display pass, the one finish of a frame: pre-exposed scene-linear light in, a display's pixels out. White balance,
// with night vision if asked, the tone curve with its sRGB encoding and headroom, blue noise dither, store. A pass, so it
// declares its bindings, but for the target's, which `display.ts` adds by its format. Requires `whitebalance.wgsl`,
// `vision.wgsl` and `tonemap.wgsl`.

struct HdDisplayParams {
    whiteBalance: mat3x3f,
    // What the source holds cd/m² multiplied by, the camera's exposure, copied here on the GPU or written by the CPU.
    exposure: f32,
    curve: u32,
    headroom: f32,
    dither: u32,
    nightVision: HdNightVision,
    frame: u32,
    // 1 for a source in cd/m², the precise mode: the pass multiplies it by `exposure` itself.
    exposes: u32,
}

@group(0) @binding(0) var<uniform> hdDisplayParams: HdDisplayParams;
@group(0) @binding(1) var hdDisplaySource: texture_2d<f32>;
@group(0) @binding(2) var hdDisplayNoise: texture_2d<f32>;

@compute @workgroup_size(8, 8)
fn hdDisplay(@builtin(global_invocation_id) id: vec3u) {
    if (any(id.xy >= textureDimensions(hdDisplayTarget))) {
        return;
    }
    let exposure = max(hdDisplayParams.exposure, 1e-30);
    let loaded = textureLoad(hdDisplaySource, id.xy, 0).rgb;
    let stored = select(loaded, loaded * exposure, hdDisplayParams.exposes != 0u);
    var light: vec3f;
    // The rods see the light as it is, the cones as adapted to its color: both in one step, on cd/m².
    let vision = hdDisplayParams.nightVision;
    if (vision.model != HD_NIGHT_VISION_OFF) {
        light = hdNightVisionBalanced(stored / exposure, hdDisplayParams.whiteBalance, exposure, vision) * exposure;
    } else {
        light = hdApplyWhiteBalance(stored, hdDisplayParams.whiteBalance);
    }
    let headroom = hdDisplayParams.headroom;
    var color = hdToneMap(light, hdDisplayParams.curve, headroom);
    if (hdDisplayParams.dither != 0u) {
        let noise = hdBlueNoise(hdDisplayNoise, id.xy, hdDisplayParams.frame);
        color = clamp(hdDitherBy(color, noise, 255.0), vec3f(0.0), hdEncodeSrgbExtended(vec3f(headroom), headroom));
    }
    textureStore(hdDisplayTarget, vec2i(id.xy), vec4f(color, 1.0));
}
