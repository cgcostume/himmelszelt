// The scene for gewoelk from the multisampled one: each pixel takes its nearest sample's, never a mean of a mountain's
// distance and the sky's nothing behind it.

@group(0) @binding(0) var modelSamples: texture_multisampled_2d<f32>;
@group(0) @binding(1) var modelScene: texture_storage_2d<rgba32float, write>;

@compute @workgroup_size(8, 8, 1)
fn modelSceneResolve(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(modelSamples);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    var nearest = vec4f(0.0);
    for (var s = 0u; s < textureNumSamples(modelSamples); s = s + 1u) {
        let sample = textureLoad(modelSamples, vec2i(id.xy), s);
        if (sample.x > 0.0 && (nearest.x == 0.0 || sample.x < nearest.x)) {
            nearest = sample;
        }
    }
    textureStore(modelScene, vec2i(id.xy), nearest);
}
