import type { FordContent } from "../src/sim/ford-world.ts";

const tollPost = { x: 38, y: 28 };

export const fordContent = {
	sideMeters: 500,
	// The river follows the seam between two columns of prototype regions.
	ford: { x: 32, y: 28 },
	river: { maxBankWidth: 3, fordRadius: 1 },
	village: { position: { x: 19, y: 25 }, stock: { food: 54, visible: true } },
	tollPost: { position: tollPost, stock: { food: 36, visible: true } },
	raiderCamp: { position: { x: 49, y: 45 }, food: 0 },
	ruin: { x: 17, y: 42 },
	overlook: { x: 36, y: 30 },
	wolfDen: { x: 22, y: 50 },
	huntingGround: { x: 12, y: 32 },
	villagerGroups: [
		{ count: 8, workplace: { x: 15, y: 22 }, harvest: 5 },
		{ count: 7, workplace: { x: 22, y: 18 }, harvest: 5 },
		{ count: 3, workplace: tollPost, harvest: 0 },
	],
	raiderCount: 7,
	wolfCount: 4,
} satisfies FordContent;
