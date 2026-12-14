/**
 * The hero's test models under `pnpm dev`: the owner's glTF files beside the repo, served at /test-scenes/ by the dev
 * server alone (astro.config.mjs), never built or published. Each is set on the ground at the origin of the figure's
 * ENU frame, in meters, scaled to a plausible real size by its bounding box: `heightM` or `acrossM`, the larger of its
 * two horizontal sides, or `scale` meters a unit; its lowest point at `baseM`, 0 by default, below the ground where a
 * city's basement or slab reaches under its streets. The camera starts
 * `view.distanceM` from its middle, towards `view.from`, a compass azimuth, `heightM` over the ground, looking at it.
 */
export interface TestModel {
    file: string;
    label: string;
    heightM?: number;
    acrossM?: number;
    scale?: number;
    baseM?: number;
    /** Materials left out, by name: a scene's own sky dome. */
    skip?: string[];
    view: { distanceM: number; from: number; heightM?: number; fov?: number };
}

export const TEST_MODELS: Record<string, TestModel> = {
    castle: {
        file: "floating_castle_in_style_of_minecraft.glb",
        label: "floating castle at 2 km",
        acrossM: 150,
        baseM: 2000,
        view: { distanceM: 700, from: 200, fov: 50 },
    },
    fuji: {
        file: "mount_fuji_japan.glb",
        label: "Mount Fuji, 3776 m",
        heightM: 3776,
        view: { distanceM: 25_000, from: 190, fov: 60 },
    },
    city: {
        file: "low_poly_city.glb",
        label: "low poly city",
        scale: 0.01,
        view: { distanceM: 400, from: 200 },
    },
    postwar: {
        file: "postwar_city_-_exterior_scene.glb",
        label: "postwar city",
        scale: 1,
        baseM: -14,
        skip: ["ciel"],
        view: { distanceM: 150, from: 200, heightM: 1.7 },
    },
    street: {
        file: "street_city.glb",
        label: "street",
        scale: 1,
        baseM: -0.47,
        view: { distanceM: 25, from: 180, heightM: 1.7 },
    },
    sanctuary: {
        file: "forgotten_sanctuary_lake.glb",
        label: "sanctuary lake, 1.5 km",
        acrossM: 1500,
        view: { distanceM: 1500, from: 200 },
    },
    dunes: {
        file: "free_-_dry_sand_terrain.glb",
        label: "dry sand terrain, 4 km",
        scale: 1,
        view: { distanceM: 3500, from: 225 },
    },
    icy: {
        file: "icy_terrain_export.glb",
        label: "icy terrain, 5 km",
        acrossM: 5000,
        view: { distanceM: 4500, from: 200 },
    },
    range: {
        file: "mountain_range_01.glb",
        label: "mountain range, 8 km",
        acrossM: 8000,
        view: { distanceM: 8000, from: 200 },
    },
    haytor: {
        file: "mountain_terrain_-_haytor_dartmoor_national_park.glb",
        label: "Haytor, Dartmoor",
        scale: 1,
        view: { distanceM: 450, from: 200 },
    },
    terrain1: {
        file: "terrain(1).glb",
        label: "mountains, 20 km",
        acrossM: 20_000,
        view: { distanceM: 16_000, from: 200 },
    },
    trees: {
        file: "terrain_dristibute_gn.glb",
        label: "rock island with trees, 80 m",
        scale: 1,
        view: { distanceM: 70, from: 200, heightM: 1.7 },
    },
    terrain: {
        file: "terrain.glb",
        label: "terrain, 3 km",
        acrossM: 3000,
        view: { distanceM: 2500, from: 200 },
    },
};
