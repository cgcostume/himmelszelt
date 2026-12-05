// The benchmark behind the chapter's "What it costs", for `scripts/bench.mjs sternzeit`: what a call costs on the CPU,
// precise and approximate, timed with the page's clock over `frames` distinct moments of a year, the cases in
// turn round after round. Run with `pnpm bench sternzeit --write --frames 20000`, so a round outlasts the clock's
// coarse steps.
import * as precise from "@himmelszelt/sternzeit";
import * as approx from "@himmelszelt/sternzeit/approx";
import { type BenchOptions, interleaved, type Spread } from "../bench";
import { COST_ROWS, type CostKey, PLANETS, STEPS } from "./cost-rows";

type Entry = typeof precise;
const OBSERVER = { latitude: 52.39, longitude: 13.09, heightM: 30 };

/** Each case's call, given an entry and a moment; it returns a number so the work cannot be skipped. */
const CALLS: Record<CostKey, (entry: Entry, time: Date) => number> = {
    sun: (entry, time) => entry.sun.direction(time, OBSERVER)[2],
    moon: (entry, time) => entry.moon.direction(time, OBSERVER)[2],
    planets: (entry, time) =>
        PLANETS.reduce((sum, planet) => sum + entry.planets[planet].direction(time, OBSERVER)[2], 0),
    sunMoon: (entry, time) => CALLS.sun(entry, time) + CALLS.moon(entry, time),
    bodies: (entry, time) => CALLS.sunMoon(entry, time) + CALLS.planets(entry, time),
    sky: (entry, time) =>
        CALLS.bodies(entry, time) + entry.siderealTime(time) + (entry.stars.horizontalMatrix(time, OBSERVER)[8] ?? 0),
};

export interface SternzeitCosts {
    rounds: number;
    frames: number;
    warmup: number;
    rows: Record<string, { precise: Spread; approx: Spread }>;
}

export async function bench(options: BenchOptions): Promise<SternzeitCosts> {
    const year = Date.UTC(2026, 0, 1);
    const moments = Array.from(
        { length: options.frames },
        (_, i) => new Date(year + (i * 31_557_600_000) / options.frames),
    );
    const entries = { precise, approx: approx as unknown as Entry };
    const keys = (options.cases as CostKey[] | undefined) ?? [...COST_ROWS, ...STEPS];
    const cases = keys.flatMap((key) => (["precise", "approx"] as const).map((variant) => ({ key, variant })));
    let sink = 0;
    const measured = await interleaved(
        cases,
        options.rounds,
        async ({ key, variant }) => {
            const [call, entry] = [CALLS[key], entries[variant]];
            for (let i = 0; i < options.warmup; i++) sink += call(entry, moments[i % moments.length] as Date);
            const start = performance.now();
            for (const time of moments) sink += call(entry, time);
            const us = ((performance.now() - start) * 1000) / moments.length;
            await new Promise((resolve) => setTimeout(resolve, 0));
            return { us };
        },
        options.progress,
    );
    options.progress?.(`sink ${sink.toFixed(3)}`);
    const rows: SternzeitCosts["rows"] = {};
    for (const [{ key, variant }, { us }] of measured) {
        if (!us) continue;
        rows[key] = { ...rows[key], [variant]: us } as SternzeitCosts["rows"][string];
    }
    return { rounds: options.rounds, frames: options.frames, warmup: options.warmup, rows };
}
