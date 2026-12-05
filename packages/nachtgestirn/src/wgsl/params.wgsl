// What the Moon pass takes. Structs only, no binding: the pass binds them where it likes. Directions ENU (x east,
// y north, z up) and unit length, lengths in km, angles in radians, light in lux, luminance in cd/m². The camera is the
// frame's, `HzCamera`.

// What changes from frame to frame.
struct NgParams {
    // The Moon: turns a direction in the observer's frame into the Moon's own, selenographic, from `moonOrientation`:
    // x towards 0° longitude, y towards 90° east, z towards the north pole. Towards its center, the true direction,
    // and its apparent angular radius.
    orientation: mat3x3f,
    direction: vec3f,
    angularRadius: f32,

    // The light: from the Moon's center towards the Sun, and the Sun's angular radius; its illuminance at the Moon per
    // channel; towards Earth's center, where earthshine comes from, and Earth's illuminance at the Moon per channel.
    sunDirectionFromMoon: vec3f,
    sunAngularRadius: f32,
    sunIlluminance: vec3f,
    moonRadiusKm: f32,
    earthDirection: vec3f,
    // What the disc's own light is multiplied by where it is stored, what lies around it left alone:
    // 2^exposureCompensation.
    discGain: f32,
    earthshine: vec3f,

    // The color map, decoded, made normal albedo per channel: its scale, and the Moon's tint, or gray. Without a map
    // the disc is `albedo` all over, through the matrix, which then holds the tint alone.
    albedo: f32,
    albedoMatrix: mat3x3f,

    // What the frame draws, NG_FLAG_*.
    flags: u32,
    // The refraction table, with NG_FLAG_REFRACTION: the sine of the apparent altitude below which the ground hides
    // the Moon, the apparent altitude of the first entry, and the step between them.
    horizonZ: f32,
    refractionFrom: f32,
    refractionStep: f32,

    // The shadow map, from `shadow.comp.wgsl`: the Sun's direction in the Moon's frame it was made for, and a texel's
    // angle on the unit sphere; the axis its longitudes about the Sun count from, and the first longitude of its
    // window; the window's first angle from the subsolar point, its width and height in texels, and the Sun's angular
    // radius it casts with, 0 a point.
    shadowSun: vec4f,
    shadowEast: vec4f,
    shadowWindow: vec4f,

    // Earth's shadow, with NG_FLAG_ECLIPSE: its axis, away from the Sun, and how bright the light Earth's air bends
    // into it; the Moon's center from Earth's, and the penumbra's radius there; the radius of Earth with the air the
    // shadow's radii take as opaque, and the Sun's angular radius by them.
    shadowAxis: vec3f,
    umbraLight: f32,
    moonCenterKm: vec3f,
    penumbraKm: f32,
    earthRadiusKm: f32,
    shadowSunRadius: f32,

    // helldunkel's `hdApplyWhiteBalance`, in display output; the identity for none.
    whiteBalance: mat3x3f,

    // The pixels the disc may reach, first and one past the last, and the pixel the dispatch starts at: the box's own
    // first where the pass writes the box alone, else the target's.
    box: vec4u,
    origin: vec2u,
}

// What changes only with the air towards the Moon or with an eclipse.
struct NgTables {
    // How far the air bends a ray down, at NG_REFRACTION_SAMPLES apparent altitudes from `refractionFrom` on by
    // `refractionStep`, four to a vector; and what it lets through at each, per channel.
    bends: array<vec4f, 8>,
    airTransmittance: array<vec4f, 32>,

    // The sunlight Earth's air bends into its shadow, as a share of the sunlight per channel, at NG_UMBRA_SAMPLES
    // distances from the shadow's axis, from the axis to the penumbra's edge.
    umbra: array<vec4f, 64>,
}

const NG_REFRACTION_SAMPLES: u32 = 32u;
const NG_UMBRA_SAMPLES: u32 = 64u;

// What a frame draws: the color map, the relief from the heights, the shadows it casts, the relief displaced where it
// shows rather than only shaded, earthshine, the air's bending and dimming per ray from the refraction table or from
// dunstkreis' air table, Earth's shadow, the roughness below the relief, the sky's layer in front and what lies
// behind, and the box alone written.
const NG_FLAG_COLOR: u32 = 1u;
const NG_FLAG_RELIEF: u32 = 2u;
const NG_FLAG_SHADOWS: u32 = 4u;
const NG_FLAG_DISPLACE: u32 = 8u;
const NG_FLAG_EARTHSHINE: u32 = 16u;
const NG_FLAG_REFRACTION: u32 = 32u;
const NG_FLAG_ECLIPSE: u32 = 64u;
const NG_FLAG_ROUGHNESS: u32 = 128u;
const NG_FLAG_AIR: u32 = 256u;
const NG_FLAG_BACKGROUND: u32 = 512u;
const NG_FLAG_BEHIND: u32 = 1024u;
const NG_FLAG_BOX: u32 = 2048u;
