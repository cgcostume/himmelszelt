// What the Milky Way's map is multiplied by in each cell of the sky for the frame's limiting magnitude: the map's
// light there, plus the light of the stars the map lacks there, minus what the stars the frame draws there take of
// both, over the map's light, never below 0. The cells lie in pbrt's octahedral equal-area square; the texture
// has a border of one cell around it, copied across the square's folds, so the compose pass reads it filtered. Requires
// `seeing.wgsl` (dunstkreis'), `params.wgsl`, `hz.wgsl` and `frame.wgsl`.

struct ShCellParams {
    // The table's first limiting magnitude and its step, how many it holds, and the cells across.
    first: f32,
    step: f32,
    levels: u32,
    size: u32,
}

@group(0) @binding(0) var<uniform> shCell: ShCellParams;
// Per cell and limiting magnitude: the stars the map lacks less what the drawn ones take, over the map's light.
@group(0) @binding(1) var<storage, read> shCellTable: array<f32>;
@group(0) @binding(2) var shCellFactors: texture_storage_2d<rgba16float, write>;
@group(0) @binding(3) var<uniform> shParams: ShParams;
@group(0) @binding(4) var<uniform> shCamera: HzCamera;

@compute @workgroup_size(8, 8, 1)
fn shMilkyWayCells(@builtin(global_invocation_id) id: vec3u) {
    let n = i32(shCell.size);
    if (any(id.xy >= vec2u(shCell.size + 2u))) {
        return;
    }
    // The border's cell across the fold, as pbrt's WrapEqualAreaSquare.
    var c = vec2i(id.xy) - 1;
    if (c.x < 0) {
        c = vec2i(-c.x - 1, n - 1 - c.y);
    } else if (c.x >= n) {
        c = vec2i(2 * n - 1 - c.x, n - 1 - c.y);
    }
    if (c.y < 0) {
        c = vec2i(n - 1 - c.x, -c.y - 1);
    } else if (c.y >= n) {
        c = vec2i(n - 1 - c.x, 2 * n - 1 - c.y);
    }
    let at = clamp((shMagnitudeLimit() - shCell.first) / shCell.step, 0.0, f32(shCell.levels - 1u));
    let level = min(u32(at), shCell.levels - 2u);
    let base = u32(c.y * n + c.x) * shCell.levels + level;
    let share = mix(shCellTable[base], shCellTable[base + 1u], at - f32(level));
    // Held under what a half float holds, where a cell's map is nearly black.
    textureStore(shCellFactors, id.xy, vec4f(clamp(1.0 + share, 0.0, 1e4), 0.0, 0.0, 1.0));
}
