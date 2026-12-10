/** For the raiders capture: three raiders in different gear, standing still in a line, each dressed by what it wears. */
import { expect, type Locator, type Page } from "@playwright/test";
import { centreLead } from "./capture-fight";

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

/** Light, middling and heavy gear: no boots nor hat, then a hood and laced boots, then a gambeson, helmet and cloak. */
const gear = [
	[
		["knife", "rightHand"],
		["shirt", "under"],
		["braies", "legs"],
	],
	[
		["knife", "rightHand"],
		["shirt", "under"],
		["braies", "legs"],
		["lacedBoots", "feet"],
		["hood", "head"],
	],
	[
		["sword", "rightHand"],
		["shirt", "under"],
		["gambeson", "torso"],
		["braies", "legs"],
		["ridingBoots", "feet"],
		["helmet", "head"],
		["cloak", "back"],
	],
].map((items) => items.map(([kind, slot]) => ({ kind, slot })));

/** One member, with the three raiders lurking in a line 3 m north of them; the clock only moves when the test steps it. */
const raidersSave = (at: Point) => ({
	version: 5,
	scene: "region",
	region: "thistlewake",
	day: 1,
	hour: 11,
	company: [
		{
			character: null,
			position: at,
			heading: 0,
			orders: { gait: "walk", task: "idle", goals: [], wood: 0 },
		},
	],
	selected: 0,
	session: {
		speed: 1,
		selected: true,
		others: [],
		groups: [],
		pack: {
			dogs: gear.map((items, index) => ({
				x: at.x + (index - 1) * 1.8,
				y: at.y + 3,
				heading: Math.PI,
				health: 100,
				maxHealth: 100,
				melee: 7,
				parry: 4,
				state: "lurk",
				next: 0,
				kind: "bandit",
				weapon: items[0]?.kind,
				gear: items,
				seed: 9400 + index,
			})),
			spawnedOn: 1,
			raidedOn: 1,
			seen: true,
			clock: 0,
			stances: ["hold"],
			fallen: [],
			memberNext: [0],
		},
	},
});

export async function raiderShots(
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
					id: "raiders",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, raidersSave(lead));
	await page.goto("/?region=1&load=1&slot=raiders");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await page.waitForTimeout(4000);
	await centreLead(page, loaded, 120);
	await page.mouse.move(683, 380);
	await page.mouse.wheel(0, -600);
	await page.waitForTimeout(1500);
	await centreLead(page, loaded, 40);
	await page.mouse.move(683, 60);
	// What each raider wears, as the scene dressed it: the proof that the look follows the gear.
	console.log("raiders worn", await loaded.getAttribute("data-pack-worn"));
	await shot("raiders-1-line");
	await page.mouse.move(683, 380);
	await page.mouse.wheel(0, -300);
	await page.waitForTimeout(1500);
	await page.mouse.move(683, 60);
	await shot("raiders-2-close");
}
