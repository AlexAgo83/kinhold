/** For the chase capture: a fresh company loaded beside a wolf already fleeing on hurt legs, and the catch. */
import { expect, type Locator, type Page } from "@playwright/test";
import { centreLead } from "./capture-fight";
import { stepRegionClock } from "./region-browser-settings";

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

/**
 * A save of two fresh members on the attack stance, running, with one wolf 3 m north of them already fleeing
 * north: 45 health of 75, 15 of them lost on its legs, so it hobbles at about 3 m/s against their 9.6.
 * The pack has come and the raiders too for the day, so nothing else turns up.
 */
const chaseSave = (at: Point) => ({
	version: 5,
	scene: "region",
	region: "thistlewake",
	day: 1,
	hour: 10,
	company: [0, 1.5].map((dx) => ({
		character: null,
		position: { x: at.x + dx, y: at.y },
		heading: 0,
		orders: { gait: "run", task: "idle", goals: [], wood: 0 },
	})),
	selected: 0,
	session: {
		speed: 1,
		selected: true,
		others: [1],
		groups: [],
		pack: {
			dogs: [
				{
					x: at.x + 0.75,
					y: at.y + 3,
					heading: 0,
					health: 45,
					maxHealth: 75,
					melee: 6,
					parry: 3,
					state: "flee",
					next: 0,
					legs: 15,
				},
			],
			spawnedOn: 1,
			raidedOn: 1,
			seen: true,
			clock: 0,
			stances: ["attack", "attack"],
			fallen: [],
			memberNext: [0, 0],
		},
	},
});

/**
 * Loads the chase where the new game stands, closes the camera on it, and plays it a tenth of a game second
 * at a time: a shot as the flight starts, one in the run, one when the wolf is caught (it bites again) and three of the fight.
 */
export async function chaseShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	const lead = (
		await read<{ company: { position: Point }[] }>(canvas, "data-player")
	).company[0]?.position ?? { x: 1030, y: 1030 };
	await page.evaluate((save) => {
		localStorage.setItem(
			"kinfall.saves",
			JSON.stringify([
				{
					id: "chase",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, chaseSave(lead));
	await page.goto("/?region=1&load=1&slot=chase");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	console.log("chase loaded", page.url());
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await page.waitForTimeout(4000);
	await centreLead(page, loaded, 120);
	await page.mouse.move(683, 430);
	await page.mouse.wheel(0, -800);
	await page.waitForTimeout(1500);
	await centreLead(page, loaded, 40);
	await page.mouse.move(683, 120);
	// Follow the lead, so the chase stays in the frame as the members run.
	await page.getByRole("button", { name: /Suivre/ }).click();
	await page.mouse.move(683, 120);
	console.log("chase start", await loaded.getAttribute("data-pack"));
	await shot("chase-start");
	let caught = false;
	for (let step = 0; step < 150 && !caught; step++) {
		await stepRegionClock(page, 100);
		const [state] = await read<string[]>(loaded, "data-pack");
		console.log("chase step", step, state);
		caught = state === "bite";
		if (step === 15) await shot("chase-run");
	}
	if (!caught) throw new Error("The wolf was never caught");
	await shot("chase-caught");
	for (let frame = 1; frame <= 3; frame++) {
		await stepRegionClock(page, 700);
		console.log("chase fight", frame, await loaded.getAttribute("data-pack"));
		await shot(`chase-fight-${frame}`);
	}
}
