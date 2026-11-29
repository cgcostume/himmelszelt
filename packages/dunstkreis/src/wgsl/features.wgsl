// The passes' switches, pipeline-overridable like the sample counts in `quality.wgsl`: set once when a pass is made,
// so what is off compiles out instead of branching per pixel, and the uniforms keep only what changes per frame.

// Scene output, the frame's layer: pre-exposed scene-linear light, neither white balanced, tone mapped nor dithered, and
// in alpha what of the pixel is sky, 0 where the ground hides what lies behind. Off, display output: a finished image.
override DK_SCENE: bool = false;

// In scene output, hold a pixel to the largest half float, its color kept: for an rgba16float target.
override DK_SCENE_HALF: bool = false;

// Display output's tone curve, with its sRGB encoding: after Khronos PBR Neutral (1), AgX (2), Filmic, Narkowicz's fit
// (3), or only cut off (4), see helldunkel's tonemap.wgsl.
override DK_TONE_MAP: u32 = 1u;

// The display's headroom, how many times SDR white it shows at most, for a float target on an HDR display: Neutral
// and none compress or cut off there instead of at 1. AgX and Filmic are fits to SDR and stay within 1.
override DK_HEADROOM: f32 = 1.0;

// Dither the tone mapped output by one 8-bit step against the bands smooth gradients show on an 8-bit target.
override DK_DITHER: bool = false;

// Expose by the light meter's reading of the view, compensated and held within its range, instead of the camera's
// exposure: the lights' `exposure`, which the meter then resolves.
override DK_AUTO_EXPOSURE: bool = false;

// Draw the sky grid: altitude lines, the compass directions and the sun symbol at the Sun's true direction.
override DK_SKY_GRID: bool = false;

// Draw the sun disc. Off for a cube map lighting a scene, which takes the sun as a light of its own: a disc of some
// 10^9 cd/m² in a few texels would outshine the whole sky in every filtered lookup.
override DK_SUN_DISC: bool = true;

// The veil around the sun, by CIE's glare equation (glare.wgsl): its strength, 1 for the eye's own, a two-hundredth for
// a camera's lens, 0 for none. The sun's illuminance at the observer comes from the light meter's buffer, so it needs
// no tone curve, only that the sky-view table was built. Added to the sky's light before it is exposed, over the disc
// too, times the uniforms' `sunInFrame`.
override DK_VEIL: f32 = 0.005;

// The Sun's corona and chromosphere around its disc (sun.wgsl), behind the air, the ground and the Moon as the disc is.
// With DK_SUN_DISC, in the image only. Far below the veil: seen without it.
override DK_SOLAR_CORONA: bool = true;

// The disc darker and redder towards its limb (sun.wgsl), its light the same.
override DK_LIMB_DARKENING: bool = true;

// Supersample the pixels the sun disc's edge or the horizon crosses, by rays bent each on its own way: the air squeezes
// the disc near the horizon and bends the planet's rim seen from space, sharper than one ray per pixel resolves.
// Off, they are antialiased by the pixel's footprint alone, which steps where the air squeezes.
override DK_SUPERSAMPLE: bool = true;

// Write the six faces of a cube map, in cd/m², rather than an image through the camera.
override DK_CUBE: bool = false;

// Write the cube map's luminance times skyViewScale, like the sky-view table: half floats then hold the
// sky from noon into the night, where cd/m² would fall below their normal values in deep twilight.
override DK_CUBE_SCALED: bool = false;

// Spread the cube map's texels evenly over the sphere: see cube.wgsl.
override DK_CUBIFY: bool = false;

// The Moon as a second light of the sky, from a sky-view table of its own: its direction and its share of the Sun's
// illuminance come in the uniforms, `moonDirection` and `moonlight`.
override DK_MOONLIGHT: bool = false;

// Build the Moon's sky-view table rather than the Sun's: the same march from the Moon's direction, times its light.
override DK_MOON_VIEW: bool = false;

// The sky as the eye sees it at night, by `hdNightVision` (vision.wgsl, helldunkel's): the model's id, 0 off, its
// strength and range, as `nightVisionParams` fills `HdNightVision`. Before the exposure, the sky's light as it is.
override DK_NIGHT_VISION: u32 = 0u;
override DK_NIGHT_STRENGTH: f32 = 1.0;
override DK_NIGHT_LOW_LOG10: f32 = -1.0;
override DK_NIGHT_DECADES: f32 = 2.0;

// The aureole marched per pixel, never read from its table: the reference the table is held to.
override DK_AUREOLE_MARCH: bool = false;

// Which rows of the sky-view table a dispatch writes: 0 all, 1 the sky above the horizon, 2 the ground below it, lit
// by the sky as well as the sun.
override DK_SKY_VIEW_ROWS: u32 = 0u;
