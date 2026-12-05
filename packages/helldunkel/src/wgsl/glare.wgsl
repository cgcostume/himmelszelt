// Veiling glare: the eye scatters a little of the light of anything bright across the whole retina, a veil that lies
// over everything near it, and over the Sun it is most of what is seen. CIE's general disability glare equation
// (CIE 146:2002, CIE Equations for Disability Glare; Vos 2003, On the cause of disability glare and its dependence on
// glare angle, age and ocular pigmentation), measured on people: the veil's luminance per lux the source throws into
// the eye, by the angle to it in degrees, from 0.1° to 100°, the eye's age in years and its pigment, 0 for very dark
// eyes, 0.5 brown, 1 blue-green, 1.2 light blue. A camera's lens veils by a flare and a tail of its own that no one
// equation fits; this scaled down only stands in for it. Binding-free. A point source only.

// The veil in cd/m² per lux at the eye, at `angle` degrees from the source. Inside 0.1°, where the equation ends, it is
// rounded off: a cap that leaves the equation there as it runs, and tops out at some 2.5 times its value, so a source
// with nothing over it, the last of the Sun in an eclipse, glows to a point and not as a flat disc with an edge.
fn hdVeilingGlare(angle: f32, age: f32, pigment: f32) -> f32 {
    let theta = clamp(angle, 0.1, 100.0);
    let aging = 1.0 + pow(age / 62.5, 4.0);
    let cubed = theta * theta * theta;
    let veil = 10.0 / cubed + (5.0 / (theta * theta) + 0.1 * pigment / theta) * aging + 0.0025 * pigment;
    if (angle >= 0.1) {
        return veil;
    }
    let fall = 30.0 / (cubed * theta) + (10.0 / cubed + 0.1 * pigment / (theta * theta)) * aging;
    return veil + 0.05 * fall * (1.0 - angle * angle * 100.0);
}

// The veil of a source at `sourceDirection` whose illuminance at the eye is `illuminance`, lux per channel, over a
// pixel looking along `direction`, both unit vectors: in cd/m², to add to the pixel's light before it is exposed.
fn hdVeil(direction: vec3f, sourceDirection: vec3f, illuminance: vec3f, age: f32, pigment: f32) -> vec3f {
    let angle = 2.0 * asin(min(length(direction - sourceDirection) * 0.5, 1.0)) * 57.29577951308232;
    return illuminance * hdVeilingGlare(angle, age, pigment);
}
