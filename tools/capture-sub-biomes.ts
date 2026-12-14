/**
 * The sub-biomes in the game (M-2286, docs/design/sub-biomes.md): one seed per run, `sub-biomes:<seed>`.
 *
 * For each sub-biome a point is searched on the seed's Broad where it is strong (the biome's weight, the coarse
 * height's slope and its ring mean, the distance to the rivers, the sub-biome's own share function), then the company
 * is moved there and the view is shot at human height. CHECK lines give the point and the measure that chose it.
 */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { biomeWeightsAt, coarseHeightAt } from "../src/sim/world/coarse-field";
import { createDressing, type SpeciesKind } from "../src/sim/world/dressing";
import { seaLevel } from "../src/sim/world/island";
import { riverDistanceSquared, waterways } from "../src/sim/world/polylines";
import {
	badlandsShare,
	birchRise,
	birchShare,
	bogShare,
	creekShare,
	darkShare,
	duneShare,
	floodShare,
	mesaShare,
	oasisShare,
	reedShare,
	screeShare,
	snowShare,
} from "../src/sim/world/sub-biome";
import { biomeIds } from "../src/sim/world/world-plan";
import {
	frameTimes,
	type Player,
	read,
	reloadAt,
	saveFromMenu,
	waitFloraBuilt,
} from "./capture-generated-tile";

const expect = assertion.configure({ timeout: 120_000 });
const id = (name: string) =>
	biomeIds.indexOf(name as (typeof biomeIds)[number]);
const lantern = id("lanternfell");
const salt = id("saltmeadow");
const ochre = id("ochre-steps");
const thistle = id("thistlewake");

type Point = { x: number; y: number; score: number };

/** The best point of a grid over the Broad for a score (0 where the sub-biome is absent). */
function search(
	seed: number,
	score: (x: number, y: number, at: Probe) => number,
	step = 160,
	reach = 22000,
): Point {
	let best: Point = { x: 0, y: 0, score: -1 };
	for (let x = -reach; x <= reach; x += step)
		for (let y = -reach; y <= reach; y += step) {
			const weights = biomeWeightsAt(seed, x, y);
			const at = probe(seed, x, y, weights);
			// On land only: the grid reaches beyond the island.
			if (at.height < seaLevel + 4) continue;
			const value = score(x, y, at);
			if (value > best.score) best = { x, y, score: value };
		}
	return best;
}

type Probe = {
	weights: ArrayLike<number>;
	height: number;
	slope: number;
	ring: number;
	river: number;
	/** Rise of the ground to the north over 60 m: positive where the slope faces south. */
	rise: number;
};

const waterCache = new Map<number, ReturnType<typeof waterways>>();
function probe(
	seed: number,
	x: number,
	y: number,
	weights: ArrayLike<number>,
): Probe {
	const h = (dx: number, dy: number) =>
		coarseHeightAt(seed, x + dx, y + dy, biomeWeightsAt(seed, x + dx, y + dy));
	const height = h(0, 0);
	const east = h(60, 0);
	const north = h(0, 60);
	const slope = Math.hypot(east - height, north - height) / 60;
	const ring =
		(h(150, 0) +
			h(-150, 0) +
			h(0, 150) +
			h(0, -150) +
			h(105, 105) +
			h(-105, -105)) /
		6;
	let waters = waterCache.get(seed);
	if (!waters) {
		waters = waterways(seed);
		waterCache.set(seed, waters);
	}
	return {
		weights,
		height,
		slope,
		ring,
		river: Math.sqrt(riverDistanceSquared(waters, x, y)),
		rise: north - height,
	};
}

/** The sub-biomes and the score that finds each. */
const wanted: readonly [string, (seed: number) => Point][] = [
	[
		"scree-faces-south",
		(seed) =>
			search(seed, (_x, _y, p) =>
				(p.weights[lantern] ?? 0) > 0.9 && p.height < 400 && p.rise > 10
					? screeShare(p.slope, 0)
					: 0,
			),
	],
	[
		"scree-faces-north",
		(seed) =>
			search(seed, (_x, _y, p) =>
				(p.weights[lantern] ?? 0) > 0.9 && p.height < 400 && p.rise < -10
					? screeShare(p.slope, 0)
					: 0,
			),
	],
	[
		"bog",
		(seed) =>
			search(seed, (_x, _y, p) =>
				(p.weights[lantern] ?? 0) > 0.9 && p.height < 400
					? bogShare(p.slope, p.height - p.ring)
					: 0,
			),
	],
	[
		"snow",
		(seed) =>
			search(seed, (x, y, p) =>
				(p.weights[lantern] ?? 0) > 0.9
					? snowShare(seed, x, y, p.height, 0)
					: 0,
			),
	],
	[
		"dark-pines",
		(seed) =>
			search(seed, (_x, _y, p) =>
				(p.weights[lantern] ?? 0) > 0.9 && p.slope < 0.12
					? darkShare(p.height)
					: 0,
			),
	],
	[
		"badlands",
		(seed) =>
			search(seed, (_x, _y, p) =>
				(p.weights[ochre] ?? 0) > 0.9 ? badlandsShare(p.slope) : 0,
			),
	],
	[
		"mesa",
		(seed) =>
			search(seed, (_x, _y, p) =>
				(p.weights[ochre] ?? 0) > 0.9
					? mesaShare(p.slope, p.height - p.ring)
					: 0,
			),
	],
	[
		"oasis",
		(seed) =>
			search(seed, (_x, _y, p) =>
				(p.weights[ochre] ?? 0) > 0.9
					? oasisShare(p.river, p.height - p.ring)
					: 0,
			),
	],
	[
		"dunes",
		(seed) =>
			search(seed, (x, y, p) =>
				(p.weights[salt] ?? 0) > 0.9
					? duneShare(seed, x, y, p.height - seaLevel)
					: 0,
			),
	],
	[
		"reed-marsh",
		(seed) =>
			search(seed, (_x, _y, p) =>
				(p.weights[salt] ?? 0) > 0.9 ? reedShare(p.river) : 0,
			),
	],
	[
		"creeks",
		(seed) =>
			search(
				seed,
				(x, y, p) =>
					(p.weights[salt] ?? 0) > 0.9
						? creekShare(seed, x, y, p.height - seaLevel)
						: 0,
				80,
			),
	],
	[
		"flood-meadows",
		(seed) =>
			search(seed, (_x, _y, p) =>
				(p.weights[thistle] ?? 0) > 0.9
					? floodShare(p.river, p.height - p.ring)
					: 0,
			),
	],
	[
		"birch-copses",
		(seed) =>
			search(seed, (x, y, p) =>
				(p.weights[thistle] ?? 0) > 0.9
					? birchShare(seed, x, y, birchRise + 1.5)
					: 0,
			),
	],
];

/** The new plants and the biome each grows in: a point where the dressing plants the kind thickest, on land. */
const plants: readonly [string, SpeciesKind, string][] = [
	["reed", "reed", "saltmeadow"],
	["birch", "birch", "thistlewake"],
	["juniper", "juniper", "lanternfell"],
	["statice", "statice", "saltmeadow"],
	["yucca", "yucca", "ochre-steps"],
	["gorse", "gorse", "thistlewake"],
	["cottongrass", "cottongrass", "lanternfell"],
	["lichen", "lichen", "lanternfell"],
	["marram", "marram", "saltmeadow"],
	["iris", "iris", "saltmeadow"],
	["heather", "heather", "thistlewake"],
	["poppy", "poppy", "thistlewake"],
	["cornflower", "cornflower", "thistlewake"],
	["log", "log", "lanternfell"],
	["stump", "stump", "lanternfell"],
	["stones", "stones", "ochre-steps"],
	["mushroom", "mushroom", "lanternfell"],
];

function plantPoint(seed: number, kind: SpeciesKind): Point {
	const dressing = createDressing(seed);
	let best: Point = { x: 0, y: 0, score: -1 };
	for (let x = -22000; x <= 22000; x += 320)
		for (let y = -22000; y <= 22000; y += 320) {
			const weights = biomeWeightsAt(seed, x, y);
			const at = probe(seed, x, y, weights);
			if (
				at.height < seaLevel + 6 ||
				at.slope > (kind === "lichen" ? 0.8 : 0.15) ||
				dressing.blocked(x, y)
			)
				continue;
			const here = dressing.at(x, y);
			// A frame with a pine at the camera's feet hides the plant: keep to open ground.
			if (kind === "juniper" && here.pine > 0.8) continue;
			const score = here[kind] / dressing.peak[kind];
			if (score > best.score) best = { x, y, score };
		}
	return best;
}

export async function subBiomeShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
	which: string | undefined,
) {
	const seed = Number(
		(which ?? "11").replace(/-?(plants|scree-hours)$/, "") || 11,
	);
	if (!Number.isInteger(seed)) throw new Error(`Unknown seed ${which}`);
	const set = which?.endsWith("plants")
		? "plants"
		: which?.endsWith("scree-hours")
			? "scree-hours"
			: "sub-biomes";
	const points =
		set === "scree-hours"
			? wanted
					.filter(([name]) => name === "scree-faces-south")
					.map(([name, find]) => ({ name, at: find(seed) }))
			: set === "plants"
				? plants.map(([name, kind]) => ({
						name: `plant-${name}`,
						at: plantPoint(seed, kind),
					}))
				: wanted.map(([name, find]) => ({ name, at: find(seed) }));
	for (const { name, at } of points)
		console.log(
			`CHECK sub-biomes ${seed} ${name} at ${at.x} ${at.y} score ${at.score.toFixed(2)}`,
		);
	await saveFromMenu(page);
	let index = 0;
	for (const { name, at } of points) {
		index++;
		if (at.score <= 0.3) {
			console.log(`CHECK sub-biomes ${seed} ${name} not found on this seed`);
			continue;
		}
		await reloadAt(page, at.x, { feet: true, north: at.y, seed });
		await face();
		await expect(canvas).toHaveAttribute("data-world-seed", String(seed));
		await expect
			.poll(async () => Number(await canvas.getAttribute("data-detail-tiles")))
			.toBeGreaterThan(1);
		await waitFloraBuilt(page, canvas, 10_000);
		const { position } = await read<Player>(canvas, "data-player");
		const frames = await frameTimes(page);
		console.log(
			`CHECK sub-biomes ${seed} ${name} view at ${position.x.toFixed(0)} ${position.y.toFixed(0)}: ${JSON.stringify(frames)}`,
		);
		if (set === "scree-hours") {
			// The same point with one ground feature off at a time: the shadows, the normal map, the steep-face reads.
			for (const flag of ["noshadow", "nobump", "planar"]) {
				await reloadAt(page, at.x, {
					feet: true,
					north: at.y,
					seed,
					groundDebug: flag,
				});
				await face();
				await expect(canvas).toHaveAttribute("data-world-seed", String(seed));
				await expect
					.poll(async () =>
						Number(await canvas.getAttribute("data-detail-tiles")),
					)
					.toBeGreaterThan(1);
				await waitFloraBuilt(page, canvas, 10_000);
				await shot(`sub-biomes-${seed}-${name}-${flag}`);
			}
			continue;
		}
		await shot(`sub-biomes-${seed}-${String(index).padStart(2, "0")}-${name}`);
		if (name === "dunes" || name === "creeks") {
			// The same place from higher up: ridges and channels read from the air, not at the feet.
			await page.mouse.wheel(0, 1500);
			await page.waitForTimeout(800);
			await shot(
				`sub-biomes-${seed}-${String(index).padStart(2, "0")}-${name}-high`,
			);
		}
	}
}
