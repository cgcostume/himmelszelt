// A cube map's next mip level from the one above: each texel the mean of the four it covers, face by face. Requires
// `cube.wgsl` and the output, `rbMipOutput`, first. A pass, so it declares its source. The level above is read as a
// cube, at its texels' centers with a nearest sampler, so any float format works and the texture has the one view
// dimension WebGPU's compatibility mode allows.

@group(0) @binding(0) var rbMipSource: texture_cube<f32>;
@group(0) @binding(1) var rbMipSampler: sampler;

@compute @workgroup_size(8, 8, 1)
fn rbCubeMip(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(rbMipOutput);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let above = textureDimensions(rbMipSource).x;
    var sum = vec4f(0.0);
    for (var k = 0u; k < 4u; k = k + 1u) {
        let texel = min(id.xy * 2u + vec2u(k & 1u, k >> 1u), vec2u(above - 1u));
        sum = sum + textureSampleLevel(rbMipSource, rbMipSampler, rbCubeDirection(id.z, texel, above), 0.0);
    }
    textureStore(rbMipOutput, vec2i(id.xy), i32(id.z), sum / 4.0);
}
