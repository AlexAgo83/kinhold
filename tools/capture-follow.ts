import type { Locator, Page } from "@playwright/test";
import { closeOnFight } from "./capture-fight";

/** One real frame with the game clock a sixtieth of a second on; the gap between each bar and its member's point. */
async function tick(page: Page) {
	return page.evaluate(async () => {
		const clock = window.kinfallTestClock;
		if (!clock) throw new Error("Missing browser test clock");
		clock.now += 1000 / 60;
		await new Promise(requestAnimationFrame);
		// Every frame callback has run once this timer fires: what the screen shows next.
		await new Promise((done) => setTimeout(done));
		const company: { marker: { x: number; y: number } }[] = JSON.parse(
			document.querySelector("canvas")?.dataset.player ?? "{}",
		).company;
		const bars = [
			...document.querySelectorAll<HTMLElement>(
				'.kf-float-bar[data-hostile="false"]:not([hidden])',
			),
		];
		if (!bars.length) throw new Error("No member bar on screen");
		// A member's bar stands 24 px over its point (src/app/region-pack-effects.ts).
		return Math.max(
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
		);
	});
}

/**
 * The camera turns over a hurt member in the fight, a few pixels of drag a frame, so every point on screen moves
 * each frame. Each frame the bars are read against the members' own points once the frame is out: a bar placed
 * from the previous frame trails its figure by the distance turned.
 */
export async function followShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await closeOnFight(page, canvas);
	let x = 500;
	await page.mouse.move(x, 300);
	await page.mouse.down({ button: "middle" });
	for (let frame = 1; frame <= 8; frame++) {
		const gaps: number[] = [];
		for (let step = 0; step < 6; step++) {
			x += 4;
			await page.mouse.move(x, 300);
			gaps.push(Math.round((await tick(page)) * 10) / 10);
		}
		console.log(`follow-${frame} bar gap px`, gaps.join(" "));
		await shot(`follow-${frame}`);
	}
	await page.mouse.up({ button: "middle" });
}
