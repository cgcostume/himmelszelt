// How every metered figure is exposed, in three pieces: the meter's reading of what the figure draws, lowered as the
// eye finds a dim scene and followed over time, then the reader's compensation. The photographer's ramp over the day
// goes on top where the reader switches it on.

import { adaptEV100, ev100FromLuminance, lowLightCompensation } from "@himmelszelt/helldunkel";
import { rampAt, tinted } from "./dunstkreis/exposureramp";
import { PHOTO_RAMP } from "./dunstkreis/ramps";
import { kept, settings, exposureCompensation as userCompensation } from "./settings";
import { skyWhite } from "./white";

/** The night sky's own light in cd/m², airglow and zodiacal light, which no package draws yet: what an eye adapted to a
 *  natural dark sky meters, at least, some 22 magnitudes per square arcsecond with the stars. */
const NIGHT_GLOW = 2e-4;

// How fast the eye follows, in seconds: a camera's meter, a little slower towards the dark.
const ADAPTATION = { toBrighter: 0.5, toDarker: 1 };

/** The EV100 an eye exposes a scene metered at `luminance` cd/m² by: lowered as it finds a dim scene, the night sky's
 *  own light added. */
export function eyeEV100(luminance: number): number {
    const seen = luminance + NIGHT_GLOW;
    return ev100FromLuminance(seen) - lowLightCompensation(seen);
}

/** An eye following the EV100 it is shown over time, each step at most a 30th of a second, so a jump after a pause eases
 *  in too; the first reading is taken as it is, and a null one forgets. */
export function followingEye() {
    let adapted: { ev100: number; at: number } | null = null;
    return (goal: number | null) => {
        if (goal === null) {
            adapted = null;
            return null;
        }
        const now = performance.now();
        const seconds = adapted ? Math.min((now - adapted.at) / 1000, 1 / 30) : 0;
        const ev100 = adapted ? adaptEV100(adapted.ev100, goal, seconds, ADAPTATION) : goal;
        adapted = { ev100, at: now };
        return { ev100, adapting: Math.abs(ev100 - goal) > 0.01 };
    };
}

/** The reader's compensation in stops and the site's white balance, each with the photographer's ramp keyed by the Sun's
 *  altitude where the reader switched it on. */
export function compensation(sunDirection: readonly [number, number, number], heightM: number) {
    const ramp = rampAt(settings.exposureRamp && !kept("exposureRamp") ? PHOTO_RAMP : [], sunDirection, heightM);
    return { stops: userCompensation() + ramp.compensation, whiteBalance: tinted(skyWhite(sunDirection), ramp.tint) };
}

/** A CSS filter that shows a photograph `stops` brighter in linear light, as the compensation shows a rendered picture,
 *  so a comparison stays fair: an SVG filter made once per value, none at 0. */
export function photoGain(stops: number) {
    if (!stops) return "";
    const id = `photo-gain-${String(stops).replace(/[^0-9a-z]/gi, "_")}`;
    if (!document.getElementById(id)) {
        const slope = 2 ** stops;
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("aria-hidden", "true");
        svg.style.cssText = "position: absolute; width: 0; height: 0";
        svg.innerHTML = `<filter id="${id}" color-interpolation-filters="linearRGB"><feComponentTransfer>${["R", "G", "B"].map((c) => `<feFunc${c} type="linear" slope="${slope}"/>`).join("")}</feComponentTransfer></filter>`;
        document.body.append(svg);
    }
    return `url(#${id})`;
}
