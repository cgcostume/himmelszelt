// What the passes share along a pixel's ray: its direction, layers of cloud to composite front to back, the air in
// front of a point, the ground beneath it and its shade. Requires `params.wgsl`, and dunstkreis' `camera.wgsl` and
// `aerial.wgsl`, and of the pass `gwParams`, `gwAerialLuminance`, `gwAerialTransmittance`, `gwClampSampler`,
// `gwVolumeSampler`, `gwLight` and `gwDeck`.

// For the studies under `research/`, off by default and not part of the package's interface. A march that ignores the
// distance field and takes every step as inside a cloud; the steps a ray took in place of its light, in the red
// channel; and the density towards the sun summed along the ray at every step, in place of the light grid.
override GW_STUDY_BRUTE: bool = false;
override GW_STUDY_STEPS: bool = false;
override GW_STUDY_DIRECT_LIGHT: bool = false;

// The bend: the volume is read at ground points moved sideways by three sine waves, so its copies stand on a lattice
// that curves and is stretched and turned a little from place to place. `GW_STUDY_BEND` is each wave's displacement in
// km, 0 for none, `GW_STUDY_BEND_ACROSS` the shortest wave's length in km.
override GW_STUDY_BEND: f32 = 0.0;
override GW_STUDY_BEND_ACROSS: f32 = 60.0;
const GW_BEND_LONGER: vec3f = vec3f(1.0, 1.51, 2.41);
const GW_BEND_HEADINGS: vec3f = vec3f(0.35, 2.3, 4.6);

// The ground point the volume is read at for the drifted ground point `g`: moved across each wave's heading, which
// keeps areas, so the coverage stays what it was.
fn gwBent(g: vec2f) -> vec2f {
    if (GW_STUDY_BEND <= 0.0) {
        return g;
    }
    var moved = g;
    for (var k = 0u; k < 3u; k = k + 1u) {
        let heading = vec2f(cos(GW_BEND_HEADINGS[k]), sin(GW_BEND_HEADINGS[k]));
        let phase = 6.2831853 * dot(heading, g) / (GW_STUDY_BEND_ACROSS * GW_BEND_LONGER[k]) + 1.7 * f32(k);
        moved = moved + GW_STUDY_BEND * cos(phase) * vec2f(heading.y, -heading.x);
    }
    return moved;
}

// The most the bend stretches a length: two points a km apart are read at most this many km apart, so a distance read
// from the volume holds in the world divided by it.
fn gwBendStretch() -> f32 {
    let waves = 1.0 / GW_BEND_LONGER;
    return 1.0 + max(GW_STUDY_BEND, 0.0) * 6.2831853 / GW_STUDY_BEND_ACROSS * (waves.x + waves.y + waves.z);
}

// Whole clouds by the tile: of the volume's every copy, each cloud is there or not, and as large as it was built or
// smaller, by a hash of the cloud and the copy. `GW_STUDY_DROP` is the share of clouds a copy leaves out,
// `GW_STUDY_SHRINK` how far the map's threshold rises at most for those that stay, as towards a clearing. The pass
// binds `gwStudyLabels`, a column of the volume per texel: r the cloud's number, 0 for a clear column; g how far the
// nearest other cloud is, in texels of 255; b where its copy counts from, see gwFateOf; a the number of the nearest
// cloud, a column's own where it has one, and b is that cloud's.
override GW_STUDY_DROP: f32 = 0.0;
override GW_STUDY_SHRINK: f32 = 0.0;

// What becomes of a cloud in a copy of the volume: whether it is gone, how far its threshold is raised if not, and
// how far the nearest other cloud is at least, in km.
struct GwFate {
    gone: bool,
    raised: f32,
    clear: f32,
}

fn gwStudyHash(v: vec3u) -> u32 {
    var h = (v.x * 0x9E3779B1u) ^ (v.y * 0x85EBCA77u + 0x165667B1u) ^ (v.z * 0xC2B2AE3Du + 0x27D4EB2Fu);
    h = (h ^ (h >> 16u)) * 0x7FEB352Du;
    h = (h ^ (h >> 15u)) * 0x846CA68Bu;
    return h ^ (h >> 16u);
}

// The fate of cloud `number` as the texel with `code` sees it from `tile`, a copy of the volume: the code holds how
// many copies east and north of the cloud's own the texel lies, as (east + 2) + 5 (north + 2), so a cloud across a
// copy's edge is one cloud; 255 for a cloud that reaches around the volume and joins itself, which always stays.
fn gwFateOf(number: f32, code: f32, tile: vec2i) -> GwFate {
    let c = u32(round(code * 255.0));
    if (number <= 0.0 || c >= 25u) {
        return GwFate(false, 0.0, 0.0);
    }
    let home = tile - (vec2i(i32(c % 5u), i32(c / 5u)) - 2);
    let h = gwStudyHash(vec3u(vec2u(home + 32768), u32(round(number * 255.0))));
    let gone = f32(h & 0xFFFFu) / 65536.0 < GW_STUDY_DROP;
    return GwFate(gone, GW_STUDY_SHRINK * f32(h >> 16u) / 65536.0, 0.0);
}

// The copy of the volume a drifted ground point lies in.
fn gwTile(drifted: vec2f) -> vec2i {
    return vec2i(floor(gwBent(drifted) / gwParams.cloudscape.extent));
}

// The fate of the cloud at the unit-cube point `q` of copy `tile`: of the four columns its density is read from,
// which hold at most one cloud, as two clouds are a clear column apart at least.
fn gwFateAt(q: vec3f, tile: vec2i) -> GwFate {
    let size = vec2i(textureDimensions(gwStudyLabels));
    let corner = vec2i(floor(q.xy * vec2f(size) - 0.5));
    var fate = GwFate(false, 0.0, 0.0);
    var clear = 1.0;
    for (var k = 0; k < 4; k = k + 1) {
        let texel = corner + vec2i(k & 1, k >> 1);
        let over = vec2i(floor(vec2f(texel) / vec2f(size)));
        let label = textureLoad(gwStudyLabels, texel - over * size, 0);
        if (label.r > 0.0) {
            fate = gwFateOf(label.r, label.b, tile + over);
            clear = min(clear, label.g);
        }
    }
    // Two texels less: the other cloud's density reaches a texel beyond its columns, and so does this one's.
    fate.clear = max(clear * 255.0 - 2.0, 0.0) * gwParams.cloudscape.extent / f32(size.x) / gwBendStretch();
    return fate;
}

// Whether the cloud nearest to the unit-cube point `q` of copy `tile` is gone there.
fn gwNearestGone(q: vec3f, tile: vec2i) -> bool {
    let size = vec2i(textureDimensions(gwStudyLabels));
    let label = textureLoad(gwStudyLabels, min(vec2i(q.xy * vec2f(size)), size - 1), 0);
    return gwFateOf(label.a, label.b, tile).gone;
}

// Two readings of the one volume: with `GW_STUDY_READINGS` 2 the volume is read a second time, `GW_STUDY_SECOND_SCALE`
// times larger in every length and shifted, never turned, so its light towards the sun holds. Densities add, so the
// optical depths the light grid holds add too, each times its reading's scale, and the nearer of the two distances is
// the distance to both.
override GW_STUDY_READINGS: u32 = 1u;
override GW_STUDY_SECOND_SCALE: f32 = 1.37;
const GW_SECOND_SHIFT: vec2f = vec2f(0.37, 0.61);

// The second reading's place in the volume's copies for a drifted ground point, in tiles, and its unit-cube point.
fn gwSecondGround(drifted: vec2f) -> vec2f {
    return gwBent(drifted) / (gwParams.cloudscape.extent * GW_STUDY_SECOND_SCALE) + GW_SECOND_SHIFT;
}

fn gwSecondCoordinate(x: GwPoint) -> vec3f {
    let volume = gwParams.cloudscape;
    return vec3f(fract(gwSecondGround(x.ground - volume.drift)), x.height / (volume.height * GW_STUDY_SECOND_SCALE));
}

// The second reading's copy of the volume a drifted ground point lies in, numbered apart from the first's.
fn gwSecondTile(drifted: vec2f) -> vec2i {
    return vec2i(floor(gwSecondGround(drifted))) + 4096;
}

// The ray through a point of the target, in pixels from its top left corner, on dunstkreis' camera.
fn gwPixelRay(position: vec2f, size: vec2u) -> vec3f {
    let uv = position / vec2f(size);
    let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
    return hzProjectRay(gwParams.inverseViewProjection, ndc, clamp(gwParams.projectionDistance, 0.0, 1.0));
}

// The sun's elevation above the local horizon where `up` points up, in radians.
fn gwElevation(sun: vec3f, up: vec3f) -> f32 {
    return asin(clamp(dot(sun, up), -1.0, 1.0));
}

// Light scattered along a ray and what passes through: premultiplied, to composite front to back.
struct GwLayer {
    luminance: vec3f,
    transmittance: f32,
}

fn gwOver(front: GwLayer, behind: GwLayer) -> GwLayer {
    return GwLayer(front.luminance + front.transmittance * behind.luminance, front.transmittance * behind.transmittance);
}

// The air between the observer and a point: what passes of the point's light, per channel, and what light the air
// adds in front of it, in cd/m².
struct GwAir {
    transmittance: vec3f,
    luminance: vec3f,
}

// The air in front of a point `distance` km along the ray through `uv`, in [0, 1] from the target's top left. From
// dunstkreis' aerial perspective volume where one is bound, by its own lookup; else the point fades into `sky` by
// `fade`, 1/e of its light left there.
fn gwAirAt(uv: vec2f, distance: f32, sky: vec3f) -> GwAir {
    if (gwParams.cloudscape.aerial > 0.0) {
        let air = dkAerialPerspective(gwAerialLuminance, gwAerialTransmittance, gwClampSampler, uv, distance);
        return GwAir(air.transmittance, air.luminance);
    }
    let f = exp(-distance / max(gwParams.fade, 1e-3));
    return GwAir(vec3f(f), sky * (1.0 - f));
}

// The air in front of a point `distance` km along the ray from the observer at `o` towards `v`, with the deck's shadow on
// it: under the cloudscape the air is lit by what the deck lets through of the sun on average, not by the sun, or the
// sun's glare would shine in front of an overcast sky. The stretch under the deck runs from an observer below its top
// to where the ray leaves it, or the clearing has thinned it away, or the point; its light, as the volume has it up to
// there, loses the share the deck holds back. The sky beside a cloud takes the same, so both stay one sky.
fn gwAirUnderDeck(uv: vec2f, o: vec3f, v: vec3f, distance: f32, sky: vec3f) -> GwAir {
    let air = gwAirAt(uv, distance, sky);
    let volume = gwParams.cloudscape;
    if (volume.enabled == 0u || volume.aerial <= 0.0) {
        return air;
    }
    let top = volume.base + volume.height;
    let lost = (1.0 - gwDeck[0]) * (1.0 - smoothstep(volume.base, top, gwParams.observerAltitude));
    if (lost <= 0.0) {
        return air;
    }
    var under = min(distance, gwSphere(o, v, gwParams.planetRadius + top).far);
    if (volume.clearing > 0.0) {
        let halfway = 0.5 * (min(volume.clearingFrom, volume.clearing) + volume.clearing);
        under = min(under, (halfway + length(gwParams.clearingCenter)) / max(length(v.xy), 1e-3));
    }
    let shaded = gwAirAt(uv, under, sky).luminance;
    return GwAir(air.transmittance, max(air.luminance - lost * shaded, vec3f(0.0)));
}

// Seen through `air`: the layer's own light dimmed by it, and the air's added where the layer covers what lies behind,
// which brings the air's own light along with it.
fn gwFaded(layer: GwLayer, air: GwAir) -> GwLayer {
    return GwLayer(layer.luminance * air.transmittance + air.luminance * (1.0 - layer.transmittance), layer.transmittance);
}

// The air's light along the ray `v` from `o`, what far clouds fade into without an aerial perspective volume: the sky
// behind the pixel where there is one, held below a few times the horizon's so the sun's disc and its glare do not
// shine through a distant cloud; the horizon's else. Towards the horizon it turns into the horizon's, and stays that
// for a ray into the ground, whose pixel holds the ground and not the air in front of it: else the horizon's line
// shows through every far cloud that crosses it.
fn gwAirLight(o: vec3f, v: vec3f, behind: vec3f, hasBehind: bool) -> vec3f {
    let horizon = gwParams.horizonLuminance;
    if (!hasBehind) {
        return horizon;
    }
    let weights = vec3f(0.2126, 0.7152, 0.0722);
    let cap = max(4.0 * dot(horizon, weights), 1e-3);
    let capped = behind * min(1.0, cap / max(dot(behind, weights), 1e-6));
    // The sine of the ray's height over the horizon as the observer sees it, dipped by their own height: 3° to the sky's.
    let up = o / length(o);
    let dip = sqrt(max(1.0 - pow(gwParams.planetRadius / length(o), 2.0), 0.0));
    return mix(horizon, capped, smoothstep(0.0, 0.05, dot(v, up) + dip));
}

// Where a point stands over the ground, east and north in km along the planet's surface from below the observer,
// not across the tangent plane: the maps bend around the planet with the shells, and never fold back from orbit.
fn gwGround(p: vec3f) -> vec2f {
    let across = length(p.xy);
    return p.xy / max(across, 1e-6) * (gwParams.planetRadius * atan2(across, p.z));
}

// What is left of the cloudscape over the point `ground`, km from the observer, towards the clearing's edge.
fn gwClearingOver(ground: vec2f) -> f32 {
    let clearing = gwParams.cloudscape.clearing;
    if (clearing <= 0.0) {
        return 1.0;
    }
    let start = min(gwParams.cloudscape.clearingFrom, 0.99 * clearing);
    return 1.0 - smoothstep(start, clearing, length(ground - gwParams.clearingCenter));
}

// A point in the cloudscape: over which point of the ground, east and north of the observer along the surface, and
// how high above the base, each in km. Taken once per point, as the arc tangent it costs is read many times.
struct GwPoint {
    ground: vec2f,
    height: f32,
}

fn gwPointAt(p: vec3f) -> GwPoint {
    return GwPoint(gwGround(p), length(p) - gwParams.planetRadius - gwParams.cloudscape.base);
}

// A point in the cloudscape's unit cube: east and north wrapped by the extent, the height over the slab's.
fn gwVolumeCoordinate(x: GwPoint) -> vec3f {
    let volume = gwParams.cloudscape;
    return vec3f(fract(gwBent(x.ground - volume.drift) / volume.extent), x.height / volume.height);
}

// The sun's share of the light on the ground where `up` points up, by illuminance; the rest is the sky's.
fn gwSunShare(up: vec3f, sun: vec3f) -> f32 {
    let weights = vec3f(0.2126, 0.7152, 0.0722);
    let fromSun = dot(gwParams.sunIlluminance, weights) * max(dot(sun, up), 0.0);
    return fromSun / max(fromSun + dot(gwParams.skyIrradiance, weights), 1e-6);
}

// How much of its light the ground keeps under the cloudscape on average, the sun's and the sky's, 1 without one.
fn gwGroundShade(sun: vec3f) -> f32 {
    if (gwParams.cloudscape.enabled == 0u) {
        return 1.0;
    }
    let share = gwSunShare(vec3f(0.0, 0.0, 1.0), sun);
    return share * gwDeck[0] + (1.0 - share) * gwDeck[1];
}

// How much of its light the ground keeps at `g`, on the ground: the sun's through the clouds towards it, from the light
// grid where its ray enters the base, the sky's as on average, and all of it where the clearing has left no clouds
// above: else the deck's average shade reaches on to the horizon, and from high up its edge at the terminator, where
// the sun's share drops, shows as a sharp line across the ground.
fn gwGroundShadow(g: vec3f, sun: vec3f) -> f32 {
    let volume = gwParams.cloudscape;
    if (volume.enabled == 0u) {
        return 1.0;
    }
    let up = normalize(g);
    var through = 1.0;
    if (dot(sun, up) > 0.0) {
        let b = g + sun * gwSphere(g, sun, gwParams.planetRadius + volume.base).far;
        let x = gwPointAt(b);
        let q = gwVolumeCoordinate(x);
        let span = volume.lightElevations;
        let slice = clamp((gwElevation(sun, b / length(b)) - span.x) / max(span.y - span.x, 1e-6), 0.0, 1.0) * 3.0;
        let summed = dot(textureSampleLevel(gwLight, gwVolumeSampler, vec3f(q.xy, 0.0), 0.0), max(1.0 - abs(slice - vec4f(0.0, 1.0, 2.0, 3.0)), vec4f(0.0)));
        var both = summed;
        if (GW_STUDY_READINGS > 1u) {
            let q2 = gwSecondCoordinate(x);
            both = both + GW_STUDY_SECOND_SCALE * dot(textureSampleLevel(gwLight, gwVolumeSampler, vec3f(q2.xy, 0.0), 0.0), max(1.0 - abs(slice - vec4f(0.0, 1.0, 2.0, 3.0)), vec4f(0.0)));
        }
        through = gwDiffused(volume.extinction * both * gwClearingOver(x.ground), volume.forwardG);
        // The light grid holds every cloud: where the one nearest to the light's way in is gone, so is its shadow.
        if (GW_STUDY_DROP > 0.0 && gwNearestGone(q, gwTile(x.ground - volume.drift))) {
            through = 1.0;
        }
    }
    let share = gwSunShare(up, sun);
    return mix(1.0, share * through + (1.0 - share) * gwDeck[1], gwClearingOver(gwGround(g)));
}
