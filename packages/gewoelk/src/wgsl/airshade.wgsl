// The air in the clouds' shade, as every pass reads it: the air along a pixel's ray takes less of the sun's light where
// a cloud stands between it and the sun, darker air under a cloud and a shower, and towards a low sun shafts of light
// between clouds. The air shade pass asks along each ray how much of the air's light lies in shade, from the observer
// out to `GW_AIR_FADES` fades, and writes the mean share of its light the shade takes in front of four points: those in
// front of which lie 1/16, 4/16, 9/16 and all of the air's light, closer near the observer, where most clouds are. A
// point at any distance reads its share between them. Binding-free.

// How much of the air's light comes from the sun directly, what a cloud's shade takes: the rest is the sky's and the
// ground's light scattered more than once, which only a deck overhead takes.
const GW_AIR_SUN_SHARE: f32 = 0.8;
// How far along a ray the shade is asked, in fades of the air: all but 2% of the air's light comes from nearer.
const GW_AIR_FADES: f32 = 4.0;

// The share of the air's light up to `t` km along a ray, of all of it up to `GW_AIR_FADES` fades, the air fading to 1/e
// over `fade` km.
fn gwAirQuantile(t: f32, fade: f32) -> f32 {
    return (1.0 - exp(-max(t, 0.0) / fade)) / (1.0 - exp(-GW_AIR_FADES));
}

// The distance in km up to which a share `u` of the air's light comes, gwAirQuantile's inverse.
fn gwAirAtQuantile(u: f32, fade: f32) -> f32 {
    return -fade * log(1.0 - u * (1.0 - exp(-GW_AIR_FADES)));
}

// The share of the air's light in front of a point `t` km along a pixel's ray that its clouds' shade takes, from the
// ray's `shade` as the air shade pass wrote it.
fn gwAirShadeAt(shade: vec4f, t: f32, fade: f32) -> f32 {
    let q = clamp(4.0 * sqrt(gwAirQuantile(t, max(fade, 1e-3))), 1.0, 4.0) - 1.0;
    let k = min(u32(q), 2u);
    return mix(shade[k], shade[k + 1u], q - f32(k));
}

// The shade's maps over the ground around the observer, `reach` km each way along the surface, finer near them: a
// coordinate in [0, 1] on each axis by the square root of the distance, and back.
fn gwShadeUv(g: vec2f, reach: f32) -> vec2f {
    return 0.5 + 0.5 * sign(g) * sqrt(min(abs(g) / reach, vec2f(1.0)));
}

fn gwShadeGround(uv: vec2f, reach: f32) -> vec2f {
    let w = 2.0 * uv - 1.0;
    return sign(w) * w * w * reach;
}
