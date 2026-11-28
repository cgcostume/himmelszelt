// What the constellations' lines take besides the stars' params, a struct only, no binding, and the pieces they are
// drawn in: for `lines.comp.wgsl`, which bins them, and `composelines.comp.wgsl`, which draws them.

struct ShLineParams {
    // Their color in units of display white and how much of it shows; their width in pixels and how far from a star
    // they stop, in pixels; and which constellations show, a bit each.
    color: vec3f,
    opacity: f32,
    width: f32,
    gap: f32,
    pad0: f32,
    pad1: f32,
    constellations: vec4u,
}

// A piece of a constellation's line on the target, in pixels: its two ends, the two stars its line joins, and whether
// it shows.
struct ShPiece {
    a: vec2f,
    b: vec2f,
    starA: vec2f,
    starB: vec2f,
    shown: f32,
    pad0: f32,
    pad1: f32,
    pad2: f32,
}

// The pieces a constellation's line is drawn in, and how many of them a tile holds.
const SH_LINE_PIECES: u32 = 8u;
const SH_LINE_CAPACITY: u32 = 16u;
