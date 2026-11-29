import type { AtmosphereLUTs, AtmosphereModel, SkyPass } from "@himmelszelt/dunstkreis";
import {
    aerosolLayer,
    createSkyPass,
    DEFAULT_ATMOSPHERE_MODEL,
    lightThroughAir,
    precomputeAtmosphere,
    skyCamera,
    visualRangeKm,
} from "@himmelszelt/dunstkreis";
import { fromJulianDay, julianEphemerisDay, sun } from "@himmelszelt/sternzeit";
import { find } from "../dom";
import { onDemand } from "../frame";
import { paintRange, snapMark } from "../range";
import { onChange, state } from "../sternzeit/state";
import { gpuMissing } from "../webgpu";
import { configureCanvas, display, gpu, gpuDevice, onDisplay, onTables, quality, SDR } from "./atmosphere";
import { rampAt } from "./exposureramp";
import { HAZE_RANGE, hazeAt } from "./hazes";
import { clampObserverHeight } from "./height";
import { PHOTO_RAMP } from "./ramps";

// The haze of the air, from polar air to a polluted city's: the sky over the horizon below the Sun, in an air of its own
// made by `aerosolLayer`, its tables computed anew whenever the slider settles on another.

const DEG = Math.PI / 180;
const FOV_Y = 24;
// The view's middle, a little over the horizon, so the haze's band and a low Sun both show.
const LOOK_UP = 7;

const root = find<HTMLElement>("#haze");
const canvas = find<HTMLCanvasElement>('[data-field="canvas"]', root);
const slider = find<HTMLInputElement>('[data-field="haze"]', root);
const depthOut = find<HTMLOutputElement>('[data-field="depth"]', root);
const numbers = find<HTMLElement>('[data-field="numbers"]', root);
const marks = [...root.querySelectorAll<HTMLElement>("[data-air]")];
const [LOW, HIGH] = HAZE_RANGE;
const markValues = marks.map((mark) => LOW + (Number.parseFloat(mark.style.left) / 100) * (HIGH - LOW));

const modelAt = (opticalDepth: number): AtmosphereModel => {
    const model = {
        ...DEFAULT_ATMOSPHERE_MODEL,
        mie: aerosolLayer(DEFAULT_ATMOSPHERE_MODEL.wavelengths, hazeAt(opticalDepth)),
    };
    return quality.refraction ? model : { ...model, refractivity: 0 };
};
const opticalDepth = () => 10 ** Number(slider.value);

// The sky drawn now, and the one being made: one at a time, the slider's latest value next.
let shown: { luts: AtmosphereLUTs; pass: SkyPass; model: AtmosphereModel } | null = null;
let building = false;
let wanted = "";
let built = "";

async function build() {
    const key = `${slider.value} ${quality.refraction} ${display.toneCurve}`;
    wanted = key;
    if (building || key === built) return;
    building = true;
    const device = gpuDevice();
    const model = modelAt(opticalDepth());
    const luts = await precomputeAtmosphere(device, { model, config: quality.config });
    const pass = await createSkyPass(device, { luts, display: { toneMap: display.toneCurve }, autoExposure: true });
    shown?.pass.destroy();
    shown?.luts.destroy();
    shown = { luts, pass, model };
    built = key;
    building = false;
    draw();
    if (wanted !== built) build();
}

const draw = onDemand(() => {
    const context = canvas.getContext("webgpu");
    if (!shown || !context) return;
    const time = fromJulianDay(state.jd);
    const heightM = clampObserverHeight(state.heightM);
    const sunDirection = sun.direction(time, state);
    const yaw = Math.atan2(sunDirection[0], sunDirection[1]);
    const forward: [number, number, number] = [
        Math.cos(LOOK_UP * DEG) * Math.sin(yaw),
        Math.cos(LOOK_UP * DEG) * Math.cos(yaw),
        Math.sin(LOOK_UP * DEG),
    ];
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const encoder = gpuDevice().createCommandEncoder();
    shown.pass.update(
        {
            sunDirection,
            sunAngularDiameter: sun.angularDiameter(julianEphemerisDay(time)),
            camera: {
                ...skyCamera({ forward, fovY: FOV_Y, aspect: width / height }),
                size: [width, height],
                originKm: [0, 0, heightM / 1000],
            },
            pixelRatio: dpr,
            exposureCompensation: rampAt(PHOTO_RAMP, sunDirection, heightM).compensation,
        },
        encoder,
    );
    shown.pass.encode(encoder, context.getCurrentTexture());
    gpuDevice().queue.submit([encoder.finish()]);
    const [r, g, b] = lightThroughAir(shown.model, heightM, sunDirection);
    const lux = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const range = visualRangeKm(shown.model, heightM);
    const sunlight = lux >= 1 ? `${Math.round(lux).toLocaleString("en-US")} lux` : lux > 0 ? "under 1 lux" : "none";
    numbers.textContent = `visual range ${Math.round(range).toLocaleString("en-US")} km, the Sun's light ${sunlight}`;
}, canvas);

function show() {
    const air = hazeAt(opticalDepth());
    depthOut.textContent = opticalDepth().toFixed(opticalDepth() < 0.1 ? 3 : 2);
    for (const mark of marks) mark.toggleAttribute("data-on", mark.textContent === air.name);
    build();
}

if (gpu.device) {
    const context = canvas.getContext("webgpu");
    if (context) configureCanvas(context, SDR);
    slider.addEventListener("input", () => {
        const snapped = snapMark(slider, markValues, 0.03);
        if (snapped !== null) slider.value = String(snapped);
        paintRange(slider);
        show();
    });
    marks.forEach((mark, i) => {
        mark.addEventListener("click", (event) => {
            event.preventDefault();
            slider.value = String(markValues[i]);
            paintRange(slider);
            show();
        });
    });
    onChange(draw);
    onDisplay(build);
    onTables(build);
    new ResizeObserver(draw).observe(canvas);
    show();
} else {
    gpuMissing(canvas, "sky-error");
}
