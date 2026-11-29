import { veilingGlare } from "@himmelszelt/helldunkel";
import { type Camera, cameraRay, type Vec3 } from "../../../reisszeug/hz.js";

/**
 * The CPU's share of the view's light meter, which `wgsl/meter.comp.wgsl` sums on the GPU: what the camera looks at
 * counts most, as a center-weighted meter's, the sky by its own light, the Sun and the Moon by the veil they lay in the
 * eye. Here the weight's shape from the camera, and each body's mean veil under it, a few hundred evaluations per update.
 */

const DEG = Math.PI / 180;
/** The meter's spread as a share of the angle from the view's center to its corner: about 40% of the weight lies within
 *  half of that angle, as a camera's center-weighted meter puts most of it on the middle. */
const CENTER_WEIGHT = 0.5;
/** The narrowest spread the sky is read over, in radians: the meter's samples lie some 2° apart. */
const SKY_SPREAD = 6 * DEG;

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The meter's weight for a camera, e^(κ (cos α - 1)) around `forward`: κ for the sky's samples and for the bodies. */
export function meterWeight(camera: Camera): { forward: Vec3; skyKappa: number; bodyKappa: number } {
    const [width, height] = camera.size;
    const whole = { ...camera, jitter: [0, 0] as const };
    const forward = cameraRay(whole, [width / 2, height / 2]);
    const corner = cameraRay(whole, [width, 0]);
    const reach = Math.acos(Math.min(Math.max(dot(forward, corner), -1), 1));
    const spread = Math.max(CENTER_WEIGHT * reach, 1e-3);
    return { forward, skyKappa: 1 / Math.max(spread, SKY_SPREAD) ** 2, bodyKappa: 1 / spread ** 2 };
}

/** e^-x I0(x), the scaled modified Bessel function of order 0, after Abramowitz and Stegun 9.8.1 and 9.8.2. */
function besselI0Scaled(x: number): number {
    const a = Math.abs(x);
    if (a < 3.75) {
        const t = (a / 3.75) ** 2;
        const i0 =
            1 + t * (3.5156229 + t * (3.0899424 + t * (1.2067492 + t * (0.2659732 + t * (0.0360768 + t * 0.0045813)))));
        return i0 * Math.exp(-a);
    }
    const t = 3.75 / a;
    const tail = 0.02635537 + t * (-0.01647633 + t * 0.00392377);
    const p =
        0.39894228 +
        t * (0.01328592 + t * (0.00225319 + t * (-0.00157565 + t * (0.00916281 + t * (-0.02057706 + t * tail)))));
    return p / Math.sqrt(a);
}

/**
 * The veil a body lays in the eye, CIE's glare equation per lux (helldunkel's `veilingGlare`), averaged under the
 * meter's weight of `kappa` around the view's center: in cd/m² per lux at the eye, for a body `apart` radians from the
 * center and `angularDiameter` degrees across. Over the angle θ from the body, the azimuth about it summed in closed
 * form by I0; the disc itself veils nothing.
 */
export function meanVeil(apart: number, kappa: number, angularDiameter: number): number {
    const inner = Math.max(angularDiameter / 2, 0.1) * DEG;
    const spread = 1 / Math.sqrt(kappa);
    const marks = [inner, apart - 6 * spread, apart + 6 * spread, Math.PI]
        .map((t) => Math.min(Math.max(t, inner), Math.PI))
        .sort((a, b) => a - b);
    const [cd, sd] = [Math.cos(apart), Math.sin(apart)];
    let sum = 0;
    for (let s = 0; s < 3; s++) {
        const [from, to] = [Math.log(marks[s] as number), Math.log(marks[s + 1] as number)];
        if (to - from < 1e-9) continue;
        // Simpson's rule over log θ, where the glare's steep fall near the body spreads evenly.
        const steps = 48;
        const h = (to - from) / steps;
        for (let i = 0; i <= steps; i++) {
            const theta = Math.exp(from + i * h);
            const x = kappa * Math.sin(theta) * sd;
            const weight = Math.exp(kappa * (Math.cos(theta) * cd - 1) + x) * besselI0Scaled(x);
            const f = veilingGlare(theta / DEG) * weight * 2 * Math.PI * Math.sin(theta) * theta;
            sum += (i === 0 || i === steps ? 1 : i % 2 === 1 ? 4 : 2) * f * (h / 3);
        }
    }
    return (sum * kappa) / (2 * Math.PI * (1 - Math.exp(-2 * kappa)));
}

/** `meanVeil` of a body showing towards `direction`, under a camera's weight. */
export function veilUnder(weight: ReturnType<typeof meterWeight>, direction: Vec3, angularDiameter: number): number {
    const apart = Math.acos(Math.min(Math.max(dot(weight.forward, direction), -1), 1));
    return meanVeil(apart, weight.bodyKappa, angularDiameter);
}
