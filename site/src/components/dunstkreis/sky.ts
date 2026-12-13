import type {
    AtmosphereLUTs,
    AtmosphereModel,
    Aureole,
    DisplayFormat,
    SkyPass,
    ToneCurve,
} from "@himmelszelt/dunstkreis";
import { apparentDirection, DEFAULT_AUREOLE, LENS_VEIL, precomputeAtmosphere } from "@himmelszelt/dunstkreis";
import { fromJulianDay, julianEphemerisDay, sun } from "@himmelszelt/sternzeit";
import { createSkyPassWith } from "../../../../packages/dunstkreis/src/sky.js";
import { find } from "../dom";
import { compensation, eyeEV100, followingEye } from "../exposure";
import { onDemand, watchView } from "../frame";
import { groundGridPass } from "../groundgrid";
import { paintRange } from "../range";
import { settings as chosen, onSetting } from "../settings";
import { COMPASS } from "../sternzeit/figure";
import { momentAndPlace, momentStamp, onChange, state } from "../sternzeit/state";
import { gpuMissing, ignoreAbort } from "../webgpu";
import {
    bindHdr,
    bindModelChoice,
    bindToneCurveChoice,
    configureCanvas,
    display,
    displayOutput,
    gpuDevice,
    onDisplay,
    onTables,
    quality,
    recompute,
    SDR,
    gpu as shared,
    skyViewChanged,
    tables,
} from "./atmosphere";
import { flightIn } from "./flight";
import { clampObserverHeight } from "./height";
import { type Basis, cameraBasis, lookAround, project } from "./skycamera";

// The parts of the sky a figure with `data-parts` switches: the air's three ingredients, which take tables of their own
// without them, and the two orders of scattering, which the sky pass adds up or leaves out.
const INGREDIENTS = ["rayleigh", "mie", "ozone"] as const;
const ORDERS = { single: true, multiple: true };
const NONE = [0, 0, 0, 0] as const;

/** What a figure's sky pass is made for, flat, so two frames' settings compare value by value. */
interface Settings {
    luts: AtmosphereLUTs;
    skyGrid: boolean;
    groundLight: boolean;
    dither: boolean;
    autoExposure: boolean;
    toneMap: ToneCurve;
    format: DisplayFormat;
    headroom: number;
    aureole: Aureole | false;
    veil: number;
    scattering?: { single: boolean; multiple: boolean } | undefined;
}

// Which of the page's tables a figure's own were made from, so new ones, of another model or size, make them anew.
const ids = new WeakMap<AtmosphereLUTs, number>();
let lastId = 0;
function tablesId(luts: AtmosphereLUTs) {
    if (!ids.has(luts)) ids.set(luts, ++lastId);
    return ids.get(luts);
}

/** `model` without the ingredients in `off`: their coefficients zero, so they neither scatter nor absorb. */
function without(model: AtmosphereModel, off: readonly string[]): AtmosphereModel {
    return {
        ...model,
        rayleigh: off.includes("rayleigh") ? { ...model.rayleigh, beta: NONE } : model.rayleigh,
        mie: off.includes("mie") ? { ...model.mie, betaScattering: NONE, betaExtinction: NONE } : model.mie,
        ozone: off.includes("ozone") ? { ...model.ozone, betaAbsorption: NONE } : model.ozone,
    };
}

// The two libraries meet in one vector: sternzeit says where the Sun is, dunstkreis what the air does to its light.
const DEG = Math.PI / 180;

/**
 * One sky figure on `root`, a `figure[data-sky]`. With `data-full` it carries every option, tone curve, HDR, model,
 * exposure, dither and refraction, bound to the page's shared display and tables; without, it shows the sky as a
 * reader meets it first, with the grid, metered and refracted, and only the Sun lock to press. With `data-primary` it
 * tells the other figures of its sky, which take their tables, cube map and lighting from it: one figure per page. The
 * frame around it, height, play and full screen, is SkyFrame's.
 */
export function skyFigure(root: HTMLElement) {
    const full = root.hasAttribute("data-full");
    const primary = root.hasAttribute("data-primary");
    const parts = root.hasAttribute("data-parts");
    const field = <T extends HTMLElement = HTMLElement>(name: string) => find<T>(`[data-field="${name}"]`, root);
    const maybe = <T extends HTMLElement = HTMLElement>(name: string) =>
        root.querySelector<T>(`[data-field="${name}"]`);
    const canvas = field<HTMLCanvasElement>("canvas");
    const compass = field("compassLabels");
    // Off, the compass, or the compass with the grid (see skyframe.ts).
    const marks = () => Number(field("marks").dataset.level);
    field("marks").addEventListener("click", () => requestRender());
    // A switch's state, or what the figure without it is fixed to: everything on, the refraction the page's.
    const PRESET: Record<string, () => boolean> = { refraction: () => quality.refraction };
    const pressed = (name: string) =>
        maybe(name)?.getAttribute("aria-pressed") === "true" || (!maybe(name) && (PRESET[name]?.() ?? true));
    // Whether `settings` holds every value of `wanted`.
    const holds = (settings: object | null, wanted: object) =>
        settings !== null &&
        Object.entries(wanted).every(([key, value]) => (settings as Record<string, unknown>)[key] === value);

    // The tables without the ingredients switched off, computed for this figure alone, and which ones are on the way.
    let own: { key: string; luts: AtmosphereLUTs } | null = null;
    let owning = "";
    // The orders of scattering as one object per combination, so a pass' settings compare equal from frame to frame.
    const orders = new Map<string, { single: boolean; multiple: boolean }>();

    /** The tables this figure draws with: the page's, or its own without some of the air's ingredients. */
    function figureTables() {
        const page = tables();
        const off = INGREDIENTS.filter((name) => !pressed(name));
        if (!page || off.length === 0) return page;
        const key = `${off.join()} ${tablesId(page.luts)}`;
        if (own?.key === key) return own;
        if (owning !== key && gpu) {
            owning = key;
            const { model, config } = page.luts;
            precomputeAtmosphere(gpu.device, { model: without(model, off), config }).then((luts) => {
                if (owning !== key) return luts.destroy();
                own = { key, luts };
                requestRender();
            });
        }
        // Until they are in, the sky as it was.
        return own ?? page;
    }

    /** Which orders of scattering the pass adds up, as the switches say. */
    function scattering() {
        const [single, multiple] = (Object.keys(ORDERS) as (keyof typeof ORDERS)[]).map(pressed);
        const key = `${single} ${multiple}`;
        if (!orders.has(key)) orders.set(key, { single: Boolean(single), multiple: Boolean(multiple) });
        return orders.get(key);
    }

    // Camera in the observer's ENU frame, yaw a compass azimuth; locked to the sun until dragged.
    const camera = { yaw: 0, pitch: 10 * DEG, fov: 70 * DEG };
    // Flight, with a grid on the ground while it lasts, and the height the figure is seen from: its own, but for the
    // primary's, which is the page's, since the other figures take their sky from it.
    const air = flightIn(root, canvas, camera, () => requestRender());

    function setup() {
        const context = shared.error ? null : canvas.getContext("webgpu");
        if (!context) {
            gpuMissing(canvas, "sky-error");
            return null;
        }
        configureCanvas(context, SDR);
        return { device: gpuDevice(), context, format: SDR, adapterName: shared.adapterName };
    }

    /**
     * The inverse view-projection the pass turns pixels back into rays with, built directly: of a reversed-z projection with
     * an infinite far plane, the near plane at 1, without translation. A clip-space point (x, y) maps to the direction
     * forward + x·tx·right + y·ty·up. Column major, like WGSL.
     */
    function inverseViewProjection({ f, r, u, tx, ty }: Basis) {
        return new Float32Array([...r.map((c) => c * tx), 0, ...u.map((c) => c * ty), 0, 0, 0, 0, 1, ...f, 0]);
    }

    // The eight compass directions as labels standing on the horizon, placed by the same projection the sky uses.
    const labels = COMPASS.map((name) =>
        compass.appendChild(Object.assign(document.createElement("span"), { textContent: name })),
    );

    function placeCompass(basis: Basis, width: number, height: number) {
        compass.hidden = marks() < 1;
        labels.forEach((label, i) => {
            const at = project([Math.sin(i * 45 * DEG), Math.cos(i * 45 * DEG), 0], basis, width, height);
            label.hidden = at === null;
            if (at === null) return;
            const [left, top] = [`${at.x}px`, `${at.y}px`];
            if (label.style.left !== left) label.style.left = left;
            if (label.style.top !== top) label.style.top = top;
        });
    }

    // The canvas' size in CSS pixels, kept as it changes: asked of the page in a draw, it would have it laid out first.
    let shown = [canvas.clientWidth, canvas.clientHeight];
    new ResizeObserver(([entry]) => {
        if (entry) shown = [entry.contentRect.width, entry.contentRect.height];
    }).observe(canvas);

    const gpu = setup();
    let pass: SkyPass | null = null;
    let passFor: Partial<Settings> = {};
    // The pass the environment was last told of.
    let notified: SkyPass | null = null;
    let skyViewFor = "";
    // Metered, the eye follows the view's meter, its last reading in cd/m², null until one.
    const eye = followingEye();
    let viewLight: number | null = null;
    let adapting = false;
    // The settings of the pass being compiled, which takes its place once it is in.
    let building: Settings | null = null;
    const requestRender = onDemand(render);

    /** Makes the pass for `settings` without blocking; the last one asked for takes over, and the old tables go with it. */
    function buildPass(settings: Settings) {
        if (!gpu || holds(building, settings)) return;
        building = settings;
        const { luts, toneMap, headroom, dither, scattering, ...features } = settings;
        const display = { toneMap, headroom, dither };
        createSkyPassWith(gpu.device, { luts, ...features, display }, scattering ? { scattering } : {}).then((next) => {
            if (building !== settings) return next.destroy();
            if (settings.format !== gpu.format) {
                configureCanvas(gpu.context, settings.format);
                gpu.format = settings.format;
            }
            pass?.destroy();
            // Tables nothing draws with any more: the page's once replaced, or this figure's own once switched again.
            const old = passFor.luts;
            if (old && old !== luts && old !== tables()?.luts && old !== own?.luts) old.destroy();
            pass = next;
            passFor = settings;
            building = null;
            requestRender();
        });
    }

    // Where the time goes, shown with the grid: the astronomy, the sky pass' own CPU work, and when the GPU was done.
    function showTiming(astronomyMs: number, skyMs: number, submitted: number) {
        if (!gpu) return;
        const text = (doneMs: number) =>
            `${gpu.adapterName} · precompute ${tables()?.precomputeMs.toFixed(1)} ms · astronomy ${astronomyMs.toFixed(2)} ms · ` +
            `sky ${skyMs.toFixed(2)} ms · GPU done after ${doneMs.toFixed(2)} ms`;
        gpu.device.queue.onSubmittedWorkDone().then(() => {
            const timing = maybe("timing");
            const said = marks() === 2 ? text(performance.now() - submitted) : "";
            if (timing && timing.textContent !== said) timing.textContent = said;
        });
    }

    function render() {
        const table = figureTables();
        if (!gpu || !table) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const [cssWidth = 0, cssHeight = 0] = shown;
        const width = Math.max(1, Math.round(cssWidth * dpr));
        const height = Math.max(1, Math.round(cssHeight * dpr));
        if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });

        const started = performance.now();
        const time = fromJulianDay(state.jd);
        const position = sun.horizontalPosition(time, state);
        const sunDirection = sun.direction(time, state);
        const sunAngularDiameter = sun.angularDiameter(julianEphemerisDay(time));
        const astronomyMs = performance.now() - started;

        const skyGrid = marks() === 2;
        // Every sky follows the page's display choices; only the figure with every option has controls for them.
        const { format, headroom } = displayOutput();
        // Half floats need no dither: their steps are far finer than 8 bits'.
        const dither = pressed("dither") && format === SDR;
        const ditherButton = maybe<HTMLButtonElement>("dither");
        if (ditherButton) ditherButton.disabled = format !== SDR;
        // Where the sun shows, lifted by the same air the sky is traced through.
        const [x, y, z] = apparentDirection(table.luts.model, air.height(), sunDirection);
        const sunNote = maybe("sun");
        const sunText =
            `Sun ${position.altitude.toFixed(2)}° high (${(Math.asin(z) / DEG).toFixed(2)}° apparent), ` +
            `azimuth ${position.azimuth.toFixed(2)}°`;
        if (sunNote && sunNote.textContent !== sunText) sunNote.textContent = sunText;
        // On the Sun's true direction, where the grid's symbol marks it, so the view follows it below the horizon too.
        if (pressed("lock")) {
            camera.yaw = Math.atan2(sunDirection[0], sunDirection[1]);
            camera.pitch = Math.max(-89 * DEG, Math.min(89 * DEG, Math.asin(sunDirection[2])));
        }
        const skyStarted = performance.now();
        const toneMap = display.toneCurve;
        const settings: Settings = {
            luts: table.luts,
            skyGrid,
            groundLight: quality.groundLight,
            dither,
            autoExposure: false,
            toneMap,
            format: format as DisplayFormat,
            headroom,
            // On in every figure; the one with the air's parts switches it.
            aureole: pressed("aureole") ? DEFAULT_AUREOLE : false,
            veil: pressed("veil") ? LENS_VEIL : 0,
            ...(parts ? { scattering: scattering() } : {}),
        };
        if (!pass || !holds(passFor, settings)) {
            // Shown once it is compiled; until then the canvas keeps the last frame.
            buildPass(settings);
            return;
        }

        const basis = cameraBasis(camera, width / height);
        // Metered as every figure is (see exposure.ts): the view's meter, lowered and followed as by the eye.
        const exposure = compensation(sunDirection, air.height());
        const followed = eye(pressed("auto") && viewLight !== null ? eyeEV100(viewLight) : null);
        adapting = followed?.adapting ?? false;
        const ev100 = pressed("auto") ? (followed?.ev100 ?? eyeEV100(0)) - exposure.stops : evOfSlider();
        const view = {
            inverseViewProjection: inverseViewProjection(basis),
            projectionDistance: basis.d,
            size: [width, height],
            originKm: [0, 0, air.height() / 1000],
            ev100,
        } as const;
        pass.update({
            sunDirection,
            sunAngularDiameter,
            camera: view,
            pixelRatio: dpr,
            exposureCompensation: exposure.stops,
            whiteBalance: exposure.whiteBalance,
        });
        // Its tables rebuilt at once, drawn or not: the other figures read them.
        void pass.prepare();
        const skyViewKey = `${state.jd},${state.latitude},${state.longitude},${air.height()}`;
        if (primary && (skyViewKey !== skyViewFor || pass !== notified)) {
            skyViewFor = skyViewKey;
            notified = pass;
            const observerHeightM = clampObserverHeight(air.height());
            skyViewChanged({
                pass,
                sunDirection,
                apparentSun: [x, y, z],
                sunAngularDiameter,
                observerHeightM,
                compensation: exposure.stops,
            });
        }
        // The pass above is kept current whatever shows, since the other figures take their sky from it; the canvas is
        // drawn only while it is on screen or about to be.
        if (!onScreen) return;

        placeCompass(basis, cssWidth, cssHeight);
        const encoder = gpu.device.createCommandEncoder();
        const target = gpu.context.getCurrentTexture();
        // The sky into a texture like the canvas', and from there with the grid on the ground onto the canvas; without
        // the grid, as the page's setting may have it, straight onto the canvas.
        const ground = chosen.groundGrid ? groundGridPass(gpu.device, gpu.format, requestRender) : null;
        if (ground) {
            const drawn = ground.textureLike(target);
            pass.encode(encoder, drawn);
            const planetRadiusKm = table.luts.model.planet.groundRadiusKm;
            ground.update({ camera: view, planetRadiusKm, flown: air.flown });
            ground.encode(encoder, drawn, target);
        } else pass.encode(encoder, target);
        gpu.device.queue.submit([encoder.finish()]);
        const submitted = performance.now();
        showTiming(astronomyMs, submitted - skyStarted, submitted);
        showExposure(ev100);
        if (adapting) requestAnimationFrame(requestRender);
    }

    // Whether the canvas is within a screen of the viewport, as onDemand gates a figure; a draw skipped while it was not
    // is made up for when it is again.
    let onScreen = true;
    watchView(canvas, "100% 0px", (now) => {
        if (now === onScreen) return;
        onScreen = now;
        if (onScreen) requestRender();
    });

    // The slider runs brighter to the right, so it holds minus the EV100: a lower EV lets in more light. Without one, the
    // figure is metered.
    const evOfSlider = () => -Number(maybe<HTMLInputElement>("exposure")?.value ?? -14);

    // Metered, the view's meter read back for the next frames, and the slider following it; by hand, it sets the exposure.
    function showExposure(ev100: number) {
        const metered = pressed("auto");
        if (metered)
            pass?.readLights().then(({ meteredEV100 }) => {
                const read = 2 ** (meteredEV100 - 3);
                const moved = viewLight === null || Math.abs(Math.log2(read / viewLight)) > 0.01;
                viewLight = read;
                if (moved) requestRender();
            }, ignoreAbort);
        const ev = maybe("ev");
        const slider = maybe<HTMLInputElement>("exposure");
        if (slider) slider.disabled = metered;
        if (metered && slider && slider.value !== String(-ev100)) {
            slider.value = String(-ev100);
            paintRange(slider);
        }
        const text = ev100.toFixed(1);
        if (ev && ev.textContent !== text) ev.textContent = text;
    }

    if (gpu) {
        if (full) {
            bindToneCurveChoice(root.querySelectorAll<HTMLInputElement>(`input[name="${root.id}-tone"]`));
            bindModelChoice(root.querySelectorAll<HTMLInputElement>(`input[name="${root.id}-model"]`));
            bindHdr(find('[data-hdr="note"]', root), find('[data-hdr="choice"]', root));
        }
        onDisplay(requestRender);
        onSetting(["exposure", "groundGrid"], requestRender);
        // The environment and the lighting figure take their exposure from this meter: rebuilt with the ramp.
        onSetting("exposureRamp", () => {
            skyViewFor = "";
            requestRender();
        });
        onChange(requestRender);
        onTables(() => {
            maybe("refraction")?.setAttribute("aria-pressed", String(quality.refraction));
            requestRender();
        });
        new ResizeObserver(requestRender).observe(canvas);
        maybe("exposure")?.addEventListener("input", requestRender);
        for (const name of [
            "auto",
            "lock",
            "refraction",
            "dither",
            "aureole",
            "veil",
            ...INGREDIENTS,
            ...Object.keys(ORDERS),
        ]) {
            maybe(name)?.addEventListener("click", async () => {
                field(name).setAttribute("aria-pressed", String(!pressed(name)));
                if (name === "refraction") {
                    quality.refraction = pressed("refraction");
                    await recompute();
                }
                requestRender();
            });
        }

        maybe("png")?.addEventListener("click", () => {
            // Drawn anew and copied in the same task, before the frame is handed to the screen and its texture let go.
            render();
            const copy = document.createElement("canvas");
            Object.assign(copy, { width: canvas.width, height: canvas.height });
            const context = copy.getContext("2d");
            if (!context) return;
            context.drawImage(canvas, 0, 0);
            const scale = canvas.width / canvas.clientWidth;
            // The compass directions are HTML over the canvas: written in, standing on the horizon as they do there.
            if (!compass.hidden) {
                const style = getComputedStyle(compass.firstElementChild ?? compass);
                Object.assign(context, {
                    font: `${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`,
                    fillStyle: style.color,
                    textAlign: "center",
                    textBaseline: "bottom",
                });
                for (const label of compass.children as HTMLCollectionOf<HTMLElement>) {
                    if (!label.hidden)
                        context.fillText(
                            label.textContent ?? "",
                            parseFloat(label.style.left) * scale,
                            parseFloat(label.style.top) * scale,
                        );
                }
            }
            // Signed with the moment and place, bottom left, as a camera dates a photo.
            Object.assign(context, {
                font: `${12 * scale}px ${getComputedStyle(root).fontFamily}`,
                fillStyle: "rgb(255 255 255 / 0.85)",
                textAlign: "left",
                textBaseline: "bottom",
                shadowColor: "rgb(0 0 0 / 0.8)",
                shadowBlur: 3 * scale,
            });
            context.fillText(momentAndPlace(), 8 * scale, copy.height - 6 * scale);
            copy.toBlob((blob) => {
                if (!blob) return;
                const link = document.createElement("a");
                link.href = URL.createObjectURL(blob);
                link.download = `himmelszelt-${root.id}-${momentStamp()}.png`;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 1000);
            });
        });
        lookAround(canvas, camera, {
            onChange: requestRender,
            onDrag: () => field("lock").setAttribute("aria-pressed", "false"),
        });
        requestRender();
    }
}
