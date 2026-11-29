import { liftedDirection as airLifted } from "@himmelszelt/dunstkreis";
import type { Vec3 } from "@himmelszelt/nachtgestirn";
import { AIR_DISPERSION } from "../../../../packages/dunstkreis/src/air.js";
import { shimmerScales } from "../../../../packages/dunstkreis/src/seeing.js";
import { find } from "../dom";
import { display, onDisplay, onTables, tables } from "../dunstkreis/atmosphere";
import { figureInfo } from "../figure-info";
import { onDemand } from "../frame";
import { drawSvg, moonSymbol, svgText, THUMB_RADIUS } from "../sternzeit/figure";
import { apply, cross, dot, multiply, noGpu, normalize, rotation, transpose } from "./laws";
import { julianDayOf } from "./place";
import { airTowards, type MoonAt, moonAt, type ToneCurveName } from "./renderer";
import { mapResolutions } from "./resolutions";
import { saveFigure } from "./snapshot";
import { createTiles } from "./tiles";

const DEG = Math.PI / 180;
const ARCSEC = 206_265;
// The Moon from Potsdam at dusk, 16.4 days after the new moon, waning.
const MOMENTS = [julianDayOf("2026-11-25T16:01Z")];
const PLACE = { latitude: 52.3920607, longitude: 13.0925765, heightM: 1 };
// The close-up, twice as wide as high: this share of the disc up and down, the lower or upper limb this share of the way
// in from its edge.
const SHARE = 0.25;
const WIDE = 2;
const LIMB = 0.25;
// Where the Moon stands at first, in degrees.
const LOW = 15;
// Fried's parameter through one zenith column of air from sea level, in meters: a fair night.
const R0 = 0.1;
// The lens the air is seen through, in meters: a telephoto's.
const APERTURE = 0.1;
// The side view as dunstkreis' sunlight through the air draws it, not to scale: the planet half as wide, the air
// `THICKER` times as thick, in km, a band of it a scale height, as many km across right of the zenith; the zenith this far in
// from the left, room for the heights' names and a Moon past it, and room above the air's top and below the observer
// on the ground, in px.
const THICKER = 3;
const GROUND_KM = 3180;
const SCALE_KM = 8;
const TOP_KM = 5 * SCALE_KM;
const AIR_KM = TOP_KM * THICKER;
const VIEW_KM = 1300;
const LEFT_PX = 150;
const ABOVE_PX = 34;
const BELOW_PX = 44;
const AIR_BELOW = [0.5, 0.9];
const heightWithAirBelow = (share: number) => -SCALE_KM * Math.log(1 - share);
// The Moon's apparent altitude from one horizon over the zenith to the other, in degrees, three quarters of the disc
// above both: from high up the horizon sinks below the level, as far as Earth's curve and the air's bending take it,
// and the Moon may follow it down.
const ABOVE_THE_HORIZON = 0.25;
const EARTH_KM = 6371;

/** The apparent altitude of the horizon from `heightM` up, in degrees: the lowest ray `bend` still traces past the ground. */
function apparentHorizon(bend: (apparent: number) => number | null, heightM: number) {
    const dip = Math.acos(EARTH_KM / (EARTH_KM + Math.max(heightM, 0) / 1000)) / DEG;
    let [low, high] = [-dip - 1, 0.5];
    if (bend(low) !== null || bend(high) === null) return -dip;
    for (let i = 0; i < 24; i++) {
        const middle = (low + high) / 2;
        if (bend(middle) === null) low = middle;
        else high = middle;
    }
    return high;
}
// How far the close-up zooms out and in, by the wheel, and each notch's step; it starts a little out, more of the limb
// in view.
const ZOOM_START = 0.8;
const ZOOM_LEAST = 0.1;
const ZOOM_MOST = 4;
const ZOOM_STEP = 1.15;
const f = (n: number) => n.toFixed(1);

/** `m` moved to `apparent` degrees up at its own azimuth, the Sun and its face turning with it, so it shows the same. */
function atAltitude(m: MoonAt, apparent: number): MoonAt {
    const real = m.trueDirection;
    // Turned in its own vertical plane, past the zenith on to the other side, as high as it is short of 180°.
    const level = normalize([real[0], real[1], 0]);
    const from = Math.atan2(real[2], dot(real, level));
    const up = apparent > 90 ? 180 - apparent : apparent;
    const altitude = (up - (m.bend(up) ?? 0)) * DEG;
    const to = apparent > 90 ? Math.PI - altitude : altitude;
    const moved: Vec3 = [level[0] * Math.cos(to), level[1] * Math.cos(to), Math.sin(to)];
    const r = rotation(normalize(cross(level, [0, 0, 1])), to - from);
    return {
        ...m,
        trueDirection: moved,
        direction: airLifted(m.air, moved) as Vec3,
        moonSunDirection: apply(r, m.moonSunDirection),
        orientation: multiply(m.orientation, transpose(r)),
        earthShadow: null,
    };
}

/** The shimmer figure on `root`: the Moon's lower limb through the air, and the air its light crosses from the side. */
export function shimmerFigure(root: HTMLElement) {
    const canvas = find<HTMLCanvasElement>("canvas", root);
    const cut = find<SVGSVGElement>("[data-field=cut]", root);
    const note = find("[data-field=note]", root);
    const play = find("[data-field=play]", root);
    const requestRender = onDemand(render, root);
    const tiles = createTiles(canvas, requestRender);
    if (!tiles) noGpu(canvas);
    const resolution = mapResolutions(root, "4k", requestRender);
    const pressed = (button: Element) => button.getAttribute("aria-pressed") === "true";
    const parts = [...root.querySelectorAll<HTMLElement>("[data-part]")];
    const part = (name: string) => parts.some((button) => button.dataset.part === name && pressed(button));
    for (const button of parts) {
        button.addEventListener("click", () => {
            button.setAttribute("aria-pressed", String(!pressed(button)));
            requestRender();
        });
    }
    // The air's own clock, held while paused.
    let clock = 0;
    let last = performance.now();
    play.addEventListener("click", () => {
        const playing = !pressed(play);
        play.setAttribute("aria-pressed", String(playing));
        play.setAttribute("aria-label", playing ? "Pause" : "Play");
        last = performance.now();
        requestRender();
    });
    // The close-up zoomed in by the wheel, a double click back.
    let zoom = ZOOM_START;
    canvas.addEventListener(
        "wheel",
        (event) => {
            event.preventDefault();
            zoom = Math.min(ZOOM_MOST, Math.max(ZOOM_LEAST, zoom * ZOOM_STEP ** (-event.deltaY / 100)));
            requestRender();
        },
        { passive: false },
    );
    canvas.addEventListener("dblclick", () => {
        zoom = ZOOM_START;
        requestRender();
    });
    // The horizon from the observer's height, traced once a height, and how low the Moon may go.
    let horizon = { heightM: Number.NaN, model: null as unknown, altitude: 0 };
    let lowest = 0;
    // Below the level the side view draws the Moon's light as low through the air as it really goes: its lowest point
    // as far down from the observer to the ground, in the drawing's thicker air, as the real path's is, from none at
    // the level to the ground at the horizon. Above it, at the angle it has. `undrawn` turns a drawn angle back.
    const drawnDepth = (elevation: number) => {
        const [e, h] = [elevation * DEG, horizon.altitude * DEG];
        return Math.min(1, (1 - Math.cos(e)) / Math.max(1 - Math.cos(h), 1e-9));
    };
    const drawn = (apparent: number) => {
        const elevation = apparent > 90 ? 180 - apparent : apparent;
        if (elevation >= 0) return apparent;
        const { r0, depth } = geometry;
        const down = -Math.acos(Math.min(1, (r0 - depth * drawnDepth(elevation)) / r0)) / DEG;
        return apparent > 90 ? 180 - down : down;
    };
    const undrawn = (angle: number) => {
        const elevation = angle > 90 ? 180 - angle : angle;
        if (elevation >= 0) return angle;
        const { r0, depth } = geometry;
        const share = Math.min(1, (r0 - r0 * Math.cos(elevation * DEG)) / Math.max(depth, 1e-9));
        const h = horizon.altitude * DEG;
        const real = -Math.acos(Math.max(-1, Math.min(1, 1 - share * (1 - Math.cos(h))))) / DEG;
        return angle > 90 ? 180 - real : real;
    };
    // The Moon's apparent altitude set by a drag in the side view, or null for `LOW`.
    let chosen: number | null = null;
    // The observer's height set by a drag in the side view, in meters, or null for the place's.
    let chosenHeight: number | null = null;

    function render() {
        const table = tables();
        if (!table) return;
        const now = performance.now();
        if (pressed(play)) clock += (now - last) / 1000;
        last = now;
        const heightM = chosenHeight ?? PLACE.heightM;
        const reals = MOMENTS.map((jd) => moonAt(jd, { ...PLACE, heightM }, table.luts.model));
        const real = reals[0] as MoonAt;
        if (horizon.heightM !== heightM || horizon.model !== table.luts.model) {
            horizon = { heightM, model: table.luts.model, altitude: apparentHorizon(real.bend, heightM) };
        }
        lowest = horizon.altitude + real.angularDiameter * ABOVE_THE_HORIZON;
        const altitude = Math.max(lowest, Math.min(180 - lowest, chosen ?? LOW));
        const elevation = altitude > 90 ? 180 - altitude : altitude;
        // How much the refraction squeezes the disc up and down: its lower limb lifted more than its upper.
        const slope = ((real.bend(elevation + 0.05) ?? 0) - (real.bend(elevation - 0.05) ?? 0)) / 0.1;
        const squeezed = 1 / (1 - slope);
        const shimmer = {
            r0: R0,
            aperture: APERTURE,
            time: clock,
            dispersion: part("colors") ? 1 : 0,
            motion: part("motion") ? 1 : 0,
            boiling: part("boiling") ? 1 : 0,
        };
        // Each Moon at the same altitude at its own azimuth. The close-up's up: towards the zenith, turning on past it as
        // the Moon goes over, so the view does not flip. It looks at the lower limb, or the upper where only that is
        // lit; the Moon's phase as it shows from that up.
        const views = reals.map((r) => {
            const m = atAltitude(r, altitude);
            const level = normalize([r.trueDirection[0], r.trueDirection[1], 0]);
            const turn = Math.atan2(m.direction[2], dot(m.direction, level));
            const up = normalize([-level[0] * Math.sin(turn), -level[1] * Math.sin(turn), Math.cos(turn)]);
            return { m, up, right: cross(m.direction, up), litAbove: dot(m.moonSunDirection, up) > 0 };
        });
        const width = (canvas.parentElement?.clientWidth || 800) / MOMENTS.length;
        const tilePx = Math.round(width * Math.min(window.devicePixelRatio || 1, 2));
        const across = (real.angularDiameter * SHARE) / zoom;
        const layout = { count: views.length, width: tilePx, height: Math.round(tilePx / WIDE) };
        tiles?.draw({ ...layout, degreesAcross: across * WIDE }, (i) => {
            const { m, up, litAbove } = views[i] ?? (views[0] as (typeof views)[number]);
            return {
                moon: m,
                luts: table.luts,
                toneMap: display.toneCurve as ToneCurveName,
                maps: resolution(),
                ev100: null,
                albedo: true,
                relief: true,
                shadows: true,
                earthshine: true,
                eclipse: false,
                law: "hapke2012",
                nightVision: false,
                air: true,
                up,
                // The limb where the air squeezes the disc to, zoomed out the whole disc in the middle.
                offset: [
                    0,
                    (litAbove ? 1 : -1) * Math.max(0, (m.angularDiameter * squeezed) / 2 - across * (0.5 - LIMB)),
                ] as const,
                shimmer,
            };
        });
        const { m, up, right } = views[0] as (typeof views)[number];
        const sun = m.moonSunDirection;
        // The air towards the Moon where it shows, from dunstkreis' air table: its columns, its turbulence, its bend.
        const towards = airTowards(m);
        const airColumn = towards?.airmass ?? 0;
        renderCut(altitude, airColumn, m.heightM, m.lit, dot(sun, right), -dot(sun, up), m.earthshine);
        const scales = towards ? shimmerScales({ r0: R0, aperture: APERTURE }, towards.seeing) : { tilt: 0, cell: 0 };
        const [rms, cell] = [scales.tilt * ARCSEC, scales.cell * ARCSEC];
        const fringe = (towards?.bend ?? 0) * DEG * (towards?.dilution ?? 1) * AIR_DISPERSION * ARCSEC;
        note.textContent =
            `the Moon ${Math.abs(elevation).toFixed(1)}° ${elevation < 0 ? "below the level" : "up"}` +
            `${altitude > 90 ? ", past the zenith" : ""}: ` +
            `through ${airColumn.toFixed(1)} zenith columns of air · the image moves ${rms.toFixed(1)}″ rms · ` +
            `cells from ${cell.toFixed(1)}″ · blue over red by ${fringe.toFixed(1)}″`;
        if (pressed(play)) requestRender();
    }

    // The side view, as dunstkreis draws its sunlight through the air: the planet, the air's top dashed, the heights up
    // the observer's zenith, named by the real heights and the air below them, the observer to drag up and down, and the
    // light's path from the Moon through the air, strong while in it, the Moon on it to drag.
    const geometry = {
        observer: [0, 0] as [number, number],
        moon: [0, 0] as [number, number],
        scale: 1,
        r0: 1,
        depth: 0,
    };
    function renderCut(
        altitude: number,
        column: number,
        heightM: number,
        lit: number,
        dx: number,
        dy: number,
        earthshine: number,
    ) {
        const width = cut.clientWidth || 800;
        const scale = (width - LEFT_PX - 8) / VIEW_KM;
        const height = Math.round(ABOVE_PX + AIR_KM * scale + BELOW_PX);
        cut.style.height = `${height}px`;
        cut.setAttribute("viewBox", `0 0 ${f(width)} ${height}`);
        const groundY = ABOVE_PX + AIR_KM * scale;
        const zenithX = LEFT_PX;
        const at = (x: number, y: number) => [zenithX + x * scale, groundY - y * scale] as const;
        const [cx, cy] = at(0, -GROUND_KM);
        // The air in bands of a scale height each, the lower the denser, as each holds the ones above; the ground.
        let svg = "";
        for (let band = TOP_KM / SCALE_KM; band >= 1; band--) {
            const r = (GROUND_KM + band * SCALE_KM * THICKER) * scale;
            svg += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" class="shimmer-air"/>`;
        }
        svg += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(GROUND_KM * scale)}" class="figure-ground shimmer-earth"/>`;
        // The heights up the zenith, each named by the real height it stands for, and the air below it.
        const [, topY] = at(0, AIR_KM);
        svg += `<line x1="${f(zenithX)}" y1="${f(groundY)}" x2="${f(zenithX)}" y2="${f(topY)}" class="shimmer-axis"/>`;
        const realKm = (km: number) => `${km > 0.05 && km < 10 ? km.toFixed(1) : Math.round(km)}\u202Fkm`;
        const level = (km: number, share: string) => {
            const [, y] = at(0, km * THICKER);
            let out = `<line x1="${f(zenithX - 5)}" y1="${f(y)}" x2="${f(zenithX)}" y2="${f(y)}" class="shimmer-axis"/>`;
            out += svgText(zenithX - 8, y, realKm(km), "figure-grid-label figure-anchor-end");
            out += svgText(zenithX + 6, y, share, "figure-label figure-anchor-start shimmer-share");
            return out;
        };
        // The observer at its height, in the drawing's thicker air; its name under it, and past the zenith, where the
        // path runs off through the heights' names, the air crossed beside it; the levels' names clear of both.
        const km = Math.min((heightM / 1000) * THICKER, AIR_KM - 1);
        const [ox, oy] = at(0, km);
        const nameY = oy + 15;
        const east = altitude <= 90;
        const clear = (y: number) => Math.abs(y - nameY) > 12 && Math.abs(y - oy) > (east ? 9 : 18);
        for (const share of AIR_BELOW) {
            const [, y] = at(0, heightWithAirBelow(share) * THICKER);
            if (clear(y)) svg += level(heightWithAirBelow(share), `${Math.round(share * 100)}%`);
        }
        if (clear(at(0, AIR_KM)[1]))
            svg += level(TOP_KM, `${Math.floor(100 * (1 - Math.exp(-TOP_KM / 8)))}% of the air below`);
        // Where a ray from the observer at `a` degrees up leaves the air, along it in km, and a point along it in px.
        const r0 = GROUND_KM + km;
        const out = (a: number) => {
            const sin = Math.sin(a * DEG);
            const top = GROUND_KM + AIR_KM;
            return -r0 * sin + Math.sqrt(Math.max(r0 * r0 * sin * sin - r0 * r0 + top * top, 0));
        };
        const along = (a: number, d: number) => [ox + Math.cos(a * DEG) * d, oy - Math.sin(a * DEG) * d] as const;
        geometry.r0 = r0;
        geometry.depth = km;
        const shown = drawn(altitude);
        const air = out(shown) * scale;
        // The Moon past the air, inside the box.
        const room = Math.min(
            Math.cos(shown * DEG) > 1e-3 ? (width - 14 - ox) / Math.cos(shown * DEG) : Infinity,
            Math.cos(shown * DEG) < -1e-3 ? (ox - 14) / -Math.cos(shown * DEG) : Infinity,
            Math.sin(shown * DEG) > 1e-3 ? (oy - 14) / Math.sin(shown * DEG) : Infinity,
            Math.sin(shown * DEG) < -1e-3 ? (height - 12 - oy) / -Math.sin(shown * DEG) : Infinity,
        );
        // The Moon past the air where there is room, else at the box's edge with the air running on behind it.
        const distance = Math.min(air + 20, room);
        const inAir = Math.min(air, distance - 14);
        const [ex, ey] = along(shown, inAir);
        const [mx, my] = along(shown, distance);
        if (distance - inAir > 14)
            svg += `<line x1="${f(ex)}" y1="${f(ey)}" x2="${f(mx)}" y2="${f(my)}" class="shimmer-space"/>`;
        svg += `<line x1="${f(ox)}" y1="${f(oy)}" x2="${f(ex)}" y2="${f(ey)}" class="shimmer-path"/>`;
        // Under the path towards its end, clear of the heights' names up the zenith.
        const [lx, ly] = along(shown, inAir * 0.75);
        const name = `${column.toFixed(1)} columns of air`;
        svg += east
            ? svgText(lx + 6, ly + 13, name, "figure-note figure-anchor-start")
            : svgText(ox + 14, oy - 7, name, "figure-note figure-anchor-start");
        // The observer as the sliders' thumb, named with its height and the air below it.
        const real = heightM / 1000;
        svg += `<circle cx="${f(ox)}" cy="${f(oy)}" r="${THUMB_RADIUS}" class="figure-thumb"/>`;
        svg += `<circle cx="${f(ox)}" cy="${f(oy)}" r="12" class="shimmer-grab shimmer-observer-grab"/>`;
        const below = Math.round(100 * (1 - Math.exp(-real / 8)));
        svg += svgText(
            ox + 12,
            nameY,
            `${realKm(real)}, ${below}% of the air below`,
            "figure-label figure-anchor-start",
        );
        svg += `<g class="shimmer-moon">${moonSymbol(mx, my, 9, lit, dx, dy, earthshine)}<circle cx="${f(mx)}" cy="${f(my)}" r="16" class="shimmer-grab"/></g>`;
        svg += svgText(
            width - 4,
            10,
            "drag the observer and the Moon · not to scale",
            "figure-label figure-anchor-end",
        );
        Object.assign(geometry, { observer: [ox, oy], moon: [mx, my], scale });
        drawSvg(cut, svg, 1);
    }

    // The observer dragged up and down its zenith, the Moon around it, from the horizon to a little past the zenith.
    let dragging: "moon" | "observer" | null = null;
    const pointerAt = (event: PointerEvent) => {
        const box = cut.getBoundingClientRect();
        return [event.clientX - box.left, event.clientY - box.top] as const;
    };
    const drag = (event: PointerEvent) => {
        const [x, y] = pointerAt(event);
        const [ox, oy] = geometry.observer;
        if (dragging === "observer") {
            const km = (ABOVE_PX + AIR_KM * geometry.scale - y) / geometry.scale / THICKER;
            chosenHeight = Math.min(Math.max(km, 0), TOP_KM * 0.98) * 1000;
        } else {
            // Down past the horizon on either side it stops there, not jumping over to the other.
            const angle = Math.atan2(oy - y, x - ox) / DEG;
            const apparent = undrawn(angle < -90 ? 360 + angle : angle);
            chosen = Math.max(lowest, Math.min(180 - lowest, apparent));
        }
        requestRender();
    };
    cut.addEventListener("pointerdown", (event) => {
        const [x, y] = pointerAt(event);
        const [ox, oy] = geometry.observer;
        const [mx, my] = geometry.moon;
        if (Math.hypot(x - ox, y - oy) <= 12) dragging = "observer";
        else if (Math.hypot(x - mx, y - my) <= 18 || y < oy - 6) dragging = "moon";
        else return;
        cut.setPointerCapture(event.pointerId);
        event.preventDefault();
        drag(event);
    });
    cut.addEventListener("pointermove", (event) => {
        if (dragging && cut.hasPointerCapture(event.pointerId)) drag(event);
    });
    const release = () => {
        dragging = null;
    };
    cut.addEventListener("pointerup", release);
    cut.addEventListener("pointercancel", release);
    // A double click puts the Moon and the observer back where they started.
    cut.addEventListener("dblclick", () => {
        chosen = null;
        chosenHeight = null;
        requestRender();
    });

    find("[data-field=download]", root).addEventListener("click", () =>
        saveFigure(root, canvas, render, { svgs: [cut] }),
    );
    figureInfo(root);
    onTables(requestRender);
    onDisplay(requestRender);
    new ResizeObserver(requestRender).observe(root);
    requestRender();
}
