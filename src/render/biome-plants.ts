import type { Plant } from "./ford-flora";

/** A noise mask in 0..1 that gathers plants in clumps (ford-flora's own). */
type Clumps = (
	x: number,
	z: number,
	scale: number,
	seed: number,
	cut: number,
) => number;

/**
 * The plants that belong to one biome: none on the baked meadow, and only as far as the dressing of
 * generated ground plants their kind (see dressing-tries' species).
 */
export const biomePlants = (clumps: Clumps): Plant[] => [
	// Lanternfell's pines: a forest wherever the highland's dressing plants them.
	...(
		[
			[1, 0.002, 1.05, 1.45],
			[2, 0.0016, 1.0, 1.4],
			[3, 0.0012, 1.1, 1.4],
		] as const
	).map(([n, density, low, high]) => ({
		id: `pine_0${n}`,
		tree: true,
		density,
		scale: [low, high] as [number, number],
		reach: 300,
		sink: 0.1,
		where: (x: number, z: number) => clumps(x, z, 70, 48 + n, 0.2),
	})),
	// Ochre Steps' thorn scrub in loose patches, and a lone acacia here and there.
	...(
		[
			[1, 0.012, 0.9, 1.3],
			[2, 0.016, 0.8, 1.2],
		] as const
	).map(([n, density, low, high]) => ({
		id: `thorn_0${n}`,
		density,
		scale: [low, high] as [number, number],
		reach: 90,
		where: (x: number, z: number) => clumps(x, z, 24, 52 + n, 0.35),
	})),
	// Saltmeadow's glasswort: red tufts in clumps over the pans, the grey-green ones fewer.
	...(
		[
			[1, 0.03, 0.8, 1.3],
			[2, 0.018, 0.8, 1.2],
		] as const
	).map(([n, density, low, high]) => ({
		id: `glasswort_0${n}`,
		density,
		scale: [low, high] as [number, number],
		reach: 60,
		where: (x: number, z: number) => clumps(x, z, 16, 60 + n, 0.3),
	})),
	// Thistlewake's weeping willows, only along a river (`water`), and its thistles in loose clumps in the grass.
	...(
		[
			[1, 0.0012, 0.9, 1.15],
			[2, 0.0008, 0.9, 1.2],
		] as const
	).map(([n, density, low, high]) => ({
		id: `willow_0${n}`,
		tree: true,
		density,
		scale: [low, high] as [number, number],
		reach: 300,
		sink: 0.1,
		// The channel floor is 30 m either side of a river's line (bedFloor in coarse-field.ts): the water stands there.
		bank: 32,
		water: 50,
		where: (x: number, z: number) => clumps(x, z, 40, 64 + n, 0.25),
	})),
	...(
		[
			[1, 0.012, 0.85, 1.2],
			[2, 0.006, 0.85, 1.15],
		] as const
	).map(([n, density, low, high]) => ({
		id: `thistle_0${n}`,
		density,
		scale: [low, high] as [number, number],
		reach: 80,
		where: (x: number, z: number) => clumps(x, z, 18, 68 + n, 0.35),
	})),
	// Saltmeadow's reeds: dense stands, only as far as the reed marsh's dressing plants them.
	...(
		[
			[1, 0.2, 0.9, 1.3],
			[2, 0.14, 0.9, 1.3],
		] as const
	).map(([n, density, low, high]) => ({
		id: `reed_0${n}`,
		density,
		scale: [low, high] as [number, number],
		reach: 60,
		where: (x: number, z: number) => clumps(x, z, 14, 72 + n, 0.25),
	})),
	// Thistlewake's birches: loose trees, only where the birch copses' dressing plants them.
	...(
		[
			[1, 0.0016, 0.9, 1.2],
			[2, 0.001, 0.9, 1.2],
		] as const
	).map(([n, density, low, high]) => ({
		id: `birch_0${n}`,
		tree: true,
		density,
		scale: [low, high] as [number, number],
		reach: 300,
		sink: 0.1,
		where: (x: number, z: number) => clumps(x, z, 50, 76 + n, 0.2),
	})),
	// A second plant for each main biome: Lanternfell's junipers, Saltmeadow's sea lavender, the Ochre Steps' yucca
	// and Thistlewake's gorse, each as far as the dressing of generated ground plants its kind.
	...(
		[
			["juniper_01", 0.04, 0.9, 1.3, 26, 78],
			["juniper_02", 0.025, 0.9, 1.3, 30, 79],
			["statice_01", 0.08, 0.8, 1.2, 14, 80],
			["statice_02", 0.05, 0.8, 1.2, 14, 81],
			["yucca_01", 0.02, 0.85, 1.25, 30, 82],
			["gorse_01", 0.04, 0.85, 1.25, 20, 83],
			["cottongrass_01", 0.1, 0.85, 1.25, 18, 84],
			["lichen_01", 0.12, 0.8, 1.3, 14, 85],
			["marram_01", 0.08, 0.85, 1.25, 20, 86],
			["iris_01", 0.08, 0.85, 1.2, 16, 87],
			["heather_01", 0.02, 0.85, 1.25, 22, 88],
			["poppy_01", 0.025, 0.85, 1.2, 14, 89],
			["cornflower_01", 0.02, 0.85, 1.2, 14, 90],
		] as const
	).map(([id, density, low, high, size, seed]) => ({
		id,
		density,
		scale: [low, high] as [number, number],
		reach: 80,
		where: (x: number, z: number) => clumps(x, z, size, seed, 0.15),
	})),
	// Ground details: ten times thinner than the plants and gathered in a few patches (a log, a stump or a
	// stone scatter here and there, mushrooms in small groups), so the ground reads as lived in, not strewn.
	...(
		[
			["log_01", 0.0025, 0.8, 1.3, 48, 91, 0.7],
			["stump_01", 0.0025, 0.8, 1.3, 40, 92, 0.7],
			["stones_01", 0.005, 0.7, 1.5, 36, 93, 0.6],
			["mushroom_01", 0.008, 0.85, 1.2, 22, 94, 0.7],
		] as const
	).map(([id, density, low, high, size, seed, cut]) => ({
		id,
		density,
		scale: [low, high] as [number, number],
		reach: 80,
		where: (x: number, z: number) => clumps(x, z, size, seed, cut),
	})),
	{
		id: "acacia_01",
		tree: true,
		density: 0.0005,
		scale: [0.85, 1.2],
		reach: 300,
		sink: 0.05,
		where: () => 1,
	},
];
