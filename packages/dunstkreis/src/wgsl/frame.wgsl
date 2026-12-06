// What the per-frame passes share: one uniform with everything that may change per frame but the camera, which is the
// frame's `HzCamera`, and the light meter's buffer, written on the GPU and read there. Structs only, no bindings: each
// pass binds them where it likes.

struct DkSkyParams {
    // Unit vector towards the sun in the observer's local frame, z up. The true direction: the view rays are bent
    // by the air, and an already refracted sun would move twice.
    sunDirection: vec3f,
    // Observer altitude above the ground, in km, the camera's, held within 1 m and 408 km. Not the radius, which f32
    // resolves to only ~0.5 m. Above the top of the atmosphere, every pixel is raymarched from where its ray enters it.
    observerAltitude: f32,
    // Where the sun shows, lifted by the air as seen from the observer, `apparentDirection`: what the aureole and the
    // veil are centered on, in the view's own directions, whether a ray ends in the sky or on the ground.
    apparentSunDirection: vec3f,
    // The Sun's apparent angular radius, in radians.
    sunAngularRadius: f32,
    // Unit vector towards the Moon, the true direction, like sunDirection.
    moonDirection: vec3f,
    // The Moon's illuminance above the air as a share of the Sun's, which its light in the sky is scaled by; 0 for none.
    moonlight: f32,
    // Where the Moon shows, lifted by the air, like apparentSunDirection: what its aureole is centered on.
    apparentMoonDirection: vec3f,
    // What the Moon's sky-view table holds luminance multiplied by, like skyViewScale.
    moonViewScale: f32,
    // The view's light meter: where the camera looks, and how sharply its weight e^(kappa (cos - 1)) falls off around it.
    meterForward: vec3f,
    meterKappa: f32,
    // The EV100s metering may expose with: night stays dark instead of being lifted to day.
    autoExposureRange: vec2f,
    // Added to the metered exposure, in EV: positive brightens.
    exposureCompensation: f32,
    // What the sky-view table holds luminance multiplied by: a power of two that follows the sun, so the table's values
    // sit where half floats resolve them best, from noon down into the night. Its readers divide by it.
    skyViewScale: f32,
    // What the sky grid is drawn in, as stored: 1 for white on a display.
    skyGridInk: f32,
    // Device pixels per CSS pixel, which the sky grid's sizes are measured in.
    pixelRatio: f32,
    // What the sun disc's brightest channel stops at as stored, exposed, its color kept; 0 for none.
    sunDiscCeiling: f32,
    // The cosine of the Moon's angular radius, whose disc hides the sun disc behind it; above 1 for none.
    moonDiscCos: f32,
    // How much of the veil around the Sun shows, 0 to 1: all of it while the Sun is in the frame, none once it is well
    // out of it, a lens being shaded by its barrel and an eye by its brow.
    sunInFrame: f32,
    // The same for the veil around the Moon.
    moonInFrame: f32,
    // The veil the Sun and the Moon lay in the eye on average under the meter's weight, in cd/m² per lux at the eye.
    sunVeilMean: f32,
    moonVeilMean: f32,
    // The white balance, helldunkel's `hdApplyWhiteBalance`, applied before the exposure: the identity for none.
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
// Workgroups of 64 that gather the sky's light on the ground, each into its own partial sum.
const DK_GROUND_WORKGROUPS: u32 = 32u;

struct DkMetering {
    // log2 of the geometric mean luminance of the whole sky, in cd/m².
    log2Luminance: f32,
    // The sky's irradiance on the ground at the four wavelengths, gathered by dkGroundIrradiance.
    groundLight: vec4f,
    // The observer's visible horizon, of its altitude alone, as dkHorizonOf gives it: the cosine, the sine and the
    // angle from the zenith. Written by the light meter whenever the table is rebuilt, so the sky pass reads it per
    // pixel instead of computing it there, exponentials and an arc cosine, millions of times over.
    horizon: vec4f,
    // dkGroundIrradiance's partial sums, one per workgroup, summed into groundLight by dkGroundIrradianceSum.
    groundPartials: array<vec4f, DK_GROUND_WORKGROUPS>,
    // The light meter's samples, log2 of the luminance above and below the horizon, written by many workgroups and
    // summed by one.
    samples: array<vec2f, DK_METER_SAMPLES>,
    // How far the sky-view table's rays bent on their way out, per row, as the sine of the angle: the same for every
    // azimuth. The sky pass turns a view ray by it to find where the sun disc shows; 0 for rows on the ground.
    bend: array<f32>,
}
