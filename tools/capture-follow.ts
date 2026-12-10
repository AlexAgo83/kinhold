import type { Locator, Page } from "@playwright/test";
import { closeOnFight } from "./capture-fight";

/**
 * A hurt member walks out of the fight; every real frame the game clock moves a sixtieth of a second, and once the
 * frame is out the bars are read against the members' own screen points (bar = point 24 px higher). The largest
 * gap a frame shows is logged; a bar placed from the previous frame trails its figure by the distance walked.
 */
export async function followShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await closeOnFight(page, canvas);
	const box = await canvas.boundingBox();
	if (!box) throw new Error("No canvas");
	await page.mouse.click(box.x + box.width * 0.8, box.y + box.height * 0.55, {
		button: "right",
	});
	for (let frame = 1; frame <= 8; frame++) {
		const gaps = await page.evaluate(async () => {
			const clock = window.kinfallTestClock;
			if (!clock) throw new Error("Missing browser test clock");
			const worst: number[] = [];
			for (let tick = 0; tick < 6; tick++) {
				clock.now += 1000 / 60;
				await new Promise(requestAnimationFrame);
				// Every frame callback has run once this timer fires: what the screen shows next.
				await new Promise((done) => setTimeout(done));
				const canvas = document.querySelector("canvas");
				const company: { marker: { x: number; y: number } }[] = JSON.parse(
					canvas?.dataset.player ?? "{}",
				).company;
				const bars = [
					...document.querySelectorAll<HTMLElement>(
						'.kf-float-bar[data-hostile="false"]:not([hidden])',
					),
				];
				worst.push(
					Math.max(
						0,
						...bars.map((bar) =>
							Math.min(
								...company.map(({ marker }) =>
									Math.hypot(
										Number.parseFloat(bar.style.left) - marker.x,
										Number.parseFloat(bar.style.top) - (marker.y - 24),
									),
								),
							),
						),
					),
				);
			}
			return worst.map((gap) => Math.round(gap * 10) / 10);
		});
		console.log(`follow-${frame} bar gap px`, gaps.join(" "));
		await shot(`follow-${frame}`);
	}
}
