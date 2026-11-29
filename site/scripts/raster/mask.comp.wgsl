// Covered where the scene hides every pixel within 4 of this one: a pass at a third of the size still finds all of its
// taps hidden, so no cloud or sky is skipped that an up-rez would read.
@group(0) @binding(0) var rzSceneDepth: texture_2d<f32>;
@group(0) @binding(1) var rzMaskOut: texture_storage_2d<r32uint, write>;

@compute @workgroup_size(8, 8, 1)
fn rzMaskPass(@builtin(global_invocation_id) id: vec3u) {
    let size = vec2i(textureDimensions(rzSceneDepth));
    if (any(vec2i(id.xy) >= size)) {
        return;
    }
    var covered = 1u;
    for (var y = -4; y <= 4; y++) {
        for (var x = -4; x <= 4; x++) {
            let at = clamp(vec2i(id.xy) + vec2i(x, y), vec2i(0), size - 1);
            if (textureLoad(rzSceneDepth, at, 0).r == 0.0) {
                covered = 0u;
            }
        }
    }
    textureStore(rzMaskOut, id.xy, vec4u(covered, 0u, 0u, 0u));
}
