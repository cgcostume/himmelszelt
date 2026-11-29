// The cameras: a pinhole looking at the faked scene from a few fixed views, as an engine's perspective matrix with
// reversed depth and an infinite far plane, and the site's cameras that see nothing but sky, as its figures bend them.

const DEG = Math.PI / 180;

/** The views of the rasterized setting: where the eye stands over the ground in m (east, north, above the ground there),
 *  where it looks (compass yaw, pitch), and what each is for. */
export const VIEWS = {
    horizon: { eye: [0, 0, 1.7], yaw: 250, pitch: 0, what: "the horizon across the middle, half sky" },
    down: { eye: [300, -400, 45], yaw: 160, pitch: -15, what: "looking down at terrain, a sliver of sky" },
    up: { eye: [0, 0, 1.7], yaw: 135, pitch: 60, what: "looking up, all sky" },
    valley: { eye: [0, -1500, 120], yaw: 0, pitch: -2, what: "a valley towards mountains 9 to 30 km away" },
};

/** The site's cameras: the hero's view, a wider one bent half way and the whole sky as a disc looking up. */
export const SITE = {
    hero: { yaw: 205, pitch: 20, fov: 85, what: "the hero's default view, fov 85, rectilinear" },
    wide: { yaw: 205, pitch: 30, fov: 150, what: "a chapter figure zoomed out, fov 150, bent half way" },
    dome: { yaw: 0, pitch: 89, fov: 200, what: "the whole sky as a disc, fov 200, stereographic" },
};

export const NEAR_M = 0.1;

const smoothstep = (a, b, x) => {
    const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
    return t * t * (3 - 2 * t);
};

/** The faked terrain's height in m at east `x`, north `y`, as `rzHeight` in scene.comp.wgsl has it. */
export function groundHeight(x, y) {
    const hills =
        28 * Math.sin(0.0021 * x + 0.7) * Math.cos(0.0017 * y - 1.3) +
        14 * Math.sin(0.0053 * (0.8 * x + 0.6 * y)) +
        6 * Math.sin(0.013 * (0.8 * y - 0.6 * x) + 2) +
        2 * Math.sin(0.041 * (x + 0.3 * y)) * Math.sin(0.037 * y);
    const sides = 950 * Math.exp(-(((Math.abs(x) - 9000) / 2600) ** 2)) * smoothstep(2000, 9000, y);
    const range =
        1800 * Math.exp(-(((y - 30000) / 6000) ** 2)) * (0.7 + 0.3 * Math.sin(x / 2300) * Math.cos(x / 5100 + 1));
    const high =
        (sides + range) * (1 + 0.12 * Math.sin(x / 700) * Math.sin(y / 830) + 0.05 * Math.sin(x / 190 + y / 230));
    return hills + high;
}

/** The forward, right and up of a camera looking along compass `yaw` at `pitch`, both in degrees. */
export function basis(yaw, pitch) {
    const [y, p] = [yaw * DEG, pitch * DEG];
    const f = [Math.cos(p) * Math.sin(y), Math.cos(p) * Math.cos(y), Math.sin(p)];
    const r = [Math.cos(y), -Math.sin(y), 0];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    return { f, r, u };
}

/** The site's bend for a field of view, as `site/src/components/dunstkreis/skycamera.ts` has it. */
export const projectionDistance = (fov) => Math.min(1, Math.max(0, (fov - 100) / 100));
const imageRadius = (theta, d) => ((d + 1) * Math.sin(theta)) / (d + Math.cos(theta));

function invert4(m) {
    const inv = new Float64Array(16);
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;
    const det = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    inv.set([
        (a11 * b11 - a12 * b10 + a13 * b09) * det,
        (a02 * b10 - a01 * b11 - a03 * b09) * det,
        (a31 * b05 - a32 * b04 + a33 * b03) * det,
        (a22 * b04 - a21 * b05 - a23 * b03) * det,
        (a12 * b08 - a10 * b11 - a13 * b07) * det,
        (a00 * b11 - a02 * b08 + a03 * b07) * det,
        (a32 * b02 - a30 * b05 - a33 * b01) * det,
        (a20 * b05 - a22 * b02 + a23 * b01) * det,
        (a10 * b10 - a11 * b08 + a13 * b06) * det,
        (a01 * b08 - a00 * b10 - a03 * b06) * det,
        (a30 * b04 - a31 * b02 + a33 * b00) * det,
        (a21 * b02 - a20 * b04 - a23 * b00) * det,
        (a11 * b07 - a10 * b09 - a12 * b06) * det,
        (a00 * b09 - a01 * b07 + a02 * b06) * det,
        (a31 * b01 - a30 * b03 - a32 * b00) * det,
        (a20 * b03 - a21 * b01 + a22 * b00) * det,
    ]);
    return inv;
}

/**
 * A pinhole of vertical field of view `fov` in degrees: the view's rotation times a perspective with reversed depth and
 * an infinite far plane, inverted, column-major, the view's translation left out as the sky passes take it.
 */
export function pinhole(yaw, pitch, fov, aspect) {
    const { f, r, u } = basis(yaw, pitch);
    const ty = Math.tan((fov * DEG) / 2);
    const tx = ty * aspect;
    // Rows: x = r / tx, y = u / ty, z = near, w = f; stored column-major.
    const m = [
        r[0] / tx,
        u[0] / ty,
        0,
        f[0],
        r[1] / tx,
        u[1] / ty,
        0,
        f[1],
        r[2] / tx,
        u[2] / ty,
        0,
        f[2],
        0,
        0,
        NEAR_M,
        0,
    ];
    return { inverseViewProjection: new Float32Array(invert4(m)), projectionDistance: 0, forward: f, tx, ty };
}

/** A site camera: the matrix that gives the rays directly, as `site/src/components/sternenheer/renderer.ts` builds it. */
export function siteCamera(yaw, pitch, fov, aspect) {
    const { f, r, u } = basis(yaw, pitch);
    const d = projectionDistance(fov);
    const ty = imageRadius((fov * DEG) / 2, d);
    const tx = ty * aspect;
    const ivp = [...r.map((c) => c * tx), 0, ...u.map((c) => c * ty), 0, 0, 0, 0, 1, ...f, 0];
    return { inverseViewProjection: new Float32Array(ivp), projectionDistance: d, forward: f, tx, ty };
}

/** The ray through image point (x, y) in [-1, 1], y up, by the same bend as dunstkreis' `hzProjectRay`. */
export function rayAt(camera, x, y) {
    const m = camera.inverseViewProjection;
    const apply = (v) => [0, 1, 2, 3].map((i) => m[i] * v[0] + m[4 + i] * v[1] + m[8 + i] * v[2] + m[12 + i] * v[3]);
    const unproject = (nx, ny) => {
        const eye = [m[8], m[9], m[10], m[11]];
        const p = apply([nx, ny, 0.5, 1]);
        const e = eye[3] === 0 ? [0, 0, 0] : eye.slice(0, 3).map((c) => c / eye[3]);
        const v = [p[0] / p[3] - e[0], p[1] / p[3] - e[1], p[2] / p[3] - e[2]];
        const l = Math.hypot(...v);
        return v.map((c) => c / l);
    };
    const view = unproject(x, y);
    const d = camera.projectionDistance;
    if (d <= 0) return view;
    const center = unproject(0, 0);
    const along = view[0] * center[0] + view[1] * center[1] + view[2] * center[2];
    const offset = view.map((c, i) => c - center[i] * along);
    const rho = Math.hypot(...offset) / along;
    if (rho < 1e-7) return center;
    const k = rho / (d + 1);
    const cosT = (Math.sqrt(1 + k * k * (1 - d * d)) - k * k * d) / (1 + k * k);
    const sinT = Math.sqrt(Math.max(1 - cosT * cosT, 0));
    const o = Math.hypot(...offset);
    return center.map((c, i) => c * cosT + (offset[i] / o) * sinT);
}

/** A unit ENU vector at compass azimuth and altitude in degrees. */
export const direction = (azimuth, altitude) => [
    Math.cos(altitude * DEG) * Math.sin(azimuth * DEG),
    Math.cos(altitude * DEG) * Math.cos(azimuth * DEG),
    Math.sin(altitude * DEG),
];

/** Where the Moon stands for "the Moon in view": a fifth of the field below the top edge, and 10° to the right. */
export const moonInView = (yaw, pitch, fov) =>
    direction(yaw + 10, Math.min(Math.max(pitch + fov / 2 - fov / 5, 3), 85));

/**
 * How evenly a camera samples the sky over a grid of `step` pixels: each sampled pixel's solid angle, from the rays at
 * its corners, kept where `shows(px, py)` says the sky shows; the smallest, the largest and the mean, in steradians, and
 * the sky's solid angle in view.
 */
export function sampling(camera, width, height, shows, step = 8) {
    let [least, most, sum, count] = [Number.POSITIVE_INFINITY, 0, 0, 0];
    const ray = (px, py) => rayAt(camera, (px / width) * 2 - 1, 1 - (py / height) * 2);
    for (let py = step / 2; py < height; py += step)
        for (let px = step / 2; px < width; px += step) {
            if (!shows(px, py)) continue;
            const [a, b, c] = [ray(px - 0.5, py - 0.5), ray(px + 0.5, py - 0.5), ray(px - 0.5, py + 0.5)];
            const e1 = b.map((v, i) => v - a[i]);
            const e2 = c.map((v, i) => v - a[i]);
            const omega = Math.hypot(
                e1[1] * e2[2] - e1[2] * e2[1],
                e1[2] * e2[0] - e1[0] * e2[2],
                e1[0] * e2[1] - e1[1] * e2[0],
            );
            least = Math.min(least, omega);
            most = Math.max(most, omega);
            sum += omega;
            count++;
        }
    if (count === 0) return null;
    return { least, most, mean: sum / count, skySr: (sum / count) * count * step * step };
}
