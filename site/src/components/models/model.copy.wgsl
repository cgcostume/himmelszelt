// The frame before the models, kept aside for the ground's shadow to read, and with several samples a pixel the models'
// light with its coverage, resolved, laid over the frame: what a multisampled copy of the frame would resolve to.

@group(0) @binding(0) var modelFrameBefore: texture_2d<f32>;
@group(0) @binding(1) var modelKept: texture_storage_2d<rgba16float, write>;

@compute @workgroup_size(8, 8, 1)
fn modelKeep(@builtin(global_invocation_id) id: vec3u) {
    if (all(id.xy < textureDimensions(modelKept))) {
        textureStore(modelKept, id.xy, textureLoad(modelFrameBefore, id.xy, 0));
    }
}

@vertex
fn modelCopyVertex(@builtin(vertex_index) vertex: u32) -> @builtin(position) vec4f {
    let corner = vec2f(f32((vertex << 1u) & 2u), f32(vertex & 2u));
    return vec4f(corner * 2.0 - 1.0, 0.0, 1.0);
}

@group(0) @binding(0) var modelCovered: texture_2d<f32>;

@fragment
fn modelCopyFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
    return textureLoad(modelCovered, vec2i(at.xy), 0);
}
