import type { HorizontalCoords } from "@himmelszelt/sternzeit";
import * as precise from "@himmelszelt/sternzeit";
import Zdog from "zdog";
import { find } from "../dom";
import { onDemand } from "../frame";
import { leader } from "../inset";
import {
    apparentHorizontal,
    COMPASS,
    drawSvg,
    gridLine,
    labelAboveY,
    moonSymbol,
    SUN_SYMBOL,
    sunInViewFrame,
    sunSymbol,
    svgText,
    sunRays as symbolRays,
    themeColor,
    themeColors,
    visibleHorizonAltitude,
} from "./figure";
import { arrowAround, offPanelArrowSvg } from "./offpanel";
import { ephemerisDay, onChange, state } from "./state";
import { zdogMoon, zdogSun } from "./zdogmoon";
import { clockOffsetMs } from "./zone";

const { Illustration, Anchor, Shape, Ellipse, Vector } = Zdog;
const DEG = precise.DEG_TO_RAD;

// Schematic, not to scale: sizes/distances chosen for visibility, not physical proportion. MOON_DIST/
// SUN_DIST aren't simply EARTH_R*2 scaled: the whole scene auto-zooms to fit the viewport (see
// Illustration's onResize below), so a uniform scale-up of every constant would render identically after
// that zoom. Instead these keep the same clearance gaps as before EARTH_R doubled, so Earth reads as
// bigger relative to the sun/moon, not just bigger in an auto-zoom-canceled absolute sense.
const EARTH_R = 90;
// Narrower gap than a strict distance scale would give (moon:sun is really ~1:390): keeps the sun where
// it was and brings the moon closer to it, still clearly nearer but not as separated as before.
const MOON_DIST = 235;
const SUN_DIST = 340;

// Room past the Sun's orbit for its symbol, in scene units.
const ORBIT_MARGIN = 32;

const KM_TO_SCENE = EARTH_R / precise.earth.MEAN_RADIUS_KM;
// The air drawn as a shell of uniform density, as thick as the Rayleigh scale height, 7.994 km (Nishita et al. 1993).
const ATMOSPHERE_SHELL_DIAMETER = 2 * (EARTH_R + 7.994 * KM_TO_SCENE);
const PAGE_ACCENT = themeColor("--accent");
// Every stroke that was plain black on the old light page: the site's text color, so the scene follows the theme.
const INK = themeColor("--text");
// The Moon's orbit: muted gray, as the Moon was before it was drawn lit.
const MOON_INK = themeColor("--muted");

type Point = { x: number; y: number; z: number };

function v(x: number, y: number, z: number): Point {
    return { x, y, z };
}
function vScale(a: Point, s: number) {
    return v(a.x * s, a.y * s, a.z * s);
}

// Earth-centered equatorial frame: RA=0/dec=0 is the +X axis, the celestial equator is the XZ plane,
// +dec is -Y (Zdog is screen-convention y-down, so "up"/north is negative y), and RA 90° is -Z: with Zdog's +Z
// towards the viewer and y down, that keeps the frame right-handed on screen, so Earth turns counterclockwise as
// seen from the north and the Sun crosses the sky from east to west. Used for every body
// (sun/moon apparentPosition) and, via siderealTime + longitude standing in for RA, for points on Earth's
// own surface, so a ground point's position here rotates in sync with the sky exactly as it does in reality.
function sphericalToVector(raDeg: number, decDeg: number, radius: number) {
    const ra = raDeg * DEG;
    const dec = decDeg * DEG;
    return v(radius * Math.cos(dec) * Math.cos(ra), -radius * Math.sin(dec), -radius * Math.cos(dec) * Math.sin(ra));
}

// A circle's default normal is its local +Z (see equatorRing's rotate:{x:PI/2} comment above); this finds
// the rotate.x/rotate.y that points that normal at `dir` (any unit vector). Derived by inverting Zdog's own
// rotateY-then-rotateX rotation chain (rotateZ, then rotateY, then rotateX; see Vector.prototype.rotate in
// node_modules/zdog/dist/zdog.dist.js) applied to (0,0,1): the result is (-sin(ry), -cos(ry)*sin(rx),
// cos(ry)*cos(rx)); solved for rx/ry given a target. The twist around the normal (the remaining free
// parameter) doesn't matter since a circle is rotationally symmetric about it.
function rotateToFace(dir: Point) {
    return { x: Math.atan2(-dir.y, dir.z), y: Math.asin(-dir.x), z: 0 };
}

// A camera-facing (billboarded) circle: rather than a fixed world-space normal like rotateToFace targets,
// this one needs to always present +Z in *screen* space, i.e. counter whatever the scene's own rotX/rotY
// currently are. Derived by working out what local normal, once carried through the scene's own
// rotateY(rotY)-then-rotateX(rotX) (illustration.rotate below), lands back on screen-facing (0,0,1): that
// target is (cos(rotX)*sin(rotY), sin(rotX), cos(rotX)*cos(rotY)), fed into rotateToFace like any other
// target direction (a circle's own twist around its normal still doesn't matter, so this reuses it as-is).
function billboardRotate(rotX: number, rotY: number) {
    const cx = Math.cos(rotX);
    return rotateToFace(v(cx * Math.sin(rotY), Math.sin(rotX), cx * Math.cos(rotY)));
}

// The stage's size, for the annotations laid over it.
let stageWidth = 0;
let stageHeight = 0;

const illustration = new Illustration({
    element: "#stage",
    zoom: 1,
    resize: true,
    // setSizeSvg() computes the viewBox from `zoom` before this callback runs, so a plain assignment here
    // would leave a stale viewBox until the next resize; setSize() re-derives it with the new zoom. Uses
    // `this` (Zdog calls it as this.onResize(...)) rather than closing over `illustration`: onResize fires
    // synchronously during the `new Illustration(...)` call below, before that const binding exists.
    onResize: function (width: number, height: number) {
        stageWidth = width;
        stageHeight = height;
        // Most of the Sun's orbit in view: about as wide as the stage, as tall as a wide stage allows.
        this.zoom = Math.min(width * 0.52, height * 0.9) / (SUN_DIST + ORBIT_MARGIN);
        this.setSize(width, height);
    },
});

// Earth is shown implicitly, not as a drawn sphere/grid: just the two circles that pass through the
// observer (their latitude ring and their meridian), crossing exactly at the observer marker. Both
// orientations are fixed (lat rings always have plane-normal Y, meridians always contain the Y axis, see
// sphericalToVector's comment); only diameter/translate/rotate change per frame to track lat/long.
const earthAnchor = new Anchor({ addTo: illustration });
// Three-tier line-style scheme, tracking how far a line is from "the answer": dotted = fixed reference,
// independent of both JD and location (equator, rotation axis, ecliptic pole below); dashed = construction
// lines derived from the inputs but not themselves the result (the observer's lat/long rings); solid = the
// actual current fact the rest exists to locate (the radius line + observer marker). Zdog has no dashed
// strokes, so the patterns are classes from global.css, set in frame().
const equatorRing = new Ellipse({
    addTo: earthAnchor,
    diameter: 2 * EARTH_R,
    rotate: { x: Math.PI / 2 },
    color: INK,
    stroke: 1,
    fill: false,
});
// The rotation axis reaches past the globe at both poles, the way a globe's spindle does: it is the one line here
// that is a real axis rather than a circle drawn on Earth, and the overhang says so at a glance.
const AXIS_OVERHANG = 1.5;
const axisLine = new Shape({
    addTo: earthAnchor,
    path: [v(0, -AXIS_OVERHANG * EARTH_R, 0), v(0, AXIS_OVERHANG * EARTH_R, 0)],
    stroke: 1,
    color: INK,
});
// Which way Earth turns, as an arrow curving around the axis above the north pole, clear of the globe itself: west
// to east, carrying every point on the surface towards increasing right ascension (+X towards -Z here). Built from
// right ascension 0 and turned to the observer's meridian each frame (see frame), so it tracks the rotation itself. Solid, not
// dotted like the references it circles: it is one mark to be read as a whole, and small enough that dots would
// leave little of it.
const SPIN_RING_RADIUS = 0.25 * EARTH_R;
const SPIN_RING_Y = -1.3 * EARTH_R;
const SPIN_ARC_DEG = 280;
const SPIN_SEGMENTS = 28;
const SPIN_HEAD_DEG = 16;
const SPIN_HEAD_HALF_WIDTH = 0.05 * EARTH_R;
const spinPoint = (deg: number, radius = SPIN_RING_RADIUS) =>
    v(radius * Math.cos(deg * DEG), SPIN_RING_Y, -radius * Math.sin(deg * DEG));
const spinArc = new Shape({
    addTo: earthAnchor,
    path: Array.from({ length: SPIN_SEGMENTS + 1 }, (_, i) => spinPoint((i / SPIN_SEGMENTS) * SPIN_ARC_DEG)),
    closed: false,
    stroke: 1,
    fill: false,
    color: INK,
});
// The head sits at the end of the arc, its tip a little further along it, its base spanning the ring's width.
const spinHead = new Shape({
    addTo: earthAnchor,
    path: [
        spinPoint(SPIN_ARC_DEG + SPIN_HEAD_DEG),
        spinPoint(SPIN_ARC_DEG, SPIN_RING_RADIUS + SPIN_HEAD_HALF_WIDTH),
        spinPoint(SPIN_ARC_DEG, SPIN_RING_RADIUS - SPIN_HEAD_HALF_WIDTH),
    ],
    closed: true,
    fill: true,
    stroke: 0.5,
    color: INK,
});
// The observer's own latitude/meridian rings: where they are right now.
const latitudeRing = new Ellipse({
    addTo: earthAnchor,
    diameter: 2 * EARTH_R,
    rotate: { x: Math.PI / 2 },
    color: INK,
    stroke: 1,
    fill: false,
});
const meridianRing = new Ellipse({ addTo: earthAnchor, diameter: 2 * EARTH_R, color: INK, stroke: 1, fill: false });
// The radius from center to the observer: the concrete result, solid.
const radiusLine = new Shape({ addTo: earthAnchor, path: [v(0, 0, 0), v(0, 0, 0)], stroke: 1, color: INK });
// Earth's center, so the radius line has a visible point of origin to read from.
new Shape({ addTo: earthAnchor, stroke: 3, color: INK });
// The two rings cross at two antipodal points; this marks which one is actually the observer.
const observerMarker = new Shape({ addTo: earthAnchor, stroke: 7, color: INK, translate: { z: 0.1 } });
// Ecliptic pole: the celestial pole (the solid vertical axis) rotated by the true obliquity about the X axis (the
// vernal equinox, our +X axis, is the ascending node of one plane on the other). Only the true one: the mean
// obliquity differs by the nutation, a few arcseconds, and would just draw on top of it.
const trueEclipticAxis = new Shape({ addTo: earthAnchor, path: [v(0, 0, 0), v(0, 0, 0)], stroke: 1, color: INK });
// The tilt itself, as a swept arc from the celestial pole to the true ecliptic pole, rather than a straight
// chord between them: a curve reads as "this many degrees of angle" more directly than a line does. Both
// axes extend through the origin in both directions (north and south pole), so the arc is mirrored too:
// trueObliquityArc for the north side, trueObliquityArcSouth for the (identical, negated) south side.
const trueObliquityArc = new Shape({ addTo: earthAnchor, path: [v(0, 0, 0)], closed: false, stroke: 1, color: INK });
const trueObliquityArcSouth = new Shape({
    addTo: earthAnchor,
    path: [v(0, 0, 0)],
    closed: false,
    stroke: 1,
    color: INK,
});
// Longitude nutation: the true equinox (where RA is actually measured from right now) wanders a little
// from the mean/fixed one (our +X axis) within the equatorial plane; marked on the equator ring's surface.
const longitudeNutationLine = new Shape({
    addTo: earthAnchor,
    path: [v(0, 0, 0), v(0, 0, 0)],
    stroke: 1,
    color: INK,
});
const trueEquinoxDot = new Shape({ addTo: earthAnchor, stroke: 3, color: INK });
// The celestial equator: Earth's equator carried out onto the sky, as large as the Sun's orbit, so the two great circles
// cross where they do, at the equinoxes. Dotted, a fixed reference like the equator it extends.
const celestialEquator = new Ellipse({
    addTo: earthAnchor,
    diameter: 2 * SUN_DIST,
    rotate: { x: Math.PI / 2 },
    color: INK,
    stroke: 1,
    fill: false,
});
// Earth's (equivalently, from here, the sun's apparent) orbital ellipse, real eccentricity (~0.0167), so
// this will read as very nearly circular, which is itself the honest answer. Centered on Earth rather than
// offset to the correct focus: that needs the orbit's orientation (longitude of perihelion), which nothing
// in this codebase computes, so this shows the shape/flatness, not the correct sun-at-focus positioning.
const orbitEllipse = new Ellipse({
    addTo: earthAnchor,
    rotate: { x: Math.PI / 2 },
    color: INK,
    stroke: 1,
    fill: false,
});
// The Moon's orbit, dimmed: where it stands over the sidereal month around the moment, a day's 13 degrees a step at a
// time, at the schematic distance the Moon is drawn at. Rebuilt only when the moment changes.
const MOON_ORBIT_DAYS = 27.321661;
const MOON_ORBIT_SAMPLES = 120;
const moonOrbit = new Shape({ addTo: earthAnchor, path: [v(0, 0, 0)], closed: false, stroke: 1, color: MOON_INK });
let moonOrbitJd = Number.NaN;
function updateMoonOrbit(jd: number) {
    if (jd === moonOrbitJd) return;
    moonOrbitJd = jd;
    moonOrbit.path = Array.from({ length: MOON_ORBIT_SAMPLES + 1 }, (_, i) => {
        const at = precise.moon.apparentPosition(ephemerisDay(jd + (i / MOON_ORBIT_SAMPLES - 0.5) * MOON_ORBIT_DAYS));
        return sphericalToVector(at.rightAscension, at.declination, MOON_DIST);
    });
    moonOrbit.updatePath();
}
// The atmosphere shell as a constant, always-on presence, layered on top of everything else: a single
// billboarded circle (see billboardRotate) at the atmosphere's outer radius, rather than three fixed
// wireframe rings, so it always reads as a clean full disc regardless of how the scene is rotated. No
// view-distance-through-atmosphere ray visualization: that distance is too small a fraction of EARTH_R to
// read at this scene's scale.
const atmosphereShell = new Ellipse({
    addTo: earthAnchor,
    diameter: ATMOSPHERE_SHELL_DIAMETER,
    color: PAGE_ACCENT,
    stroke: 1,
    fill: false,
});

// Orthographic, the scene has no perspective to tell front from back, so the circles and axes through Earth are each
// drawn twice: the part in front of Earth's center as it is, the part behind it faint (see .line-behind). The shapes
// above only hold the geometry, hidden; their halves are split anew every frame, since what is in front depends on
// the view. Zdog draws a one-point path as a dot, so a half with nothing in it is hidden instead.
const RING_SEGMENTS = 96;
const inDepth = (source: Zdog.Shape, closed: boolean) => {
    source.visible = false;
    const half = () =>
        new Shape({
            addTo: earthAnchor,
            path: [v(0, 0, 0)],
            closed: false,
            stroke: source.stroke || false,
            color: source.color || INK,
        });
    return { source, closed, front: half(), back: half() };
};
const depthLines = [
    inDepth(equatorRing, true),
    inDepth(latitudeRing, true),
    inDepth(meridianRing, true),
    inDepth(orbitEllipse, true),
    inDepth(celestialEquator, true),
    inDepth(moonOrbit, false),
    inDepth(axisLine, false),
    inDepth(trueEclipticAxis, false),
    inDepth(trueObliquityArc, false),
    inDepth(trueObliquityArcSouth, false),
    inDepth(radiusLine, false),
];
const depthOf = (source: Zdog.Shape) => depthLines.find((line) => line.source === source);

// The source's points in Earth's frame: an ellipse sampled around, a shape's own path, both turned and moved as Zdog
// turns and moves them.
function sourcePoints(source: Zdog.Shape) {
    const local: Zdog.VectorOptions[] =
        source instanceof Ellipse
            ? Array.from({ length: RING_SEGMENTS }, (_, i) => {
                  const t = (i / RING_SEGMENTS) * 2 * Math.PI;
                  const [w, h] = [source.width ?? source.diameter, source.height ?? source.diameter];
                  return { x: (w / 2) * Math.cos(t), y: (h / 2) * Math.sin(t) };
              })
            : (source.path as Zdog.VectorOptions[]);
    return local.map((point) => new Vector(point).rotate(source.rotate).add(source.translate));
}

// Splits each line where it passes Earth's center in depth, a crossing point interpolated between the two either side.
function splitInDepth(view: Zdog.Vector) {
    for (const { source, closed, front, back } of depthLines) {
        const points = sourcePoints(source);
        if (closed) points.push(...points.slice(0, 1));
        const depth = points.map((point) => point.copy().rotate(view).z);
        const paths: Record<"front" | "back", Zdog.PathCommand[]> = { front: [], back: [] };
        let side: "front" | "back" | null = null;
        points.forEach((point, i) => {
            const here = (depth[i] ?? 0) >= 0 ? "front" : "back";
            if (side === null) paths[here].push({ move: point });
            else if (here !== side) {
                const [before = 0, now = 0] = [depth[i - 1], depth[i]];
                const crossing = (points[i - 1] ?? point).copy().lerp(point, before / (before - now));
                paths[side].push({ line: crossing });
                paths[here].push({ move: crossing });
            }
            if (side !== null) paths[here].push({ line: point });
            side = here;
        });
        for (const [shape, path] of [
            [front, paths.front],
            [back, paths.back],
        ] as const) {
            shape.visible = path.length > 1;
            if (shape.visible) {
                shape.path = path;
                shape.updatePath();
            }
        }
    }
}

// The Sun and the Moon as in the sun path diagram (see SUN_SYMBOL), in screen pixels whatever the zoom: the Sun a filled
// dot with its ring of dotted rays, turned square to the viewer in frame(); the Moon as the camera sees it lit (see
// zdogmoon.ts).
const sunAnchor = new Anchor({ addTo: illustration });
const sunDisc = zdogSun(sunAnchor);
const sunRays = symbolRays().map(
    () => new Shape({ addTo: sunAnchor, path: [v(0, 0, 0), v(0, 0, 0)], stroke: 1, color: INK }),
);
const moonAnchor = new Anchor({ addTo: illustration });
const moon = zdogMoon(moonAnchor);

// Two small, flat (never rotated), transparent panels overlaid on the main scene, each locked to one body: plain azimuth
// across and altitude up, as in a sun path diagram, centered on the body's azimuth, so the altitude lines, the compass
// points and the paths all read alike; the horizon and the other body move around it. Units are degrees.
const altAz = ({ azimuth, altitude }: HorizontalCoords, azimuth0: number) => ({
    x: ((azimuth - azimuth0 + 540) % 360) - 180,
    y: -altitude,
});
const ALTAZ_FIELD_OF_VIEW_DEG = 120;
const ALTAZ_GRID_ANGLES = [-90, -60, -30, 30, 60, 90];
// The arrow towards the other body sits on a circle around the center, half the panel across.
const ALTAZ_ARROW_RADIUS = ALTAZ_FIELD_OF_VIEW_DEG / 4;

// A fixed per-species look, regardless of anchor/other role: the sun is a white disc plus rays, the moon carries its
// phase, lit towards wherever the sun stands in the same panel.
type Flat = { x: number; y: number };

function altAzBody(
    point: Flat,
    isSun: boolean,
    unitsPerPx: number,
    towardsSun = { x: 0, y: 0 },
    lit = 0,
    earthshine = 0,
    moonToSun = 1,
) {
    if (isSun) return sunSymbol(point.x, point.y, unitsPerPx);
    // Enlarged like the Sun's symbol, but in proportion to it: the Moon's apparent diameter over the Sun's.
    const radius = SUN_SYMBOL.radius * unitsPerPx * moonToSun;
    return moonSymbol(point.x, point.y, radius, lit, towardsSun.x, towardsSun.y, earthshine);
}

function makeAltAzPanel(elementSelector: string, anchorIsSun: boolean) {
    const element = find<SVGSVGElement>(elementSelector);
    return { element, anchorIsSun, drawn: "" };
}
const sunView = makeAltAzPanel("#sunView", true);
const moonView = makeAltAzPanel("#moonView", false);

// The locked views show sunrise and sunset to the second: each body at its apparent altitude, the horizon line at the
// visible horizon's, below the horizontal by the dip at the observer's height.
const seen = (h: HorizontalCoords) => apparentHorizontal(h, state.heightM);

// The bodies' paths across the sky, dimmed, twelve hours either way of the moment: a line in ten-minute steps and a
// dot on every whole hour of the chosen clock. Computed once per moment and place, and shared by both panels.
const PATH_HOURS = 12;
const PATH_STEP_MIN = 10;
// Each point with how strongly it shows: the Moon's path fades out over the last hour at either end, where it stops
// rather than closes, as the Moon has moved on by half a day's 13 degrees.
type PathPoint = { at: HorizontalCoords; alpha: number };
type Path = { line: PathPoint[]; hours: PathPoint[] };
const PATH_FADE_MIN = 60;
let pathsKey = "";
let paths: { sun: Path; moon: Path } = { sun: { line: [], hours: [] }, moon: { line: [], hours: [] } };

function dayPaths() {
    const key = [state.jd, state.latitude, state.longitude, state.heightM, state.timeZone].join();
    if (key === pathsKey) return paths;
    pathsKey = key;
    const now = precise.dateFromJulianDay(state.jd).getTime();
    const sun: Path = { line: [], hours: [] };
    const moon: Path = { line: [], hours: [] };
    const fade = (minute: number) => Math.min(1, Math.max(0, (PATH_HOURS * 60 - Math.abs(minute)) / PATH_FADE_MIN));
    const add = (into: "line" | "hours", ms: number) => {
        const time = precise.fromJulianDay(precise.julianDayFromDate(new Date(ms)));
        sun[into].push({ at: seen(precise.sun.horizontalPosition(time, state)), alpha: 1 });
        moon[into].push({ at: seen(precise.moon.horizontalPosition(time, state)), alpha: fade((ms - now) / 60_000) });
    };
    for (let minute = -PATH_HOURS * 60; minute <= PATH_HOURS * 60; minute += PATH_STEP_MIN)
        add("line", now + minute * 60_000);
    const HOUR_MS = 3_600_000;
    const offset = clockOffsetMs(new Date(now));
    const first = Math.ceil((now - PATH_HOURS * HOUR_MS + offset) / HOUR_MS) * HOUR_MS - offset;
    for (let ms = first; ms <= now + PATH_HOURS * HOUR_MS; ms += HOUR_MS) add("hours", ms);
    paths = { sun, moon };
    return paths;
}

/** A path in a locked panel: broken wherever the projection wraps around behind the observer, faded where it fades. */
function pathSvg(path: Path, azimuth0: number, cls: string, other = false) {
    const faint = other ? " altaz-path-other" : "";
    const f = (n: number) => n.toFixed(2);
    const fading = (alpha: number) => (alpha < 1 ? ` style="opacity: ${alpha.toFixed(2)}"` : "");
    let svg = "";
    let run: Flat[] = [];
    const flush = () => {
        if (run.length > 1)
            svg += `<polyline points="${run.map((p) => `${f(p.x)},${f(p.y)}`).join(" ")}" class="${cls}${faint}"/>`;
        run = [];
    };
    let last: PathPoint | null = null;
    for (const point of path.line) {
        const [from, to] = [last ? altAz(last.at, azimuth0) : null, altAz(point.at, azimuth0)];
        const wraps = from && (Math.abs(to.x - from.x) > 90 || Math.abs(to.y - from.y) > 90);
        const alpha = Math.min(point.alpha, last?.alpha ?? 1);
        if (wraps || alpha < 1) flush();
        if (from && !wraps && alpha < 1 && alpha > 0)
            svg += `<polyline points="${f(from.x)},${f(from.y)} ${f(to.x)},${f(to.y)}" class="${cls}${faint}"${fading(alpha)}/>`;
        if (point.alpha >= 1) run.push(to);
        last = point;
    }
    flush();
    for (const { at, alpha } of path.hours) {
        if (alpha <= 0) continue;
        const point = altAz(at, azimuth0);
        svg += `<circle cx="${f(point.x)}" cy="${f(point.y)}" r="0.9" class="${cls}-hour${faint}"${fading(alpha)}/>`;
    }
    return svg;
}

// An arrowhead's size in screen pixels, drawn like the path's hour dots.
const PATH_HEAD_LENGTH_PX = 7.5;
const PATH_HEAD_HALF_WIDTH_PX = 3.75;
const PATH_HEAD_INSET_PX = 4;

/**
 * Where the path of a body outside the panel leaves the panel closest to it along the path, as the points of an
 * arrowhead there pointing on towards the body, or null when the path never comes into view.
 */
function pathHead(path: Path, azimuth0: number, center: Flat, half: number, unitsPerPx: number) {
    const inset = half - PATH_HEAD_INSET_PX * unitsPerPx;
    const points = path.line.map((p) => altAz(p.at, azimuth0));
    const inside = (p: Flat | undefined) => !!p && Math.abs(p.x - center.x) < inset && Math.abs(p.y - center.y) < inset;
    const now = Math.floor(points.length / 2);
    for (let step = 1; step < now; step++) {
        for (const i of [now - step, now + step]) {
            const [at, toward] = [points[i], points[i < now ? i + 1 : i - 1]];
            if (!inside(at) || !at || !toward || (path.line[i]?.alpha ?? 0) <= 0) continue;
            const length = Math.hypot(toward.x - at.x, toward.y - at.y);
            if (length === 0 || length > 90) continue;
            const [ux, uy] = [(toward.x - at.x) / length, (toward.y - at.y) / length];
            const [bx, by] = [
                at.x - ux * PATH_HEAD_LENGTH_PX * unitsPerPx,
                at.y - uy * PATH_HEAD_LENGTH_PX * unitsPerPx,
            ];
            const [sx, sy] = [-uy * PATH_HEAD_HALF_WIDTH_PX * unitsPerPx, ux * PATH_HEAD_HALF_WIDTH_PX * unitsPerPx];
            const f = (n: number) => n.toFixed(2);
            return `${f(at.x)},${f(at.y)} ${f(bx + sx)},${f(by + sy)} ${f(bx - sx)},${f(by - sy)}`;
        }
    }
    return null;
}

function updateAltAzPanel(
    panel: ReturnType<typeof makeAltAzPanel>,
    anchorHorizontal: HorizontalCoords,
    otherHorizontal: HorizontalCoords,
    lit: number,
    earthshine: number,
    towardsSun: Flat,
    moonToSun: number,
) {
    // The panel is drawn at whatever size the page gives it; arrows and labels keep their size in screen pixels.
    const unitsPerPx = ALTAZ_FIELD_OF_VIEW_DEG / (panel.element.clientWidth || ALTAZ_FIELD_OF_VIEW_DEG);
    // Redrawn only when something changed, not every frame of the main scene.
    const key = [
        anchorHorizontal.altitude,
        anchorHorizontal.azimuth,
        otherHorizontal.altitude,
        otherHorizontal.azimuth,
        lit,
        earthshine,
        towardsSun.x,
        moonToSun,
        unitsPerPx,
    ].join();
    const { sun: sunPath, moon: moonPath } = dayPaths();
    if (`${key},${pathsKey}` === panel.drawn) return;
    panel.drawn = `${key},${pathsKey}`;

    const half = ALTAZ_FIELD_OF_VIEW_DEG / 2;
    const anchorPoint = altAz(anchorHorizontal, anchorHorizontal.azimuth);
    const otherPoint = altAz(otherHorizontal, anchorHorizontal.azimuth);
    const [sunPoint, moonPoint] = panel.anchorIsSun ? [anchorPoint, otherPoint] : [otherPoint, anchorPoint];
    const center = anchorPoint;
    const [left, right] = [center.x - half, center.x + half];
    panel.element.setAttribute("viewBox", `${left} ${center.y - half} ${2 * half} ${2 * half}`);

    // The ground below the horizon first, so everything else draws on top of it; it reaches past the nadir's view.
    const horizonY = -visibleHorizonAltitude(state.heightM);
    let svg = `<rect x="${left}" y="${horizonY}" width="${2 * half}" height="${180 + half}" class="figure-ground"/>`;
    for (const angle of ALTAZ_GRID_ANGLES) {
        // Only lines whose label fits whole into the panel.
        if (Math.abs(-angle - center.y) > half - 8 * unitsPerPx) continue;
        svg += gridLine(-angle, left, right, `${angle}°`, unitsPerPx);
    }
    svg += `<line x1="${left}" y1="${horizonY}" x2="${right}" y2="${horizonY}" class="figure-horizon"/>`;
    // The compass directions on the horizon, where the x axis is plain azimuth: they pass by as the body moves.
    COMPASS.forEach((label, i) => {
        const x = ((i * 45 - anchorHorizontal.azimuth + 540) % 360) - 180;
        if (Math.abs(x) < half - 12 * unitsPerPx)
            svg += svgText(x, labelAboveY(horizonY, unitsPerPx), label, "figure-label");
    });
    // The other body's path faintly, then the locked body's own: the panel follows that one, so it is the one to read.
    const sunPathSvg = (other: boolean) => pathSvg(sunPath, anchorHorizontal.azimuth, "altaz-path-sun", other);
    const moonPathSvg = (other: boolean) => pathSvg(moonPath, anchorHorizontal.azimuth, "altaz-path-moon", other);
    svg += panel.anchorIsSun ? moonPathSvg(true) + sunPathSvg(false) : sunPathSvg(true) + moonPathSvg(false);
    // The sun before the moon, whichever is the anchor, so the moon renders in front whenever the two nearly overlap.
    svg +=
        altAzBody(sunPoint, true, unitsPerPx) +
        altAzBody(moonPoint, false, unitsPerPx, towardsSun, lit, earthshine, moonToSun);
    // The other body outside the panel gets an arrowhead on its own path, where the path leaves the panel on the way to
    // it, pointing along it; if its path never crosses the panel, an arrow around the anchor towards it instead.
    const outside = Math.abs(otherPoint.x - center.x) > half || Math.abs(otherPoint.y - center.y) > half;
    const head = outside
        ? pathHead(panel.anchorIsSun ? moonPath : sunPath, anchorHorizontal.azimuth, center, half, unitsPerPx)
        : null;
    if (head)
        svg += `<polygon points="${head}" class="${panel.anchorIsSun ? "altaz-path-moon-hour" : "altaz-path-sun-hour"} altaz-path-other"/>`;
    else if (outside) {
        const angle =
            precise.positionAngle(
                anchorHorizontal.azimuth,
                anchorHorizontal.altitude,
                otherHorizontal.azimuth,
                otherHorizontal.altitude,
            ) * DEG;
        const direction = { x: Math.sin(angle), y: -Math.cos(angle) };
        const arrow = arrowAround(center, direction, ALTAZ_ARROW_RADIUS, unitsPerPx);
        svg += offPanelArrowSvg(arrow, !panel.anchorIsSun);
    }
    drawSvg(panel.element, svg, unitsPerPx);
}

const stageEl = find("#stage");

// Manual drag-rotate (rather than Zdog's built-in dragRotate), since billboardRotate() needs the rotation as
// readable state, not hidden inside Zdog's Dragger.
let rotX = -0.45;
let rotY = 0.5;
let dragging = false;
let lastPointer = { x: 0, y: 0 };

stageEl.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastPointer = { x: e.clientX, y: e.clientY };
    stageEl.setPointerCapture(e.pointerId);
});
window.addEventListener("pointerup", () => {
    dragging = false;
});
stageEl.addEventListener("pointermove", (e) => {
    if (dragging) {
        const dx = e.clientX - lastPointer.x;
        const dy = e.clientY - lastPointer.y;
        lastPointer = { x: e.clientX, y: e.clientY };
        // Subtracted, as Zdog's own drag does: what is in front follows the pointer, like a globe turned by hand.
        rotY -= dx * 0.008;
        rotX -= dy * 0.008;
        requestFrame();
    }
});
function frame() {
    measure();
    // Read once per animation frame from the shared state (see state.js), so the scene follows every set of controls.
    const { jd, latitude, longitude } = state;
    const time = precise.fromJulianDay(jd);

    const sunEqu = precise.sun.apparentPosition(ephemerisDay(jd));
    const moonEqu = precise.moon.apparentPosition(ephemerisDay(jd));
    const siderealTime = precise.siderealTime(time);
    const obliquity = precise.earth.trueObliquity(ephemerisDay(jd));

    const sunPos = sphericalToVector(sunEqu.rightAscension, sunEqu.declination, SUN_DIST);
    const moonPos = sphericalToVector(moonEqu.rightAscension, moonEqu.declination, MOON_DIST);
    const observerRa = siderealTime + longitude;
    const observerPos = sphericalToVector(observerRa, latitude, EARTH_R);

    const sunHorizontal = precise.sun.horizontalPosition(time, state);
    const moonHorizontal = precise.moon.horizontalPosition(time, state);
    const sunSeen = seen(sunHorizontal);
    const moonSeen = seen(moonHorizontal);
    const lit = precise.moon.illuminatedFraction(ephemerisDay(jd));
    const earthshine = precise.moon.earthshineRatio(ephemerisDay(jd));
    // The tilt of the crescent is the observer's, not the panel's: taken from the sky itself, so it matches the
    // Moon's own figure rather than following this panel's stretched projection.
    const sunFrame = sunInViewFrame(time, state);
    const towardsSun = { x: sunFrame.right, y: -sunFrame.up };
    const moonToSun =
        precise.moon.topocentricAngularDiameter(time, state) / precise.sun.angularDiameter(ephemerisDay(jd));
    updateAltAzPanel(sunView, sunSeen, moonSeen, lit, earthshine, towardsSun, moonToSun);
    updateAltAzPanel(moonView, moonSeen, sunSeen, lit, earthshine, towardsSun, moonToSun);

    sunAnchor.translate.set(sunPos);
    const rays = symbolRays();
    sunRays.forEach((ray, i) => {
        ray.rotate.set(billboardRotate(rotX, rotY));
        ray.path = (rays[i] ?? []).map((p) => v(p.x / illustration.zoom, p.y / illustration.zoom, 0));
        ray.updatePath();
    });
    moonAnchor.translate.set(moonPos);
    moon.update(sunPos, moonPos, { x: rotX, y: rotY, z: 0 }, illustration.zoom);
    atmosphereShell.rotate.set(billboardRotate(rotX, rotY));
    // observerPos already has magnitude EARTH_R (sphericalToVector's radius arg), so this only needs a
    // plain 1.02x nudge above the surface, not a divide-by-EARTH_R (that previously collapsed the whole
    // vector down to magnitude ~1, putting the dot at the center instead of on the sphere).
    observerMarker.translate.set(vScale(observerPos, 1.02));
    latitudeRing.diameter = 2 * EARTH_R * Math.cos(latitude * DEG);
    latitudeRing.translate.set({ y: -EARTH_R * Math.sin(latitude * DEG) });
    latitudeRing.updatePath();
    // Zdog's rotateY turns +X towards +Z, the opposite way to right ascension here (see sphericalToVector).
    meridianRing.rotate.set({ y: -observerRa * DEG });
    // The turn arrow starts on the observer's own meridian, so it sweeps around with sidereal time: step the clock
    // and it turns the way Earth does, one full round a day.
    spinArc.rotate.set({ y: -observerRa * DEG });
    spinHead.rotate.set({ y: -observerRa * DEG });
    radiusLine.path[1] = observerPos;
    radiusLine.updatePath();

    // The ecliptic's north pole, at right ascension 270° and declination 90° minus the obliquity: tilted from the
    // celestial pole about the X axis, towards +Z (see sphericalToVector).
    const eclipticPoleAt = (obliquityDeg: number) =>
        v(0, -Math.cos(obliquityDeg * DEG) * EARTH_R, Math.sin(obliquityDeg * DEG) * EARTH_R);
    const truePole = eclipticPoleAt(obliquity);
    trueEclipticAxis.path[0] = vScale(truePole, -AXIS_OVERHANG);
    trueEclipticAxis.path[1] = vScale(truePole, AXIS_OVERHANG);
    trueEclipticAxis.updatePath();

    const OBLIQUITY_ARC_SEGMENTS = 16;
    const northArcPath = Array.from({ length: OBLIQUITY_ARC_SEGMENTS + 1 }, (_, i) =>
        eclipticPoleAt((obliquity * i) / OBLIQUITY_ARC_SEGMENTS),
    );
    trueObliquityArc.path = northArcPath;
    trueObliquityArc.updatePath();
    trueObliquityArcSouth.path = northArcPath.map((p) => vScale(p, -1));
    trueObliquityArcSouth.updatePath();

    // The true equinox, shifted from the mean one (our +X axis) by longitudeNutation within the equatorial
    // plane; marked on the equator's surface (dec 0) rather than at the pole, since that's what "longitude"
    // (as opposed to obliquity, an angle *between* poles) refers to here.
    const longitudeNutation = precise.earth.longitudeNutation(ephemerisDay(jd));
    const trueEquinoxPoint = sphericalToVector(longitudeNutation, 0, EARTH_R);
    longitudeNutationLine.path[0] = sphericalToVector(0, 0, EARTH_R);
    longitudeNutationLine.path[1] = trueEquinoxPoint;
    longitudeNutationLine.updatePath();
    trueEquinoxDot.translate.set(vScale(trueEquinoxPoint, 1.02));

    const orbitEccentricity = precise.earth.orbitEccentricity(ephemerisDay(jd));
    orbitEllipse.width = 2 * SUN_DIST;
    orbitEllipse.height = 2 * SUN_DIST * Math.sqrt(1 - orbitEccentricity * orbitEccentricity);
    // Tilted about the equinox line so that right ascension 90° (-Z) lies north of the equator, by the obliquity.
    orbitEllipse.rotate.set({ x: Math.PI / 2 - obliquity * DEG });
    orbitEllipse.updatePath();
    updateMoonOrbit(jd);

    illustration.rotate.set({ x: rotX, y: rotY, z: 0 });
    splitInDepth(illustration.rotate);
    illustration.updateRenderGraph();
    themeColors(illustration.element);
    (sunDisc as unknown as { svgElement?: SVGElement }).svgElement?.classList.add("figure-sun-glow");
    annotate("observer", vScale(observerPos, 1.02));
    annotate("equinox", trueEquinoxDot.translate);
    annotate("north", v(0, -AXIS_OVERHANG * EARTH_R, 0));
    annotate("south", v(0, AXIS_OVERHANG * EARTH_R, 0));
    // At the axis' end, so the arrow runs along the axis and stops short of it like the others do at their dots.
    annotate("eclipticAxis", vScale(truePole, AXIS_OVERHANG));
    annotateRings(sunPos);
    leadToBodies(sunPos, moonPos);
    // The line styles are classes (see global.css), set once each shape has an SVG element, i.e. after its first
    // render. Dotted for the fixed references, long dashes for the Sun's orbit, which deserves a style of its own among
    // them, and short dashes for the observer's two circles. radiusLine and longitudeNutationLine are answers, so solid.
    const dashes: [string, Zdog.Shape[]][] = [
        [
            "line-dotted",
            [
                equatorRing,
                celestialEquator,
                axisLine,
                trueEclipticAxis,
                trueObliquityArc,
                trueObliquityArcSouth,
                atmosphereShell,
            ],
        ],
        ["line-long-dashed", [orbitEllipse]],
        ["line-dashed", [latitudeRing, meridianRing]],
        ["moon-orbit", [moonOrbit]],
    ];
    for (const ray of sunRays) ray.svgElement?.classList.add("figure-sun-ray");
    for (const [dash, shapes] of dashes) {
        for (const shape of shapes) {
            const halves = depthOf(shape);
            for (const drawn of halves ? [halves.front, halves.back] : [shape]) drawn.svgElement?.classList.add(dash);
        }
    }
    for (const { back } of depthLines) back.svgElement?.classList.add("line-behind");
}

const requestFrame = onDemand(frame, stageEl);
onChange(requestFrame);
new ResizeObserver(requestFrame).observe(stageEl);
requestFrame();

// The labels on Earth's surface ride one circle around it, a fixed gap outside the globe on screen, each in its marker's
// direction, so rotating the scene swings them around the circle instead of flinging them across the stage. Markers
// are projected the way Zdog does: rotated with the scene, scaled by the zoom, around the center.
const ANNOTATION_GAP_PX = 70;
// N and S sit just past the ends of Earth's axis.
const POLE_LABEL_GAP_PX = 6;
// Room between a label's box and the start of its arrow.
const ANNOTATION_LABEL_PAD_PX = 3;
const ANNOTATION_TIP_GAP_PX = 7;
const annotationParts = (name: string) => {
    const part = <T extends Element>(c: string) => document.querySelector<T>(`.${c}[data-annotation="${name}"]`);
    return {
        label: find(`.scene-annotation[data-annotation="${name}"]`),
        arrow: part<SVGPathElement>("annotation-arrow"),
        head: part<SVGPolygonElement>("annotation-arrowhead"),
    };
};
const annotations = Object.fromEntries(
    ["observer", "equinox", "north", "south", "eclipticAxis"].map((n) => [n, annotationParts(n)]),
);

// What the frame places things by, read before it writes anything: a read after a write would have the page laid out
// again, once for every label.
const sizes = new Map<HTMLElement, [number, number]>();
// Where each label was placed in this frame, as its offsetLeft and offsetTop would say once laid out.
const placed = new Map<HTMLElement, [number, number]>();
let boxes: { stage: DOMRect; panels: DOMRect[]; ringPanels: Map<HTMLElement, DOMRect | undefined> } | null = null;
function measure() {
    for (const { label } of Object.values(annotations))
        if (label) sizes.set(label, [label.offsetWidth, label.offsetHeight]);
    placed.clear();
    boxes = {
        stage: stageEl.getBoundingClientRect(),
        panels: lockedPanels.map((panel) => panel.getBoundingClientRect()),
        ringPanels: new Map(
            [eclipticLabel, celestialEquatorLabel].map((label) => [
                label,
                label.parentElement?.querySelector(".altaz-panel")?.getBoundingClientRect(),
            ]),
        ),
    };
}

// "observer", "vernal equinox" and "ecliptic axis" ride the circle with a straight arrow to their marker; N and S sit
// right past the ends of Earth's axis and need none.
function annotate(name: string, point: Zdog.VectorOptions) {
    const parts = annotations[name];
    if (!parts) return;
    const { label, arrow, head } = parts;
    const p = new Vector(point).rotate(illustration.rotate);
    const zoom = illustration.zoom;
    const [cx, cy] = [stageWidth / 2, stageHeight / 2];
    const [px, py] = [cx + p.x * zoom, cy + p.y * zoom];
    const length = Math.hypot(p.x, p.y) || 1;
    const [ux, uy] = length > 1e-3 ? [p.x / length, p.y / length] : [0, -1];
    const [width, height] = sizes.get(label) ?? [label.offsetWidth, label.offsetHeight];
    // Without an arrow, a label sits past its point by a gap plus its own half extent in that direction.
    const extent = (Math.abs(ux) * width + Math.abs(uy) * height) / 2;
    // Arrowed labels keep to the circle, or stand further out when their marker lies beyond it.
    const circle = Math.max(EARTH_R * zoom + ANNOTATION_GAP_PX, length * zoom + ANNOTATION_GAP_PX / 2);
    const reach = arrow ? circle : length * zoom + POLE_LABEL_GAP_PX + extent;
    let [lx, ly] = [cx + ux * reach, cy + uy * reach];
    // The ecliptic axis' label ends where it would otherwise be centered, clear of the N and the turn arrow; where that
    // meets the observer's label, it stays centered a line and a half above it, its arrow clear of the observer's.
    if (name === "eclipticAxis") {
        const other = annotations.observer?.label;
        const [otherWidth, otherHeight] = (other && sizes.get(other)) ?? [0, 0];
        const [otherLeft, otherTop] = (other && placed.get(other)) ?? [other?.offsetLeft ?? 0, other?.offsetTop ?? 0];
        const gap = (height + otherHeight) / 2;
        const left = lx - width / 2;
        const meets = other && Math.abs(left - otherLeft) < (width + otherWidth) / 2 && Math.abs(ly - otherTop) < gap;
        if (other && meets) ly = Math.min(ly, otherTop - gap - height / 2);
        else lx = left;
    }
    label.style.left = `${lx}px`;
    label.style.top = `${ly}px`;
    placed.set(label, [Math.round(lx), Math.round(ly)]);
    if (!arrow) return;
    // A straight line from the label's box to just short of the marker. It leaves the box where the line from the
    // label's center to the marker crosses it, and slides towards the middle of the left or right edge the more the
    // marker lies to that side, so the start never jumps as the scene turns.
    const [w, h] = [width / 2 + ANNOTATION_LABEL_PAD_PX, height / 2 + ANNOTATION_LABEL_PAD_PX];
    const [ex, ey] = [(px - lx) / w, (py - ly) / h];
    const hit = 1 / Math.max(Math.abs(ex), Math.abs(ey), 1e-6);
    const sideness = Math.abs(ex) / (Math.abs(ex) + Math.abs(ey) || 1);
    const toMiddle = sideness <= 0.5 ? 0 : ((t) => t * t * (3 - 2 * t))(Math.min((sideness - 0.5) / 0.3, 1));
    const [sx, sy] = [lx + ex * hit * w, ly + ey * hit * h * (1 - toMiddle)];
    const toTip = Math.hypot(px - sx, py - sy) || 1;
    const [dx, dy] = [(px - sx) / toTip, (py - sy) / toTip];
    const [tx, ty] = [px - dx * ANNOTATION_TIP_GAP_PX, py - dy * ANNOTATION_TIP_GAP_PX];
    arrow.setAttribute("d", `M ${sx} ${sy} L ${tx} ${ty}`);
    const [hx, hy] = [tx - dx * 7, ty - dy * 7];
    head?.setAttribute("points", `${tx},${ty} ${hx - dy * 3.5},${hy + dx * 3.5} ${hx + dy * 3.5},${hy - dx * 3.5}`);
}

// From each locked panel a leader to the body it is locked on, while the panels float over the scene.
const leaders = [...document.querySelectorAll<SVGPathElement>("#scene .inset-leader")];
const lockedPanels = [...document.querySelectorAll<HTMLElement>("#scene .altaz-panel > svg")];
const BODY_GAP_PX = SUN_SYMBOL.radius + SUN_SYMBOL.gap + SUN_SYMBOL.length + 4;
function leadToBodies(...bodies: Point[]) {
    const scene = boxes?.stage ?? stageEl.getBoundingClientRect();
    bodies.forEach((body, i) => {
        const panel = boxes ? boxes.panels[i] : lockedPanels[i]?.getBoundingClientRect();
        const path = leaders[i];
        if (!path || !panel) return;
        if (panel.top >= scene.bottom) {
            path.setAttribute("d", "");
            return;
        }
        const p = new Vector(body).rotate(illustration.rotate);
        const point: [number, number] = [
            stageWidth / 2 + p.x * illustration.zoom,
            stageHeight / 2 + p.y * illustration.zoom,
        ];
        const box = {
            left: panel.left - scene.left,
            top: panel.top - scene.top,
            right: panel.right - scene.left,
            bottom: panel.bottom - scene.top,
        };
        leader(path, box, point, BODY_GAP_PX);
    });
}

// "ecliptic" and "celestial equator": each a label on its great circle's upper branch on screen, the ecliptic's right of
// Earth at the rightmost point inside the stage, left of the alt-az panels, the equator's left of Earth at the leftmost,
// both clear of the Sun, so they keep to one place as the scene turns; hidden if there is none. Lifted off the line,
// off the dashes.
const RING_LABEL_MARGIN_PX = 40;
const eclipticLabel = find('.scene-annotation[data-annotation="ecliptic"]');
const celestialEquatorLabel = find('.scene-annotation[data-annotation="celestialEquator"]');

function annotateRings(sunPos: Point) {
    annotateRing(eclipticLabel, orbitEllipse, 1, sunPos);
    annotateRing(celestialEquatorLabel, celestialEquator, -1, sunPos);
}

/** Places `label` on `ring`'s upper branch, at its outermost point on the `side` of Earth (1 right, -1 left). */
function annotateRing(label: HTMLElement, ring: Zdog.Ellipse, side: 1 | -1, sunPos: Point) {
    const zoom = illustration.zoom;
    const [cx, cy] = [stageWidth / 2, stageHeight / 2];
    const project = (point: Zdog.VectorOptions): [number, number] => {
        const p = new Vector(point).rotate(illustration.rotate);
        return [cx + p.x * zoom, cy + p.y * zoom];
    };
    const [sx, sy] = project(sunPos);
    const clearOfSun = SUN_SYMBOL.radius + SUN_SYMBOL.gap + SUN_SYMBOL.length + RING_LABEL_MARGIN_PX;
    // The panels cover the stage's right side on wide screens; on narrow ones they sit below it.
    const stageBox = boxes?.stage ?? stageEl.getBoundingClientRect();
    const panelBox = boxes
        ? boxes.ringPanels.get(label)
        : label.parentElement?.querySelector(".altaz-panel")?.getBoundingClientRect();
    const right = panelBox && panelBox.top < stageBox.bottom ? panelBox.left - stageBox.left : stageWidth;
    const [w, h] = [ring.width ?? ring.diameter, ring.height ?? ring.diameter];
    const at = (i: number) => {
        const t = i * DEG;
        return project(new Vector({ x: (w / 2) * Math.cos(t), y: (h / 2) * Math.sin(t) }).rotate(ring.rotate));
    };
    const points = Array.from({ length: 360 }, (_, i) => at(i));
    let best: { x: number; y: number } | null = null;
    points.forEach(([x, y], i) => {
        const inside = x > RING_LABEL_MARGIN_PX && x < right - RING_LABEL_MARGIN_PX && y > RING_LABEL_MARGIN_PX;
        if (!inside || y > stageHeight - RING_LABEL_MARGIN_PX || Math.hypot(x - sx, y - sy) < clearOfSun) return;
        // The upper branch of the ellipse on screen: where its outward normal points up.
        const [[ax, ay], [bx, by]] = [points[(i + 359) % 360] ?? [x, y], points[(i + 1) % 360] ?? [x, y]];
        const [nx, ny] = [by - ay, ax - bx];
        const outward = nx * (x - cx) + ny * (y - cy) > 0 ? 1 : -1;
        if ((x - cx) * side > 0 && ny * outward < 0 && (!best || (x - best.x) * side > 0)) best = { x, y };
    });
    const found = best as { x: number; y: number } | null;
    label.hidden = !found;
    if (!found) return;
    label.style.left = `${found.x}px`;
    label.style.top = `${found.y - 12}px`;
}

const labelsButton = find('#scene [data-field="labels"]');
labelsButton.addEventListener("click", () => {
    const on = labelsButton.getAttribute("aria-pressed") !== "true";
    labelsButton.setAttribute("aria-pressed", String(on));
    find("#scene").classList.toggle("labels-off", !on);
    requestFrame();
});
