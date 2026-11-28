// What the per-frame passes share: one uniform with everything that may change per frame, and the light meter's
// buffer, written on the GPU and read there. Structs only, no bindings: each pass binds them where it likes.

struct DkSkyParams {
    // Unit vector towards the sun in the observer's local frame, z up. The true direction: the view rays are bent
    // by the air, and an already refracted sun would move twice.
    sunDirection: vec3f,
    // Observer altitude above the ground, in km. Not the radius, which f32 resolves to only ~0.5 m. Above the top of
    // the atmosphere, every pixel is raymarched from where its ray enters it.
    observerAltitude: f32,
    inverseViewProjection: mat4x4f,
    // What luminance in cd/m² is multiplied by, 1 / (1.2 * 2^EV100), unless it is metered.
    exposure: f32,
    // The Sun's apparent angular radius, in radians.
    sunAngularRadius: f32,
    // The projection's d, from 0 (the matrix's own perspective) to 1 (stereographic), see dkProjectRay.
    projectionDistance: f32,
    // Added to the metered exposure, in EV: positive brightens. The keys' ramp over the day included.
    exposureCompensation: f32,
    // The EV100s metering may expose with: night stays dark instead of being lifted to day.
    autoExposureRange: vec2f,
    // What the sky-view table holds luminance multiplied by: a power of two that follows the sun, so the table's values
    // sit where half floats resolve them best, from noon down into the night. Its readers divide by it.
    skyViewScale: f32,
    // Device pixels per CSS pixel, which the debug overlay's sizes are measured in.
    pixelRatio: f32,
    // Where the sun shows, lifted by the air as seen from the observer, `apparentDirection`: what the aureole and the
    // veil are centered on, in the view's own directions, whether a ray ends in the sky or on the ground.
    apparentSunDirection: vec3f,
    // The Moon's illuminance above the air as a share of the Sun's, which its light in the sky is scaled by; 0 for none.
    moonlight: f32,
    // Unit vector towards the Moon, the true direction, like sunDirection.
    moonDirection: vec3f,
    // What the Moon's sky-view table holds luminance multiplied by, like skyViewScale.
    moonViewScale: f32,
    // Where the Moon shows, lifted by the air, like apparentSunDirection: what its aureole is centered on.
    apparentMoonDirection: vec3f,
    // What the debug overlay is drawn in: 1 for white after the tone curve, or the luminance a renderer that exposes the
    // pass' linear light itself exposes as white.
    gridInk: f32,
    // The luminance in cd/m² the sun disc's brightest channel stops at, its color kept; 0 for none. For a linear output
    // a later pass exposes: a disc a billion times display white leaves no pixel of its edge below white.
    sunDiscCeiling: f32,
    // The cosine of the Moon's angular radius, whose disc hides the sun disc behind it; above 1 for none.
    moonDiscCos: f32,
    // How much of the veil around the Sun shows, 0 to 1: all of it while the Sun is in the frame, none once it is well
    // out of it, a lens being shaded by its barrel and an eye by its brow.
    sunInFrame: f32,
    // The same for the veil around the Moon.
    moonInFrame: f32,
    // The white balance, helldunkel's `hdApplyWhiteBalance`, applied wherever the exposure is: the identity for none.
    whiteBalance: mat3x3f,
    // A solar eclipse, for `dkEclipse` in raymarch.wgsl: where the Moon's center stands off the line from the observer
    // towards the Sun, in km, across that line, how far along it the Moon is, and the Moon's radius, all in km. The
    // radius is 0 while the Moon is nowhere near the Sun.
    eclipseOffset: vec3f,
    eclipseAlong: f32,
    eclipseMoonRadius: f32,
    // Above 0 in the seconds around a total or annular eclipse's contacts, while Baily's beads show: the sun disc is
    // then drawn behind the Moon's uneven limb, and at no other time.
    eclipseBeads: f32,
}

// Directions the light meter reads per cap, above and below the horizon: 32 workgroups of 128 sample one each.
const DK_METER_SAMPLES: u32 = 4096u;

struct DkMetering {
    // log2 of the geometric mean luminance, in cd/m².
    log2Luminance: f32,
    // The sun's illuminance at the observer, per channel in lux: what reaches it through the air, for a renderer that
    // lights its scene by the sun as a light of its own.
    sunIlluminance: vec3f,
    // The Moon's, the same way, with `moonlight` on: its light above the air, `moonlight` times the Sun's, through the
    // air along its true direction. 0 without.
    moonIlluminance: vec3f,
    // The sky's irradiance on the ground at the four wavelengths, gathered by dkGroundIrradiance.
    groundLight: vec4f,
    // The observer's visible horizon, of its altitude alone, as dkHorizonOf gives it: the cosine, the sine and the
    // angle from the zenith. Written by the light meter whenever the table is rebuilt, so the sky pass reads it per
    // pixel instead of computing it there, exponentials and an arc cosine, millions of times over.
    horizon: vec4f,
    // The light meter's samples, log2 of the luminance above and below the horizon, written by many workgroups and
    // summed by one.
    samples: array<vec2f, DK_METER_SAMPLES>,
    // How far the sky-view table's rays bent on their way out, per row, as the sine of the angle: the same for every
    // azimuth. The sky pass turns a view ray by it to find where the sun disc shows; 0 for rows on the ground.
    bend: array<f32>,
}
