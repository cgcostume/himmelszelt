// Pictures of the cloudscape by its tile and its readings: `node pictures.mjs built` draws the views by another build
// of the package (`MAIN_DIST`) and by this one at the qualities medium and high, `node pictures.mjs fray` near clouds
// by the tile's size, for where their voxels start to show. Panels go to `OUT`; `sheet.py` lays them out.
import { gpu, gw, main, png, studio } from "./lib.mjs";
import { OUT, SHOTS } from "./shots.mjs";

const device = await gpu();
const mode = process.argv[2] ?? "built";
const quality = (clouds, level) => {
    const q = clouds.cloudQuality(level);
    return { options: { ...q.voxel, keyframes: false }, clearing: q.clearing };
};

if (mode === "built") {
    if (!main) throw new Error("MAIN_DIST names the build to hold this one against");
    const sides = { before: await studio(device, main), after: await studio(device, gw) };
    const panels = [
        { name: "main-medium", side: "before", from: main, level: "medium" },
        { name: "built-medium", side: "after", from: gw, level: "medium" },
        { name: "built-high", side: "after", from: gw, level: "high" },
        { name: "built-high-16", side: "after", from: gw, level: "high", cloudscape: { extentKm: 16 } },
    ];
    for (const [view, shot] of Object.entries(SHOTS))
        for (const panel of panels) {
            const { options, clearing } = quality(panel.from, panel.level);
            const cloudscape = { ...shot.cloudscape, ...clearing, ...panel.cloudscape };
            png(
                `${OUT}${view}-${panel.name}.png`,
                1200,
                675,
                await sides[panel.side].render(options, { ...shot, cloudscape }),
            );
            console.log(view, panel.name);
        }
}

if (mode === "fray") {
    const s = await studio(device, gw);
    const { options } = quality(gw, "medium");
    // From the ground up at the nearest clouds, and from among them.
    const views = {
        under: { ...SHOTS.horizon, camera: { azimuth: 30, altitude: 38, fov: 55, heightM: 20 } },
        among: { ...SHOTS.horizon, camera: { azimuth: 30, altitude: 2, fov: 55, heightM: 2200 } },
    };
    for (const [view, shot] of Object.entries(views))
        for (const extentKm of [16, 24, 32, 40, 48, 64]) {
            const cloudscape = { ...shot.cloudscape, extentKm };
            png(
                `${OUT}fray-${view}-${extentKm}.png`,
                1200,
                675,
                await s.render({ ...options, scale: 1 }, { ...shot, cloudscape }),
            );
            console.log(view, extentKm);
        }
}
process.exit(0);
