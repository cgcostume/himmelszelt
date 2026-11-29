// A cube map's next mip level from the one above: each texel the mean of what it covers there, face by face. Requires
// `cube.wgsl` and the output, `rbMipOutput`, first. A pass, so it declares its source. The level above is read as a
// cube, at its texels' centers with a nearest sampler, so any float format works and the texture has the one view
// dimension WebGPU's compatibility mode allows.

@group(0) @binding(0) var rbMipSource: texture_cube<f32>;
@group(0) @binding(1) var rbMipSampler: sampler;

fn rbMipTexel(face: u32, texel: vec2u, above: u32) -> vec4f {
    return textureSampleLevel(rbMipSource, rbMipSampler, rbCubeDirection(face, texel, above), 0.0);
}

@compute @workgroup_size(8, 8, 1)
fn rbCubeMip(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(rbMipOutput);
    if (id.x >= size.x || id.y >= size.y) {
        return;
    }
    let above = textureDimensions(rbMipSource).x;
    // An odd level above, 2n + 1 texels across for the n below: texel i covers 2i, 2i + 1 and 2i + 2 there by the
    // shares (n - i, n, i + 1) / (2n + 1), so the face's last row is not dropped and its edges stay where they are.
    if (above % 2u == 1u && above > 1u) {
        let wx = vec3f(f32(size.x - id.x), f32(size.x), f32(id.x + 1u)) / f32(above);
        let wy = vec3f(f32(size.x - id.y), f32(size.x), f32(id.y + 1u)) / f32(above);
        var mean = vec4f(0.0);
        for (var k = 0u; k < 9u; k = k + 1u) {
            mean = mean + wx[k % 3u] * wy[k / 3u] * rbMipTexel(id.z, id.xy * 2u + vec2u(k % 3u, k / 3u), above);
        }
        textureStore(rbMipOutput, vec2i(id.xy), i32(id.z), mean);
        return;
    }
    var sum = vec4f(0.0);
    for (var k = 0u; k < 4u; k = k + 1u) {
        let texel = min(id.xy * 2u + vec2u(k & 1u, k >> 1u), vec2u(above - 1u));
        sum = sum + rbMipTexel(id.z, texel, above);
    }
    textureStore(rbMipOutput, vec2i(id.xy), i32(id.z), sum / 4.0);
}
