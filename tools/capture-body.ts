/** Searching a slain raider with the mouse: select its body, loot it, drag its helmet into the backpack and back. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { startingProfile } from "../src/sim/field-character";
import { stepRegionClock } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 30_000 });
type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

/** What the raider wears: a helmet to take, a blade, a gambeson and boots. */
const gear = [
	["sword", "rightHand"],
	["shirt", "under"],
	["gambeson", "torso"],
	["braies", "legs"],
	["ridingBoots", "feet"],
	["helmet", "head"],
].map(([kind, slot]) => ({ kind, slot }));

/**
 * One member on the attack, dressed, a sword in hand and an empty backpack, beside a raider on its last breath: it falls at
 * the first blow, where it stood.
 */
const bodySave = (at: Point) => ({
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
			sheet: {
				hour: 11,
				profile: startingProfile(11, "thistlewake", "scout"),
				inventory: {
					width: 10,
					height: 6,
					items: [
						{ id: "own-sword", kind: "sword", at: "rightHand" },
						{ id: "own-shirt", kind: "shirt", at: "under" },
						{ id: "own-braies", kind: "braies", at: "legs" },
						{ id: "own-boots", kind: "boots", at: "feet" },
					],
				},
			},
		},
	],
	selected: 0,
	session: {
		speed: 1,
		selected: true,
		others: [],
		groups: [],
		pack: {
			dogs: [
				{
					x: at.x,
					y: at.y + 1.3,
					heading: Math.PI,
					health: 1,
					maxHealth: 100,
					melee: 0,
					parry: 0,
					state: "bite",
					prey: 0,
					next: 60_000,
					kind: "bandit",
					weapon: "sword",
					gear,
					seed: 9500,
				},
			],
			spawnedOn: 1,
			raidedOn: 1,
			seen: true,
			clock: 0,
			stances: ["attack"],
			fallen: [],
			memberNext: [0],
		},
	},
});

const worn = async (canvas: Locator) =>
	(await read<string[][]>(canvas, "data-pack-worn"))?.[0] ?? [];

/** Drags with the mouse from the middle of one element to the middle of another. */
async function drag(page: Page, from: Locator, to: Locator) {
	const [start, end] = await Promise.all([
		from.boundingBox(),
		to.boundingBox(),
	]);
	if (!start || !end) throw new Error("Missing drag bounds");
	await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
	await page.mouse.down();
	await page.mouse.move(
		start.x + start.width / 2 + 12,
		start.y + start.height / 2,
		{
			steps: 4,
		},
	);
	await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
		steps: 12,
	});
	await page.mouse.up();
}

/**
 * Loads the fight where the new game stands, lets the raider fall, then with the mouse only: clicks its body, opens
 * the Loot action, drags its helmet into the backpack (the body is seen without it) and back, and empties it.
 */
export async function bodyShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	const lead = (
		await read<{ company: { position: Point }[] }>(canvas, "data-player")
	).company[0]?.position ?? { x: 1030, y: 1030 };
	await page.evaluate((save) => {
		// The raider on the field would pause the game at once: play on through the blow.
		const settings = JSON.parse(
			localStorage.getItem("kinfall.settings") ?? "{}",
		);
		localStorage.setItem(
			"kinfall.settings",
			JSON.stringify({ ...settings, pauseOnFight: false }),
		);
		localStorage.setItem(
			"kinfall.saves",
			JSON.stringify([
				{
					id: "body",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, bodySave(lead));
	await page.goto("/?region=1&load=1&slot=body");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	for (let step = 0; step < 40; step++) {
		if ((await read<string[]>(loaded, "data-pack"))?.[0] === "dead") break;
		await stepRegionClock(page, 500);
	}
	expect((await read<string[]>(loaded, "data-pack"))?.[0]).toBe("dead");
	expect(await worn(loaded)).toContain("helmet");
	// Close in from above, the body in the middle of the screen.
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, -500);
	await page.waitForTimeout(1500);

	// The body's marker floats over it: Alt shows where, a plain click on the body below it selects it.
	const marker = page.locator('.kf-loot-marker[data-loot^="carcass-"]');
	await page.keyboard.down("Alt");
	await expect(marker).toBeVisible();
	const over = {
		x: Number.parseFloat(
			await marker.evaluate((node) => (node as HTMLElement).style.left),
		),
		y: Number.parseFloat(
			await marker.evaluate((node) => (node as HTMLElement).style.top),
		),
	};
	await page.keyboard.up("Alt");
	const body = { x: over.x, y: over.y + 24 };
	await page.mouse.click(body.x, body.y);
	const loot = page.getByRole("button", { name: /Piller/ }).first();
	await expect(loot).toBeVisible();
	await shot("body-1-selected");

	// A right click on the body loots it: the window opens on the backpack, the body where the equipment was.
	await page.mouse.click(body.x, body.y, { button: "right" });
	const sheet = page.locator(".kf-sheet");
	const remains = sheet.locator(".kf-sheet-loot");
	await expect(remains).toBeVisible();
	await expect(
		remains.getByRole("heading", { name: "Dépouille" }),
	).toBeVisible();
	const helmet = remains.locator('[data-slot="head"]');
	await expect(helmet).toHaveAttribute("data-item", /helmet/);
	await shot("body-2-opened");

	// Its helmet dragged into the backpack: the body lies there without it.
	const cell = (x: number, y: number) =>
		sheet.locator(
			`.kf-sheet-page:not([hidden]) > .kf-sheet-inventory .kf-sheet-cell[data-x="${x}"][data-y="${y}"]`,
		);
	await drag(page, helmet, cell(0, 0));
	await expect(helmet).not.toHaveAttribute("data-item");
	await expect.poll(() => worn(loaded)).not.toContain("helmet");
	await shot("body-3-taken");

	// And back onto its head.
	const taken = sheet.locator('.kf-sheet-grid-item[data-item*="helmet"]');
	await drag(page, taken, helmet);
	await expect(helmet).toHaveAttribute("data-item", /helmet/);
	await expect.poll(() => worn(loaded)).toContain("helmet");

	// Everything it wore and carried, piece by piece, into the backpack: the emptied body stays, marked as searched.
	const spots = [
		[0, 0],
		[2, 0],
		[4, 0],
		[6, 0],
		[8, 0],
		[0, 3],
		[2, 3],
		[4, 3],
	];
	const pieces = remains.locator(
		".kf-sheet-slot[data-item], .kf-sheet-grid-item",
	);
	for (const [x = 0, y = 0] of spots) {
		if (!(await pieces.count())) break;
		await drag(page, pieces.first(), cell(x, y));
	}
	await expect(pieces).toHaveCount(0);
	await expect.poll(() => worn(loaded)).toEqual([]);
	await shot("body-4-stripped");
	await page.keyboard.press("i");
	await expect(sheet).toHaveCount(0);
	await page.keyboard.down("Alt");
	await expect(marker).toHaveAttribute("data-empty", "true");
	await expect(marker).toHaveAccessibleName("Dépouille fouillée");
	await shot("body-5-marked");
	await page.keyboard.up("Alt");
}
