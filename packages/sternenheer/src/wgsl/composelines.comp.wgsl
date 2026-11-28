// The compose pass with the constellations' lines over the stars, where the pixel sees sky, as a hint on the display:
// the same however the image is exposed. Requires what `compose.comp.wgsl` requires, `compose.comp.wgsl` itself and
// `lineparams.wgsl`.

// The constellations' lines in pieces, binned into tiles, `lines.comp.wgsl`.
@group(0) @binding(9) var<storage, read> shPieces: array<ShPiece>;
@group(0) @binding(10) var<storage, read> shLineCounts: array<u32>;
@group(0) @binding(11) var<storage, read> shLineEntries: array<u32>;
@group(0) @binding(17) var<uniform> shLineParams: ShLineParams;

// How much of a constellation's line covers the pixel: the nearest piece's, antialiased over a pixel, fading out
// towards the two stars the line joins, so it points at them without touching them.
fn shLinesAt(pixel: vec2f, tile: u32) -> f32 {
    let count = min(shLineCounts[tile], SH_LINE_CAPACITY);
    var cover = 0.0;
    for (var k = 0u; k < count; k = k + 1u) {
        let piece = shPieces[shLineEntries[tile * SH_LINE_CAPACITY + k]];
        let along = piece.b - piece.a;
        let t = clamp(dot(pixel - piece.a, along) / max(dot(along, along), 1e-6), 0.0, 1.0);
        let distance = length(pixel - (piece.a + along * t));
        let gap = smoothstep(shLineParams.gap, shLineParams.gap + 3.0, min(length(pixel - piece.starA), length(pixel - piece.starB)));
        cover = max(cover, piece.shown * gap * clamp(0.5 * shLineParams.width + 0.5 - distance, 0.0, 1.0));
    }
    return cover;
}

@compute @workgroup_size(8, 8, 1)
fn shComposeLines(@builtin(global_invocation_id) id: vec3u) {
    if (id.x >= shParams.width || id.y >= shParams.height) {
        return;
    }
    let light = shSkyLight(id.xy);
    var color = light.rgb;
    if (light.a > 0.0) {
        let cover = shLinesAt(vec2f(id.xy) + 0.5, shTileOf(id.xy));
        color = color + shLineParams.color * (shLineParams.opacity * cover / shParams.displayExposure);
    }
    shFinish(id.xy, color);
}
