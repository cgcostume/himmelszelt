// What a rasterizer leaves behind, faked by a ray march: terrain of a few km with hills, mountains to the north, a few
// houses, a tower and trees, its depth reversed with an infinite far plane (0 where nothing was drawn) and its color
// lit by the Sun and the sky, pre-exposed scene-linear. Meters, ENU, the ground's datum at z 0, no curvature.

struct RzScene {
    inverseViewProjection: mat4x4f,
    eye: vec3f,
    near: f32,
    sunDirection: vec3f,
    exposure: f32,
    sunIlluminance: vec3f,
    farM: f32,
    skyIrradiance: vec3f,
    pad0: f32,
    forward: vec3f,
    pad1: f32,
}

@group(0) @binding(0) var<uniform> rzScene: RzScene;
@group(0) @binding(1) var rzColor: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var rzDepth: texture_storage_2d<r32float, write>;

fn rzHills(p: vec2f) -> f32 {
    return 28.0 * sin(0.0021 * p.x + 0.7) * cos(0.0017 * p.y - 1.3) + 14.0 * sin(0.0053 * (0.8 * p.x + 0.6 * p.y))
        + 6.0 * sin(0.013 * (0.8 * p.y - 0.6 * p.x) + 2.0) + 2.0 * sin(0.041 * (p.x + 0.3 * p.y)) * sin(0.037 * p.y);
}

// Ridges either side of a valley running north from 2 km, and a range across it at 30 km.
fn rzMountains(p: vec2f) -> f32 {
    let north = smoothstep(2000.0, 9000.0, p.y);
    let across = (abs(p.x) - 9000.0) / 2600.0;
    let along = (p.y - 30000.0) / 6000.0;
    let sides = 950.0 * exp(-across * across) * north;
    let range = 1800.0 * exp(-along * along) * (0.7 + 0.3 * sin(p.x / 2300.0) * cos(p.x / 5100.0 + 1.0));
    let high = sides + range;
    return high * (1.0 + 0.12 * sin(p.x / 700.0) * sin(p.y / 830.0) + 0.05 * sin(p.x / 190.0 + p.y / 230.0));
}

fn rzHeight(p: vec2f) -> f32 {
    return rzHills(p) + rzMountains(p);
}

// Houses as boxes (center east, north, half width, half depth, height), a tower and trees, standing on the ground.
const RZ_BOXES = array(
    vec4f(60.0, -25.0, 6.0, 5.0), vec4f(-45.0, -50.0, 8.0, 5.0), vec4f(480.0, -720.0, 7.0, 6.0),
    vec4f(520.0, -690.0, 5.0, 5.0), vec4f(430.0, -760.0, 10.0, 6.0), vec4f(-30.0, -1400.0, 9.0, 7.0),
);
const RZ_BOX_HEIGHTS = array(7.0, 6.0, 8.0, 6.0, 9.0, 10.0);
const RZ_TREES = array(
    vec2f(20.0, -60.0), vec2f(-25.0, -15.0), vec2f(35.0, 30.0), vec2f(-120.0, -30.0), vec2f(400.0, -650.0),
    vec2f(560.0, -760.0), vec2f(15.0, -1420.0), vec2f(-60.0, -1380.0),
);

struct RzHit {
    t: f32,
    normal: vec3f,
    albedo: vec3f,
}

fn rzBox(origin: vec3f, ray: vec3f, low: vec3f, high: vec3f, hit: ptr<function, RzHit>) {
    let inverse = 1.0 / ray;
    let a = (low - origin) * inverse;
    let b = (high - origin) * inverse;
    let near = min(a, b);
    let far = max(a, b);
    let enter = max(max(near.x, near.y), near.z);
    let leave = min(min(far.x, far.y), far.z);
    if (enter < leave && enter > 0.0 && enter < (*hit).t) {
        (*hit).t = enter;
        (*hit).normal = -sign(ray) * step(near.yzx, near.xyz) * step(near.zxy, near.xyz);
        (*hit).albedo = vec3f(0.45, 0.36, 0.3);
    }
}

fn rzSphere(origin: vec3f, ray: vec3f, center: vec3f, radius: f32, albedo: vec3f, hit: ptr<function, RzHit>) {
    let o = origin - center;
    let b = dot(o, ray);
    let disc = b * b - dot(o, o) + radius * radius;
    if (disc < 0.0) {
        return;
    }
    let t = -b - sqrt(disc);
    if (t > 0.0 && t < (*hit).t) {
        (*hit).t = t;
        (*hit).normal = normalize(o + ray * t);
        (*hit).albedo = albedo;
    }
}

fn rzTerrain(origin: vec3f, ray: vec3f, hit: ptr<function, RzHit>) {
    var t = 0.0;
    var last = 0.0;
    var found = false;
    for (var i = 0; i < 768; i++) {
        let p = origin + ray * t;
        let above = p.z - rzHeight(p.xy);
        if (above < 0.0) {
            found = true;
            break;
        }
        last = t;
        t += max(0.45 * above, 0.05 + 0.002 * t);
        if (t > rzScene.farM || t > (*hit).t) {
            return;
        }
    }
    if (!found) {
        return;
    }
    var low = last;
    var high = t;
    for (var i = 0; i < 12; i++) {
        let mid = 0.5 * (low + high);
        let p = origin + ray * mid;
        if (p.z < rzHeight(p.xy)) {
            high = mid;
        } else {
            low = mid;
        }
    }
    if (high >= (*hit).t) {
        return;
    }
    let p = origin + ray * high;
    let e = max(0.5, 0.002 * high);
    let n = normalize(vec3f(rzHeight(p.xy - vec2f(e, 0.0)) - rzHeight(p.xy + vec2f(e, 0.0)), rzHeight(p.xy - vec2f(0.0, e)) - rzHeight(p.xy + vec2f(0.0, e)), 2.0 * e));
    (*hit).t = high;
    (*hit).normal = n;
    let rock = smoothstep(0.55, 0.8, 1.0 - n.z);
    let snow = smoothstep(1350.0, 1500.0, p.z) * (1.0 - rock);
    (*hit).albedo = mix(mix(vec3f(0.09, 0.13, 0.06), vec3f(0.2, 0.18, 0.16), rock), vec3f(0.8), snow);
}

@compute @workgroup_size(8, 8, 1)
fn rzScenePass(@builtin(global_invocation_id) id: vec3u) {
    let size = textureDimensions(rzColor);
    if (any(id.xy >= size)) {
        return;
    }
    let ndc = (vec2f(id.xy) + 0.5) / vec2f(size) * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
    let m = rzScene.inverseViewProjection;
    let point = m * vec4f(ndc, 0.5, 1.0);
    let ray = normalize(point.xyz / point.w - m[2].xyz / m[2].w);
    let eye = rzScene.eye;
    var hit = RzHit(1e30, vec3f(0.0, 0.0, 1.0), vec3f(0.0));
    for (var i = 0; i < 6; i++) {
        let box = RZ_BOXES[i];
        let ground = rzHeight(box.xy) - 2.0;
        rzBox(eye, ray, vec3f(box.xy - box.zw, ground), vec3f(box.xy + box.zw, ground + 2.0 + RZ_BOX_HEIGHTS[i]), &hit);
    }
    let tower = vec2f(-80.0, -40.0);
    rzBox(eye, ray, vec3f(tower - 3.0, rzHeight(tower) - 2.0), vec3f(tower + 3.0, rzHeight(tower) + 45.0), &hit);
    for (var i = 0; i < 8; i++) {
        let at = RZ_TREES[i];
        rzSphere(eye, ray, vec3f(at, rzHeight(at) + 6.0), 4.5, vec3f(0.05, 0.1, 0.04), &hit);
    }
    rzTerrain(eye, ray, &hit);
    if (hit.t > rzScene.farM) {
        textureStore(rzColor, id.xy, vec4f(0.0));
        textureStore(rzDepth, id.xy, vec4f(0.0));
        return;
    }
    let n = hit.normal;
    let light = rzScene.sunIlluminance * max(dot(n, rzScene.sunDirection), 0.0) + rzScene.skyIrradiance * (0.5 + 0.5 * n.z);
    let luminance = hit.albedo / 3.14159265 * light * rzScene.exposure;
    textureStore(rzColor, id.xy, vec4f(luminance, 1.0));
    textureStore(rzDepth, id.xy, vec4f(rzScene.near / (hit.t * dot(ray, rzScene.forward)), 0.0, 0.0, 0.0));
}
