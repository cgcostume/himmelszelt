import { find } from "../../dom";
import { paintRange } from "../../range";
import { state } from "../../sternzeit/state";
import type { Designed } from "./kinds";
import { type Lab, ORBIT_HEIGHT_KM, type Orbit } from "./lab";
import { deleteKind, ownKinds, ownList, saveKind } from "./store";

/**
 * What a cloud designer has over the whole-sky figure it is drawn by: a patch of its cloud alone, seen from a camera
 * that orbits it, an offset from the page's moment and a clock of its own, which never set the page's, and the reader's own kinds beside
 * the library's.
 */

const DEG = Math.PI / 180;

/**
 * The patch a designer shows: its radius over the ground in km, and for a front how far along its bearing the patch's
 * middle lies from where the front is placed from, so the leading edge and most of the shield fall inside it.
 */
export const PATCH: Record<Designed, { radiusKm: number; aheadKm: number }> = {
    low: { radiusKm: 8, aheadKm: 0 },
    towers: { radiusKm: 40, aheadKm: 0 },
    front: { radiusKm: 115, aheadKm: 60 },
    middle: { radiusKm: 8, aheadKm: 0 },
    high: { radiusKm: 6, aheadKm: 0 },
    voxel: { radiusKm: 10, aheadKm: 0 },
};

/** The camera a designer starts with: from the south-west, over the patch itself, 35° up or, for a front, whose wall would lie flat from there, 20°. */
export function designerOrbit(design: Designed): Orbit {
    const { radiusKm } = PATCH[design];
    return {
        center: { east: 0, north: 0 },
        heightKm: 0,
        liftKm: 0,
        azimuth: 215 * DEG,
        elevation: (design === "front" ? 20 : 35) * DEG,
        distanceKm: 1.1 * radiusKm,
        reachKm: [0.2 * radiusKm, 8 * radiusKm],
    };
}

/**
 * The height a designer's camera looks at, on the figure's slider: `sync` shows where it looks, after a drag with shift
 * held or a change of the cloud's own height, and the slider sets it.
 */
export function designerHeight(root: HTMLElement, orbit: Orbit, request: () => void) {
    const slider = find<HTMLInputElement>('[data-field="lookAt"]', root);
    const output = find('[data-field="lookAtValue"]', root);
    slider.addEventListener("input", () => {
        orbit.liftKm = Number(slider.value) - orbit.heightKm;
        request();
    });
    return {
        sync() {
            const km = Math.min(Math.max(orbit.heightKm + orbit.liftKm, ORBIT_HEIGHT_KM[0]), ORBIT_HEIGHT_KM[1]);
            orbit.liftKm = km - orbit.heightKm;
            if (Number(slider.value).toFixed(1) !== km.toFixed(1)) slider.value = km.toFixed(1);
            paintRange(slider);
            output.textContent = `${km.toFixed(1)} km`;
        },
    };
}

/**
 * Which of a designer's two pictures is the large one, the rendering or the model's drawing: the other lies small in
 * its corner, and a click on it changes them over.
 */
export function designerSwap(root: HTMLElement) {
    const stage = find('[data-field="stage"]', root);
    const swap = find('[data-field="swap"]', root);
    const show = (main: "view" | "model") => {
        stage.dataset.main = main;
        const other = main === "view" ? "model" : "rendering";
        swap.title = `Show the ${other} large`;
        swap.setAttribute("aria-label", swap.title);
    };
    swap.addEventListener("click", () => show(stage.dataset.main === "view" ? "model" : "view"));
    show("view");
    designerScreen(root);
}

/** A designer's full screen: its stage, the patch and the model's drawing, by the figure's button. */
export function designerScreen(root: HTMLElement) {
    const stage = find('[data-field="stage"]', root);
    const button = find('[data-field="fullscreen"]', root);
    button.addEventListener("click", () =>
        document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen(),
    );
    document.addEventListener("fullscreenchange", () =>
        button.setAttribute("aria-pressed", String(document.fullscreenElement === stage)),
    );
}

/**
 * A designer's time: the page's moment, with an offset of its own on the figure's slider, up to half a day either way,
 * which never sets the page's. The lab's clock, while it runs, carries the offset along, unless the figure's switch
 * holds the moment. `speed` is how fast the chosen speed lets that clock run, and `jd` the moment at `clock` seconds
 * on it.
 */
export function designerTime(root: HTMLElement, request: () => void) {
    const slider = find<HTMLInputElement>('[data-field="daytime"]', root);
    const output = find('[data-field="daytimeValue"]', root);
    const play = find('[data-field="animate"]', root);
    const lock = find('[data-field="timeLock"]', root);
    const held = () => lock.getAttribute("aria-pressed") === "true";
    // The offset, in minutes, the figure had when its clock read `mark` seconds.
    let from = 0;
    let mark = 0;
    let clock = 0;

    slider.addEventListener("input", () => {
        from = Number(slider.value);
        mark = clock;
        request();
    });
    play.addEventListener("click", () => {
        const on = play.getAttribute("aria-pressed") !== "true";
        play.setAttribute("aria-pressed", String(on));
        play.setAttribute("aria-label", on ? "Pause" : "Play");
        request();
    });

    return {
        speed: () => Number(root.querySelector<HTMLInputElement>(`input[name="${root.id}-speed"]:checked`)?.value) || 1,
        jd(seconds: number) {
            // Held, the moment stays while the clock runs on: released, it goes on from where it stood.
            if (held()) mark += seconds - clock;
            clock = seconds;
            // Past half a day the offset starts over at the other end, as the page's own does.
            const minutes = ((((from + (clock - mark) / 60 + 720) % 1440) + 1440) % 1440) - 720;
            slider.value = String(Math.round(minutes));
            paintRange(slider);
            const whole = Math.round(Math.abs(minutes));
            output.textContent = `${minutes < 0 ? "\u2212" : "+"}${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
            return state.jd + minutes / 1440;
        },
    };
}

/**
 * The reader's own kinds for the designer of `design` in `root`'s `[data-field="own"]`: saved from `numbers`, the
 * designed cloud's as they stand, and loaded into the sliders as the library's kinds are, by `preset`.
 */
export function designerKinds(
    root: HTMLElement,
    design: Designed,
    lab: Lab,
    numbers: () => object,
    preset: (numbers: Record<string, number | string>) => Record<string, number>,
) {
    const holder = root.querySelector<HTMLElement>('[data-field="own"]');
    if (!holder) return;
    const kinds = () => root.querySelectorAll<HTMLInputElement>(`input[name="${root.id}-preset"]`);
    const list = ownList(holder, {
        what: "the sliders as they stand",
        names: () => ownKinds(design).map(({ name }) => name),
        load(name) {
            const kind = ownKinds(design).find((own) => own.name === name);
            if (!kind) return;
            for (const input of kinds()) input.checked = false;
            lab.apply("preset", preset(kind.numbers));
        },
        save(name) {
            const rounded = Object.entries(numbers()).map(([key, value]) => [
                key,
                typeof value === "number" ? Number(value.toFixed(3)) : value,
            ]);
            return saveKind(design, { name, numbers: Object.fromEntries(rounded) });
        },
        remove: (name) => deleteKind(design, name),
    });
    for (const input of kinds()) input.addEventListener("change", list.clear);
}
