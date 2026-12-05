// The shadow map's plan: how large a window of the band around the terminator a view takes, and when a map made holds.
import { expect, test } from "@playwright/test";
import { moonOrientation } from "../src/orientation.js";
import { planShadows, type ShadowView, shadowsHold } from "../src/shadows.js";

const DEG = Math.PI / 180;
type Direction = readonly [number, number, number];
const NORTH: Direction = [0, 1, 0];
const EAST: Direction = [1, 0, 0];
/** A quarter Moon in the north, lit from the east, on a target of 512 by 512 that shows `fov` degrees. */
function viewOf(fov: number, forward: Direction = NORTH, sun: Direction = EAST): ShadowView {
    const horizontal = Math.hypot(forward[0], forward[1]);
    const right = [forward[1] / horizontal, -forward[0] / horizontal, 0] as const;
    const up = [-forward[2] * right[1], forward[2] * right[0], horizontal];
    const half = Math.tan((fov / 2) * DEG);
    return {
        camera: {
            inverseViewProjection: [
                ...right.map((c) => c * half),
                0,
                ...up.map((c) => c * half),
                0,
                0,
                0,
                0,
                1,
                ...forward,
                0,
            ],
            size: [512, 512],
        },
        direction: NORTH,
        angularDiameter: 0.5,
        sunDirectionFromMoon: sun,
        sunAngularDiameter: 0.533,
        orientation: moonOrientation({
            direction: NORTH,
            libration: { longitude: 0, latitude: 0 },
            positionAngleOfAxis: 0,
            parallacticAngle: 0,
        }),
        unbend: (view) => view,
    };
}
// The relief's finest texel on a map 1024 around, as the pass asks: a quarter of it.
const FINEST = (2 * Math.PI) / 1024 / 4;

test("a disc under the size shadows start from takes no window, and its size is told", () => {
    const plan = planShadows(viewOf(5), 128, FINEST, 4_194_304);
    expect(plan.window).toBeNull();
    expect(plan.discPixels).toBeCloseTo((0.5 / 5) * 512, -1);
});

test("a disc that fits its budget takes the whole ring, a texel to a pixel at most and never finer than asked", () => {
    const plan = planShadows(viewOf(1), 128, FINEST, 4_194_304);
    const window = plan.window;
    if (!window) throw new Error("no window");
    expect(plan.discPixels).toBeCloseTo(256, -1);
    expect(window.ring).toBe(true);
    expect(window.width * window.texel).toBeGreaterThanOrEqual(2 * Math.PI - 1e-9);
    expect(window.width * window.height).toBeLessThanOrEqual(4_194_304);
    // A pixel of the disc spans 1/128 of its radius; the texel the power of two of the finest under it.
    expect(window.texel).toBeGreaterThanOrEqual(FINEST);
    expect(window.texel).toBeLessThanOrEqual(1 / 128 + 1e-9);
    expect(Math.log2(window.texel / FINEST) % 1).toBe(0);
    // The Sun a disc by default, a point below `softFrom`.
    expect(window.sunDiameter).toBe(0.533);
    expect(planShadows(viewOf(1), 128, FINEST, 4_194_304, 1000).window?.sunDiameter).toBe(0);
    // A tighter budget coarsens the texel until the ring fits.
    const tight = planShadows(viewOf(1), 128, FINEST, 20_000).window;
    expect(tight?.ring).toBe(true);
    expect((tight?.width ?? 0) * (tight?.height ?? 0)).toBeLessThanOrEqual(20_000);
    expect(tight?.texel).toBeGreaterThan(window.texel);
});

test("zoomed in past the budget the window holds what the view shows, with slack, and is kept while it serves", () => {
    // The terminator's middle, a disc 5,000 pixels across: the ring at that texel would take 13 million texels.
    const near = (fov: number, forward: Direction = NORTH, sun: Direction = EAST) =>
        planShadows(viewOf(fov, forward, sun), 128, FINEST, 1_000_000).window;
    const made = near(0.05);
    if (!made) throw new Error("no window");
    expect(made.ring).toBe(false);
    expect(made.width * made.height).toBeLessThanOrEqual(1_000_000);
    expect(made.width * made.texel).toBeLessThan(Math.PI);
    // The same view again, and one moved by a twentieth of what it shows: held.
    expect(shadowsHold(made, near(0.05) as NonNullable<typeof made>)).toBe(true);
    const moved = near(0.05, [Math.sin(0.0025 * DEG), Math.cos(0.0025 * DEG), 0]);
    expect(moved && shadowsHold(made, moved)).toBe(true);
    // Moved by more than it shows, or the Sun by a degree, or no map made yet: not.
    const away = near(0.05, [0, Math.cos(0.15 * DEG), Math.sin(0.15 * DEG)]);
    expect(away && shadowsHold(made, away)).toBe(false);
    const later = near(0.05, NORTH, [Math.cos(DEG), Math.sin(DEG), 0]);
    expect(later && shadowsHold(made, later)).toBe(false);
    expect(shadowsHold(null, made)).toBe(false);
    // Looking at the day side's middle, far from the band: nothing to make.
    expect(near(0.02, [Math.sin(0.2 * DEG), Math.cos(0.2 * DEG), 0])).toBeNull();
});
