// The faked scene's depth into a depth32float texture, as a rasterizer leaves it: only a render pass writes depth, so
// this one pass of the harness is not a compute pass. It runs once a view, outside the timed frames.

@group(0) @binding(0) var rzSceneDepth: texture_2d<f32>;

@vertex
fn rzFullscreen(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
    let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
    return vec4f(uv * 2.0 - 1.0, 0.0, 1.0);
}

@fragment
fn rzDepthOut(@builtin(position) position: vec4f) -> @builtin(frag_depth) f32 {
    return textureLoad(rzSceneDepth, vec2u(position.xy), 0).r;
}
