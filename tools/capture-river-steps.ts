/**
 * The steep gorge the operator showed on 2026-12-13 (M-2226): world seed 2198473683, the developer panel's view
 * `seed=2198473683;cam=1546.3,213.8,-8015.2;target=1568.7,66.7,-8203.5`, the free camera 240 m from the river it
 * looks down at (37.8 degrees, facing south). Its river was drawn as a staircase of translucent walls. A second shot
 * looks at the same reach from 120 m.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { reloadAt, saveFromMenu } from "./capture-generated-tile";

const degrees = Math.PI / 180;
const target = { x: 1568.7, y: -8203.5 };
const views = [
	{ name: "operator", zoom: 240 },
	{ name: "near", zoom: 120 },
] as const;

export async function riverStepsShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await saveFromMenu(page);
	for (const { name, zoom } of views) {
		await reloadAt(page, target.x, {
			north: target.y,
			seed: 2198473683,
			camera: {
				zoom,
				pitch: 37.8 * degrees,
				yaw: 3.0232,
				x: target.x,
				y: target.y,
				free: true,
				attached: false,
			},
		});
		await expect
			.poll(
				async () => Number(await canvas.getAttribute("data-detail-tiles")),
				{ timeout: 120_000 },
			)
			.toBeGreaterThan(1);
		let last = -1;
		for (let wait = 0; wait < 20; wait++) {
			const now = Number(await canvas.getAttribute("data-detail-tiles"));
			if (now === last) break;
			last = now;
			await page.waitForTimeout(3_000);
		}
		console.log(`CHECK river-steps ${name}: ${last} detail tiles`);
		await page.waitForTimeout(6_000);
		await shot(`river-steps-${name}`);
	}
}
