// The frame's camera and lights, binding-free: the two public uniform layouts every pass of the family reads. Unlike
// the rest of reisszeug, `hz` is not renamed per package: every package exports this same snippet, and a shader that
// composes several packages' parts includes it once. Directions are unit ENU vectors, lengths km.

// The camera, 128 bytes. Bound as a uniform; written by `cameraData` or, for `exposure`, by a 4-byte copy on the GPU.
struct HzCamera {
    // Clip space to ENU directions, the view's translation left out.
    inverseViewProjection: mat4x4f,
    // The eye: km east and north over the ground's origin, km above ground.
    positionKm: vec3f,
    // 0 the matrix's own perspective, 1 stereographic; see hzProjectRay.
    projectionDistance: f32,
    // The full-size target, in pixels.
    size: vec2f,
    // Subpixel offset in pixels, 0 by default.
    jitter: vec2f,
    // 1 / (1.2 * 2^EV100); 1 in the precise mode, where stored values are cd/m².
    exposure: f32,
    // Radians one pixel spans at the image's center.
    pixelAngle: f32,
    // km per unit of the space the matrix projects from.
    unitKm: f32,
    // The depth where nothing was drawn: 1, or 0 reversed.
    clearDepth: f32,
    // Counts drawn frames, for jitter and noise.
    frame: u32,
    reserved0: f32,
    reserved1: vec2f,
}

// The lights at the observer, 80 bytes, without clouds. Illuminance and irradiance in lux per linear Rec.709 channel.
struct HzLights {
    // Through the air; 0 once the planet hides the Sun.
    sunIlluminance: vec3f,
    // cd/m², the geometric mean of the whole sky the Sun lights.
    meteredLuminance: f32,
    // Where the Sun shows: apparent, unit ENU.
    sunDirection: vec3f,
    // The EV100 the view meters, raw: the sky under a center weight and the veils of the Sun and the Moon.
    meteredEV100: f32,
    // 0 without moonlight.
    moonIlluminance: vec3f,
    // The frame's exposure as resolved: the camera's, or what a sky pass exposing itself metered.
    exposure: f32,
    // Apparent, unit ENU.
    moonDirection: vec3f,
    // What the environment's cd/m² are multiplied by.
    environmentScale: f32,
    // On a surface facing up, the sky alone.
    skyIrradiance: vec3f,
    reserved: f32,
}

// The direction through a clip-space point: from the eye, which a perspective projection maps to (0, 0, c, 0), to the
// point halfway into the depth range. So any perspective works: depth in [0, 1] or [-1, 1], reversed, with an infinite
// far plane. A view with translation works too, but costs f32 precision, so leave it out, as for a skybox.
fn hzUnproject(inverseViewProjection: mat4x4f, ndc: vec2f) -> vec3f {
    let eye = inverseViewProjection[2];
    let point = inverseViewProjection * vec4f(ndc, 0.5, 1.0);
    return normalize(point.xyz / point.w - eye.xyz / eye.w);
}

// The ray through a clip-space point. The matrix gives the camera's axis and its image plane; the image plane's radius
// rho then maps to the angle theta from the axis by a general perspective: the sphere of directions projected from a
// point d behind the eye, rho = (d + 1) sin(theta) / (d + cos(theta)). d = 0 is the matrix's own rectilinear
// projection, theta = atan(rho); d = 1 is stereographic, theta = 2 atan(rho / 2), which shows the whole sky as a disc
// looking up and a small planet looking down.
fn hzProjectRay(inverseViewProjection: mat4x4f, ndc: vec2f, d: f32) -> vec3f {
    let view = hzUnproject(inverseViewProjection, ndc);
    if (d <= 0.0) {
        return view;
    }
    let center = hzUnproject(inverseViewProjection, vec2f(0.0));
    let along = dot(view, center);
    let offset = view - center * along;
    let rho = length(offset) / along;
    if (rho < 1e-7) {
        return center;
    }
    let k = rho / (d + 1.0);
    let cosTheta = (sqrt(1.0 + k * k * (1.0 - d * d)) - k * k * d) / (1.0 + k * k);
    let sinTheta = sqrt(max(1.0 - cosTheta * cosTheta, 0.0));
    return center * cosTheta + normalize(offset) * sinTheta;
}

// The unit ENU ray through a point of the full-size target, in pixels from its top left corner: a pixel's center at
// +0.5, y down, the camera's jitter added. A pass below full size scales its own pixels to `camera.size` first.
fn hzCameraRay(camera: HzCamera, pixel: vec2f) -> vec3f {
    let uv = (pixel + camera.jitter) / camera.size;
    let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    return hzProjectRay(camera.inverseViewProjection, ndc, clamp(camera.projectionDistance, 0.0, 1.0));
}

// Where a unit direction shows on the full-size target, in pixels from its top left corner, jitter included: the
// inverse of hzCameraRay. The third value is above 0 where the projection reaches the direction at all: within 90° of
// the axis for a rectilinear view, further the more it bends.
fn hzCameraProject(camera: HzCamera, direction: vec3f) -> vec3f {
    let m = camera.inverseViewProjection;
    let eye = m[2].xyz / m[2].w;
    let w = (m * vec4f(0.0, 0.0, 0.5, 1.0)).w;
    // The image plane from the eye: its center and the steps to ndc x = 1 and y = 1, affine for any perspective.
    let center = (m[3].xyz + m[2].xyz * 0.5) / w - eye;
    let right = m[0].xyz / w;
    let up = m[1].xyz / w;
    let axis = normalize(center);
    let along = dot(direction, axis);
    let d = clamp(camera.projectionDistance, 0.0, 1.0);
    let offset = direction - axis * along;
    let sinTheta = length(offset);
    // Unbent: the rectilinear direction whose tangent from the axis is the image plane's radius.
    var unbent = axis;
    if (sinTheta > 1e-9) {
        unbent = axis + offset * ((d + 1.0) / max(d + along, 1e-6));
    }
    let n = cross(right, up);
    let q = unbent * (dot(center, n) / dot(unbent, n)) - center;
    let ndc = vec2f(dot(cross(q, up), n), dot(cross(right, q), n)) / dot(n, n);
    let pixel = vec2f(ndc.x + 1.0, 1.0 - ndc.y) * 0.5 * camera.size - camera.jitter;
    return vec3f(pixel, d + along);
}
