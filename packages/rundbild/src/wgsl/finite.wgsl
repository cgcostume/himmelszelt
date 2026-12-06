// What an rgba16float output can hold: light whose largest channel exceeds 65504, the largest half float, scaled down
// to it, its color kept, rather than stored as infinity. Requires nothing.

const RB_HALF_MAX = 65504.0;

fn rbFinite(c: vec3f) -> vec3f {
    let m = max(c.r, max(c.g, c.b));
    return select(c, c * (RB_HALF_MAX / m), m > RB_HALF_MAX);
}
