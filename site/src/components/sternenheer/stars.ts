import { ZODIAC } from "@himmelszelt/sternenheer";
import { find } from "../dom";
import {
    bindHdr,
    bindToneCurveChoice,
    configureCanvas,
    display,
    displayOutput,
    gpuDevice,
    onDisplay,
    onTables,
    SDR,
    gpu as shared,
    tables,
} from "../dunstkreis/atmosphere";
import { flightIn } from "../dunstkreis/flight";
import { type Basis, cameraBasis, lookAround, project } from "../dunstkreis/skycamera";
import { compensation } from "../exposure";
import { onDemand } from "../frame";
import { nightVisionOf } from "../nightvision";
import { paintRange } from "../range";
import { onSetting, settings } from "../settings";
import { COMPASS } from "../sternzeit/figure";
import { momentAndPlace, momentStamp, onChange, state } from "../sternzeit/state";
import { gpuMissing } from "../webgpu";
import {
    createStarsRenderer,
    inverseViewProjection,
    type MapSize,
    skyAt,
    starsAbove,
    type ToneCurveName,
} from "./renderer";
import { bindStarGroups, offsetOf, picked } from "./stargroups";
import { STAR_TIERS, starsReadout } from "./tiers";

const DEG = Math.PI / 180;

/**
 * The stars figure on `root`, a `figure[data-stars]`: dunstkreis' sky in cd/m², sternenheer's stars and Milky Way
 * over it, nachtgestirn's Moon over both, on the page's moment, place and tables. A wide view towards the south.
 */
export function starsFigure(root: HTMLElement) {
    const field = <T extends HTMLElement = HTMLElement>(name: string) => find<T>(`[data-field="${name}"]`, root);
    const maybe = <T extends HTMLElement = HTMLElement>(name: string) =>
        root.querySelector<T>(`[data-field="${name}"]`);
    const canvas = field<HTMLCanvasElement>("canvas");
    const compass = field("compassLabels");
    const pressed = (name: string) => maybe(name)?.getAttribute("aria-pressed") === "true";
    const chosenConstellations = () => {
        const chosen =
            root.querySelector<HTMLInputElement>(`input[name="${root.id}-constellations"]:checked`)?.value ?? "all";
        return chosen === "all" ? null : chosen === "zodiac" ? ZODIAC : [chosen];
    };
    const source = () => (picked(root, "catalog") === "yale" ? "yale" : "tycho2");
    const tiersOn = () =>
        maybe("tier1")
            ? ([pressed("tier1"), pressed("tier2"), pressed("tier3"), pressed("tier4")] as const)
            : undefined;
    const choice = (name: string) =>
        root.querySelector<HTMLInputElement>(`input[name="${root.id}-${name}"]:checked`)?.value ?? "";

    const camera = { yaw: Math.PI, pitch: 35 * DEG, fov: 120 * DEG };
    // Flight, with a grid on the ground, and the height the figure is seen from: its own.
    const air = flightIn(root, canvas, camera, () => requestRender());
    const marks = () => Number(field("marks").dataset.level);
    field("marks").addEventListener("click", () => requestRender());

    function setup() {
        const context = shared.error ? null : canvas.getContext("webgpu");
        if (!context) {
            gpuMissing(canvas, "sky-error");
            return null;
        }
        configureCanvas(context, SDR);
        return { device: gpuDevice(), context, adapterName: shared.adapterName, format: SDR as GPUTextureFormat };
    }
    const gpu = setup();

    const labels = COMPASS.map((name) =>
        compass.appendChild(Object.assign(document.createElement("span"), { textContent: name })),
    );
    function placeCompass(basis: Basis, width: number, height: number) {
        compass.hidden = marks() < 1;
        labels.forEach((label, i) => {
            const at = project([Math.sin(i * 45 * DEG), Math.cos(i * 45 * DEG), 0], basis, width, height);
            label.hidden = at === null;
            if (at === null) return;
            label.style.left = `${at.x}px`;
            label.style.top = `${at.y}px`;
        });
    }

    const requestRender = onDemand(render, root);
    const renderer = gpu ? createStarsRenderer(gpu.device, requestRender) : null;

    function showTiming(astronomyMs: number, passesMs: number, submitted: number) {
        if (!gpu) return;
        const timing = maybe("timing");
        if (!timing) return;
        gpu.device.queue.onSubmittedWorkDone().then(() => {
            timing.textContent =
                marks() === 2
                    ? `${gpu.adapterName} · astronomy ${astronomyMs.toFixed(2)} ms · passes ${passesMs.toFixed(2)} ms · GPU done after ${(performance.now() - submitted).toFixed(2)} ms`
                    : "";
        });
    }

    // The slider runs brighter to the right, so it holds minus the EV100.
    const evOfSlider = () => -Number(maybe<HTMLInputElement>("exposure")?.value ?? 9);
    function showExposure(ev100: number) {
        const slider = maybe<HTMLInputElement>("exposure");
        const note = maybe("ev");
        if (slider) {
            slider.disabled = pressed("auto");
            if (pressed("auto")) {
                slider.value = String(-ev100);
                paintRange(slider);
            }
        }
        if (note) note.textContent = ev100.toFixed(1);
    }

    // The twinkling runs on while its switch is pressed: the one animation of the figure, besides play.
    let twinkling: ReturnType<typeof setInterval> | null = null;
    const startedAt = performance.now();
    function twinkle(on: boolean) {
        if (twinkling !== null) clearInterval(twinkling);
        twinkling = on ? setInterval(requestRender, 1000 / 30) : null;
    }

    function render() {
        const table = tables();
        if (!gpu || !renderer || !table) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
        const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
        if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });

        const started = performance.now();
        const sky = skyAt(state.jd, { ...state, heightM: air.height() }, table.luts.model);
        const astronomyMs = performance.now() - started;
        if (pressed("lock")) {
            const [x, y, z] = sky.moonDirection;
            camera.yaw = Math.atan2(x, y);
            camera.pitch = Math.max(-89 * DEG, Math.min(89 * DEG, Math.asin(z)));
        }
        const basis = cameraBasis(camera, width / height);
        // HDR where the display and the canvas can, into the chosen headroom.
        const { format, headroom } = displayOutput();
        if (format !== gpu.format) {
            configureCanvas(gpu.context, format);
            gpu.format = format;
        }
        const exposure = compensation(sky.sunDirection, sky.heightM);
        const drawn = renderer.draw(gpu.context.getCurrentTexture(), {
            sky,
            format,
            headroom,
            luts: table.luts,
            toneMap: display.toneCurve as ToneCurveName,
            width,
            height,
            inverseViewProjection: inverseViewProjection(basis.f, basis.r, basis.u, basis.tx, basis.ty),
            projectionDistance: basis.d,
            pixelRatio: dpr,
            ev100: pressed("auto") ? null : evOfSlider(),
            exposureCompensation: exposure.stops,
            stars: offsetOf(root, "stars").light > 0,
            starSource: source(),
            faintStars: picked(root, "catalog") !== "yale",
            deepStars: picked(root, "catalog") === "tycho",
            starTiers: tiersOn(),
            milkyWay: offsetOf(root, "milkyWay").light > 0,
            maps: (choice("maps") || "auto") as MapSize | "auto",
            air: pressed("air"),
            twinkle: pressed("twinkle"),
            time: (performance.now() - startedAt) / 1000,
            glare: pressed("glare"),
            veil: maybe("veil") ? pressed("veil") : true,
            spread: Number(maybe<HTMLInputElement>("spread")?.value ?? 1),
            starCompensation: offsetOf(root, "stars").stops,
            milkyWayCompensation: offsetOf(root, "milkyWay").stops,
            nightVision: nightVisionOf(choice("night")),
            moon: pressed("moon"),
            constellations: pressed("lines") ? chosenConstellations() : [],
            grid: marks() === 2,
            ground: settings.groundGrid ? air.flown : null,
            whiteBalance: exposure.whiteBalance,
        });
        if (!drawn) return;
        const submitted = performance.now();
        showExposure(drawn.ev100);
        // The exposure follows its meter slowly: frames asked for while it moves, none once it has arrived.
        if (drawn.adapting) requestAnimationFrame(requestRender);

        const note = maybe("status");
        const catalog = renderer.catalog();
        if (note && catalog) {
            const { above, siriusAltitude } = starsAbove(catalog, sky, drawn.air);
            const lst = ((sky.siderealTime % 360) + 360) % 360;
            const moonText =
                sky.moonDirection[2] > 0
                    ? `Moon ${(Math.asin(sky.moonDirection[2]) / DEG).toFixed(0)}° high, ${(sky.moonLit * 100).toFixed(0)}% lit`
                    : "Moon below the horizon";
            const deep = renderer.deepStars();
            const depth = renderer.depth();
            const deepText = depth
                ? ` · ${starsReadout(source(), depth, renderer.drawnStars(), tiersOn())}`
                : picked(root, "catalog") !== "tycho"
                  ? ""
                  : deep.state === "loaded"
                    ? ` and ${deep.count.toLocaleString()} deep stars`
                    : deep.state === "missing"
                      ? " (no deep stars: pnpm assets makes them)"
                      : " (fetching the deep stars)";
            const faintText =
                !depth && picked(root, "catalog") !== "yale" && renderer.faintMissing()
                    ? " (no faint stars: pnpm assets makes them)"
                    : "";
            note.textContent =
                `${above.toLocaleString()} of ${catalog.count.toLocaleString()} ${depth ? "bright " : ""}stars above the horizon${faintText}${deepText} · ` +
                `Sirius ${siriusAltitude >= 0 ? `${siriusAltitude.toFixed(1)}° high` : "set"} · ` +
                `${moonText} · sidereal time ${(lst / 15).toFixed(2)} h`;
        }
        placeCompass(basis, canvas.clientWidth, canvas.clientHeight);
        showTiming(astronomyMs, drawn.passesMs, submitted);
    }

    if (gpu) {
        bindToneCurveChoice(root.querySelectorAll<HTMLInputElement>(`input[name="${root.id}-tone"]`));
        bindHdr(find('[data-hdr="note"]', root), find('[data-hdr="choice"]', root));
        onDisplay(() => {
            for (const input of root.querySelectorAll<HTMLInputElement>(`input[name="${root.id}-tone"]`))
                input.checked = input.value === display.toneCurve;
            requestRender();
        });
        onChange(requestRender);
        onSetting(["exposure", "exposureRamp", "groundGrid"], requestRender);
        onTables(requestRender);
        new ResizeObserver(requestRender).observe(canvas);
        for (const name of ["exposure"]) {
            const input = maybe<HTMLInputElement>(name);
            input?.addEventListener("input", () => {
                paintRange(input);
                const value = maybe(`${name}Value`);
                if (value) value.textContent = input.value;
                requestRender();
            });
            if (input) paintRange(input);
        }
        // The spread's strength with its reading.
        const spread = maybe<HTMLInputElement>("spread");
        const showSpread = () => {
            if (!spread) return;
            paintRange(spread);
            const value = maybe("spreadValue");
            if (value) value.textContent = Number(spread.value).toFixed(2);
        };
        spread?.addEventListener("input", () => {
            showSpread();
            requestRender();
        });
        showSpread();
        bindStarGroups(root, requestRender, true, STAR_TIERS);
        for (const name of ["maps", "night", "constellations"])
            for (const input of root.querySelectorAll<HTMLInputElement>(`input[name="${root.id}-${name}"]`))
                input.addEventListener("change", requestRender);
        for (const name of [
            "auto",
            "lock",
            "air",
            "glare",
            "veil",
            "moon",
            "twinkle",
            "lines",
            "tier1",
            "tier2",
            "tier3",
            "tier4",
        ]) {
            maybe(name)?.addEventListener("click", () => {
                field(name).setAttribute("aria-pressed", String(!pressed(name)));
                if (name === "twinkle") twinkle(pressed("twinkle"));
                requestRender();
            });
        }
        maybe("png")?.addEventListener("click", () => {
            render();
            const copy = document.createElement("canvas");
            Object.assign(copy, { width: canvas.width, height: canvas.height });
            const context = copy.getContext("2d");
            if (!context) return;
            context.drawImage(canvas, 0, 0);
            const scale = canvas.width / canvas.clientWidth;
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
        if (pressed("twinkle")) twinkle(true);
        requestRender();
    }
}
