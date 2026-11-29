// Impossible input throws, naming the function and the value; NaN passes, as a caller's missing value, and gives NaN.
import type { Observer } from "./coords.js";

/** Throws on a latitude beyond ±90°, which would otherwise pass as one on the far side of the pole. */
export function checkObserver(fn: string, observer: Observer): void {
    const { latitude } = observer;
    if (Math.abs(latitude) > 90)
        throw new RangeError(`sternzeit: a latitude of ${latitude}° is beyond the pole (${fn} takes -90° to 90°)`);
}

/** Throws on a search window that is infinite or negative: the first would never end, the second holds nothing. */
export function checkWindow(fn: string, name: string, value: number | undefined): void {
    if (value === undefined || Number.isNaN(value) || (value >= 0 && value < Number.POSITIVE_INFINITY)) return;
    throw new RangeError(
        `sternzeit: a ${name} of ${value} is no window to search (${fn} takes a finite one from 0 on)`,
    );
}
