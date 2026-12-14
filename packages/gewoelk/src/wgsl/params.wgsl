// What the passes share: the per-frame uniform, the cloudscape's settings within it, and the modeling parameters a cloud
// map is made from. Structs only, no bindings: each pass binds them where it likes. Lengths in km,
// directions ENU (x east, y north, z up), light in lux and cd/m².

// The cloudscape: the voxel volume the low clouds live in, a slab of `height` km from `base` km up, repeating every
// `extent` km east and north, as Nubis3's grid did not but a sky to the horizon has to.
//
// A pass made to read the volume twice reads it a second time `GW_SECOND_SCALE` times larger in every length and
// shifted by `GW_SECOND_SHIFT` of that larger tile, never turned: the two readings' densities add, so the light grid's
// sums towards the sun add too, the second's times its scale, and the smaller of the two distances is the distance to
// both. The ratio keeps the two lattices from lining up again within 137 tiles; neither number is a setting.
override GW_READINGS: u32 = 1u;
const GW_SECOND_SCALE: f32 = 1.37;
const GW_SECOND_SHIFT: vec2f = vec2f(0.37, 0.61);

// A soft edge `edgeScale` times as wide as the crispest: how far it reaches out beyond a cloud's surface, as a share of
// its width, `GW_SOFT_GROWTH` of what it adds, so a softer cloud keeps its size; and the power its rise from the
// outside in takes, `GW_SOFT_CURVE` more for every doubling, so the fringe stays thin in sight over more of it.
const GW_SOFT_GROWTH: f32 = 0.4;
const GW_SOFT_CURVE: f32 = 0.25;

fn gwSoftGrowth(edgeScale: f32) -> f32 {
    return GW_SOFT_GROWTH * (1.0 - 1.0 / max(edgeScale, 1.0));
}

fn gwSoftCurve(edgeScale: f32) -> f32 {
    return 1.0 + GW_SOFT_CURVE * log2(max(edgeScale, 1.0));
}

struct GwCloudscape {
    // Where the volume's origin has drifted to with the wind, in km.
    drift: vec2f,
    extent: f32,
    base: f32,
    height: f32,
    // Extinction per km of full density, and the single scattering albedo.
    extinction: f32,
    albedo: f32,
    // One tile of the detail noise, in km.
    noiseScale: f32,
    // How far inside the cloud the dimensional profile reaches 1, in km, and how far outside the stored distance reaches.
    profileDepth: f32,
    sdfRange: f32,
    // The smallest step inside a cloud, in km, and how steps grow with the square root of the distance.
    stepMin: f32,
    stepGrowth: f32,
    // The phase function's forward and backward lobes, and each order of scattering's share of the one before.
    forwardG: f32,
    backwardG: f32,
    multiScatter: f32,
    enabled: u32,
    // How far the detail noise erodes the profile, 0 for the profile alone, 1 for Nubis3's full erosion.
    detail: f32,
    // How many times as wide as the crispest the profile's soft edge is: `profileDepth` holds its width.
    edgeScale: f32,
    // The sun's elevations above the local horizon the light grid's four slices hold, the first and the last, radians.
    lightElevations: vec2f,
    // How far over the ground the clouds reach before they have cleared away, in km, 0 for no end, and how far they
    // are all there, from where they grow fewer.
    clearing: f32,
    clearingFrom: f32,
    // Above 0 where an aerial perspective volume is bound, which holds its own reach and scale.
    aerial: f32,
    // How far the detail noise has moved up through the clouds, in km, within one tile of it.
    detailShift: f32,
    // The map's shaping into clouds, as the voxels have it, for thinning them in the march: the bottoms' offset and
    // how many times the ordinary clouds' height the slab is.
    offset: f32,
    towerScale: f32,
}

struct GwParams {
    // Unit vector towards the sun, z up.
    sunDirection: vec3f,
    // Observer height above the ground, in km.
    observerAltitude: f32,
    inverseViewProjection: mat4x4f,
    // The sun's illuminance at the observer, per channel in lux, and the projection's d, see hzProjectRay.
    sunIlluminance: vec3f,
    projectionDistance: f32,
    // The sky's irradiance on a surface facing up and the ground's on one facing down, in lux.
    skyIrradiance: vec3f,
    planetRadius: f32,
    groundIrradiance: vec3f,
    // What luminance in cd/m² is multiplied by, 1 / (1.2 * 2^EV100).
    exposure: f32,
    // The distance at which clouds have faded to 1/e into the sky behind them, in km: the air in between.
    fade: f32,
    // How far the first step is jittered, 0 to 1 step, and the frame, which animates the jitter.
    jitter: f32,
    frame: u32,
    // The altitude in km the layers' march takes the sunlight's third row at, the layered model's high sheet's, 0 for none.
    layersHigh: f32,
    // The sky's luminance along the horizon, in cd/m²: what far clouds fade into without a background, and the cap with.
    horizonLuminance: vec3f,
    // The corona thin cloud lays around the Sun and the Moon, corona.wgsl: its droplets' radius in micrometers, 0 for none.
    coronaRadius: f32,
    cloudscape: GwCloudscape,
    // The white balance, helldunkel's `hdApplyWhiteBalance`, applied with the exposure: the identity for none.
    whiteBalance: mat3x3f,
    // Unit vector towards the Moon, for its corona, and how far the corona's droplets vary in size, as a share.
    moonDirection: vec3f,
    coronaSpread: f32,
    // The Moon's illuminance at the observer, per channel in lux: zero for no Moon.
    moonIlluminance: vec3f,
    // The sine of the horizon's apparent height from the observer, which the air lifts over the straight ray's.
    horizon: f32,
    // Where the cloudscape's clearing is centered, in km east and north of the observer.
    clearingCenter: vec2f,
}

// The sun's illuminance in lux by its elevation above the local horizon, which grows by a degree every 111 km towards
// the sun: rows for the cloudscape's base and top, the high sheet and the top again, `GW_SUNLIGHT_ENTRIES` evenly from
// `span.x` to `span.y` radians each. Reddened and cut off by the planet's shadow, it lights far clouds after the near ones.
// In alpha the sine of the elevation the light arrives at, bent by the air: the sun's apparent one.
const GW_SUNLIGHT_ENTRIES: u32 = 32u;

struct GwSunlight {
    span: array<vec4f, 4>,
    illuminance: array<vec4f, 128>,
}

// What a cloud map is made from: the shaping of gwFbm into coverage, the map's third coordinate, and for the
// cloudscape's map the offset that keeps the clouds' bottoms flat.
struct GwModel {
    coverage: f32,
    sharpness: f32,
    // The share of the volume's height the bottoms may dip below the base level, 0 to 1, as the thesis' offset.
    offset: f32,
    evolution: f32,
    seed: u32,
    octaves: u32,
    // Which layer of the map array this model fills.
    layer: u32,
    // Lattice cells of the first octave across the map.
    cells: u32,
    // How much of the cloudscape grows into towers, 0 to 1, how deep its billows are, 0 to 1, of the deepest heap, and
    // billows across the volume, east and north.
    towers: f32,
    billows: f32,
    billowCells: u32,
    // How many times taller than the ordinary clouds the slab is, for the towers to rise into.
    towerScale: f32,
}

const GW_PI: f32 = 3.141592653589793;
// The sun's angular radius, in radians.
const GW_SUN_RADIUS: f32 = 0.0047;
// How much a point in a cloud counts as in the skin of a flat face lit from below, a base, by what the cloud lets
// through to it unscattered from above and from below, `open`'s x and y, and the sine `rise` of the sun's height over
// the local horizon: all of it once the sun's disc is under that horizon, where the cloud lies over the point and next
// to none under it; none in a flank, a top or deep inside. By where the point lies, never by where the view comes
// from: seen from below a tower's flank is no base, and a weight that goes with the view's height cuts every cloud in
// two along the eye's horizon.
fn gwBaseLit(open: vec2f, rise: f32) -> f32 {
    return open.y * (1.0 - open.x) * (1.0 - smoothstep(-GW_SUN_RADIUS, GW_SUN_RADIUS, rise));
}

// The least cosine to the local vertical a face is taken as seen at: no base is as flat as to be seen along itself.
const GW_FACE_SEEN: f32 = 0.05;

// The weights of the light grid's four slices, which hold its sums along rays to the sun at four elevations evenly over
// `span`, for a sun at `elevation` above the local horizon, in radians. Above it, the two slices around, each by how
// near it is. Under it a ray leaves through the base, the sooner the steeper, and what stays the same from one slice to
// the next is the cloud under the point, the sum times the sine, not the sum: a slice whose ray never gets out, level
// as it is, would else darken every base beside it. So there the sums times the sines are weighed, and none of a slice
// above the horizon, whose ray runs up through the cloud: the horizon stands in for it, with nothing under it. Across
// the horizon the one goes over into the other as the sun's disc does.
fn gwLightSlices(span: vec2f, elevation: f32) -> vec4f {
    let k = vec4f(0.0, 1.0, 2.0, 3.0);
    let width = max(span.y - span.x, 1e-6);
    let slice = clamp((elevation - span.x) / width, 0.0, 1.0) * 3.0;
    let between = max(1.0 - abs(slice - k), vec4f(0.0));
    if (elevation >= GW_SUN_RADIUS || span.x >= -1e-4) {
        return between;
    }
    let e = clamp(min(elevation, -1e-4), span.x, span.y);
    let lower = floor(min((e - span.x) / width * 3.0, 2.999));
    let a = span.x + width * lower / 3.0;
    let b = a + width / 3.0;
    let top = min(b, 0.0);
    let share = clamp((top - e) / max(top - a, 1e-6), 0.0, 1.0);
    let under = (share * sin(a) * vec4f(k == vec4f(lower)) + (1.0 - share) * sin(top) * vec4f(k == vec4f(lower + 1.0))) / sin(e);
    return mix(under, between, smoothstep(-GW_SUN_RADIUS, GW_SUN_RADIUS, elevation));
}

// What a cloud of optical depth `tau` lets through, scattered and not, of light falling on it: the two-stream
// approximation's 1 / (1 + 3/4 (1 - g) tau) for a forward lobe of asymmetry `g`, which the octaves of scattering
// fall far short of in thick cloud.
fn gwDiffused(tau: f32, g: f32) -> f32 {
    return 1.0 / (1.0 + 0.75 * (1.0 - g) * tau);
}

// What the same cloud lets through unscattered, from what it lets through in all, `diffused`: gwDiffused's depth back.
fn gwUnscattered(diffused: vec2f, g: f32) -> vec2f {
    return exp((1.0 - 1.0 / max(diffused, vec2f(1e-3))) / (0.75 * (1.0 - g)));
}

// The sun's share of the light on ground the sun stands `rise` (its sine) above, by illuminance; the rest is the sky's.
fn gwSunShareOf(rise: f32, sunIlluminance: vec3f, skyIrradiance: vec3f) -> f32 {
    let weights = vec3f(0.2126, 0.7152, 0.0722);
    let fromSun = dot(sunIlluminance, weights) * max(rise, 0.0);
    return fromSun / max(fromSun + dot(skyIrradiance, weights), 1e-6);
}

// The light of air in the layers' full shade, lit by the clouds over it and the ground under it: gray, and dim, a share
// of the horizon's. Here, since the composition shades the air in front of the ground by it too.
const GW_LAYER_AIR_UNDER: f32 = 0.3;
const GW_LAYER_LUMA: vec3f = vec3f(0.2126, 0.7152, 0.0722);

fn gwLayerMurk(horizon: vec3f) -> vec3f {
    return GW_LAYER_AIR_UNDER * mix(horizon, vec3f(dot(horizon, GW_LAYER_LUMA)), 0.7);
}

// The same per color: the sun's light dimmed in its own color and the sky's kept in its own, so a shadow on the ground
// takes the color the sky gives it, whatever casts it.
fn gwSunShareRgb(rise: f32, sunIlluminance: vec3f, skyIrradiance: vec3f) -> vec3f {
    let fromSun = sunIlluminance * max(rise, 0.0);
    return fromSun / max(fromSun + skyIrradiance, vec3f(1e-6));
}

// What the ground keeps of its light under every layer of cloud, per color: the sun's share dimmed at once by all on its
// way down, `sunThrough` the product of what each layer lets through, the sky's share by `skyKept`.
fn gwGroundKept(share: vec3f, sunThrough: f32, skyKept: f32) -> vec3f {
    return share * sunThrough + (1.0 - share) * skyKept;
}

// Where a ray from `o` crosses a sphere of radius `r` about the origin: the two distances, the nearer first, or none.
struct GwHit {
    near: f32,
    far: f32,
    hits: bool,
}

fn gwSphere(o: vec3f, v: vec3f, r: f32) -> GwHit {
    let b = dot(o, v);
    let c = dot(o, o) - r * r;
    let disc = b * b - c;
    if (disc < 0.0) {
        return GwHit(0.0, 0.0, false);
    }
    let s = sqrt(disc);
    return GwHit(-b - s, -b + s, true);
}

// Where a ray from the observer at `o` ends on the ground of `radius`, in km along it, negative where it does not. The air
// lifts the horizon over the straight ray's, to the sine `horizon` of its apparent height, and whoever draws the sky
// ends its rays there: a ray between the two ends on the ground too, where it comes nearest to it.
fn gwGroundAlong(o: vec3f, v: vec3f, radius: f32, horizon: f32) -> f32 {
    let earth = gwSphere(o, v, radius);
    if (earth.hits) {
        return select(-1.0, earth.near, earth.near > 0.0);
    }
    return select(-1.0, -dot(o, v), dot(v, normalize(o)) < horizon);
}

// The stretch of a ray within the shell between the radii `r0 < r1`, from the observer at `o`: start and end, or none.
// A ray into the ground ends there, so clouds below the horizon stay hidden behind the planet.
fn gwShell(o: vec3f, v: vec3f, r0: f32, r1: f32, ground: f32) -> GwHit {
    let ro = length(o);
    let inner = gwSphere(o, v, r0);
    let outer = gwSphere(o, v, r1);
    let earth = gwSphere(o, v, ground);
    let hitsGround = earth.hits && earth.near > 0.0 && ro >= ground;
    var t0 = 0.0;
    var t1 = 0.0;
    if (ro < r0) {
        if (hitsGround) {
            return GwHit(0.0, 0.0, false);
        }
        t0 = inner.far;
        t1 = outer.far;
    } else if (ro <= r1) {
        t0 = 0.0;
        t1 = select(outer.far, inner.near, inner.hits && inner.near > 0.0);
    } else {
        if (!outer.hits || outer.near < 0.0) {
            return GwHit(0.0, 0.0, false);
        }
        t0 = outer.near;
        t1 = select(outer.far, inner.near, inner.hits && inner.near > 0.0);
    }
    return GwHit(t0, t1, t1 > t0);
}

// The caller's scene where the pixel `at` of a target `size` looks, from its rgba32float texture: x how far away its
// surface is along the ray in km, 0 where there is none, yzw the sun's share of the light it sends, per color. Clouds end
// there.
fn gwSceneAt(scene: texture_2d<f32>, at: vec2u, size: vec2u) -> vec4f {
    let full = textureDimensions(scene);
    let p = min(vec2u((vec2f(at) + 0.5) / vec2f(size) * vec2f(full)), full - 1u);
    return textureLoad(scene, p, 0);
}

// The distance `gwSceneAt` gives where there is no scene, beyond everything, so that two such agree.
const GW_SCENE_NONE: f32 = 1e7;
// How far apart, as a share of the nearer, two of the scene's distances may be and still mostly agree.
const GW_SCENE_APART: f32 = 0.1;

// How much a texel of a pass at a share of the frame, whose ray ended at `seen`, may stand for a pixel whose ray ends at
// `d`: about 1 along a surface, next to nothing across a silhouette.
fn gwSceneAgrees(seen: f32, d: f32) -> f32 {
    let apart = abs(seen - d) / (min(seen, d) * GW_SCENE_APART);
    return 1.0 / (1.0 + apart * apart);
}

// The scene's distances where two passes at a share of the frame ended their rays, `gwSceneAt` at their texels, for the
// texels a workgroup of 8 x 8 pixels reads: a tile of up to 12 x 12 for each, its first texel `gwTileFirst`.
const GW_TILE: u32 = 12u;
var<workgroup> gwSeen: array<f32, 288>;

fn gwTileFirst(group: vec2u, size: vec2u, low: vec2u) -> vec2i {
    return vec2i(floor((vec2f(group * 8u) + 0.5) / vec2f(size) * vec2f(low) - 0.5)) - 1;
}

// Fills tile `which` for a pass at `low` texels, by every invocation of a workgroup at `group`, its `index`; a barrier after.
fn gwSeenTile(which: u32, scene: texture_2d<f32>, group: vec2u, size: vec2u, low: vec2u, index: u32) {
    let first = gwTileFirst(group, size, low);
    let last = vec2i(floor((vec2f(group * 8u + 7u) + 0.5) / vec2f(size) * vec2f(low) - 0.5)) + 2;
    let across = vec2u(min(last - first + 1, vec2i(i32(GW_TILE))));
    for (var k = index; k < across.x * across.y; k = k + 64u) {
        let at = vec2u(k % across.x, k / across.x);
        let t = vec2u(clamp(first + vec2i(at), vec2i(0), vec2i(low) - 1));
        let seen = gwSceneAt(scene, t, low).x;
        gwSeen[which * GW_TILE * GW_TILE + at.y * GW_TILE + at.x] = select(GW_SCENE_NONE, seen, seen > 0.0);
    }
}

// A pass's two outputs at a share of the frame, `a` and `b` alike, read at `uv` for a pixel whose ray ends at `d`. Along
// each axis the four texels about it weigh as `kind` says: bilinearly (0), as two bilinear taps two thirds of a texel
// to either side (1), or as a box three texels wide blended between the two nearest (2). Each texel weighs as much
// again as the scene it ended its rays at, from tile `which`, agrees with `d`, so a silhouette takes no texel from
// across it, and where none agrees the nearest distance wins. The two nearest a little at least, for that. Where all
// agree, as almost everywhere, the sampler `bilinear` reads them in fewer taps.
struct GwUpsampled {
    a: vec4f,
    b: vec4f,
}

fn gwUpsampleAxis(f: f32, kind: u32) -> vec4f {
    let x = vec4f(-1.0, 0.0, 1.0, 2.0) - f;
    if (kind == 0u) {
        return max(1.0 - abs(x), vec4f(0.0));
    }
    if (kind == 1u) {
        return 0.5 * (max(1.0 - abs(x + 2.0 / 3.0), vec4f(0.0)) + max(1.0 - abs(x - 2.0 / 3.0), vec4f(0.0)));
    }
    return vec4f(1.0 - f, 1.0, 1.0, f) / 3.0;
}

// The same filters in the sampler's bilinear taps, where all texels agree.
fn gwUpsampleFiltered(a: texture_2d<f32>, b: texture_2d<f32>, bilinear: sampler, uv: vec2f, kind: u32) -> GwUpsampled {
    if (kind == 0u) {
        return GwUpsampled(textureSampleLevel(a, bilinear, uv, 0.0), textureSampleLevel(b, bilinear, uv, 0.0));
    }
    let texels = vec2f(textureDimensions(a));
    var taps = array(uv - 2.0 / 3.0 / texels, uv + 2.0 / 3.0 / texels);
    var weight = array(vec2f(0.5), vec2f(0.5));
    if (kind == 2u) {
        // Along an axis (1 - f) / 3, 1 / 3, 1 / 3 and f / 3: two taps, each between two of the texels.
        let at = uv * texels - 0.5;
        let f = fract(at);
        weight = array((2.0 - f) / 3.0, (1.0 + f) / 3.0);
        taps = array((floor(at) - 0.5 + 1.0 / (2.0 - f)) / texels, (floor(at) + 1.5 + f / (1.0 + f)) / texels);
    }
    var sum = GwUpsampled(vec4f(0.0), vec4f(0.0));
    for (var k = 0; k < 4; k = k + 1) {
        let x = k & 1;
        let y = k >> 1;
        let tap = vec2f(taps[x].x, taps[y].y);
        let w = weight[x].x * weight[y].y;
        sum.a = sum.a + w * textureSampleLevel(a, bilinear, tap, 0.0);
        sum.b = sum.b + w * textureSampleLevel(b, bilinear, tap, 0.0);
    }
    return sum;
}

fn gwUpsample(a: texture_2d<f32>, b: texture_2d<f32>, bilinear: sampler, which: u32, tile: vec2i, uv: vec2f, d: f32, kind: u32) -> GwUpsampled {
    let size = textureDimensions(a);
    let p = uv * vec2f(size) - 0.5;
    let first = vec2i(floor(p)) - 1;
    let f = fract(p);
    let across = gwUpsampleAxis(f.x, kind);
    let down = gwUpsampleAxis(f.y, kind);
    let last = vec2i(size) - 1;
    let seen = vec2u(clamp(first - tile, vec2i(0), vec2i(i32(GW_TILE) - 4))) + vec2u(0u, which * GW_TILE);

    var least = 1.0;
    for (var j = 0u; j < 4u; j = j + 1u) {
        for (var i = 0u; i < 4u; i = i + 1u) {
            if (across[i] * down[j] > 0.0) {
                least = min(least, gwSceneAgrees(gwSeen[(seen.y + j) * GW_TILE + seen.x + i], d));
            }
        }
    }
    if (least > 0.8) {
        return gwUpsampleFiltered(a, b, bilinear, uv, kind);
    }

    var sum = GwUpsampled(vec4f(0.0), vec4f(0.0));
    var weights = 0.0;
    for (var j = 0u; j < 4u; j = j + 1u) {
        for (var i = 0u; i < 4u; i = i + 1u) {
            let near = (i == 1u || i == 2u) && (j == 1u || j == 2u);
            let kernel = max(across[i] * down[j], select(0.0, 1e-3, near));
            if (kernel <= 0.0) {
                continue;
            }
            let t = clamp(first + vec2i(vec2u(i, j)), vec2i(0), last);
            let w = kernel * gwSceneAgrees(gwSeen[(seen.y + j) * GW_TILE + seen.x + i], d);
            sum.a = sum.a + w * textureLoad(a, t, 0);
            sum.b = sum.b + w * textureLoad(b, t, 0);
            weights = weights + w;
        }
    }
    sum.a = sum.a / weights;
    sum.b = sum.b / weights;
    return sum;
}
