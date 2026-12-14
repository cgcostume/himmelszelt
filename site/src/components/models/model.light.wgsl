// The light the models' shadow map is drawn from, the Sun's or the Moon's: an orthographic map fitted over the model and
// the ground its shadow falls on. Shared by the shadow pass and the shading.

struct ModelLight {
    // The map's rows: world meters, ENU, to x and y from -1 to 1 across it, z from 0 to 1 away from the light.
    x: vec4f,
    y: vec4f,
    z: vec4f,
    // The map's extents across in meters, its depth range in meters, the tangent of the light's angular radius.
    extent: vec4f,
    // The ground the shadow may fall on, from (east, north) to (east, north), in meters.
    ground: vec4f,
    // x which light casts it, 0 none, 1 the Sun, 2 the Moon.
    which: vec4f,
}

@group(0) @binding(8) var<uniform> modelLight: ModelLight;

fn modelLightSpace(world: vec3f) -> vec3f {
    let p = vec4f(world, 1.0);
    return vec3f(dot(modelLight.x, p), dot(modelLight.y, p), dot(modelLight.z, p));
}
