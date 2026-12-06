// The spread grid, summed by the bin pass, widened into each star's point spread: the grid halved level by level, each texel the
// mean of the four below it, then added back up from the coarsest level, each level its share of the light,
// `spreadWeights`, and the sum of those above it blurred by a tent. The finest level's share is not added: the bin and
// compose passes draw it around each star, a Gaussian as wide. A level holds the light about twice as wide as the
// one below, and the shares make the sum fall as spread light does, with the cube of the distance: light is moved, none is
// added, whatever the number of stars. The grid holds exposed luminance in units of display white, as half floats
// scaled by `shSpreadStore`.
// Requires `params.wgsl`, `hz.wgsl`, and `air.wgsl` and `seeing.wgsl` (dunstkreis').

@group(0) @binding(0) var<uniform> shParams: ShParams;
// The finest level, three floats a texel as bits, as the bin pass summed them.
@group(0) @binding(1) var<storage, read> shSpreadSums: array<u32>;
// The level this dispatch writes, the level below it, which it halves, or its own level, which it adds up, and the
// sum of the levels above it.
@group(0) @binding(2) var shSpreadLevel: texture_storage_2d<rgba16float, write>;
@group(0) @binding(3) var shSpreadFiner: texture_2d<f32>;
@group(0) @binding(4) var shSpreadCoarser: texture_2d<f32>;
@group(0) @binding(5) var shSpreadSampler: sampler;
@group(0) @binding(6) var<uniform> shSpreadStep: ShSpreadStep;
@group(0) @binding(7) var<uniform> shCamera: HzCamera;

// Which level a dispatch writes.
struct ShSpreadStep {
    level: u32,
    pad0: u32,
    pad1: u32,
    pad2: u32,
}

// The size of the finest level in texels: the target and its margin, at the grid's scale.
fn shSpreadSize() -> vec2u {
    return (vec2u(shCamera.size) + 2u * SH_SPREAD_MARGIN + SH_SPREAD_SCALE - 1u) / SH_SPREAD_SCALE;
}

fn shSpreadSum(texel: vec2u) -> vec3f {
    let size = shSpreadSize();
    if (any(texel >= size)) {
        return vec3f(0.0);
    }
    let at = (texel.y * size.x + texel.x) * 3u;
    return vec3f(bitcast<f32>(shSpreadSums[at]), bitcast<f32>(shSpreadSums[at + 1u]), bitcast<f32>(shSpreadSums[at + 2u]));
}

// A texel of the level below: none past its edge, so the mean keeps the light where the grid does not divide evenly.
fn shSpreadBelow(texel: vec2u) -> vec3f {
    if (shSpreadStep.level == 1u) {
        return shSpreadSum(texel);
    }
    if (any(texel >= textureDimensions(shSpreadFiner))) {
        return vec3f(0.0);
    }
    return textureLoad(shSpreadFiner, texel, 0).rgb / shSpreadStore(shSpreadStep.level - 1u);
}

@compute @workgroup_size(8, 8)
fn shSpreadDown(@builtin(global_invocation_id) id: vec3u) {
    if (any(id.xy >= textureDimensions(shSpreadLevel))) {
        return;
    }
    let base = id.xy * 2u;
    let sum = shSpreadBelow(base) + shSpreadBelow(base + vec2u(1u, 0u)) + shSpreadBelow(base + vec2u(0u, 1u)) + shSpreadBelow(base + 1u);
    let stored = 0.25 * sum * shSpreadStore(shSpreadStep.level);
    textureStore(shSpreadLevel, vec2i(id.xy), vec4f(min(stored, vec3f(SH_SPREAD_MOST)), 1.0));
}

@compute @workgroup_size(8, 8)
fn shSpreadUp(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(shSpreadLevel);
    if (any(id.xy >= size)) {
        return;
    }
    let level = shSpreadStep.level;
    // The finest level's share is drawn around each star itself, round however bright: here only the coarser ones.
    var light = vec3f(0.0);
    if (level > 0u) {
        light = textureLoad(shSpreadFiner, id.xy, 0).rgb * (shParams.spreadWeights[level / 4u][level % 4u] / shSpreadStore(level));
    }
    if (level + 1u < shParams.spreadLevels) {
        // The coarser level spans twice this one's texels, and as many more where this one's count is odd.
        let coarser = vec2f(textureDimensions(shSpreadCoarser));
        let center = (vec2f(id.xy) + 0.5) * 0.5;
        let unstore = 1.0 / shSpreadStore(level + 1u);
        for (var y = -1; y <= 1; y = y + 1) {
            for (var x = -1; x <= 1; x = x + 1) {
                let weight = f32((2 - abs(x)) * (2 - abs(y))) / 16.0;
                let uv = (center + vec2f(f32(x), f32(y)) * 0.5) / coarser;
                light = light + textureSampleLevel(shSpreadCoarser, shSpreadSampler, uv, 0.0).rgb * (weight * unstore);
            }
        }
    }
    textureStore(shSpreadLevel, vec2i(id.xy), vec4f(min(light * shSpreadStore(level), vec3f(SH_SPREAD_MOST)), 1.0));
}
