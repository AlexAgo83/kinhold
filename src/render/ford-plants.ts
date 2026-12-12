import { biomePlants } from "./biome-plants";
import type { FloraSite, Plant } from "./ford-flora";
import { groundNoise } from "./ground-variation";

/**
 * The plants of the valley and where each one is at home: the meadow share of the ground mix, clumps of
 * noise, the river banks and the play area. Kept apart from the models so a tool can count them.
 */
export function fordPlants(
	site: Pick<FloraSite, "mix" | "river" | "centre">,
): Plant[] {
	const { mix, river, centre } = site;
	const near = (x: number, z: number, radius: number) =>
		centre
			? Math.max(0, 1 - Math.hypot(x - centre.x, z - centre.z) / radius)
			: 1;
	const meadow = (x: number, z: number) => {
		const [grass, earth, bed] = mix(x, z);
		return grass / (grass + earth + bed || 1);
	};
	const clumps = (
		x: number,
		z: number,
		scale: number,
		seed: number,
		cut: number,
	) => Math.max(0, (groundNoise(x, z, scale, seed) - cut) / (1 - cut));
	const ring = (x: number, z: number) => {
		if (!centre) return 0.35;
		const d = Math.hypot(x - centre.x, z - centre.z);
		return d > 22 && d < 95 ? 1 : 0.35;
	};
	const banks = (x: number, z: number) => {
		const d = river(x, z);
		return d > 5.2 && d < 11 ? 1 - Math.abs(d - 7.5) / 3.5 : 0;
	};
	return [
		{
			id: "grass_medium_02",
			density: 0.9,
			scale: [2, 3.2],
			reach: 75,
			ground: true,
			where: (x, z) => meadow(x, z) * (0.35 + 0.65 * near(x, z, 110)),
		},
		{
			id: "grass_medium_01",
			density: 0.5,
			scale: [1.8, 3],
			reach: 75,
			ground: true,
			where: (x, z) =>
				meadow(x, z) * clumps(x, z, 7, 21, 0.3) * (0.3 + 0.7 * near(x, z, 110)),
		},
		{
			id: "grass_bermuda_01",
			density: 0.6,
			scale: [2.8, 4.2],
			reach: 55,
			ground: true,
			where: (x, z) =>
				(meadow(x, z) * 0.6 +
					0.4 * (1 - meadow(x, z)) * (river(x, z) > 5.5 ? 1 : 0)) *
				near(x, z, 90),
		},
		{
			id: "dandelion_01",
			density: 0.12,
			scale: [1.2, 1.8],
			reach: 50,
			ground: true,
			where: (x, z) => meadow(x, z) * clumps(x, z, 11, 31, 0.55),
		},
		{
			id: "celandine_01",
			density: 0.1,
			scale: [1.3, 2],
			reach: 50,
			ground: true,
			where: (x, z) => meadow(x, z) * clumps(x, z, 9, 32, 0.6),
		},
		{
			id: "nettle_plant",
			density: 0.12,
			scale: [2.4, 3.6],
			reach: 60,
			ground: true,
			where: (x, z) =>
				Math.max(banks(x, z), meadow(x, z) * clumps(x, z, 15, 34, 0.62)),
		},
		{
			id: "weed_plant_02",
			density: 0.08,
			scale: [1.6, 2.6],
			reach: 50,
			ground: true,
			where: (x, z) => (1 - meadow(x, z)) * (river(x, z) > 5 ? 1 : 0) * 0.8,
		},
		{
			id: "fern_02",
			density: 0.05,
			scale: [1.2, 1.9],
			reach: 70,
			ground: true,
			where: (x, z) =>
				banks(x, z) * 0.6 + meadow(x, z) * clumps(x, z, 20, 35, 0.72),
		},
		{
			id: "shrub_03",
			density: 0.03,
			scale: [2, 3],
			reach: 80,
			where: (x, z) => meadow(x, z) * clumps(x, z, 18, 36, 0.6),
		},
		{
			id: "shrub_04",
			density: 0.02,
			scale: [1.6, 2.4],
			reach: 90,
			where: (x, z) => meadow(x, z) * clumps(x, z, 22, 37, 0.62),
		},
		{
			id: "shrub_02",
			density: 0.008,
			scale: [0.8, 1.3],
			reach: 180,
			where: (x, z) => meadow(x, z) * clumps(x, z, 30, 38, 0.58),
		},
		{
			id: "rock_07",
			density: 0.03,
			scale: [1.5, 4],
			reach: 70,
			sink: 0.04,
			tilt: 0.3,
			where: (x, z) => Math.max(banks(x, z), (1 - meadow(x, z)) * 0.5),
		},
		{
			id: "stone_01",
			density: 0.04,
			scale: [2, 6],
			reach: 60,
			sink: 0.02,
			tilt: 0.4,
			where: (x, z) => (1 - meadow(x, z)) * 0.8 + 0.1,
		},
		{
			id: "rock_moss_set_01",
			density: 0.0025,
			scale: [0.7, 1.4],
			reach: 200,
			sink: 0.25,
			where: (x, z) => meadow(x, z) * clumps(x, z, 40, 39, 0.66),
		},
		{
			id: "rock_moss_set_02",
			density: 0.0025,
			scale: [0.7, 1.4],
			reach: 200,
			sink: 0.25,
			where: (x, z) => meadow(x, z) * clumps(x, z, 40, 40, 0.66),
		},
		{
			id: "boulder_01",
			density: 0.002,
			scale: [0.8, 1.8],
			reach: 200,
			sink: 0.2,
			tilt: 0.2,
			where: (x, z) =>
				Math.max(banks(x, z) * 0.6, meadow(x, z) * clumps(x, z, 35, 41, 0.7)),
		},
		{
			id: "tree_stump_01",
			density: 0.0015,
			scale: [0.9, 1.3],
			reach: 150,
			sink: 0.05,
			where: (x, z) => meadow(x, z) * clumps(x, z, 45, 42, 0.6),
		},
		{
			id: "dead_tree_trunk",
			density: 0.0008,
			scale: [0.9, 1.4],
			reach: 150,
			sink: 0.05,
			where: (x, z) => meadow(x, z) * clumps(x, z, 45, 43, 0.62),
		},
		{
			id: "island_tree_01",
			tree: true,
			density: 0.0012,
			scale: [1.6, 2.3],
			reach: 300,
			sink: 0.1,
			where: (x, z) => meadow(x, z) * ring(x, z) * clumps(x, z, 40, 44, 0.45),
		},
		{
			id: "island_tree_02",
			tree: true,
			density: 0.001,
			scale: [1.8, 2.6],
			reach: 300,
			sink: 0.1,
			where: (x, z) => meadow(x, z) * ring(x, z) * clumps(x, z, 40, 45, 0.47),
		},
		{
			id: "tree_small_02",
			tree: true,
			density: 0.001,
			scale: [1.5, 2.2],
			reach: 300,
			sink: 0.1,
			where: (x, z) => meadow(x, z) * ring(x, z) * clumps(x, z, 35, 46, 0.5),
		},
		...biomePlants(clumps),
	];
}
