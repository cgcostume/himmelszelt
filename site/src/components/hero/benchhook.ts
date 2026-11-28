import { fromJulianDay, julianEphemerisDay, moon, sun } from "@himmelszelt/sternzeit";
import type { FrameTimes, Lab } from "../gewoelk/lab/lab";
import { state, update } from "../sternzeit/state";

const DEG = Math.PI / 180;

/** How many frames the status line's medians are of. */
export const KEPT = 61;

/** The last `KEPT` values and their median, NaN before the first. */
export function rolling() {
    const values: number[] = [];
    return {
        add(v: number) {
            values.push(v);
            if (values.length > KEPT) values.shift();
        },
        median() {
            const sorted = [...values].sort((a, b) => a - b);
            return sorted.length ? (sorted[Math.floor(sorted.length / 2)] as number) : Number.NaN;
        },
    };
}

/** A case of `scripts/bench-hero.mjs`: the moment, the weather, the dials, the view, and what is left out of the frame. */
export interface HeroCase {
    moment: "day" | "night";
    weather?: string;
    model?: "voxel" | "layered";
    /** The performance dials by name, as their choices' values. */
    dials?: Record<string, string>;
    camera?: { yaw?: number; pitch?: number; fov?: number };
    /** The view kept on the Moon or the Sun. */
    lock?: "moon" | "sun" | null;
    clouds?: boolean;
    milkyWay?: boolean;
    /** The first and the last mark alone. */
    endsOnly?: boolean;
}

type CpuTimes = { draw: number; renderer: number; over: number };

/** The first moment from `startJd` on, in steps of `stepDays` over `days`, at the page's place where `fits` holds. */
function momentWhere(startJd: number, stepDays: number, days: number, fits: (jd: number) => boolean) {
    for (let jd = startJd; jd < startJd + days; jd += stepDays) if (fits(jd)) return jd;
    return startJd;
}
const jdOf = (iso: string) => Date.parse(iso) / 86_400_000 + 2_440_587.5;

/**
 * The hero's controls for the bench, on `root` as `heroBench`, in development only: sets a case through the figure's own
 * controls and collects the next frames' times, both read by `scripts/bench-hero.mjs`.
 */
export function benchHook(root: HTMLElement, lab: Lab, ready: () => boolean) {
    const options: { clouds?: boolean; milkyWay?: boolean } = {};
    let gpu: FrameTimes[] | null = null;
    let cpu: CpuTimes[] = [];
    let done: (() => void) | null = null;
    let wanted = 0;
    const press = (name: string, on: boolean) =>
        root.querySelector(`[data-field="${name}"]`)?.setAttribute("aria-pressed", String(on));
    const choose = (name: string, value: string) => {
        const input = root.querySelector<HTMLInputElement>(`input[name="${root.id}-${name}"][value="${value}"]`);
        if (!input) throw new Error(`hero bench: no choice ${name}=${value}`);
        input.checked = true;
    };
    // A morning with the Sun at 35°, and a night with the Moon high and more than half lit, the Sun 18° down.
    const moments = {
        day: () =>
            momentWhere(jdOf("2026-09-15T00:00:00Z"), 1 / 288, 2, (jd) => {
                const [z, later] = [jd, jd + 0.01].map((t) => sun.direction(fromJulianDay(t), state)[2]);
                return (z as number) > Math.sin(35 * DEG) && (later as number) > (z as number);
            }),
        night: () =>
            momentWhere(jdOf("2026-09-01T00:00:00Z"), 1 / 48, 40, (jd) => {
                const time = fromJulianDay(jd);
                const lit = moon.illuminatedFraction(julianEphemerisDay(time));
                const high = moon.direction(time, state)[2] > Math.sin(40 * DEG);
                return sun.direction(time, state)[2] < Math.sin(-18 * DEG) && high && lit > 0.6;
            }),
    };
    const hook = {
        set(c: HeroCase) {
            update({ jd: moments[c.moment](), live: false });
            choose("weather", c.weather ?? "frontAhead");
            choose("model", c.model ?? "voxel");
            for (const [name, value] of Object.entries(c.dials ?? {})) choose(name, value);
            Object.assign(lab.camera, { yaw: 205 * DEG, pitch: 20 * DEG, fov: 85 * DEG }, c.camera ?? {});
            press("lock", c.lock === "moon");
            press("sunLock", c.lock === "sun");
            press("animate", true);
            press("timeLock", false);
            options.clouds = c.clouds ?? true;
            options.milkyWay = c.milkyWay ?? true;
            lab.timer.endsOnly = c.endsOnly ?? false;
            lab.request();
        },
        ready,
        size: () => ({ width: lab.canvas.width, height: lab.canvas.height }),
        /** The next `count` frames' GPU times, and the CPU's over the same frames. */
        frames(count: number) {
            gpu = [];
            cpu = [];
            wanted = count;
            return new Promise<{ gpu: FrameTimes[]; cpu: CpuTimes[] }>((resolve) => {
                done = () => {
                    resolve({ gpu: gpu ?? [], cpu });
                    gpu = null;
                    done = null;
                };
            });
        },
        stop() {
            press("animate", false);
        },
    };
    Object.assign(root, { heroBench: hook });
    return {
        options,
        gpu(times: FrameTimes) {
            if (!gpu) return;
            gpu.push(times);
            if (gpu.length >= wanted) done?.();
        },
        cpu(times: CpuTimes) {
            if (gpu) cpu.push(times);
        },
    };
}
