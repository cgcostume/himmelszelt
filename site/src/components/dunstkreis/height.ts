import { type Camera, MAX_OBSERVER_HEIGHT_M, MIN_OBSERVER_HEIGHT_M } from "@himmelszelt/dunstkreis";
import { onChange, state } from "../sternzeit/state";

/** An observer height in meters as dunstkreis holds it, within 1 m and 408 km: for a figure's own readouts and math. */
export const clampObserverHeight = (heightM: number) =>
    Math.min(Math.max(heightM, MIN_OBSERVER_HEIGHT_M), MAX_OBSERVER_HEIGHT_M);

/** A camera `heightM` up for a sky pass asked for its tables and lights alone: looking north, of no size of its own. */
export const cameraAt = (heightM: number, rest: Partial<Camera> = {}): Camera => ({
    inverseViewProjection: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0],
    size: [0, 0],
    originKm: [0, 0, heightM / 1000],
    ...rest,
});

/** A figure's own height `slider`, in powers of ten of a meter: it starts at the page's height and gives way to it
 *  whenever that changes, `changed` called then. */
export function followPageHeight(slider: HTMLInputElement, changed: () => void) {
    let pageHeight: number | null = null;
    const follow = () => {
        if (state.heightM === pageHeight) return;
        pageHeight = state.heightM;
        const power = Math.log10(clampObserverHeight(state.heightM));
        slider.value = String(Math.min(Math.max(power, Number(slider.min)), Number(slider.max)));
        changed();
    };
    onChange(follow);
    follow();
}
