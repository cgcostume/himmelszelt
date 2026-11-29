import type { AstronomicalTime, HorizontalCoords } from "@himmelszelt/sternzeit";
import * as precise from "@himmelszelt/sternzeit";
import Zdog from "zdog";
import { find } from "../dom";
import { onDemand } from "../frame";
import { leader } from "../inset";
import {
    ARROWHEAD_PX,
    alongVerticalCircle,
    apparentHorizontal,
    COMPASS,
    drawSvg,
    gridLine,
    labelAboveY,
    SUN_SYMBOL,
    sunRays,
    sunSymbol,
    svgText,
    themeColor,
    themeColors,
    visibleHorizonAltitude,
} from "./figure";
import { onChange, state } from "./state";
import { zdogMoon, zdogSun } from "./zdogmoon";

const { Illustration, Anchor, Shape, Ellipse, Vector } = Zdog;
const DEG = precise.DEG_TO_RAD;

// The sky dome's radius in scene units; the whole scene is zoomed to fit its frame.
const R = 100;
// Paths cover the local mean solar day of the chosen moment, midnight to midnight, sampled every 10 minutes: one dot
// per hour on the Sun's.
const SAMPLES_PER_HOUR = 6;
// The Moon's path: a day either way of the moment, fading all the way from the Moon itself to nothing.
const MOON_SPAN_HOURS = 24;
const MOON_FADE_HOURS = 24;
// Faint beneath it, the Moon's path over a whole lunation, half a synodic month either way, sampled every half hour.
const LUNATION_SAMPLES_PER_HOUR = 2;
const LUNATION_PIECE = 6;
const LUNATION_ALPHA = { above: 11, below: 5 };
// The Sun's: half a day either way, its last hour at either end fading out, so the two ends meet without overlapping.
const SUN_SPAN_HOURS = 12;
const SUN_FADE_HOURS = 1;
// The analemma: the Sun at the same time of day, on every day of the half year before and after the moment.
const ANALEMMA_DAYS = 182;
// Half the analemma panel's width and its height in degrees: some 47 degrees of analemma, with room around it.
const ANALEMMA_HALF_WIDTH = 25;
const ANALEMMA_HEIGHT = 110;
// Less in a panel wider than tall, standing in the column on a phone: the curve's 47 degrees with some room above and below.
const ANALEMMA_HEIGHT_WIDE = 70;
// The dome sits below the frame's middle: seen from high up it reaches as far above the horizon plane as the sky
// grid does, and centered it would be cut off at the top.
const CENTER_SHIFT = 0.04;
// The view is kept above the horizon plane (the ground layer only veils what is below it from above).
const TILT_MIN = -85 * DEG;
const TILT_MAX = -8 * DEG;
const DRAG_RADIANS_PER_PX = 0.008;

const INK = themeColor("--text");
const MUTED = themeColor("--muted");
const SURFACE = themeColor("--surface");
const ACCENT = themeColor("--accent");

const frameEl = find(".dome-scene");
const compassEl = find(".dome-compass", frameEl);
const analemmaPanel = find(".analemma-panel", frameEl);
const analemmaSvg = find<SVGSVGElement>(":scope > svg", analemmaPanel);
const analemmaNote = find('[data-field="analemmaNote"]', frameEl);

// Strokes are in screen pixels (see .zdog in global.css); the dash patterns are classes there too, set on each shape's
// SVG element once it has one.
const dashes = new Map<Zdog.Anchor, string>();
const DOTTED = "line-dotted";
const DASHED = "line-dashed";
let zoom = 1;
let stageWidth = 0;
let stageHeight = 0;
let centerShiftPx = 0;
// Seen from the southeast and a little above, so a day arc, a circle tilted towards the south, shows as an ellipse.
const rotation = { x: -20 * DEG, y: 40 * DEG, z: 0 };

function styled<T extends Zdog.Shape>(shape: T, strokePx: number, dash: string | null = null) {
    if (dash) dashes.set(shape, dash);
    shape.stroke = strokePx;
    return shape;
}

// Zdog sorts shapes by their center only, which gets a dome's near and far sides wrong. Three stacked illustrations
// sort by construction instead: whatever is below the horizon, the translucent ground, whatever is above.
function layer(name: string) {
    return new Illustration({
        element: find<SVGSVGElement>(`.dome-layer[data-layer="${name}"]`, frameEl),
        resize: true,
        rotate: rotation,
        onResize: function (this: Zdog.Illustration, width: number, height: number) {
            stageWidth = width;
            stageHeight = height;
            zoom = Math.min(width / 2 / (R * 1.2), height / 2 / (R * 1.1));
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

// Every body here is where the observer sees it, at its apparent altitude, and the horizon ring lies where the visible
// horizon does, below the horizontal by the dip: so rising and setting line up with the ring to the second, at any height.
type Body = typeof precise.sun | typeof precise.moon;
let horizon = visibleHorizonAltitude(state.heightM);

function seen(body: Body, time: AstronomicalTime, latitude: number, longitude: number): HorizontalCoords {
    return apparentHorizontal(
        body.horizontalPosition(time, { latitude, longitude, heightM: state.heightM }),
        state.heightM,
    );
}

// ENU to Zdog, which is y down and z towards the viewer: x east, y up (negated), z north (negated, away from the viewer).
function skyPoint(horizontal: HorizontalCoords, radius = R) {
    const [e, n, u] = precise.horizontalToDirection(horizontal);
    return { x: e * radius, y: -u * radius, z: -n * radius };
}

// Fixed references: the ground and the horizon, and dotted, two altitude circles, the meridian and the prime vertical.
const groundDisc = new Ellipse({
    addTo: ground,
    rotate: { x: Math.PI / 2 },
    color: SURFACE,
    fill: true,
    stroke: false,
});
const horizonRing = styled(new Ellipse({ addTo: ground, rotate: { x: Math.PI / 2 }, color: ACCENT }), 1);
for (const altitude of [30, 60]) {
    const ring = new Ellipse({
        addTo: above,
        diameter: 2 * R * Math.cos(altitude * DEG),
        translate: { y: -R * Math.sin(altitude * DEG) },
        rotate: { x: Math.PI / 2 },
        color: MUTED,
    });
    styled(ring, 1, DOTTED);
}
// Half a great circle from the horizon at `azimuth` over the zenith to the opposite horizon.
const overhead = (azimuth: number) =>
    Array.from({ length: 37 }, (_, i) =>
        skyPoint(i <= 18 ? { azimuth, altitude: i * 5 } : { azimuth: azimuth + 180, altitude: 180 - i * 5 }),
    );
styled(new Shape({ addTo: above, path: overhead(0), closed: false, color: MUTED }), 1, DOTTED);
styled(new Shape({ addTo: above, path: overhead(90), closed: false, color: MUTED }), 1, DOTTED);
styled(new Shape({ addTo: above, color: INK }), 4);

// The day's paths and the two bodies, rebuilt whenever the moment or place changes.
const dynamic = [new Anchor({ addTo: below }), new Anchor({ addTo: above })];

// The labels sit this far outside the horizon ring, in screen pixels. Pushing them out in scene units instead would
// space them unevenly: the ring projects to a flat ellipse, where a radial step moves east and west much further
// from it than north and south.
const COMPASS_LABEL_GAP_PX = 14;

const compassLabels = COMPASS.map((text, i) => {
    const label = document.createElement("span");
    label.className = "dome-compass-label";
    label.dataset.exportText = "";
    label.textContent = text;
    compassEl.append(label);
    return { label, point: skyPoint({ azimuth: i * 45, altitude: horizon }, R), azimuth: i * 45 };
});

/** Lowers the ground, the horizon ring and the compass on it to the visible horizon at the observer's height. */
function placeHorizon() {
    horizon = visibleHorizonAltitude(state.heightM);
    for (const disc of [groundDisc, horizonRing]) {
        disc.diameter = 2 * R * Math.cos(horizon * DEG);
        disc.translate.y = -R * Math.sin(horizon * DEG);
        disc.updatePath();
    }
    for (const entry of compassLabels) entry.point = skyPoint({ azimuth: entry.azimuth, altitude: horizon }, R);
}

// The observer's ENU axes, small, at the dome's center, where the observer stands: the same frame as the observer's
// frame figure, x east, y north and z up. Each arrowhead a flat triangle, turned to face the viewer (see turnEnuHeads).
const ENU_AXIS = 0.2 * R;
const ENU_HEAD = { length: 4, halfWidth: 1.6 };
const enuTips: [string, Zdog.VectorOptions][] = [
    ["x", { x: ENU_AXIS, y: 0, z: 0 }],
    ["y", { x: 0, y: 0, z: -ENU_AXIS }],
    ["z", { x: 0, y: -ENU_AXIS, z: 0 }],
];
const enuHeads = enuTips.map(([, tip]) => {
    const d = new Vector(tip);
    d.multiply(1 / ENU_AXIS);
    const base = new Vector(d).multiply(ENU_AXIS - ENU_HEAD.length);
    styled(new Shape({ addTo: above, path: [{ x: 0, y: 0, z: 0 }, base], color: INK }), 1);
    const shape = styled(new Shape({ addTo: above, path: [tip, tip, tip], fill: true, color: INK }), 1);
    return { shape, tip, base, d };
});

/** Turns every arrowhead's wings square to both its axis and the line of sight. */
function turnEnuHeads() {
    // The line of sight in scene coordinates: the screen's z, with the scene's rotation undone in reverse order.
    const view = new Vector({ x: 0, y: 0, z: 1 }).rotate({ x: -rotation.x }).rotate({ y: -rotation.y });
    for (const { shape, tip, base, d } of enuHeads) {
        const side = new Vector({
            x: d.y * view.z - d.z * view.y,
            y: d.z * view.x - d.x * view.z,
            z: d.x * view.y - d.y * view.x,
        });
        const length = side.magnitude();
        // Seen along the axis, any direction across it will do.
        if (length < 1e-3) side.set({ x: d.y, y: d.z, z: d.x });
        else side.multiply(ENU_HEAD.halfWidth / length);
        shape.path = [tip, new Vector(base).add(side), new Vector(base).subtract(side)];
        shape.updatePath();
    }
}
const ENU_LABEL_GAP_PX = 8;
const enuLabels = enuTips.map(([text, tip]) => {
    const label = document.createElement("span");
    label.className = "dome-compass-label dome-axis-label";
    label.dataset.exportText = "";
    label.textContent = text;
    compassEl.append(label);
    return { label, point: new Vector(tip) };
});

/** Splits a path into runs above and below the horizon; consecutive runs share their boundary sample. */
function runsByHorizon(samples: HorizontalCoords[]) {
    const runs: { up: boolean; samples: HorizontalCoords[] }[] = [];
    for (const sample of samples) {
        const up = sample.altitude >= horizon;
        const last = runs.at(-1);
        if (last?.up === up) last.samples.push(sample);
        else runs.push({ up, samples: [...(last?.samples.slice(-1) ?? []), sample] });
    }
    return runs;
}

const anchorFor = (altitude: number) => dynamic[altitude >= horizon ? 1 : 0];

/**
 * A body's path `span` hours either way of the moment, sampled on the grid of local mean time, so every
 * SAMPLES_PER_HOUR-th sample is a whole hour, with how strongly each shows: fully, then fading to nothing over the last
 * `fade` hours at either end.
 */
function fadingPath(body: Body, jd: number, latitude: number, longitude: number, span: number, fade: number) {
    const half = span * SAMPLES_PER_HOUR;
    const perDay = 24 * SAMPLES_PER_HOUR;
    const shift = longitude / 360;
    const firstStep = Math.floor((jd + shift - span / 24) * perDay);
    const samples = Array.from({ length: 2 * half + 1 }, (_, i) =>
        seen(body, precise.fromJulianDay((firstStep + i) / perDay - shift), latitude, longitude),
    );
    return {
        samples,
        alpha: (i: number) => Math.max(0, Math.min(1, (half - Math.abs(i - half)) / (fade * SAMPLES_PER_HOUR))),
        hour: (i: number) => (firstStep + i) % SAMPLES_PER_HOUR === 0,
        // Arrows at 3, 9, 15 and 21 local mean time, wherever the path is.
        arrow: (i: number) => (firstStep + i - ARROW_OFFSET) % ARROW_EVERY === 0,
    };
}

/** A fading path in runs at the same tenth of opacity, each in `color` mixed down to it. */
function addFadingPath(path: ReturnType<typeof fadingPath>, color: string, strokePx: number, dash: string) {
    const level = (i: number) => Math.round(path.alpha(i) * 10);
    let start = 0;
    for (let i = 1; i < path.samples.length; i++) {
        if (i < path.samples.length - 1 && level(i) === level(start)) continue;
        const alpha = Math.max(level(start), level(i)) * 10;
        const mixed = alpha >= 100 ? color : `color-mix(in srgb, ${color} ${alpha}%, transparent)`;
        if (alpha > 0) addPath(path.samples.slice(start, i + 1), mixed, strokePx, dash);
        start = i;
    }
}

/** A path in short pieces of `piece` samples, since Zdog sorts by depth shape by shape: each passes in front or behind on its own. */
function addPath(
    samples: HorizontalCoords[],
    color: string,
    strokePx: number,
    dashBelow: string,
    colorBelow = color,
    piece = SAMPLES_PER_HOUR,
) {
    for (const run of runsByHorizon(samples)) {
        for (let i = 0; i < run.samples.length - 1; i += piece) {
            const shape = new Shape({
                addTo: dynamic[run.up ? 1 : 0],
                path: run.samples.slice(i, i + piece + 1).map((s) => skyPoint(s)),
                closed: false,
                color: run.up ? color : colorBelow,
            });
            styled(shape, strokePx, run.up ? null : dashBelow);
        }
    }
}

/** The Moon's path over the lunation around the moment: the band its daily arcs sweep across the sky in a month. */
function lunationPath(jd: number, latitude: number, longitude: number) {
    const steps = Math.round((precise.moon.MEAN_SYNODIC_MONTH / 2) * 24 * LUNATION_SAMPLES_PER_HOUR);
    return Array.from({ length: 2 * steps + 1 }, (_, i) =>
        seen(
            precise.moon,
            precise.fromJulianDay(jd + (i - steps) / (24 * LUNATION_SAMPLES_PER_HOUR)),
            latitude,
            longitude,
        ),
    );
}

// Arrowheads along each path, pointing forward in time: one every 6 hours, starting at 3 in the morning.
const ARROW_EVERY = 6 * SAMPLES_PER_HOUR;
const ARROW_OFFSET = 3 * SAMPLES_PER_HOUR;

/** A flat arrowhead at sample `i`, lying in the dome's surface and pointing towards sample `i + 1`. */
function addArrow(samples: HorizontalCoords[], i: number, color: string) {
    const [sample, following] = [samples[i], samples[i + 1]];
    if (!sample || !following) return;
    const tip = skyPoint(sample);
    const next = skyPoint(following);
    const d = new Vector(next).subtract(tip);
    d.multiply(1 / d.magnitude());
    // Perpendicular to both the path and the radius: sideways within the dome's surface.
    const side = new Vector({
        x: d.y * tip.z - d.z * tip.y,
        y: d.z * tip.x - d.x * tip.z,
        z: d.x * tip.y - d.y * tip.x,
    });
    side.multiply(ARROWHEAD_PX.halfWidth / zoom / side.magnitude());
    const back = new Vector(tip).subtract(new Vector(d).multiply(ARROWHEAD_PX.length / zoom));
    const path = [tip, new Vector(back).add(side), new Vector(back).subtract(side)];
    styled(new Shape({ addTo: anchorFor(sample.altitude), path, fill: true, color }), 1);
}

function addDot(horizontal: HorizontalCoords, color: string, strokePx: number) {
    styled(new Shape({ addTo: anchorFor(horizontal.altitude), translate: skyPoint(horizontal), color }), strokePx);
}

// The Sun and the Moon are the same size here; the Sun is told apart by the same ring of dotted rays it wears in the
// locked views (SUN_SYMBOL), always square to the viewer (see frame()).
const BODY_DOT_PX = 2 * SUN_SYMBOL.radius;
const billboards: { yaw: Zdog.Anchor; face: Zdog.Anchor }[] = [];
// The Moon, lit from the Sun's direction, its phase following every turn of the scene (see zdogmoon.ts).
let moonPhase: ReturnType<typeof zdogMoon> | null = null;
let bodyPoints = { sun: { x: 0, y: 0, z: 1 }, moon: { x: 0, y: 0, z: 1 } };

function addSunRays(horizontal: HorizontalCoords) {
    const at = new Anchor({ addTo: anchorFor(horizontal.altitude), translate: skyPoint(horizontal) });
    const yaw = new Anchor({ addTo: at });
    const face = new Anchor({ addTo: yaw });
    billboards.push({ yaw, face });
    for (const path of sunRays()) styled(new Shape({ addTo: face, path, color: INK }), 1, "figure-sun-ray");
}

const shapeCounts = () => dynamic.map((anchor) => anchor.children.length);

// How far along its path, in scene units, a body hides what passes through it; the rest of the path keeps its true depth.
const BODY_REACH = 0.2 * R;

/** Sorts what was added since `counts` and lies at the body at `point` behind it, so a body stands in front of its own path there. */
function keepBehindBody(counts: number[], point: Zdog.VectorOptions, altitude: number) {
    const { x: bx = 0, y: by = 0, z: bz = 0 } = point;
    const body = new Anchor({ addTo: anchorFor(altitude), translate: point });
    dynamic.forEach((anchor, i) => {
        for (const child of anchor.children.slice(counts[i])) {
            if (child === body) continue;
            const shape = child as Zdog.Shape;
            const { x, y, z } = shape.translate;
            const near = (shape.path as Zdog.VectorOptions[]).some(
                (p) => Math.hypot(x + (p.x ?? 0) - bx, y + (p.y ?? 0) - by, z + (p.z ?? 0) - bz) < BODY_REACH,
            );
            if (!near) continue;
            const updateSortValue = shape.updateSortValue;
            shape.updateSortValue = () => {
                updateSortValue.call(shape);
                shape.sortValue = Math.min(shape.sortValue, body.renderOrigin.z - 1);
            };
        }
    });
}

function rebuildPaths() {
    const { jd, latitude, longitude } = state;
    placeHorizon();
    billboards.length = 0;
    for (const anchor of dynamic) {
        for (const child of [...anchor.children]) {
            dashes.delete(child);
            child.remove();
        }
    }
    // Both paths are drawn around the moment and fade out at their ends, so they move along with the bodies. The
    // Moon's does not close: it moves on by some 13 degrees a day and winds on as a spiral, a day either
    // way, fading from the Moon itself. The Sun's nearly closes after a day: half a day either way, the last hour
    // at either end fading, so its two ends meet without overlapping.
    const time = precise.fromJulianDay(jd);
    const moonNow = seen(precise.moon, time, latitude, longitude);
    const sunNow = seen(precise.sun, time, latitude, longitude);
    bodyPoints = { sun: skyPoint(sunNow), moon: skyPoint(moonNow) };
    const addArrows = (path: ReturnType<typeof fadingPath>, color: string) => {
        for (let i = 0; i < path.samples.length - 1; i++) {
            const alpha = path.alpha(i);
            if (!path.arrow(i) || alpha < 0.2) continue;
            addArrow(
                path.samples,
                i,
                alpha >= 1 ? color : `color-mix(in srgb, ${color} ${Math.round(alpha * 100)}%, transparent)`,
            );
        }
    };
    const band = (alpha: number) => `color-mix(in srgb, ${MUTED} ${alpha}%, transparent)`;
    const beforeMoon = shapeCounts();
    const lunation = lunationPath(jd, latitude, longitude);
    addPath(lunation, band(LUNATION_ALPHA.above), 0.75, DASHED, band(LUNATION_ALPHA.below), LUNATION_PIECE);
    const moon = fadingPath(precise.moon, jd, latitude, longitude, MOON_SPAN_HOURS, MOON_FADE_HOURS);
    addFadingPath(moon, MUTED, 1, DASHED);
    addArrows(moon, MUTED);
    keepBehindBody(beforeMoon, bodyPoints.moon, moonNow.altitude);
    const beforeSun = shapeCounts();
    const sun = fadingPath(precise.sun, jd, latitude, longitude, SUN_SPAN_HOURS, SUN_FADE_HOURS);
    addFadingPath(sun, INK, 1.5, DOTTED);
    addArrows(sun, INK);
    // The Sun's hour dots on whole hours of the day it is drawn for, where it is up.
    sun.samples.forEach((sample, i) => {
        if (sun.hour(i) && sun.alpha(i) >= 1 && sample.altitude >= horizon) addDot(sample, INK, 4);
    });
    keepBehindBody(beforeSun, bodyPoints.sun, sunNow.altitude);
    moonPhase = zdogMoon(anchorFor(moonNow.altitude), bodyPoints.moon);
    styled(
        zdogSun(anchorFor(sunNow.altitude), skyPoint(sunNow)),
        BODY_DOT_PX,
        // It glows below the horizon too, the translucent ground laid over it like over everything down there.
        "figure-sun-glow",
    );
    addSunRays(sunNow);
}

function renderAnalemma() {
    const { jd, latitude, longitude } = state;
    const today = seen(precise.sun, precise.fromJulianDay(jd), latitude, longitude);
    // Seen along the vertical circle through today's Sun, smooth past the zenith (see alongVerticalCircle).
    const project = (horizontal: HorizontalCoords) => alongVerticalCircle(horizontal, today.azimuth);
    const points: { day: number; firstOfMonth: boolean; x: number; y: number }[] = [];
    for (let day = -ANALEMMA_DAYS; day <= ANALEMMA_DAYS; day++) {
        const sun = seen(precise.sun, precise.fromJulianDay(jd + day), latitude, longitude);
        const firstOfMonth = precise.dateFromJulianDay(jd + day).getUTCDate() === 1;
        points.push({ day, firstOfMonth, ...project(sun) });
    }
    // A fixed scale, so analemmas from different places compare directly, always centered on the analemma, so it glides
    // rather than jumps as the moment and place change. The viewBox is fitted into the panel keeping its aspect ratio, so
    // the larger scale applies.
    const height = analemmaSvg.clientWidth > analemmaSvg.clientHeight ? ANALEMMA_HEIGHT_WIDE : ANALEMMA_HEIGHT;
    const unitsPerPx = Math.max(
        (2 * ANALEMMA_HALF_WIDTH) / (analemmaSvg.clientWidth || 1),
        height / (analemmaSvg.clientHeight || 1),
    );
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const centerX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const centerY = (Math.min(...ys) + Math.max(...ys)) / 2;
    const [x0, y0] = [centerX - ANALEMMA_HALF_WIDTH, centerY - height / 2];
    analemmaSvg.setAttribute("viewBox", `${x0} ${y0} ${2 * ANALEMMA_HALF_WIDTH} ${height}`);

    const f = (n: number) => n.toFixed(3);
    // The panel may be wider than the viewBox's aspect ratio, so the ground and lines reach well past it.
    const [left, right] = [centerX - 1000, centerX + 1000];
    // The visible horizon, as low under the horizontal as the dip.
    const horizonY = -horizon;
    let svg = `<rect x="${f(left)}" y="${f(horizonY)}" width="${f(right - left)}" height="1090" class="figure-ground"/>`;
    // The panel's own left edge, not the far end of the ground rectangle, is where the altitude labels belong.
    const visibleLeft = centerX - ((analemmaSvg.clientWidth || 1) / 2) * unitsPerPx;
    // Past the zenith the altitude falls again, on the far side of the sky, and past the nadir it rises again.
    // A line whose label would be cut by the panel's top or bottom edge is left out.
    const reach = ((analemmaSvg.clientHeight || 1) / 2 - 10) * unitsPerPx;
    for (const angle of [-150, -120, -90, -60, -30, 30, 60, 90, 120, 150]) {
        if (Math.abs(-angle - centerY) > reach) continue;
        const altitude = angle > 90 ? 180 - angle : angle < -90 ? -180 - angle : angle;
        svg += gridLine(-angle, visibleLeft, right, `${altitude}°`, unitsPerPx);
    }
    svg += `<line x1="${f(left)}" y1="${f(horizonY)}" x2="${f(right)}" y2="${f(horizonY)}" class="figure-horizon"/>`;
    // The compass directions on the horizon, where the x axis is plain azimuth (cos 0 = 1), relative to today's; only
    // those that fit whole into the panel, which shows its width in pixels times unitsPerPx.
    const labelReach = ((analemmaSvg.clientWidth || 1) / 2 - 12) * unitsPerPx;
    COMPASS.forEach((label, i) => {
        const x = ((i * 45 - today.azimuth + 540) % 360) - 180;
        if (Math.abs(x - centerX) < labelReach)
            svg += svgText(x, labelAboveY(horizonY, unitsPerPx), label, "figure-label");
    });
    svg += `<polyline points="${points.map((p) => `${f(p.x)},${f(p.y)}`).join(" ")}" class="analemma-line"/>`;
    // A dot on the 1st of every month: fixed on the curve while the Sun moves along it, and their spacing shows its pace.
    for (const p of points) {
        if (!p.firstOfMonth) continue;
        svg += `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="0.9" class="analemma-tick"/>`;
    }
    svg += sunSymbol(0, -today.altitude, unitsPerPx);
    drawSvg(analemmaSvg, svg, unitsPerPx);
    analemmaNote.textContent = points.every((p) => p.y > horizonY) ? ", below the horizon at this hour" : "";
}

// Where the analemma panel covers the scene, in scene coordinates: the compass labels that fall behind it are left
// out, since the horizon they belong to is hidden there and they would read as floating free. Measured on resize
// only, not per frame.
type Box = { left: number; top: number; right: number; bottom: number };
let panelBox: Box | null = null;
// The analemma's frame alone, without its caption, where the leader to the Sun starts; none where it stands below.
let frameBox: Box | null = null;
const sunLeader = find<SVGPathElement>(".dome-leader > path", frameEl);
function measurePanel() {
    const scene = frameEl.getBoundingClientRect();
    const within = (box: DOMRect) => ({
        left: box.left - scene.left,
        top: box.top - scene.top,
        right: box.right - scene.left,
        bottom: box.bottom - scene.top,
    });
    panelBox = within(analemmaPanel.getBoundingClientRect());
    const svgBox = analemmaSvg.getBoundingClientRect();
    frameBox = svgBox.top < scene.bottom && svgBox.left > scene.left ? within(svgBox) : null;
}

function placeCompass() {
    for (const { label, point } of compassLabels) {
        const p = new Vector(point).rotate(rotation);
        const reach = Math.hypot(p.x, p.y) || 1;
        const [x, y] = [
            stageWidth / 2 + p.x * zoom + (p.x / reach) * COMPASS_LABEL_GAP_PX,
            stageHeight / 2 + centerShiftPx + p.y * zoom + (p.y / reach) * COMPASS_LABEL_GAP_PX,
        ];
        const covered = panelBox && x > panelBox.left && x < panelBox.right && y > panelBox.top && y < panelBox.bottom;
        label.style.left = `${x}px`;
        label.style.top = `${y}px`;
        label.style.visibility = covered ? "hidden" : "visible";
        label.style.opacity = p.z < 0 ? "0.45" : "1";
    }
    const sun = new Vector(bodyPoints.sun).rotate(rotation);
    const sunAt: [number, number] = [stageWidth / 2 + sun.x * zoom, stageHeight / 2 + centerShiftPx + sun.y * zoom];
    if (frameBox) leader(sunLeader, frameBox, sunAt, SUN_SYMBOL.radius + SUN_SYMBOL.gap + SUN_SYMBOL.length + 4);
    else sunLeader.setAttribute("d", "");
    for (const { label, point } of enuLabels) {
        const p = new Vector(point).rotate(rotation);
        const reach = Math.hypot(p.x, p.y) || 1;
        label.style.left = `${stageWidth / 2 + p.x * zoom + (p.x / reach) * ENU_LABEL_GAP_PX}px`;
        label.style.top = `${stageHeight / 2 + centerShiftPx + p.y * zoom + (p.y / reach) * ENU_LABEL_GAP_PX}px`;
    }
}

let dragFrom: { x: number; y: number } | null = null;
frameEl.addEventListener("pointerdown", (event) => {
    // Not over the analemma, which floats on top of the dome.
    if (event.target instanceof Element && event.target.closest(".analemma-panel")) return;
    dragFrom = { x: event.clientX, y: event.clientY };
    frameEl.setPointerCapture(event.pointerId);
});
frameEl.addEventListener("pointermove", (event) => {
    if (!dragFrom) return;
    rotation.y -= (event.clientX - dragFrom.x) * DRAG_RADIANS_PER_PX;
    rotation.x = Math.min(
        TILT_MAX,
        Math.max(TILT_MIN, rotation.x - (event.clientY - dragFrom.y) * DRAG_RADIANS_PER_PX),
    );
    dragFrom = { x: event.clientX, y: event.clientY };
    requestFrame();
});
frameEl.addEventListener("pointerup", () => {
    dragFrom = null;
});

function frame() {
    turnEnuHeads();
    moonPhase?.update(bodyPoints.sun, bodyPoints.moon, rotation, zoom);
    // Undoing the scene's rotation, outermost turn first, leaves these anchors facing the viewer; the scale makes
    // their own units screen pixels.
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
    placeCompass();
}

// Drawn only when something changed: a drag, a resize or the moment and place.
const requestFrame = onDemand(frame);

function update() {
    rebuildPaths();
    renderAnalemma();
    requestFrame();
}

// The paths and the analemma only while the figure is on screen.
onChange(onDemand(update, frameEl));
// The analemma's text keeps the page's small size in screen pixels, so a resized panel redraws it, and the compass
// labels find out where the panel now covers the scene.
new ResizeObserver(() => {
    renderAnalemma();
    measurePanel();
    requestFrame();
}).observe(analemmaSvg);
// The arrowheads are sized in screen pixels, so a new size rebuilds the paths they sit on.
new ResizeObserver(update).observe(frameEl);
update();
