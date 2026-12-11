/** A resident through a day with the real mouse: walk to it at dusk, watch it light its fire, sleep by it, wake. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { frameTimes } from "./capture-rain";
import { stepRegionClock } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 30_000 });
export type Point = { x: number; y: number };
type Seen = Point & { visible?: boolean };
export type Player = {
	position: Point;
	marker: Seen;
	resident?: Seen;
	company: { position: Point }[];
};
export type Resident = {
	hour: number;
	doing: string;
	reason: string;
	pose: string;
	lit: boolean;
	warmth: number;
	fatigue: number;
	hunger: number;
	pack: { wood: number; berries: number; herbs: number; rations: number };
	hurt: boolean;
	dead?: boolean;
	at: Point;
};
export type Shot = (
	name: string,
	clip?: { x: number; y: number; width: number; height: number },
) => Promise<void>;
export const player = async (canvas: Locator) =>
	JSON.parse((await canvas.getAttribute("data-player")) ?? "null") as Player;
export const resident = async (canvas: Locator) =>
	JSON.parse(
		(await canvas.getAttribute("data-resident")) || "null",
	) as Resident;

/** Runs the game clock `hours` forward in steps of at most a tenth of an hour, so what happens in between plays. */
export async function pass(page: Page, hours: number) {
	for (let left = hours; left > 1e-6; left -= 0.1)
		await stepRegionClock(page, Math.min(0.1, left) * 60_000);
}

/** Runs the clock on until the resident's hour fits, a tenth of an hour at a time. */
export async function until(
	page: Page,
	canvas: Locator,
	done: (now: Resident) => boolean,
) {
	for (let tries = 0; tries < 400; tries++) {
		const now = await resident(canvas);
		if (done(now) && tries > 0) return;
		await pass(page, 0.1);
	}
	throw new Error("The hour never came");
}

export async function residentShots(page: Page, canvas: Locator, shot: Shot) {
	await pass(page, 0.02);
	// Draw back so the clearing and the resident's spot are both in view.
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, 900);
	await page.waitForTimeout(1500);
	await pass(page, 0.02);
	const seen = await player(canvas);
	if (!seen.resident) throw new Error("No resident drawn");
	console.log(`CHECK resident-screen ${JSON.stringify(seen.resident)}`);
	await shot("resident-1-clearing");

	// Real mouse: pick the lead, then order a move to the ground by the resident.
	await page.mouse.click(seen.marker.x, seen.marker.y);
	await page.mouse.click(seen.resident.x - 90, seen.resident.y + 70, {
		button: "right",
	});
	for (let tries = 0; tries < 40; tries++) {
		await pass(page, 0.01);
		const now = await player(canvas);
		const there = await resident(canvas);
		if (
			Math.hypot(now.position.x - there.at.x, now.position.y - there.at.y) < 7
		)
			break;
	}
	await shot("resident-2-arrived");
	// Close in on the resident for the rest of the day.
	await page.mouse.move(seen.resident.x, seen.resident.y + 40);
	await page.mouse.wheel(0, -850);
	await page.waitForTimeout(1200);
	console.log(
		`CHECK resident-closer ${JSON.stringify((await player(canvas)).resident)}`,
	);

	// Dusk: it wants a fire from 18:00, goes to its place and lights it.
	await until(page, canvas, (now) => now.hour >= 18.02 || now.hour < 12);
	const dusk = await resident(canvas);
	console.log(`CHECK resident-dusk ${JSON.stringify(dusk)}`);
	await shot("resident-3-dusk");
	await pass(page, 0.4);
	const lit = await resident(canvas);
	console.log(`CHECK resident-lit ${JSON.stringify(lit)}`);
	expect(lit.lit).toBe(true);
	await shot("resident-4-fire");

	// Night: asleep by the bed beside its fire.
	await until(page, canvas, (now) => now.hour >= 21.6 || now.hour < 12);
	const night = await resident(canvas);
	console.log(`CHECK resident-night ${JSON.stringify(night)}`);
	expect(night.doing).toBe("sleeping");
	await shot("resident-5-night");

	// Morning: up, rested.
	await until(page, canvas, (now) => now.hour >= 7.2 && now.hour < 12);
	const morning = await resident(canvas);
	console.log(`CHECK resident-morning ${JSON.stringify(morning)}`);
	expect(morning.doing).not.toBe("sleeping");
	await shot("resident-6-morning");
	console.log(
		`CHECK resident-frames-morning ${JSON.stringify(await frameTimes(page))}`,
	);

	// By day, with nobody giving orders: it gathers wood, eats and forages. Stay close, and shoot the first time each
	// job is seen, framed on the resident where it is on screen.
	const seenDoing = new Set<string>();
	const jobs: Record<string, string> = {
		gathering: "resident-7-wood",
		eating: "resident-8-eating",
		foraging: "resident-9-foraging",
	};
	let last = await resident(canvas);
	for (let tries = 0; tries < 160 && last.hour < 16.5; tries++) {
		await pass(page, 0.1);
		last = await resident(canvas);
		const name = jobs[last.doing];
		if (name && !seenDoing.has(last.doing)) {
			seenDoing.add(last.doing);
			console.log(`CHECK resident-${last.doing} ${JSON.stringify(last)}`);
			const on = (await player(canvas)).resident;
			const clip = on?.visible
				? {
						x: Math.max(0, Math.min(on.x - 320, 1366 - 640)),
						y: Math.max(0, Math.min(on.y - 200, 768 - 400)),
						width: 640,
						height: 400,
					}
				: undefined;
			await shot(name, clip);
		}
	}
	console.log(`CHECK resident-day ${JSON.stringify(last)}`);
	expect([...seenDoing].sort()).toEqual(["eating", "foraging", "gathering"]);
	// Wood in hand, and food: berries picked or the ration eaten, never starving.
	expect(last.pack.wood).toBeGreaterThanOrEqual(8);
	expect(last.hunger).toBeGreaterThan(40);
	console.log(
		`CHECK resident-frames-day ${JSON.stringify(await frameTimes(page))}`,
	);
}
