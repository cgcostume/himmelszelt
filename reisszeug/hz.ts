/**
 * The frame's camera and lights on the CPU: the types, the packers of `hz.wgsl`'s `HzCamera` and `HzLights`, and the
 * camera helpers. Not renamed per package: every GPU package exports these same functions. Angles in degrees, lengths
 * suffixed, directions unit ENU vectors (x east, y north, z up).
 */

export type Vec3 = readonly [x: number, y: number, z: number];
export type Rgb = readonly [r: number, g: number, b: number];

/** The frame's one camera, as every pass takes it. */
export interface Camera {
    /** 16 numbers, column-major: clip space to ENU directions, rotation and projection only, no translation. */
    inverseViewProjection: ArrayLike<number>;
    /** The full-size target, in pixels. */
    size: readonly [width: number, height: number];
    /** 0 the matrix's own perspective, 1 stereographic, between a bend towards it; 0 by default. */
    projectionDistance?: number;
    /** The eye in the engine's units, ENU axes; [0, 0, 0] by default. */
    position?: Vec3;
    /** Meters per unit of the engine's space; 1 by default. */
    metersPerUnit?: number;
    /** The engine's origin: km east, north, above ground; [0, 0, 0.001] by default. */
    originKm?: Vec3;
    /** The exposure's EV100 at ISO 100; 14 by default. Ignored where the exposure is metered on the GPU. */
    ev100?: number;
    /** The depth where nothing was drawn: 1, or 0 reversed; 1 by default. */
    clearDepth?: number;
    /** Subpixel offset in pixels; [0, 0] by default. */
    jitter?: readonly [x: number, y: number];
    /** Counts drawn frames, for jitter and noise; 0 by default. */
    frame?: number;
}

/** The lights at the observer, without clouds: lux per linear Rec.709 channel, directions apparent. */
export interface Lights {
    /** Through the air; 0 once the planet hides the Sun. */
    sunIlluminance: Rgb;
    /** Where the Sun shows: apparent, unit ENU. */
    sunDirection: Vec3;
    /** 0 without moonlight. */
    moonIlluminance: Rgb;
    /** Apparent, unit ENU. */
    moonDirection: Vec3;
    /** On a surface facing up, the sky alone. */
    skyIrradiance: Rgb;
    /** cd/m², the geometric mean of the whole sky the Sun lights. */
    meteredLuminance: number;
    /** The EV100 the view meters, raw: the sky under a center weight and the veils of the Sun and the Moon.
     *  Compensation, limits and adaptation are an exposure policy's. */
    meteredEV100: number;
    /** The frame's exposure as resolved: the camera's, or what a sky pass exposing itself metered. */
    exposure: number;
    /** What the environment's cd/m² are multiplied by. */
    environmentScale: number;
}

/** `HzCamera`'s size in bytes. */
export const CAMERA_SIZE = 128;
/** `HzLights`' size in bytes. */
export const LIGHTS_SIZE = 80;

/** Byte offsets of `HzCamera`'s fields. */
export const CAMERA_OFFSETS = {
    inverseViewProjection: 0,
    positionKm: 64,
    projectionDistance: 76,
    size: 80,
    jitter: 88,
    exposure: 96,
    pixelAngle: 100,
    unitKm: 104,
    clearDepth: 108,
    frame: 112,
} as const;

/** Byte offsets of `HzLights`' fields. */
export const LIGHTS_OFFSETS = {
    sunIlluminance: 0,
    meteredLuminance: 12,
    sunDirection: 16,
    meteredEV100: 28,
    moonIlluminance: 32,
    exposure: 44,
    moonDirection: 48,
    environmentScale: 60,
    skyIrradiance: 64,
} as const;

/** The eye's height is held within 1 m and 408 km, the range every observer function holds for. */
const MIN_HEIGHT_KM = 0.001;
const MAX_HEIGHT_KM = 408;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

const floats = (target: Float32Array | undefined, size: number, name: string): Float32Array => {
    if (!target) return new Float32Array(size / 4);
    if (target.byteLength < size) throw new Error(`${name}: the target holds ${target.byteLength} bytes, not ${size}`);
    return target;
};

/** `HzCamera` for `camera`, written into `target` (32 floats) or a new array. */
export function cameraData(camera: Camera, target?: Float32Array): Float32Array {
    const data = floats(target, CAMERA_SIZE, "cameraData");
    const m = camera.inverseViewProjection;
    if (m.length < 16) throw new Error(`cameraData: inverseViewProjection has ${m.length} numbers, not 16`);
    for (let i = 0; i < 16; i++) data[i] = m[i] ?? 0;
    const [x, y, z] = camera.position ?? [0, 0, 0];
    const [ox, oy, oz] = camera.originKm ?? [0, 0, MIN_HEIGHT_KM];
    const unitKm = (camera.metersPerUnit ?? 1) / 1000;
    const [width, height] = camera.size;
    const projectionDistance = clamp(camera.projectionDistance ?? 0, 0, 1);
    const [jx, jy] = camera.jitter ?? [0, 0];
    data.set([ox + x * unitKm, oy + y * unitKm, clamp(oz + z * unitKm, MIN_HEIGHT_KM, MAX_HEIGHT_KM)], 16);
    data.set([projectionDistance, width, height, jx, jy, 1 / (1.2 * 2 ** (camera.ev100 ?? 14))], 19);
    data.set([pixelAngle(m, height), unitKm, camera.clearDepth ?? 1, 0, 0, 0, 0], 25);
    new Uint32Array(data.buffer, data.byteOffset + CAMERA_OFFSETS.frame, 1)[0] = (camera.frame ?? 0) >>> 0;
    return data;
}

/** `HzLights` for `lights`, written into `target` (20 floats) or a new array. */
export function lightsData(lights: Lights, target?: Float32Array): Float32Array {
    const data = floats(target, LIGHTS_SIZE, "lightsData");
    data.set([...lights.sunIlluminance, lights.meteredLuminance, ...lights.sunDirection, lights.meteredEV100]);
    data.set([...lights.moonIlluminance, lights.exposure, ...lights.moonDirection, lights.environmentScale], 8);
    data.set([...lights.skyIrradiance, 0], 16);
    return data;
}

/** `Lights` from `HzLights` as read back, 20 floats. */
export function lightsFromData(data: ArrayLike<number>): Lights {
    const at = (i: number) => data[i] ?? 0;
    const three = (i: number) => [at(i), at(i + 1), at(i + 2)] as const;
    return {
        sunIlluminance: three(0),
        sunDirection: three(4),
        moonIlluminance: three(8),
        moonDirection: three(12),
        skyIrradiance: three(16),
        meteredLuminance: at(3),
        meteredEV100: at(7),
        exposure: at(11),
        environmentScale: at(15),
    };
}

/** A look at the sky: where the camera looks and how wide, in degrees. */
export interface SkyView {
    /** Unit ENU direction the camera looks along. */
    forward: Vec3;
    /** Unit ENU direction up in the image; made perpendicular to `forward`. [0, 0, 1] by default. */
    up?: Vec3;
    /** The field of view across the image's height, in degrees: below 180 rectilinear, below 360 stereographic. */
    fovY: number;
    /** Width over height. */
    aspect: number;
    /** 0 the rectilinear perspective, 1 stereographic, between a bend towards it; 0 by default. */
    fisheye?: number;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) =>
    (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0);
const v3 = (f: (i: number) => number): Vec3 => [f(0), f(1), f(2)];
const normalize = (a: Vec3): Vec3 => {
    const length = Math.hypot(...a);
    return [a[0] / length, a[1] / length, a[2] / length];
};

/**
 * The inverse view-projection and projection distance of a camera at the eye looking along `forward`: a reversed-z
 * perspective with an infinite far plane, the near plane at 1, without translation. The field of view holds with the
 * bend: its half angle maps to the image's top edge. Throws where `up` is parallel to `forward`.
 */
export function skyCamera(view: SkyView): { inverseViewProjection: Float32Array; projectionDistance: number } {
    const d = clamp(view.fisheye ?? 0, 0, 1);
    const theta = (view.fovY * Math.PI) / 360;
    const ty = ((d + 1) * Math.sin(theta)) / (d + Math.cos(theta));
    if (!(ty > 0 && Number.isFinite(ty)))
        throw new Error(`skyCamera: a field of view of ${view.fovY}° is out of reach`);
    const f = normalize(view.forward);
    const side = cross(f, view.up ?? [0, 0, 1]);
    if (Math.hypot(...side) < 1e-9) throw new Error("skyCamera: up is parallel to forward");
    const r = normalize(side);
    const u = cross(r, f);
    const tx = ty * view.aspect;
    return {
        inverseViewProjection: new Float32Array([
            ...r.map((c) => c * tx),
            0,
            ...u.map((c) => c * ty),
            0,
            0,
            0,
            0,
            1,
            ...f,
            0,
        ]),
        projectionDistance: d,
    };
}

function unproject(m: ArrayLike<number>, x: number, y: number): Vec3 {
    const at = (i: number) => m[i] ?? 0;
    const w = at(3) * x + at(7) * y + at(11) * 0.5 + at(15);
    return normalize(v3((i) => (at(i) * x + at(4 + i) * y + at(8 + i) * 0.5 + at(12 + i)) / w - at(8 + i) / at(11)));
}

/** The ray through a clip-space point, by the general perspective `d`: `hzProjectRay` in double precision. */
function projectRay(m: ArrayLike<number>, x: number, y: number, d: number): Vec3 {
    const view = unproject(m, x, y);
    if (d <= 0) return view;
    const center = unproject(m, 0, 0);
    const along = dot(view, center);
    const offset = v3((i) => (view[i] ?? 0) - (center[i] ?? 0) * along);
    const length = Math.hypot(...offset);
    const rho = length / along;
    if (rho < 1e-7) return center;
    const k = rho / (d + 1);
    const cosTheta = (Math.sqrt(1 + k * k * (1 - d * d)) - k * k * d) / (1 + k * k);
    const sinTheta = Math.sqrt(Math.max(1 - cosTheta * cosTheta, 0));
    return v3((i) => (center[i] ?? 0) * cosTheta + ((offset[i] ?? 0) / length) * sinTheta);
}

/** The unit ENU ray through a point of the full-size target, in pixels from its top left corner: `hzCameraRay`. */
export function cameraRay(camera: Camera, pixel: readonly [x: number, y: number]): Vec3 {
    const [jx, jy] = camera.jitter ?? [0, 0];
    const [width, height] = camera.size;
    const x = ((pixel[0] + jx) / width) * 2 - 1;
    const y = 1 - ((pixel[1] + jy) / height) * 2;
    return projectRay(camera.inverseViewProjection, x, y, clamp(camera.projectionDistance ?? 0, 0, 1));
}

/**
 * Where a unit direction shows on the full-size target, in pixels from its top left corner, or null where the
 * projection does not reach it: past 90° from the axis for a rectilinear view, further the more it bends.
 * `hzCameraProject`, the inverse of `cameraRay`.
 */
export function projectDirection(camera: Camera, direction: Vec3): [x: number, y: number] | null {
    const m = camera.inverseViewProjection;
    const at = (i: number) => m[i] ?? 0;
    const w = at(11) * 0.5 + at(15);
    const center = v3((i) => (at(12 + i) + at(8 + i) * 0.5) / w - at(8 + i) / at(11));
    const right = v3((i) => at(i) / w);
    const up = v3((i) => at(4 + i) / w);
    const axis = normalize(center);
    const along = dot(direction, axis);
    const d = clamp(camera.projectionDistance ?? 0, 0, 1);
    if (d + along <= 1e-6) return null;
    const scale = (d + 1) / (d + along);
    const unbent = v3((i) => (axis[i] ?? 0) + ((direction[i] ?? 0) - (axis[i] ?? 0) * along) * scale);
    const n = cross(right, up);
    const t = dot(center, n) / dot(unbent, n);
    const q = v3((i) => (unbent[i] ?? 0) * t - (center[i] ?? 0));
    const nn = dot(n, n);
    const x = dot(cross(q, up), n) / nn;
    const y = dot(cross(right, q), n) / nn;
    const [jx, jy] = camera.jitter ?? [0, 0];
    return [((x + 1) / 2) * camera.size[0] - jx, ((1 - y) / 2) * camera.size[1] - jy];
}

/** The angle in radians one pixel spans at the image's center, across its height: as wide for any bend. */
function pixelAngle(m: ArrayLike<number>, height: number): number {
    const a = unproject(m, 0, 1 / height);
    const b = unproject(m, 0, -1 / height);
    return Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));
}
