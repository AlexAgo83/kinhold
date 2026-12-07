/** For the flight captures: the company running after the hostiles that break off, until one is caught. */
import type { Locator, Page } from "@playwright/test";
import { stepRegionClock } from "./region-browser-settings";

const states = async (canvas: Locator) =>
	JSON.parse((await canvas.getAttribute("data-pack")) ?? "[]") as string[];

/**
 * Sets the whole company running (Ctrl+A, R), then plays the fight half a game second at a time: a shot when
 * the first hostile flees, one when a fleer is caught (it fled, and bites again), and three more after.
 */
export async function fleeShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await page.keyboard.press("Control+KeyA");
	await page.keyboard.press("KeyR");
	const fled = new Set<number>();
	let caught = -1;
	for (let step = 0; step < 240 && caught < 0; step++) {
		await stepRegionClock(page, 500);
		const pack = await states(canvas);
		if (fled.size && step % 4 === 0)
			console.log("flee step", step, JSON.stringify(pack));
		for (const [index, state] of pack.entries()) {
			if (state === "flee" && !fled.size) {
				console.log("flee first", index, step);
				await shot("flee-1");
			}
			if (state === "flee") fled.add(index);
			else if (fled.has(index) && state === "bite") caught = index;
		}
	}
	console.log("flee caught", caught, JSON.stringify(await states(canvas)));
	if (caught < 0) return;
	await shot("flee-caught");
	for (let frame = 1; frame <= 3; frame++) {
		await stepRegionClock(page, 1000);
		console.log("flee after", frame, JSON.stringify(await states(canvas)));
		await shot(`flee-after-${frame}`);
	}
}
