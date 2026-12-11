/** The company walks the generated Broad with real right clicks, far beyond the old 2-tile ring, then reloads there. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import {
	frameTimes,
	loadAtEast,
	type Player,
	read,
	reloadAt,
	saveFromMenu,
} from "./capture-generated-tile";
import { stepRegionClock } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 120_000 });

/** How far east the company walks, in metres: well past the old limit of x 6144. */
const goal = Number(process.env.WALK_GOAL ?? 7200);

const number = async (canvas: Locator, name: string) =>
	Number((await canvas.getAttribute(name)) ?? 0);

/** One line of what the streaming holds: tiles built, tiles held and the megabytes of their stored ground. */
async function streaming(canvas: Locator) {
	const built = (await canvas.getAttribute("data-detail-tile-ids")) ?? "";
	return {
		built: built ? built.split(" ").length : 0,
		held: await number(canvas, "data-detail-held"),
		megabytes: (await number(canvas, "data-detail-held-bytes")) / 1048576,
		ids: built,
	};
}

export async function walkBroadShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
) {
	await loadAtEast(page, { feet: true });
	await face();
	const where = () => read<Player>(canvas, "data-player");
	await expect
		.poll(async () => (await streaming(canvas)).built)
		.toBeGreaterThan(3);
	await page.keyboard.press("Control+a");
	const frames = async (label: string) => {
		const times = await frameTimes(page);
		console.log(
			`CHECK walk-broad ${label} frame mean ${times.mean.toFixed(1)} worst ${times.worst.toFixed(1)}`,
		);
	};
	await frames("start");
	// The map view (M) shows the ground ahead from above: each leg is one right click as far up the screen as
	// it goes, the camera following the company between the legs.
	const leg = async () => {
		await page.keyboard.press("KeyM");
		await page.waitForTimeout(2500);
		const { marker } = await where();
		await page.mouse.click(marker.x, marker.y - 250, {
			button: "right",
		});
		await expect.poll(async () => (await where()).destination).toBeDefined();
		const to = (await where()).destination?.x ?? 0;
		await page.keyboard.press("KeyM");
		await page.waitForTimeout(2500);
		return to;
	};
	console.log(
		`CHECK walk-broad first leg ordered to x ${(await leg()).toFixed(0)}`,
	);
	await page.getByRole("button", { name: "Suivre", exact: true }).click();
	// Where the company stops for a shot and a frame measure: the old limit of the ring (x 6144) sits between
	// the second and the third.
	const stops = [
		{ name: "walk-broad-1-baked-edge", x: 5600 },
		{ name: "walk-broad-2-old-limit", x: 6050 },
		{ name: "walk-broad-3-beyond", x: 6700 },
		{ name: "walk-broad-4-far", x: goal },
	].filter((stop, index) => stop.x <= goal && (index < 3 || stop.x > 6700));
	const began = Date.now();
	let steps = 0;
	let best = (await where()).position.x;
	let stalled = 0;
	for (const stop of stops) {
		while ((await where()).position.x < stop.x) {
			if (!(await where()).destination) {
				const to = await leg();
				console.log(`CHECK walk-broad leg ordered to x ${to.toFixed(0)}`);
				if (to <= (await where()).position.x + 5)
					throw new Error(`The company cannot go further east than x ${to}`);
			}
			await stepRegionClock(page, 15_000);
			steps++;
			const { position } = await where();
			stalled = position.x > best + 1 ? 0 : stalled + 1;
			best = Math.max(best, position.x);
			if (steps % 10 === 0) {
				const held = await streaming(canvas);
				console.log(
					`CHECK walk-broad step ${steps} x ${position.x.toFixed(0)} y ${position.y.toFixed(0)} built ${held.built} held ${held.held} ${held.megabytes.toFixed(1)} MB after ${((Date.now() - began) / 1000).toFixed(0)} s`,
				);
			}
			if (stalled > 120) {
				const held = await streaming(canvas);
				throw new Error(
					`The company stalled at x ${position.x.toFixed(0)} for ${stalled} steps; built tiles ${held.ids}; held ${held.held}`,
				);
			}
		}
		const { position } = await where();
		const held = await streaming(canvas);
		console.log(
			`CHECK walk-broad ${stop.name} x ${position.x.toFixed(0)} y ${position.y.toFixed(0)} steps ${steps} built ${held.built} held ${held.held} ${held.megabytes.toFixed(1)} MB`,
		);
		await frames(stop.name);
		await shot(stop.name);
	}
	await frames("end");
	// Save and load again where the company stands: the ground under it comes back, a far tile never holds the load.
	await saveFromMenu(page);
	const { position } = await where();
	const loading = Date.now();
	await reloadAt(page, position.x, {});
	console.log(
		`CHECK walk-broad reload at x ${position.x.toFixed(0)} ready after ${Date.now() - loading} ms`,
	);
	// The save keeps the free camera of the map view: follow the company to see the ground it stands on.
	await page.getByRole("button", { name: "Suivre", exact: true }).click();
	await face();
	await expect
		.poll(async () => (await streaming(canvas)).built)
		.toBeGreaterThan(2);
	await page.waitForTimeout(3000);
	await shot("walk-broad-5-reloaded");
}
