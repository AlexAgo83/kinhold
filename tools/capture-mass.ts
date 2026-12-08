/** For the mass capture: eight members against eight raiders in the open, from the charge to the melee. */
import { expect, type Locator, type Page } from "@playwright/test";
import { centreLead } from "./capture-fight";
import { stepRegionClock } from "./region-browser-settings";

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

const size = 8;

/**
 * A save of eight members in a line on the attack stance, with eight raiders lurking in a clump 14 m north of
 * them and off to one side; the day's pack and raid have come already, so nothing else turns up.
 */
const massSave = (at: Point) => ({
	version: 5,
	scene: "region",
	region: "thistlewake",
	day: 1,
	hour: 11,
	company: Array.from({ length: size }, (_, index) => ({
		character: null,
		position: { x: at.x + (index - size / 2) * 2, y: at.y },
		heading: 0,
		orders: { gait: "walk", task: "idle", goals: [], wood: 0 },
	})),
	selected: 0,
	session: {
		speed: 1,
		selected: true,
		others: Array.from({ length: size - 1 }, (_, index) => index + 1),
		groups: [],
		pack: {
			dogs: Array.from({ length: size }, (_, index) => ({
				x: at.x + 4 + (index % 4) * 1.6,
				y: at.y + 14 + Math.floor(index / 4) * 1.6,
				heading: Math.PI,
				health: 160,
				maxHealth: 160,
				melee: 7,
				parry: 4,
				state: "lurk",
				next: 0,
				kind: "bandit",
				weapon: index % 3 ? "knife" : "sword",
				seed: 9300 + index,
			})),
			spawnedOn: 1,
			raidedOn: 1,
			seen: true,
			clock: 0,
			stances: Array.from({ length: size }, () => "attack"),
			fallen: [],
			memberNext: Array.from({ length: size }, () => 0),
		},
	},
});

/** Centres the lead, now in the press, and zooms in to the melee. */
async function closeIn(page: Page, canvas: Locator) {
	await centreLead(page, canvas, 40);
	await page.mouse.move(683, 430);
	await page.mouse.wheel(0, -250);
	await page.waitForTimeout(1500);
	await centreLead(page, canvas, 40);
	await page.mouse.move(683, 120);
}

/**
 * Loads the mass fight where the new game stands, frames it from above, and plays it a fifth of a game second at
 * a time: a shot as the raiders charge, one as the lines meet and three of the melee, each logged with who is on
 * whom (`data-pack` states).
 */
export async function massShots(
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
					id: "mass",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, massSave(lead));
	await page.goto("/?region=1&load=1&slot=mass");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await page.waitForTimeout(4000);
	await centreLead(page, loaded, 120);
	await page.mouse.move(683, 430);
	await page.mouse.wheel(0, -300);
	await page.waitForTimeout(1500);
	await centreLead(page, loaded, 40);
	await page.mouse.move(683, 120);
	await shot("mass-1-charge");
	let met = false;
	for (let step = 0; step < 100 && !met; step++) {
		await stepRegionClock(page, 200);
		const states = await read<string[]>(loaded, "data-pack");
		if (step % 5 === 0) console.log("mass step", step, states.join(" "));
		met = states.filter((state) => state === "bite").length >= size / 2;
	}
	if (!met) throw new Error("The lines never met");
	await closeIn(page, loaded);
	await shot("mass-2-meet");
	for (let frame = 3; frame <= 5; frame++) {
		await stepRegionClock(page, 1000);
		console.log("mass fight", await loaded.getAttribute("data-pack"));
		await centreLead(page, loaded, 40);
		await page.mouse.move(683, 120);
		await shot(`mass-${frame}-melee`);
	}
}
