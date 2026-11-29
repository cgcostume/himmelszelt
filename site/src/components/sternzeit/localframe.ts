import type { HorizontalCoords } from "@himmelszelt/sternzeit";
import * as precise from "@himmelszelt/sternzeit";
import Zdog from "zdog";
import { find } from "../dom";
import { onDemand } from "../frame";
import {
    ARROWHEAD_PX,
    apparentHorizontal,
    COMPASS,
    SUN_SYMBOL,
    sunRays,
    themeColor,
    themeColors,
    visibleHorizonAltitude,
} from "./figure";
import { onChange, state } from "./state";
import { zdogMoon, zdogSun } from "./zdogmoon";

const { Illustration, Anchor, Shape, Ellipse, Vector } = Zdog;
const DEG = precise.DEG_TO_RAD;

// The horizon's radius in scene units; the whole scene is zoomed to fit its frame. The axes end at the horizon.
const R = 100;
const AXIS = R;
// The azimuth's arc lies on the ground well inside the horizon, so it does not crowd the altitude's.
const AZIMUTH_RADIUS = 0.45 * R;
const CENTER_SHIFT = 0.17;
const TILT_MIN = -85 * DEG;
const TILT_MAX = -8 * DEG;
const DRAG_RADIANS_PER_PX = 0.008;
// What a label keeps clear of its point, from its edge.
const LABEL_GAP_PX = 6;
const BODY_GAP_PX = 4;

const INK = themeColor("--text");
const MUTED = themeColor("--muted");
const SURFACE = themeColor("--surface");
const ACCENT = themeColor("--accent");

const frameEl = find(".frame-scene");
const labelsEl = find(".frame-labels", frameEl);

const dashes = new Map<Zdog.Anchor, string>();
const DOTTED = "line-dotted";
const DASHED = "line-dashed";
let zoom = 1;
let stageWidth = 0;
let stageHeight = 0;
let centerShiftPx = 0;
// Seen from the southwest and a little above, so east points right and north into the picture.
const rotation = { x: -22 * DEG, y: -35 * DEG, z: 0 };

function styled<T extends Zdog.Shape>(shape: T, strokePx: number, dash: string | null = null) {
    if (dash) dashes.set(shape, dash);
    shape.stroke = strokePx;
    return shape;
}

// Three stacked layers, as in the sun path diagram: whatever is below the horizon, the translucent ground, the rest.
function layer(name: string) {
    return new Illustration({
        element: find<SVGSVGElement>(`.dome-layer[data-layer="${name}"]`, frameEl),
        resize: true,
        rotate: rotation,
        onResize: function (this: Zdog.Illustration, width: number, height: number) {
            stageWidth = width;
            stageHeight = height;
            zoom = Math.min(width / 2 / (R * 1.4), height / (R * 2.2));
            centerShiftPx = height * CENTER_SHIFT;
            this.translate.y = centerShiftPx / zoom;
            this.zoom = zoom;
            this.setSize(width, height);
        },
    });
}
const below = layer("below");
const ground = layer("ground");
const above = layer("above");
const layers = [below, ground, above];

type Point = { x: number; y: number; z: number };

// ENU to Zdog, which is y down and z towards the viewer: x east, y up (negated), z north (negated).
const enu = ([e, n, u]: readonly number[], radius = R): Point => ({ x: e * radius, y: -u * radius, z: -n * radius });
const skyPoint = (horizontal: HorizontalCoords, radius = R) => enu(precise.horizontalToDirection(horizontal), radius);

// Arrowheads are semi-billboards: flat triangles that turn about their arrow to face the viewer (see turnArrowheads).
type Arrowhead = { shaft: Zdog.Shape; shape: Zdog.Shape; tip: Zdog.Vector; d: Zdog.Vector };
const arrowheads: Arrowhead[] = [];

/** An arrow from the origin to `tip`. */
function arrow(addTo: Zdog.Anchor, tip: Point, color: string, strokePx: number) {
    const d = new Vector(tip);
    d.multiply(1 / d.magnitude());
    const shaft = styled(new Shape({ addTo, path: [{ x: 0, y: 0, z: 0 }, tip], color }), strokePx);
    const shape = styled(new Shape({ addTo, path: [tip, tip, tip], fill: true, color }), 1);
    arrowheads.push({ shaft, shape, tip: new Vector(tip), d });
}

/** Turns every arrowhead's wings square to both its arrow and the line of sight. */
function turnArrowheads() {
    // The line of sight in scene coordinates: the screen's z, with the scene's rotation undone in reverse order.
    const view = new Vector({ x: 0, y: 0, z: 1 })
        .rotate({ x: -rotation.x })
        .rotate({ y: -rotation.y })
        .rotate({ z: -rotation.z });
    // Sized in screen pixels, so the shaft ends where the head starts, wherever the zoom is.
    for (const { shaft, shape, tip, d } of arrowheads) {
        const base = new Vector(tip).subtract(new Vector(d).multiply(ARROWHEAD_PX.length / zoom));
        const side = new Vector({
            x: d.y * view.z - d.z * view.y,
            y: d.z * view.x - d.x * view.z,
            z: d.x * view.y - d.y * view.x,
        });
        const length = side.magnitude();
        // Seen along the arrow, any direction across it will do.
        if (length < 1e-3) side.set({ x: 1, y: 0, z: 0 });
        else side.multiply(ARROWHEAD_PX.halfWidth / zoom / length);
        shaft.path = [{ x: 0, y: 0, z: 0 }, base];
        shaft.updatePath();
        shape.path = [tip, new Vector(base).add(side), new Vector(base).subtract(side)];
        shape.updatePath();
    }
}

// Fixed: the ground and the horizon, the dotted meridian from north over the zenith to south, and the ENU axes. The
// ground lies at the visible horizon, below the axes by the dip at the observer's height (see placeHorizon).
const groundDisc = new Ellipse({
    addTo: ground,
    rotate: { x: Math.PI / 2 },
    color: SURFACE,
    fill: true,
    stroke: false,
});
const horizonRing = styled(new Ellipse({ addTo: ground, rotate: { x: Math.PI / 2 }, color: MUTED }), 1);
let horizon = visibleHorizonAltitude(state.heightM);
function placeHorizon() {
    horizon = visibleHorizonAltitude(state.heightM);
    for (const disc of [groundDisc, horizonRing]) {
        disc.diameter = 2 * R * Math.cos(horizon * DEG);
        disc.translate.y = -R * Math.sin(horizon * DEG);
        disc.updatePath();
    }
}
const meridian = Array.from({ length: 37 }, (_, i) =>
    skyPoint(i <= 18 ? { azimuth: 0, altitude: i * 5 } : { azimuth: 180, altitude: 180 - i * 5 }),
);
styled(new Shape({ addTo: above, path: meridian, closed: false, color: MUTED }), 1, DOTTED);
arrow(above, enu([1, 0, 0], AXIS), INK, 1.5);
arrow(above, enu([0, 1, 0], AXIS), INK, 1.5);
arrow(above, enu([0, 0, 1], AXIS), INK, 1.5);
const STATIC_ARROWHEADS = arrowheads.length;

// The labels are HTML over the scene, each pushed this far out from where its point projects, away from the center.
type Label = { element: HTMLElement; point: Point; push: number };
const labels: Label[] = [];
function label(text: string, point: Point, cls = "", push = LABEL_GAP_PX) {
    const element = document.createElement("span");
    element.className = `dome-compass-label frame-label ${cls}`;
    element.dataset.exportText = "";
    element.textContent = text;
    labelsEl.append(element);
    const entry = { element, point, push };
    labels.push(entry);
    return entry;
}
// The eight compass directions on the horizon, as in the sun path diagram; east and north also name their axes.
const AXIS_NAMES: Record<string, string> = { N: "y / N", E: "x / E" };
COMPASS.forEach((point, i) => {
    label(AXIS_NAMES[point] ?? point, skyPoint({ azimuth: i * 45, altitude: 0 }), "frame-compass");
});
label("z / up", enu([0, 0, 1], AXIS), "frame-axis");

// Rebuilt whenever the moment or place changes: the pole and the equator for the place, the Sun with its angles.
const dynamic = [new Anchor({ addTo: below }), new Anchor({ addTo: above })];
const anchorFor = (altitude: number) => dynamic[altitude >= horizon ? 1 : 0];
const poleLabel = label("celestial pole", { x: 0, y: 0, z: 0 });
const latitudeLabel = label("", { x: 0, y: 0, z: 0 }, "frame-angle", 0);
const equatorLabel = label("celestial equator", { x: 0, y: 0, z: 0 });
const azimuthLabel = label("", { x: 0, y: 0, z: 0 }, "frame-angle", 0);
const altitudeLabel = label("", { x: 0, y: 0, z: 0 }, "frame-angle");
const directionLabel = label(
    "",
    { x: 0, y: 0, z: 0 },
    "frame-direction",
    SUN_SYMBOL.radius + SUN_SYMBOL.gap + SUN_SYMBOL.length + LABEL_GAP_PX,
);
let bodyUp = true;
const billboards: { yaw: Zdog.Anchor; face: Zdog.Anchor }[] = [];

const degrees = (value: number) => `${value.toFixed(1).replace("-", "−")}°`;
const signed = (value: number) => value.toFixed(2).replace("-", "−");

/** A curve of samples, solid where it is above the horizon and dashed where below, in the layer it belongs to. */
function addCurve(samples: HorizontalCoords[], color: string, strokePx: number, radius = R) {
    let run: HorizontalCoords[] = [];
    const flush = () => {
        if (run.length > 1) {
            const up = run[Math.floor(run.length / 2)].altitude >= horizon;
            const path = run.map((s) => skyPoint(s, radius));
            styled(new Shape({ addTo: dynamic[up ? 1 : 0], path, closed: false, color }), strokePx, up ? null : DASHED);
        }
    };
    for (const sample of samples) {
        const last = run.at(-1);
        if (last && last.altitude >= horizon !== sample.altitude >= horizon) {
            flush();
            run = [last];
        }
        run.push(sample);
    }
    flush();
}

function rebuild() {
    const { jd, latitude, longitude, heightM } = state;
    placeHorizon();
    billboards.length = 0;
    arrowheads.length = STATIC_ARROWHEADS;
    for (const anchor of dynamic) {
        for (const child of [...anchor.children]) {
            dashes.delete(child);
            child.remove();
        }
    }
    // The celestial pole stands above the horizon as high as the place's latitude: the north one in the north, the
    // south one in the south. The equator is the great circle a quarter turn from it.
    const poleAzimuth = latitude >= 0 ? 0 : 180;
    const phi = Math.abs(latitude);
    const pole = skyPoint({ azimuth: poleAzimuth, altitude: phi });
    styled(new Shape({ addTo: dynamic[1], path: [{ x: 0, y: 0, z: 0 }, pole], color: MUTED }), 1, DASHED);
    styled(new Shape({ addTo: dynamic[1], translate: pole, color: MUTED }), 5);
    poleLabel.point = pole;
    const poleArc = Array.from({ length: 31 }, (_, i) => ({ azimuth: poleAzimuth, altitude: (phi * i) / 30 }));
    addCurve(poleArc, ACCENT, 1, 0.35 * R);
    latitudeLabel.point = skyPoint({ azimuth: poleAzimuth, altitude: phi / 2 }, 0.48 * R);
    // The angle drawn is the visible pole's height, so without a sign; the hemisphere says which latitude it is.
    latitudeLabel.element.textContent = `φ ${degrees(phi)} ${latitude < 0 ? "S" : "N"}`;

    const [s, c] = [Math.sin(latitude * DEG), Math.cos(latitude * DEG)];
    const equator = Array.from({ length: 121 }, (_, i) => {
        const t = (i / 120) * 2 * Math.PI;
        // East, and the direction a quarter turn below the north pole, which is up over the south for the north.
        const [e, n, u] = [Math.cos(t), -s * Math.sin(t), c * Math.sin(t)];
        return { azimuth: (Math.atan2(e, n) / DEG + 360) % 360, altitude: Math.asin(u) / DEG };
    });
    addCurve(equator, MUTED, 1);
    equatorLabel.point = skyPoint({ azimuth: latitude >= 0 ? 180 : 0, altitude: 90 - phi });

    // The Sun and the Moon as the sun path diagram shows them, at their apparent altitudes, the same size, the Sun told
    // apart by its rays.
    const time = precise.fromJulianDay(jd);
    const observer = { latitude, longitude, heightM };
    const seen = (body: typeof precise.sun | typeof precise.moon): HorizontalCoords =>
        apparentHorizontal(body.horizontalPosition(time, observer), heightM);
    const sun = seen(precise.sun);
    const moon = seen(precise.moon);
    const sunPoint = skyPoint(sun);
    bodyPoints.sun = sunPoint;
    bodyPoints.moon = skyPoint(moon);
    styled(
        zdogSun(anchorFor(sun.altitude), sunPoint),
        2 * SUN_SYMBOL.radius,
        sun.altitude > horizon ? "figure-sun-glow" : null,
    );
    const at = new Anchor({ addTo: anchorFor(sun.altitude), translate: sunPoint });
    const yaw = new Anchor({ addTo: at });
    const face = new Anchor({ addTo: yaw });
    billboards.push({ yaw, face });
    for (const path of sunRays()) styled(new Shape({ addTo: face, path, color: INK }), 1, "figure-sun-ray");
    moonPhase = zdogMoon(anchorFor(moon.altitude), bodyPoints.moon);

    // The chosen body's direction and its angles.
    const body = annotated === "sun" ? sun : moon;
    // The arrow and the altitude's arc stop short of the body's disc, a small gap before it, in screen pixels.
    const short = (SUN_SYMBOL.radius + BODY_GAP_PX) / zoom;
    arrow(anchorFor(body.altitude), skyPoint(body, R - short), ACCENT, 1);
    const foot = skyPoint({ azimuth: body.azimuth, altitude: 0 });
    styled(new Shape({ addTo: dynamic[1], path: [{ x: 0, y: 0, z: 0 }, foot], color: MUTED }), 1, DOTTED);
    // The azimuth on the ground from north through east, the altitude up the vertical circle through the body.
    const azimuthArc = Array.from({ length: 61 }, (_, i) => ({ azimuth: (body.azimuth * i) / 60, altitude: 0 }));
    addCurve(azimuthArc, ACCENT, 1, AZIMUTH_RADIUS);
    azimuthLabel.point = skyPoint({ azimuth: body.azimuth / 2, altitude: 0 }, AZIMUTH_RADIUS + 20);
    azimuthLabel.element.textContent = `A ${degrees(body.azimuth)}`;
    const altitudeEnd = body.altitude - Math.sign(body.altitude) * Math.min(Math.abs(body.altitude), short / R / DEG);
    const altitudeArc = Array.from({ length: 31 }, (_, i) => ({
        azimuth: body.azimuth,
        altitude: (altitudeEnd * i) / 30,
    }));
    addCurve(altitudeArc, ACCENT, 1);
    altitudeLabel.point = skyPoint({ azimuth: body.azimuth, altitude: body.altitude / 2 });
    altitudeLabel.element.textContent = `h ${degrees(body.altitude)}`;
    const [x, y, z] = precise.horizontalToDirection(body);
    directionLabel.point = skyPoint(body);
    bodyUp = body.altitude >= horizon;
    directionLabel.element.textContent = `(${signed(x)}, ${signed(y)}, ${signed(z)})`;
}

// Which body the arrow and the angles are for, switched by a click on the other one.
let annotated: "sun" | "moon" = "sun";
// The Moon, lit from the Sun's direction, its phase following every turn of the scene (see zdogmoon.ts).
let moonPhase: ReturnType<typeof zdogMoon> | null = null;
const bodyPoints = { sun: { x: 0, y: 0, z: 0 }, moon: { x: 0, y: 0, z: 0 } };
// The labels switch hides every label but the axes' and the compass', as the armillary sphere's does.
const labelsButton = find('[data-field="labels"]', frameEl);
labelsButton.addEventListener("click", () => {
    const on = labelsButton.getAttribute("aria-pressed") !== "true";
    labelsButton.setAttribute("aria-pressed", String(on));
    frameEl.classList.toggle("labels-off", !on);
});

/** Where a scene point shows on the stage, in pixels from its top left corner, and how far it lies towards the viewer. */
function onStage(point: Point) {
    const p = new Vector(point).rotate(rotation);
    return { x: stageWidth / 2 + p.x * zoom, y: stageHeight / 2 + centerShiftPx + p.y * zoom, z: p.z };
}

/** The body whose disc is under the pointer, if any, the nearer one to the viewer first. */
function bodyAt(event: PointerEvent) {
    const box = frameEl.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    const hits = (["sun", "moon"] as const)
        .map((name) => ({ name, at: onStage(bodyPoints[name]) }))
        .filter(({ at }) => Math.hypot(at.x - x, at.y - y) <= SUN_SYMBOL.radius + 4)
        .sort((a, b) => b.at.z - a.at.z);
    return hits[0]?.name ?? null;
}

// Every label's size, read before the frame writes anything: a read after a write would have the page laid out again.
const labelSizes = () =>
    labels.map(({ element, push }) => (push > 0 ? [element.offsetWidth, element.offsetHeight] : [0, 0]));

function placeLabels(sizes = labelSizes()) {
    const center = { x: stageWidth / 2, y: stageHeight / 2 + centerShiftPx };
    for (const [index, { element, point, push }] of labels.entries()) {
        const [width = 0, height = 0] = sizes[index] ?? [];
        const p = new Vector(point).rotate(rotation);
        // Pushed away from the center, except the vector, which stands straight over its body while that is up and hangs
        // below it while it is down, clear of the axes either way.
        const reach = Math.hypot(p.x, p.y) || 1;
        const [dx, dy] = element === directionLabel.element ? [0, bodyUp ? -1 : 1] : [p.x / reach, p.y / reach];
        // The gap is kept from the label's edge, not its middle: half its extent that way is added.
        const edge = push > 0 ? (Math.abs(dx) * width + Math.abs(dy) * height) / 2 : 0;
        element.style.left = `${center.x + p.x * zoom + dx * (push + edge)}px`;
        element.style.top = `${center.y + p.y * zoom + dy * (push + edge)}px`;
        element.style.opacity = p.z < 0 && !element.matches(".frame-angle, .frame-direction") ? "0.45" : "1";
    }
}

// A drag turns the scene; a click on the Sun or the Moon annotates that one instead.
const CLICK_PX = 4;
let dragFrom: { x: number; y: number } | null = null;
let pressedAt: { x: number; y: number } | null = null;
frameEl.addEventListener("pointerdown", (event) => {
    // Not on the switch, whose clicks the captured pointer would take away.
    if (event.target instanceof Element && event.target.closest(".scene-bar")) return;
    dragFrom = { x: event.clientX, y: event.clientY };
    pressedAt = dragFrom;
    frameEl.setPointerCapture(event.pointerId);
});
frameEl.addEventListener("pointermove", (event) => {
    if (!dragFrom) {
        frameEl.classList.toggle("over-body", bodyAt(event) !== null);
        return;
    }
    rotation.y -= (event.clientX - dragFrom.x) * DRAG_RADIANS_PER_PX;
    rotation.x = Math.min(
        TILT_MAX,
        Math.max(TILT_MIN, rotation.x - (event.clientY - dragFrom.y) * DRAG_RADIANS_PER_PX),
    );
    dragFrom = { x: event.clientX, y: event.clientY };
    requestFrame();
});
frameEl.addEventListener("pointerup", (event) => {
    const clicked = pressedAt && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) < CLICK_PX;
    dragFrom = null;
    pressedAt = null;
    const body = clicked ? bodyAt(event) : null;
    if (body && body !== annotated) {
        annotated = body;
        update();
    }
});

function frame() {
    const sizes = labelSizes();
    turnArrowheads();
    moonPhase?.update(bodyPoints.sun, bodyPoints.moon, rotation, zoom);
    for (const { yaw, face } of billboards) {
        yaw.rotate.set({ x: 0, y: -rotation.y, z: 0 });
        face.rotate.set({ x: -rotation.x, y: 0, z: 0 });
        face.scale.set({ x: 1 / zoom, y: 1 / zoom, z: 1 / zoom });
    }
    for (const illustration of layers) {
        illustration.rotate.set(rotation);
        illustration.updateRenderGraph();
        themeColors(illustration.element);
    }
    for (const [shape, dash] of dashes) shape.svgElement?.classList.add(dash);
    placeLabels(sizes);
}

const requestFrame = onDemand(frame);

function update() {
    rebuild();
    requestFrame();
}

onChange(onDemand(update, frameEl));
// The gaps before the Sun are in screen pixels, so a new size rebuilds.
new ResizeObserver(update).observe(frameEl);
update();
