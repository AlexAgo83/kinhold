/**
 * Biomes per seed, slice 4 (M-2247, docs/design/biome-layout.md): one seed per run, `biome-layout:<seed>`.
 *
 * A save written the way the game wrote it before the layout moved (the company walked from the ford to the market and
 * the salt post where the fixed plan put them, so its explored tiles and visited places are the plan's) is loaded on
 * this build with the seed. The Broad map is shot with the map revealed (the developer setting), then the company is
 * moved to a point inside each biome of that seed (`followBiome` of the biome walk's start) and the view is shot there.
 * CHECK lines give the biome under the company, each place's biome, and whether the old save's knowledge was kept.
 */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { biomeOf } from "../src/sim/world/biome-layout";
import { followBiome } from "../src/sim/world/follow-biome";
import { coldLakeOf, placesOf, saltPanOf } from "../src/sim/world/seed-places";
import { type BiomeId, biomeAt, places } from "../src/sim/world/world-plan";
import { exploredCount, exploredFromSave } from "../src/sim/world-explored";
import {
	createKnowledge,
	knowledgeToSave,
	type WorldKnowledgeSave,
	walkTo,
} from "../src/sim/world-explored-knowledge";
import { biomeStarts } from "./capture-biome-walk";
import {
	frameTimes,
	type Player,
	read,
	reloadAt,
	saveFromMenu,
	waitFloraBuilt,
} from "./capture-generated-tile";

const expect = assertion.configure({ timeout: 120_000 });

/**
 * A point inside each biome on the plan, carried to the seed's layout by `followBiome`: the biome walk's starts, but
 * Lanternfell's lies 7.8 km from the core, inside the ring's 8.3 km Thistlewake, so its view starts 1.7 km further north.
 */
const views: readonly [BiomeId, number, number][] = [
	["thistlewake", biomeStarts.thistlewake.x, biomeStarts.thistlewake.y],
	["lanternfell", biomeStarts.lantern.x, 10500],
	["ochre-steps", biomeStarts.ochre.x, biomeStarts.ochre.y],
	["saltmeadow", biomeStarts.saltmeadow.x, biomeStarts.saltmeadow.y],
];

/** The knowledge an older game kept: walked from the ford to the market, then on to the salt post, at the plan's places. */
function oldKnowledge(): WorldKnowledgeSave {
	const knowledge = createKnowledge();
	const at = (id: string) => {
		const place = places.find((candidate) => candidate.id === id);
		if (!place) throw new Error(`No place ${id} in the plan`);
		return place;
	};
	let from = at("thistlewake-ford");
	for (const to of [at("furrow-market"), at("salt-post")]) {
		const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 40);
		for (let step = 0; step <= steps; step++)
			walkTo(
				knowledge,
				from.x + ((to.x - from.x) * step) / steps,
				from.y + ((to.y - from.y) * step) / steps,
				places,
			);
		from = to;
	}
	return knowledgeToSave(knowledge);
}

const savedKnowledge = (page: Page) =>
	page.evaluate(
		() =>
			JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]")[0]?.save
				?.session?.explored as WorldKnowledgeSave | undefined,
	);

export async function biomeLayoutShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
	which: string | undefined,
) {
	const seed = Number(which ?? 11);
	if (!Number.isInteger(seed)) throw new Error(`Unknown seed ${which}`);
	for (const place of placesOf(seed)) {
		const planned = places.find(({ id }) => id === place.id) ?? place;
		const want = biomeAt(planned.x, planned.y);
		const got = biomeOf(seed, place.x, place.y);
		console.log(
			`CHECK biome-layout ${seed} place ${place.id} at ${place.x.toFixed(0)} ${place.y.toFixed(0)} in ${got}, plan ${want} ${got === want ? "ok" : "MOVED OUT"}`,
		);
	}
	for (const [name, [x, y]] of [
		["cold lake", coldLakeOf(seed)],
		["salt pan", saltPanOf(seed)],
	] as const)
		console.log(
			`CHECK biome-layout ${seed} ${name} at ${x.toFixed(0)} ${y.toFixed(0)} in ${biomeOf(seed, x, y)}`,
		);

	await saveFromMenu(page);
	const old = oldKnowledge();
	await page.evaluate((explored) => {
		const slots = JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]");
		for (const { save } of slots) save.session = { ...save.session, explored };
		localStorage.setItem("kinfall.saves", JSON.stringify(slots));
	}, old);
	const home = biomeStarts.thistlewake;
	await reloadAt(page, home.x, { feet: true, north: home.y, seed });
	await face();
	await expect(canvas).toHaveAttribute("data-world-seed", String(seed));
	await expect
		.poll(async () => Number(await canvas.getAttribute("data-detail-tiles")))
		.toBeGreaterThan(1);
	await page.keyboard.press("KeyM");
	await page.waitForTimeout(4000);
	await shot(`biome-layout-${seed}-0-map`);
	await page.keyboard.press("KeyM");
	await page.waitForTimeout(1000);
	// Saved again on this build: the old save's visited places must come back, and the explored tiles.
	await saveFromMenu(page);
	const kept = await savedKnowledge(page);
	// The company stands 5 km from the ford after the load and marks its own tiles: every old tile must still be set.
	const before = exploredFromSave(old.explored)?.bits ?? new Uint8Array();
	const after = exploredFromSave(kept?.explored)?.bits ?? new Uint8Array();
	const lost = before.reduce(
		(sum, byte, index) => sum + (byte & ~(after[index] ?? 0) ? 1 : 0),
		0,
	);
	const visited = kept?.places.visited.join(" ") ?? "none";
	console.log(
		`CHECK biome-layout ${seed} old save visited ${old.places.visited.join(" ")}, after load ${visited}; explored tiles ${exploredCount({ bits: before })} before, ${exploredCount({ bits: after })} after, ${lost === 0 ? "all kept" : `${lost} bytes LOST`}`,
	);

	let index = 0;
	for (const [biome, planX, planY] of views) {
		index++;
		const [x, y] = followBiome(seed, planX, planY);
		await reloadAt(page, x, { feet: true, north: y, seed });
		await face();
		await expect
			.poll(async () => Number(await canvas.getAttribute("data-detail-tiles")))
			.toBeGreaterThan(1);
		await waitFloraBuilt(page, canvas, 10_000);
		const { position } = await read<Player>(canvas, "data-player");
		const under = biomeOf(seed, position.x, position.y);
		const frames = await frameTimes(page);
		console.log(
			`CHECK biome-layout ${seed} ${biome} view at ${position.x.toFixed(0)} ${position.y.toFixed(0)}: biome under the company ${under} ${under === biome ? "ok" : "WRONG"}, frame mean ${frames.mean.toFixed(1)} worst ${frames.worst.toFixed(1)}`,
		);
		await shot(`biome-layout-${seed}-${index}-${biome}`);
	}
}
