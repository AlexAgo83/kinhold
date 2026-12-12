/**
 * The baked start square against the generated one (M-2035, `biome-look:start-pair`): the same save is
 * loaded twice on world seed 11, once as the game ships and once with the developer setting
 * `?start=generated`, which draws the generated Thistlewake start area in place of the baked square. Each
 * time the company stands 40 m west of the ford of seed 11 facing east (the human view), then the free
 * camera looks east over the ford from 150 m; both at noon.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { REAL_MILLISECONDS_PER_HOUR } from "../src/sim/game-clock";
import { reloadAt, waitFloraBuilt } from "./capture-generated-tile";

/** The ford of seed 11 (startFord in src/sim/world/start-river.ts), within 25 m of the baked one. */
const ford = { x: 1048, y: 1016 };
const degrees = Math.PI / 180;

export async function startPairShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
	save: () => Promise<void>,
) {
	const ready = async () => {
		await expect
			.poll(
				async () => Number(await canvas.getAttribute("data-detail-tiles")),
				{ timeout: 120_000 },
			)
			.toBeGreaterThan(1);
		await waitFloraBuilt(page, canvas, 10_000);
	};
	// A load starts the day at 7 h again: the test clock is moved on 5 hours after each load.
	const noon = async () => {
		await page.evaluate((later) => {
			const clock = window.kinfallTestClock;
			if (clock) clock.now += later;
		}, 5 * REAL_MILLISECONDS_PER_HOUR);
		await page.waitForTimeout(4_000);
	};
	await save();
	for (const side of ["baked", "generated"] as const) {
		const generatedStart = side === "generated";
		await reloadAt(page, ford.x - 40, {
			feet: true,
			north: ford.y,
			seed: 11,
			generatedStart,
		});
		await face();
		await ready();
		await noon();
		await shot(`start-${side}-human`);
		await reloadAt(page, ford.x, {
			north: ford.y,
			seed: 11,
			generatedStart,
			camera: {
				zoom: 150,
				pitch: 58 * degrees,
				yaw: 90 * degrees,
				x: ford.x,
				y: ford.y,
				free: true,
				attached: false,
			},
		});
		await ready();
		await noon();
		// A saved tilt is not kept on load: raise the view with a real middle drag upward, as a player would.
		await page.mouse.move(683, 400);
		await page.mouse.down({ button: "middle" });
		for (let step = 1; step <= 10; step++)
			await page.mouse.move(683, 400 - step * 6);
		await page.mouse.up({ button: "middle" });
		await page.mouse.move(683, 120);
		await page.waitForTimeout(4_000);
		await shot(`start-${side}-high`);
	}
}
