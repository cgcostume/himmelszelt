import type { NightVisionModel } from "@himmelszelt/helldunkel";

/** A figure's night vision, a `Choice` of off and helldunkel's three models; each figure sets `checked`. */
export const NIGHT_VISION = {
    name: "night",
    label: "Night vision",
    title: "As the dark-adapted eye sees the night rather than a camera, by one of three models: below some 10 cd/m² the rods join the cones and colors fade",
    options: [
        ["off", "off", "A camera, which has no rods: the colors as they are, only dimmer"],
        [
            "wanat-mantiuk",
            "Wanat, Mantiuk",
            "Wanat and Mantiuk 2014, the measured model: the rods add to the cones by gains Cao et al. measured, and the colors fade to gray, a little blue only around 0.1 cd/m²",
        ],
        [
            "kirk-obrien",
            "Kirk, O'Brien",
            "Kirk and O'Brien 2011 as Filament ships it: the rods' signal through the cones' opponent channels, a deep blue night that follows the exposure, here only within the mesopic range, 0.005 to 5 cd/m²",
        ],
        [
            "jensen",
            "Jensen",
            "Jensen et al. 2000: every color blended towards one pale blue below some 4 cd/m², the painters' night",
        ],
    ],
};

/** The model a figure's choice names, `false` for off. */
export const nightVisionOf = (value: string): NightVisionModel | false =>
    value === "wanat-mantiuk" || value === "kirk-obrien" || value === "jensen" ? value : false;
