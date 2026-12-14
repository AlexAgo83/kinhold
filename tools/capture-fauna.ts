/**
 * The ambient fauna (M-2304, docs/design/ambient-fauna.md): one seed per run, `fauna:<seed>`.
 *
 * For each biome a land point is searched where the biome's weight is high, the company is moved there at 12 h and
 * the view is shot with `fauna=boost` (birds and butterflies drawn three times larger and closer, see worldParticles)
 * facing the horizon so the sky and a meadow are in the frame. CHECK lines give the point.
 */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { biomeWeightsAt, coarseHeightAt } from "../src/sim/world/coarse-field";
import { seaLevel } from "../src/sim/world/island";
import { biomeIds } from "../src/sim/world/world-plan";
import {
	reloadAt,
	saveFromMenu,
	waitFloraBuilt,
} from "./capture-generated-tile";

const expect = assertion.configure({ timeout: 120_000 });

/** The land point of a grid where a biome weighs most, on gentle ground. */
function heart(seed: number, biome: number) {
	let best = { x: 0, y: 0, score: -1 };
	for (let x = -20000; x <= 20000; x += 400)
		for (let y = -20000; y <= 20000; y += 400) {
			const weights = biomeWeightsAt(seed, x, y);
			const land = coarseHeightAt(seed, x, y, weights) - seaLevel;
			if (land < 8 || land > 60) continue;
			const score = weights[biome] as number;
			if (score > best.score) best = { x, y, score };
		}
	return best;
}

export async function faunaShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
	which: string | undefined,
) {
	const seed = Number(which ?? "11");
	if (!Number.isInteger(seed)) throw new Error(`Unknown seed ${which}`);
	await saveFromMenu(page);
	let index = 0;
	for (const name of biomeIds) {
		index++;
		const at = heart(seed, biomeIds.indexOf(name));
		console.log(
			`CHECK fauna ${seed} ${name} at ${at.x} ${at.y} weight ${at.score.toFixed(2)}`,
		);
		await reloadAt(page, at.x, { feet: true, north: at.y, seed, fauna: true });
		await face();
		await expect(canvas).toHaveAttribute("data-world-seed", String(seed));
		await expect
			.poll(async () => Number(await canvas.getAttribute("data-detail-tiles")))
			.toBeGreaterThan(1);
		await waitFloraBuilt(page, canvas, 10_000);
		// The pools fill over their first seconds of life.
		await page.waitForTimeout(6000);
		await shot(`fauna-${seed}-${String(index).padStart(2, "0")}-${name}`);
	}
}
