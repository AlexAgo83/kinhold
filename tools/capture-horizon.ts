/**
 * The distant horizon over generated ground (M-1998), on world seed 11: Thistlewake east seen from the free
 * camera's highest view (120 m away, about 100 m up, looking east), and Lanternfell's massifs seen from 3 km
 * south of the study spot, the camera close behind the company, low and looking north.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { reloadAt, saveFromMenu } from "./capture-generated-tile";

const degrees = Math.PI / 180;
const views = [
	{
		name: "thistlewake-east",
		at: { x: 6200, y: 400 },
		camera: { zoom: 120, pitch: 58 * degrees, yaw: 90 * degrees },
	},
	{
		// The north shore of seed 11: ground at 73 m, then the beach into the sea (M-2162).
		name: "sea-north",
		at: { x: 6144, y: -13150 },
		camera: { zoom: 120, pitch: 58 * degrees, yaw: 0 },
	},
	{
		name: "sea-north-wide",
		at: { x: 6144, y: -13150 },
		camera: { zoom: 120, pitch: 25 * degrees, yaw: 0 },
	},
	{
		name: "lanternfell-3km",
		at: { x: 1000, y: 5800 },
		camera: { zoom: 14, pitch: 4 * degrees, yaw: 0 },
	},
] as const;

export async function horizonShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await saveFromMenu(page);
	for (const { name, at, camera } of views) {
		await reloadAt(page, at.x, {
			north: at.y,
			seed: 11,
			camera: { ...camera, x: at.x, y: at.y, free: true, attached: false },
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
		console.log(`CHECK horizon ${name}: ${last} detail tiles`);
		if (name === "lanternfell-3km") {
			// A saved tilt is not kept on load: tilt the free camera down to the horizon with a real middle drag
			// upward, as a player would (2 pixels a degree past the lowest tilt, which clamps at 2 degrees).
			await page.mouse.move(683, 500);
			await page.mouse.down({ button: "middle" });
			for (let step = 1; step <= 10; step++)
				await page.mouse.move(683, 500 - step * 25);
			await page.mouse.up({ button: "middle" });
			await page.mouse.move(683, 120);
		}
		await page.waitForTimeout(10_000);
		await shot(`horizon-${name}`);
	}
}
