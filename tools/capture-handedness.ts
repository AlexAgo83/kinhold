/**
 * East on the right (M-2231): the field from the start of seed 11 facing north, east, south and west, then the Broad
 * map. Each field view prints where plan east and north fall on the screen, so a capture says by itself which way
 * the world is drawn. Run it on two branches to compare the mirrored world with the standard one.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { reloadAt, saveFromMenu } from "./capture-generated-tile";

const degrees = Math.PI / 180;
const start = { x: 4608, y: 1280 };
const bearings = [
	{ name: "north", yaw: 0 },
	{ name: "east", yaw: 90 * degrees },
	{ name: "south", yaw: 180 * degrees },
	{ name: "west", yaw: -90 * degrees },
] as const;

export async function handednessShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await saveFromMenu(page);
	for (const { name, yaw } of bearings) {
		await reloadAt(page, start.x, {
			north: start.y,
			seed: 11,
			camera: {
				zoom: 60,
				pitch: 35 * degrees,
				yaw,
				x: start.x,
				y: start.y,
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
		await page.waitForTimeout(6_000);
		console.log(
			`CHECK handedness ${name}: camera bearing ${Math.round(yaw / degrees)} degrees`,
		);
		// The compass needle points at north on the screen: with east on the right it turns by minus the bearing.
		const needle = await page
			.locator(".kf-hud-needle")
			.first()
			.evaluate((node) => getComputedStyle(node).transform)
			.catch(() => "none");
		console.log(`CHECK handedness ${name}: compass needle ${needle}`);
		await shot(`handedness-${name}`);
	}
	// Close on the company, facing east: its figures, their hands and what they hold.
	await reloadAt(page, start.x, {
		north: start.y,
		seed: 11,
		camera: {
			zoom: 7,
			pitch: 20 * degrees,
			yaw: 90 * degrees,
			x: start.x,
			y: start.y,
			free: true,
			attached: true,
		},
	});
	await page.waitForTimeout(8_000);
	await shot("handedness-company");
	await page.keyboard.press("KeyM");
	await page.waitForTimeout(4_000);
	const marker = await page
		.locator("[data-company-marker]")
		.first()
		.getAttribute("data-company-marker")
		.catch(() => null);
	console.log(`CHECK handedness map: company marker ${marker ?? "none"}`);
	await shot("handedness-map");
}
