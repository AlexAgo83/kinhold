/**
 * A road and a river corridor seen from the air and from the ground (M-2210). The road of seed 7 at (712, -3755),
 * a Thistlewake stretch that rode a 15 m causeway before its bed followed the smooth ground; the river of seed 4101
 * at (1109, 1184), whose channel is cut about 10 m under the line between its banks. Each seen from above (the free
 * camera 120 m away, looking down across the line) and from the ground (the camera close and low, 20 m beside the
 * line and tilted to the horizon, looking along it).
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { reloadAt, saveFromMenu } from "./capture-generated-tile";

const degrees = Math.PI / 180;
const places = [
	// The road runs about south here, the river about south-west: the ground shots look along them.
	{ name: "road", seed: 7, x: 712, y: -3755, along: 180 * degrees, side: 20 },
	{
		name: "river",
		seed: 4101,
		x: 1109,
		y: 1184,
		along: 217 * degrees,
		side: 20,
	},
] as const;
const shots = [
	{ name: "above", ground: false, camera: { zoom: 120, pitch: 58 * degrees } },
	{ name: "ground", ground: true, camera: { zoom: 14, pitch: 4 * degrees } },
] as const;

export async function roadBedShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await saveFromMenu(page);
	for (const place of places)
		for (const { name, ground, camera } of shots) {
			const x = place.x + (ground ? place.side : 0);
			const yaw = ground ? place.along : place.along + 90 * degrees;
			await reloadAt(page, x, {
				north: place.y,
				seed: place.seed,
				camera: { ...camera, yaw, x, y: place.y, free: true, attached: false },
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
			console.log(
				`CHECK road-bed ${place.name}-${name}: seed ${place.seed} at ${x},${place.y}, ${last} detail tiles`,
			);
			if (ground) {
				// A saved tilt is not kept on load: tilt the free camera to the horizon with a real middle drag.
				await page.mouse.move(683, 500);
				await page.mouse.down({ button: "middle" });
				for (let step = 1; step <= 10; step++)
					await page.mouse.move(683, 500 - step * 25);
				await page.mouse.up({ button: "middle" });
				await page.mouse.move(683, 120);
			}
			await page.waitForTimeout(10_000);
			await shot(`road-bed-${place.name}-${name}`);
		}
}
