/**
 * Two shallow shores of seed 11 (M-2198). The east coast at (19400, 0), a Saltmeadow shore whose ground falls about
 * 2 percent from a dry beach 5 m over the sea level into water 2 m deep 200 m out; its pale salt crust already holds
 * the pebble layer. The west coast at (-5650, 0), a Thistlewake meadow falling into water 8 m deep 200 m out, where
 * the sand and gravel of the sea floor show against the grass. Each seen from above (the free camera 120 m away,
 * looking out to sea and down) and from the beach (the camera close and low, tilted to the horizon), twice, 6 m
 * apart along the shore, so the sea's shimmer can be compared between two near shots. For the sea floor of
 * M-2193 and the sea render of M-2192.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { reloadAt, saveFromMenu } from "./capture-generated-tile";

const degrees = Math.PI / 180;
const shores = [
	{ name: "east", x: 19400, y: 0, yaw: 90 * degrees },
	{ name: "west", x: -5650, y: 0, yaw: -90 * degrees },
] as const;
const shots = [
	{ name: "above-a", north: 0, camera: { zoom: 120, pitch: 58 * degrees } },
	{ name: "above-b", north: 6, camera: { zoom: 120, pitch: 58 * degrees } },
	{ name: "beach-a", north: 0, camera: { zoom: 14, pitch: 4 * degrees } },
	{ name: "beach-b", north: 6, camera: { zoom: 14, pitch: 4 * degrees } },
] as const;
const views = shores.flatMap((shore) =>
	shots.map((view) => ({ ...view, shore, name: `${shore.name}-${view.name}` })),
);

export async function shoreShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await saveFromMenu(page);
	for (const { name, north, camera, shore } of views) {
		const y = shore.y + north;
		await reloadAt(page, shore.x, {
			north: y,
			seed: 11,
			camera: {
				...camera,
				yaw: shore.yaw,
				x: shore.x,
				y,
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
		// Wait until the detail tiles stop arriving, so a patch of coarse ground is told from real ground.
		let last = -1;
		for (let wait = 0; wait < 20; wait++) {
			const now = Number(await canvas.getAttribute("data-detail-tiles"));
			if (now === last) break;
			last = now;
			await page.waitForTimeout(3_000);
		}
		console.log(`CHECK shore ${name}: ${last} detail tiles`);
		if (name.includes("beach")) {
			// A saved tilt is not kept on load: tilt the free camera down to the horizon with a real middle drag
			// upward, as a player would (capture-horizon.ts does the same).
			await page.mouse.move(683, 500);
			await page.mouse.down({ button: "middle" });
			for (let step = 1; step <= 10; step++)
				await page.mouse.move(683, 500 - step * 25);
			await page.mouse.up({ button: "middle" });
			await page.mouse.move(683, 120);
		}
		await page.waitForTimeout(10_000);
		await shot(`shore-${name}`);
	}
}
