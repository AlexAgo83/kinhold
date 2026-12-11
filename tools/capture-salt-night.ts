/** The Saltmeadow ground through the game's own light: a shot of the same salt at 12 h, 18 h, 21 h and 2 h. */
import type { Locator, Page } from "@playwright/test";
import { reloadAt, saveFromMenu } from "./capture-generated-tile";
import { stepRegionClock } from "./region-browser-settings";

/** Where the company stands in the Saltmeadow zone (metres, plan frame): the same start the biome walk uses. */
const spot = { x: 15200, y: -4200 };
/** The world seed of the capture: a new game draws its own, and the salt pans move with it. */
const seed = Number(process.env.SALT_SEED ?? 11);
/** The hours of the shots, from the noon the scenario starts at. */
const hours = [12, 18, 21, 26] as const;

export async function saltNightShots(
	page: Page,
	_canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
) {
	await saveFromMenu(page);
	await reloadAt(page, spot.x, { feet: true, north: spot.y, seed });
	await face();
	await page.keyboard.press("Control+a");
	let hour = 12;
	for (const next of hours) {
		// A real minute of test clock is a game hour.
		await stepRegionClock(page, (next - hour) * 60_000);
		hour = next;
		await page.waitForTimeout(1500);
		await shot(`salt-night-${String(next % 24).padStart(2, "0")}h`);
	}
}
