import * as precise from "@himmelszelt/sternzeit";
import { find } from "../dom";
import { onDemand } from "../frame";
import { onChange, state } from "./state";
import { clock, DAY_MS, instantOf, wallDayOf } from "./zone";

// The golden hour example, run: on the page's day, the Sun's noon, and sunrise and dawn in the half day before it,
// sunset and dusk in the half day after, at the page's place, height and clock.
const output = find('[data-field="sunTimes"]');
const MINUTE_MS = 60_000;
const HALF_DAY_MS = DAY_MS / 2;

let key = "";

function render() {
    const page = precise.dateFromJulianDay(state.jd).getTime();
    const day = wallDayOf(page);
    const next = [day, state.latitude, state.longitude, state.heightM, state.timeZone].join();
    if (next === key) return;
    key = next;
    const observer = { latitude: state.latitude, longitude: state.longitude, heightM: state.heightM };
    const noon = precise.sun.transit(new Date(instantOf(day * DAY_MS)), observer);
    const before = new Date(noon.getTime() - HALF_DAY_MS);
    // To the nearest minute, as almanacs give them.
    const time = (date: Date | null) =>
        date === null
            ? "none"
            : clock(new Date(Math.round(date.getTime() / MINUTE_MS) * MINUTE_MS), { timeStyle: "short" }).text;
    const field = (name: string, date: Date | null) => `<span class="status-title">${name}</span> ${time(date)}`;
    // A pair of crossings, or, near the poles, the Sun staying on one side of the threshold all day.
    const line = (
        [rising, setting]: (Date | null)[],
        aboveAtNoon: boolean,
        [risingName, settingName]: string[],
        [allAbove, allBelow]: string[],
    ) => {
        if (!rising && !setting) return aboveAtNoon ? allAbove : allBelow;
        return `${field(risingName, rising ?? null)}, ${field(settingName, setting ?? null)}`;
    };
    // Up while the upper limb is over the visible horizon, as sun.rising has it.
    const altitude = precise.sun.horizontalPosition(noon, observer).altitude;
    const upperLimb = altitude + precise.sun.angularDiameter(precise.julianEphemerisDay(noon)) / 2;
    const half = { withinDays: 0.5 };
    const civil = precise.sun.CIVIL_TWILIGHT;
    const sun = line(
        [precise.sun.rising(before, observer, half), precise.sun.setting(noon, observer, half)],
        upperLimb > precise.earth.visibleHorizonTrueAltitude(observer),
        ["sunrise", "sunset"],
        ["the Sun stays up all day", "the Sun stays down all day"],
    );
    const twilight = line(
        [
            precise.sun.altitudeCrossing(before, observer, civil, "rising", 0.5),
            precise.sun.altitudeCrossing(noon, observer, civil, "setting", 0.5),
        ],
        altitude > civil,
        ["dawn", "dusk"],
        ["no civil night", "no civil twilight"],
    );
    output.innerHTML = `${sun}; ${twilight}`;
}

onChange(onDemand(render, output));
render();
