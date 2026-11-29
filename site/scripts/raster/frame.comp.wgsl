// The frame's composing steps that no package owns yet (FRAME.md section 3), as plain as an engine would write them:
// the sky and the bodies behind it where the depth is clear, the engine's color elsewhere; then the clouds over that.
// The layers are pre-exposed; stars and the Moon are written without a background, the Moon's alpha what its disc
// leaves of what lies behind it, and its layer written in the disc's box alone: outside it, the empty layer.

struct RzFrame {
    stars: u32,
    moon: u32,
    scene: u32,
    skipped: u32,
    // The pixels the Moon's pass wrote, first and one past the last.
    moonBox: vec4u,
}

@group(0) @binding(0) var<uniform> rzFrame: RzFrame;
@group(0) @binding(1) var rzSky: texture_2d<f32>;
@group(0) @binding(2) var rzStars: texture_2d<f32>;
@group(0) @binding(3) var rzMoon: texture_2d<f32>;
@group(0) @binding(4) var rzColor: texture_2d<f32>;
@group(0) @binding(5) var rzDepth: texture_2d<f32>;
@group(0) @binding(6) var rzMerged: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8, 1)
fn rzMerge(@builtin(global_invocation_id) id: vec3u) {
    if (any(id.xy >= textureDimensions(rzMerged))) {
        return;
    }
    if (rzFrame.scene != 0u && textureLoad(rzDepth, id.xy, 0).r != 0.0) {
        textureStore(rzMerged, id.xy, vec4f(textureLoad(rzColor, id.xy, 0).rgb, 1.0));
        return;
    }
    var behind = vec3f(0.0);
    if (rzFrame.stars != 0u) {
        behind = textureLoad(rzStars, id.xy, 0).rgb;
    }
    if (rzFrame.moon != 0u && all(id.xy >= rzFrame.moonBox.xy) && all(id.xy < rzFrame.moonBox.zw)) {
        let moon = textureLoad(rzMoon, id.xy, 0);
        behind = moon.rgb + moon.a * behind;
    }
    textureStore(rzMerged, id.xy, vec4f(textureLoad(rzSky, id.xy, 0).rgb + behind, 1.0));
}

@group(0) @binding(0) var<uniform> rzOverFrame: RzFrame;
@group(0) @binding(1) var rzClouds: texture_2d<f32>;
@group(0) @binding(2) var rzBehind: texture_2d<f32>;
@group(0) @binding(3) var rzMask: texture_2d<u32>;
@group(0) @binding(4) var rzScene: texture_storage_2d<rgba16float, write>;

// Where the clouds' passes skipped a covered pixel they wrote nothing: the scene shows there.
@compute @workgroup_size(8, 8, 1)
fn rzOver(@builtin(global_invocation_id) id: vec3u) {
    if (any(id.xy >= textureDimensions(rzScene))) {
        return;
    }
    let behind = textureLoad(rzBehind, id.xy, 0);
    if (rzOverFrame.skipped != 0u && textureLoad(rzMask, id.xy, 0).r != 0u) {
        textureStore(rzScene, id.xy, behind);
        return;
    }
    let clouds = textureLoad(rzClouds, id.xy, 0);
    textureStore(rzScene, id.xy, vec4f(clouds.rgb + clouds.a * behind.rgb, 1.0));
}
