import { paintRange, snapMark } from "../range";
import { changed, hdri, onHdri, onLoading, pending, remeter, setResolution, view } from "./hdri";

const DEG = Math.PI / 180;
/** The slider's reach either way, in EV, and further for an image metered near or past it. */
const EV_REACH = 8;
/** How near the metered value a dragged slider lands on it, in EV. */
const SNAP = 0.08;
/** How near zero, in pixels, the metered value's tick is too near zero's mark to leave that room. */
const NEAR_ZERO = 12;
const frames = [...document.querySelectorAll<HTMLElement>("[data-env-frame]")];

/** The HDRI's name, its authors and a link to its page; of the reader's own file, only the name. */
function credit() {
    if (hdri.authors.length === 0) return hdri.name ? [`${hdri.name}, your own`] : [];
    const link = Object.assign(document.createElement("a"), {
        href: `https://polyhaven.com/a/${hdri.id}`,
        textContent: hdri.name,
    });
    return [link, ` by ${hdri.authors.join(" and ")}, Poly Haven`];
}

let credited: string | null = null;

// Writes only what differs: a write that changes nothing would still have the page laid out again.
const say = (element: Element | null | undefined, text: string) => {
    if (element && element.textContent !== text) element.textContent = text;
};
const mark = (element: Element | null | undefined, name: string, value: string) => {
    if (element && element.getAttribute(name) !== value) element.setAttribute(name, value);
};

function apply() {
    const fresh = credited !== hdri.name;
    credited = hdri.name;
    // Every width read before anything is written, so no read finds the layout stale.
    const widths = frames.map(
        (frame) => frame.querySelector<HTMLElement>('[data-env="meteredMark"]')?.parentElement?.clientWidth ?? 0,
    );
    frames.forEach((frame, index) => {
        if (fresh) frame.querySelector('[data-env="author"]')?.replaceChildren(...credit());
        mark(frame, "data-mode", view.projected ? "view" : "map");
        say(
            frame.querySelector('[data-env="hint"]'),
            frame.dataset.ownView
                ? frame.dataset.ownView
                : view.projected
                  ? "Drag to look around, scroll to zoom. Rendered with WebGPU."
                  : "Rendered with WebGPU.",
        );
        const press = (selector: string, on: boolean) =>
            mark(frame.querySelector(selector), "aria-pressed", String(on));
        press('[data-env="map"]', !view.projected);
        press('[data-env="view"]', view.projected);
        press('[data-env="clipped"]', view.clipped);
        for (const button of frame.querySelectorAll<HTMLElement>("[data-resolution]")) {
            const chosen = button.dataset.resolution === hdri.resolution;
            mark(button, "aria-pressed", String(chosen));
            button.toggleAttribute("data-busy", chosen && pending.id !== null);
        }
        const ev = frame.querySelector<HTMLInputElement>('[data-env="ev"]');
        const metered = frame.querySelector<HTMLElement>('[data-env="meteredMark"]');
        if (metered && ev) {
            const reach = Math.max(EV_REACH, Math.ceil(Math.abs(hdri.metered)) + 2);
            if (ev.min !== String(-reach)) ev.min = String(-reach);
            if (ev.max !== String(reach)) ev.max = String(reach);
            if (document.activeElement !== ev && ev.value !== String(hdri.ev100)) ev.value = String(hdri.ev100);
            paintRange(ev);
            say(frame.querySelector('[data-env="low"]'), `\u2212${reach}`);
            say(frame.querySelector('[data-env="high"]'), `+${reach}`);
            const share = (hdri.metered + reach) / (2 * reach);
            metered.hidden = !hdri.name;
            mark(metered, "aria-pressed", String(hdri.following));
            const left = `${(share * 100).toFixed(3)}%`;
            if (metered.style.left !== left) metered.style.left = left;
            // Its name on the side away from zero, which it then only meets right next to it.
            metered.toggleAttribute("data-left", hdri.metered < 0);
            const near = Math.abs(share - 0.5) * (widths[index] ?? 0) < NEAR_ZERO;
            frame.querySelector<HTMLElement>('[data-env="zero"]')?.toggleAttribute("hidden", !metered.hidden && near);
        }
        say(frame.querySelector('[data-env="reading"]'), hdri.ev100.toFixed(1));
    });
}

let syncing = false;
/** Shows the shared state in every frame, once a frame however often it changes: a drag changes it several times each. */
function sync() {
    if (syncing) return;
    syncing = true;
    requestAnimationFrame(() => {
        syncing = false;
        apply();
    });
}

for (const frame of frames) {
    const on = (name: string, act: () => void) =>
        frame.querySelector(`[data-env="${name}"]`)?.addEventListener("click", () => {
            act();
            changed();
        });
    on("map", () => {
        view.projected = false;
    });
    on("view", () => {
        view.projected = true;
    });
    on("clipped", () => {
        view.clipped = !view.clipped;
    });
    for (const button of frame.querySelectorAll<HTMLElement>("[data-resolution]")) {
        button.addEventListener("click", () => setResolution(button.dataset.resolution as typeof hdri.resolution));
    }
    const ev = frame.querySelector<HTMLInputElement>('[data-env="ev"]');
    ev?.addEventListener("input", () => {
        const value = Number(ev.value);
        // A tenth at a time, but for the reading itself, which the thumb then sits on exactly.
        hdri.ev100 = snapMark(ev, [hdri.metered], SNAP) ?? Math.round(value * 10) / 10;
        ev.value = String(hdri.ev100);
        hdri.following = hdri.ev100 === hdri.metered;
        changed();
    });
    const options = frame.querySelector('[data-env="options"]');
    const panel = frame.querySelector<HTMLElement>('[data-env="optionsPanel"]');
    if (options && panel) {
        const show = (open: boolean) => {
            options.setAttribute("aria-pressed", String(open));
            panel.hidden = !open;
        };
        // Open where the view leaves room beside them, folded away on a phone.
        show(frame.clientWidth >= 640);
        options.addEventListener("click", () => show(Boolean(panel.hidden)));
    }
    const fullscreen = frame.querySelector('[data-env="fullscreen"]');
    fullscreen?.addEventListener("click", () =>
        document.fullscreenElement ? document.exitFullscreen() : frame.requestFullscreen(),
    );
    document.addEventListener("fullscreenchange", () => {
        fullscreen?.setAttribute("aria-pressed", String(document.fullscreenElement === frame));
        // Full screen, what is drawn in the page's ink is on the dark too.
        frame.classList.toggle("as-seen", document.fullscreenElement === frame);
    });
    // Looking around, only in the view: the map has nowhere to go.
    frame.addEventListener("pointerdown", (event) => {
        if (frame.dataset.ownView || !view.projected || !(event.target instanceof HTMLCanvasElement)) return;
        const canvas = event.target;
        canvas.setPointerCapture(event.pointerId);
        const start = { x: event.clientX, y: event.clientY, yaw: view.yaw, pitch: view.pitch };
        const move = (e: PointerEvent) => {
            const perPixel = view.fov / canvas.clientHeight;
            view.yaw = start.yaw - (e.clientX - start.x) * perPixel;
            view.pitch = Math.max(-89 * DEG, Math.min(89 * DEG, start.pitch + (e.clientY - start.y) * perPixel));
            changed();
            if (view.metering === "center" || view.metering === "spot") remeter();
        };
        canvas.addEventListener("pointermove", move);
        canvas.addEventListener("pointerup", () => canvas.removeEventListener("pointermove", move), { once: true });
    });
    frame.addEventListener(
        "wheel",
        (event) => {
            if (frame.dataset.ownView || !view.projected || !(event.target instanceof HTMLCanvasElement)) return;
            event.preventDefault();
            view.fov = Math.max(20 * DEG, Math.min(120 * DEG, view.fov * Math.exp(event.deltaY * 0.001)));
            changed();
            if (view.metering === "center" || view.metering === "spot") remeter();
        },
        { passive: false },
    );
}
onHdri(sync);
onLoading(sync);
apply();
