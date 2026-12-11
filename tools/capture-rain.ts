/** Rain with real input: the same spot dry at noon and wet at dusk, with a frame-time reading of each. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { loadAt } from "./capture-exposure";

const expect = assertion.configure({ timeout: 30_000 });

/** The mean and worst frame time over a few seconds of the real page, in milliseconds. */
export async function frameTimes(page: Page) {
	return page.evaluate(
		() =>
			new Promise<{ mean: number; worst: number; frames: number }>((done) => {
				const times: number[] = [];
				let last = performance.now();
				const tick = (now: number) => {
					times.push(now - last);
					last = now;
					if (times.length < 120) requestAnimationFrame(tick);
					else
						done({
							mean: times.reduce((sum, time) => sum + time, 0) / times.length,
							worst: Math.max(...times),
							frames: times.length,
						});
				};
				requestAnimationFrame(tick);
			}),
	);
}

export async function rainShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	void canvas;
	// 12 h on the first day is dry.
	await loadAt(page, 1, 12);
	await expect(page.locator("[data-weather=clear]")).toBeVisible();
	const dry = await frameTimes(page);
	console.log(
		`CHECK rain dry frame mean ${dry.mean.toFixed(1)} worst ${dry.worst.toFixed(1)}`,
	);
	await shot("rain-1-dry");
	// 17 h on the second day rains.
	await loadAt(page, 2, 17);
	await expect(page.locator("[data-weather=rain]")).toContainText("pluie");
	const wet = await frameTimes(page);
	console.log(
		`CHECK rain wet frame mean ${wet.mean.toFixed(1)} worst ${wet.worst.toFixed(1)}`,
	);
	await shot("rain-2-wet");
}
