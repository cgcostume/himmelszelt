// What the star passes take per frame besides the frame's camera, `HzCamera`. Structs only, no binding: the pass binds
// them where it likes. Requires `seeing.wgsl` (dunstkreis') before it. Directions ENU (x east, y north, z up) and unit length, angles in radians,
// light in lux, luminance in cd/m².

struct ShParams {
    // Turns a star's J2000 equatorial unit vector into the observer's ENU frame: precession and the sidereal time in
    // one, sternzeit's `stars.horizontalMatrix`.
    skyRotation: mat3x3f,
    // Years since J2000.0, for the stars' proper motion; the width of a star's image on the target, the standard
    // deviation of its Gaussian point spread, in pixels: the viewer's eye blurs a point on the screen, not the sky; the
    // z of a ray below which the ground hides the sky; the time in seconds, for the twinkling.
    years: f32,
    psfPixels: f32,
    horizonZ: f32,
    time: f32,
    // How many of a tile entry's low bits hold the star, the rest its brightness; the stops below 1 the Milky Way's
    // map spans, each channel's logarithm, 0 for a map read linear; how strong the eye's veil around a bright star is,
    // 1 for the eye's own, 0 for none; what the stars' light is multiplied by, 2^`starCompensation`.
    indexBits: u32,
    milkyWayStops: f32,
    glare: f32,
    starLight: f32,
    // What the Milky Way's light is multiplied by, 2^`milkyWayCompensation`; the magnitude no star is drawn past,
    // whatever the camera; the camera's limiting magnitude at an exposure of 1, 1e30 for none, see `shMagnitudeLimit`;
    // the magnitudes before the limit over which a star's light fades out towards it, 0 for a hard cut.
    milkyWay: f32,
    magnitudeLimit: f32,
    limitAtUnit: f32,
    magnitudeFade: f32,
    // 1 the air table, `shAir`, 2 the Milky Way, 4 the stars, 8 the deep stars, 16 the twinkling, 32 a background.
    flags: u32,
    // The tiles the stars are binned into: their size in pixels, how many across, and how many stars one holds, the
    // brightest.
    tileSize: u32,
    tilesX: u32,
    capacity: u32,
    // Below this exposed luminance a star's image is cut off, and no image grows past this radius in pixels; how many
    // of the faint stars after the catalog's are drawn, and how many points after those.
    threshold: f32,
    maxRadius: f32,
    faintCount: u32,
    pointCount: u32,
    // What a texel of value 1 of the Milky Way's map stands for in cd/m²; how many degrees of the viewer's own field
    // of view a pixel of the target spans, for the veil, which is the viewer's eye's; what luminance is multiplied by
    // where the image is finally shown, for the limit, the cut-off, the knee and the spread light, 0 for the camera's
    // own exposure; the exposed luminance at which a star's core stops brightening and its excess light goes into its
    // spread light.
    milkyWayLuminance: f32,
    screenDegreesPerPixel: f32,
    displayExposure: f32,
    knee: f32,
    // The share of the light beyond the knee the spread light shows, 0 for none; how many levels the spread grid has;
    // how many stars the catalog holds; the exposed luminance, in units of display white, the spread light rises towards
    // logarithmically, a display's look, 0 for none: linear, every star's light kept.
    spread: f32,
    spreadLevels: u32,
    catalogCount: u32,
    spreadKnee: f32,
    // How the air's turbulence makes a star flicker, dunstkreis' `DkSeeing`, its variance scaled by the square of the
    // twinkling's strength.
    seeing: DkSeeing,
    // The white balance of display output, helldunkel's `whiteBalance`; the identity for none.
    whiteBalance: mat3x3f,
    // The share of a spread's light each level of the spread grid spreads, four a vec4, finest first, adding up to 1:
    // the spread's profile at its width.
    spreadWeights: array<vec4f, 3>,
}

// A point of light of the frame's own, a planet say: towards it, true, ENU, and its light above the air in lux per
// channel. And the points a frame may hold.
struct ShPoint {
    direction: vec3f,
    pad0: f32,
    light: vec3f,
    pad1: f32,
}

const SH_MAX_POINTS: u32 = 64u;

struct ShPoints {
    points: array<ShPoint, SH_MAX_POINTS>,
}

// One star binned into the tiles its image reaches: where it is on the target, in pixels, its image's width there, the
// radius its light is drawn to, 0 for a star not drawn, its light at the eye in lux per channel, before the knee, the
// luminance at its center per lux, its whole light at the eye in lux as a luminance, the share of its core's light
// the core shows under the knee, its whole light in its brightest channel, which a full tile keeps the brightest by,
// and the light its spread light shows in lux, as a luminance.
struct ShSplat {
    pixel: vec2f,
    sigma: f32,
    radius: f32,
    light: vec3f,
    peak: f32,
    whole: f32,
    core: f32,
    brightest: f32,
    spread: f32,
}

const SH_FLAG_AIR: u32 = 1u;
const SH_FLAG_MILKY_WAY: u32 = 2u;
const SH_FLAG_STARS: u32 = 4u;
// The deep stars' sums hold this frame's light.
const SH_FLAG_DEEP: u32 = 8u;
const SH_FLAG_TWINKLE: u32 = 16u;
const SH_FLAG_BACKGROUND: u32 = 32u;
const SH_PI: f32 = 3.141592653589793;
// Rec. 709's luminance of linear sRGB.
const SH_LUMINANCE: vec3f = vec3f(0.2126, 0.7152, 0.0722);
// SH_MAGNITUDE_ZERO_LUX, a star of magnitude 0 above the air in lux, is prepended from light.ts: one zero point.
// Floats per star in the catalog: magnitude, right ascension and declination in degrees, the proper motions in
// arcseconds a year, red, green and blue at unit luminance.
const SH_STAR_FIELDS: u32 = 8u;
// Words per star in the compact catalog, and per block of 64 compact faint or deep stars.
const SH_COMPACT_STAR_WORDS: u32 = 3u;
const SH_BLOCK_WORDS: u32 = 97u;
// The spread grid: a texel of its finest level spans so many pixels of the target, and it reaches so many pixels past
// the target's edges, so a bright star just outside still throws its spread light in. Each level halves the one before.
const SH_SPREAD_SCALE: u32 = 2u;
const SH_SPREAD_MARGIN: u32 = 64u;
// What half floats hold. The grid's levels store exposed luminance in units of display white times
// `shSpreadStore(level)`: a point of light keeps one value from level to level as it is halved, so a bright star at a
// long exposure in a narrow view keeps its light, up to 6.7e7 times display white, and a faint one its precision.
const SH_SPREAD_MOST: f32 = 6e4;
// The width of the grid's finest level in pixels, `spreadLevelWidth(0)`: a star's share of it is drawn as a Gaussian
// this wide around the star itself, round however bright, and the grid holds the coarser levels' shares alone.
const SH_SPREAD_SIGMA: f32 = 1.1547005;
const SH_SPREAD_STORE: f32 = 1.0 / 1024.0;

fn shSpreadStore(level: u32) -> f32 {
    return ldexp(SH_SPREAD_STORE, i32(2u * level));
}

// What the deep stars' pass takes per frame besides: the view's axis and the cosine of the angle from it past which no
// star reaches the target.
struct ShDeep {
    axis: vec3f,
    cosCone: f32,
}

// The exposed luminance, in units of display white, one step of the deep stars' sums stands for: a 128th of the
// default threshold, and room for sixteen thousand times display white in a pixel. And how many pixels from its own
// a deep star's light reaches at most.
const SH_DEEP_STEP: f32 = 1.0 / 262144.0;
const SH_DEEP_REACH: i32 = 3;
// How many pixels a deep star's share of the spread reaches at most, as far as the grid's finest level did.
const SH_DEEP_SPREAD_REACH: i32 = 4;
