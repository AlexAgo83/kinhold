/**
 * The company walks onto a profiled biome with real right clicks and the frame times and tile latency are read there.
 *
 * The biomes lie kilometres from the arrival (Ochre Steps 6 km south, Saltmeadow 8 km east, Lanternfell 7 km north),
 * where wild packs wear a company down before it gets there: the game is saved from the menu and loaded again with
 * the company moved to a point just inside the biome (the save-resume the notes name, never called a walk), and the
 * walk itself, with real clicks and the whole company, starts from there.
 */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import {
	frameTimes,
	type Player,
	read,
	reloadAt,
	saveFromMenu,
} from "./capture-generated-tile";
import { stepRegionClock } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 120_000 });

/** Where each biome walk starts (metres, plan frame) and how far east it goes: 450 m, about 8 game hours of stepping from the 7 h start. */
export const biomeStarts = {
	saltmeadow: { x: 15200, y: -4200, goal: 15650 },
	ochre: { x: 2000, y: -7600, goal: 2450 },
	lantern: { x: 1000, y: 8800, goal: 1450 },
	thistlewake: { x: 6200, y: 400, goal: 6650 },
} as const;

type BiomeWalk = keyof typeof biomeStarts;
const biomeWalks = Object.keys(biomeStarts) as BiomeWalk[];

const detailLatency = async (canvas: Locator) =>
	(await canvas.getAttribute("data-detail-latency")) ?? "none";

export async function biomeWalkShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
	which: string | undefined,
) {
	const biome = (which ?? "saltmeadow") as BiomeWalk;
	const start = biomeStarts[biome];
	if (!start) throw new Error(`Unknown biome walk ${which}`);
	await saveFromMenu(page);
	const loading = Date.now();
	await reloadAt(page, start.x, { feet: true, north: start.y });
	console.log(
		`CHECK biome-walk ${biome} saved and loaded at x ${start.x} y ${start.y}, ready after ${Date.now() - loading} ms`,
	);
	await face();
	const where = () => read<Player>(canvas, "data-player");
	await expect
		.poll(async () => Number(await canvas.getAttribute("data-detail-tiles")))
		.toBeGreaterThan(1);
	const frames = async (label: string) => {
		const times = await frameTimes(page);
		console.log(
			`CHECK biome-walk ${biome} ${label} frame mean ${times.mean.toFixed(1)} worst ${times.worst.toFixed(1)} latency ${await detailLatency(canvas)}`,
		);
	};
	await page.keyboard.press("Control+a");
	await page.waitForTimeout(3000);
	await frames("start");
	await shot(`biome-walk-${biome}-1-start`);
	// One leg is one right click as far up the screen of the map view as it goes.
	const leg = async () => {
		await page.keyboard.press("KeyM");
		await page.waitForTimeout(2500);
		const { marker } = await where();
		await page.mouse.click(marker.x, marker.y - 250, { button: "right" });
		await expect.poll(async () => (await where()).destination).toBeDefined();
		const to = (await where()).destination?.x ?? 0;
		if (!process.env.BIOME_NO_MAP_SHOT && biomeMapShot.pending) {
			biomeMapShot.pending = false;
			await shot(`biome-walk-${biome}-map`);
		}
		await page.keyboard.press("KeyM");
		await page.waitForTimeout(2500);
		return to;
	};
	const biomeMapShot = { pending: true };
	console.log(
		`CHECK biome-walk ${biome} first leg to x ${(await leg()).toFixed(0)}`,
	);
	await page.getByRole("button", { name: "Suivre", exact: true }).click();
	const middle = (start.x + start.goal) / 2;
	const stops = [
		{ name: `biome-walk-${biome}-2-middle`, x: middle },
		{ name: `biome-walk-${biome}-3-end`, x: start.goal },
	];
	const began = Date.now();
	let steps = 0;
	let best = (await where()).position.x;
	let stalled = 0;
	for (const stop of stops) {
		while ((await where()).position.x < stop.x) {
			if (!(await where()).destination) {
				const to = await leg();
				console.log(`CHECK biome-walk ${biome} leg to x ${to.toFixed(0)}`);
				if (to <= (await where()).position.x + 5)
					throw new Error(`The company cannot go further east than x ${to}`);
			}
			await stepRegionClock(page, 15_000);
			steps++;
			const { position } = await where();
			stalled = position.x > best + 1 ? 0 : stalled + 1;
			best = Math.max(best, position.x);
			if (stalled > 120)
				throw new Error(
					`The company stalled at x ${position.x.toFixed(0)} y ${position.y.toFixed(0)} for ${stalled} steps`,
				);
		}
		const { position } = await where();
		console.log(
			`CHECK biome-walk ${biome} ${stop.name} x ${position.x.toFixed(0)} y ${position.y.toFixed(0)} steps ${steps} after ${((Date.now() - began) / 1000).toFixed(0)} s`,
		);
		await frames(stop.name.replace(`biome-walk-${biome}-`, ""));
		await shot(stop.name);
	}
	console.log(
		`CHECK biome-walk ${biome} walked ${(best - start.x).toFixed(0)} m east in ${steps} steps of 15 s, ${((Date.now() - began) / 1000).toFixed(0)} s real, tile latency ${await detailLatency(canvas)}`,
	);
}
