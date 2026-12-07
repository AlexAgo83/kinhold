/** For the fight captures: brings the camera close on the night fight. */
import type { Locator, Page } from "@playwright/test";
import { stepRegionClock } from "./region-browser-settings";

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

/** Brings the lead to the middle of the screen with the arrow keys; `hold` is how long each press lasts. */
export async function centreLead(page: Page, canvas: Locator, hold: number) {
	for (let step = 0; step < 60; step++) {
		const lead = (await read<{ marker: Point }>(canvas, "data-player")).marker;
		const [dx, dy] = [lead.x - 683, lead.y - 430];
		if (Math.abs(dx) < 60 && Math.abs(dy) < 60) break;
		const key =
			Math.abs(dx) > Math.abs(dy)
				? dx > 0
					? "ArrowRight"
					: "ArrowLeft"
				: dy > 0
					? "ArrowDown"
					: "ArrowUp";
		await page.keyboard.down(key);
		await page.waitForTimeout(hold);
		await page.keyboard.up(key);
	}
}

/** Waits `wait` game milliseconds (by default until the pack's night attack), then until two hostiles bite, then centres the lead and zooms to about 5 m. */
export async function closeOnFight(
	page: Page,
	canvas: Locator,
	wait = 570_000,
) {
	await stepRegionClock(page, wait);
	for (let step = 0; step < 60; step++) {
		await stepRegionClock(page, 3000);
		const dogs = await read<string[]>(canvas, "data-pack");
		if (dogs.filter((state) => state === "bite").length >= 2) break;
	}
	await stepRegionClock(page, 3000);
	// Centre the lead, zoom to about 5 m from the fight, then centre again: the zoom moves the view.
	await centreLead(page, canvas, 120);
	await page.mouse.move(683, 430);
	await page.mouse.wheel(0, -1000);
	await page.waitForTimeout(1500);
	await centreLead(page, canvas, 40);
	await page.mouse.move(683, 120);
	console.log(
		"camera",
		JSON.stringify(await read<unknown>(canvas, "data-camera")),
	);
}
