/** The combat orders with the real mouse: hold here, fall back here, focus a raider, then a stance key clears it. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { centreLead } from "./capture-fight";
import { stepRegionClock } from "./region-browser-settings";
import { holdRight } from "./region-pointer";

const expect = assertion.configure({ timeout: 30_000 });
type Point = { x: number; y: number };
type Player = { marker: Point; company: { position: Point }[] };
const read = async (canvas: Locator) =>
	JSON.parse((await canvas.getAttribute("data-player")) ?? "null") as Player;

/** Two members side by side, both selected, holding; one raider lurking 12 m north. */
const ordersSave = (at: Point) => ({
	version: 5,
	scene: "region",
	region: "thistlewake",
	day: 1,
	hour: 11,
	company: [0, 1].map((member) => ({
		character: null,
		position: { x: at.x + member * 1.6, y: at.y },
		heading: 0,
		orders: { gait: "walk", task: "idle", goals: [], wood: 0 },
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
					x: at.x + 0.8,
					y: at.y + 12,
					heading: Math.PI,
					health: 100,
					maxHealth: 100,
					melee: 7,
					parry: 4,
					state: "lurk",
					next: 0,
					kind: "bandit",
					weapon: "knife",
					gear: [
						{ kind: "knife", slot: "rightHand" },
						{ kind: "shirt", slot: "under" },
						{ kind: "braies", slot: "legs" },
					],
					seed: 9600,
				},
			],
			spawnedOn: 1,
			raidedOn: 1,
			seen: true,
			clock: 0,
			stances: ["hold", "hold"],
			fallen: [],
			memberNext: [0, 0],
		},
	},
});

/** Lets the clock run in short steps; a game millisecond lasts three real ones. */
async function play(page: Page, milliseconds: number) {
	for (let left = milliseconds; left > 0; left -= 250)
		await stepRegionClock(page, Math.min(250, left));
}

/** A held right press at `point`, then a click on the menu row named `row`. */
async function order(page: Page, point: Point, row: RegExp) {
	const menu = page.getByRole("menu", { name: "Actions" });
	await holdRight(page, point, menu);
	const box = await menu.getByRole("menuitem", { name: row }).boundingBox();
	if (!box) throw new Error(`Missing menu row ${row}`);
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	await expect(menu).toBeHidden();
}

export async function orderShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	const lead = (await read(canvas)).company[0]?.position ?? {
		x: 1030,
		y: 1030,
	};
	await page.evaluate((save) => {
		localStorage.setItem(
			"kinfall.saves",
			JSON.stringify([
				{
					id: "orders",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, ordersSave(lead));
	await page.goto("/?region=1&load=1&slot=orders");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await play(page, 1000);
	await centreLead(page, loaded, 60);
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, -300);
	await page.waitForTimeout(1500);
	const card = page.locator(".kf-base-chip:visible");
	// The camera follows the lead, so the pair stays in view as they move.
	await page.keyboard.press("KeyF");

	// Hold here: both walk to the spot west of them and hold it.
	const start = (await read(loaded)).marker;
	await order(page, { x: start.x - 180, y: start.y }, /^Tenir ici/);
	await expect(card).toContainText("tient sa position");
	await play(page, 6000);
	await shot("orders-1-hold-here");

	// Fall back: both run for the spot south, then hold it.
	const held = (await read(loaded)).marker;
	await order(page, { x: held.x, y: held.y + 160 }, /^Se replier ici/);
	await expect(card).toContainText("se replie");
	await play(page, 750);
	await shot("orders-2-falling-back");
	for (let step = 0; step < 40; step++) {
		if ((await card.textContent())?.includes("tient sa position")) break;
		await play(page, 500);
	}
	await expect(card).toContainText("tient sa position");
	await shot("orders-3-fallen-back");

	// Focus: a held right press on the raider, "Attaquer".
	const bar = page.locator(".kf-float-bar[data-hostile=true]").first();
	const box = await bar.boundingBox();
	if (!box) throw new Error("No raider on screen");
	let target: Point | undefined;
	for (const drop of [20, 30, 40, 50, 60]) {
		const point = { x: box.x + box.width / 2, y: box.y + drop };
		await page.mouse.move(point.x, point.y);
		if ((await loaded.getAttribute("data-hover"))?.startsWith("dog-")) {
			target = point;
			break;
		}
	}
	if (!target) throw new Error("The pointer never rested on the raider");
	// A hostile's menu is titled with its name: its first row sends the selected members at it.
	const menu = page.locator(".kf-hud-context:not(.kf-ground-menu):visible");
	await holdRight(page, target, menu);
	const attack = await menu
		.getByRole("button", { name: /^Attaquer/ })
		.boundingBox();
	if (!attack) throw new Error("Missing the attack row");
	await page.mouse.click(
		attack.x + attack.width / 2,
		attack.y + attack.height / 2,
	);
	await expect(card).toContainText("cible un ennemi");
	await play(page, 1500);
	await shot("orders-4-focus");

	// A stance key is a new order: K sets hold and the focus is gone.
	await page.keyboard.press("KeyK");
	await expect(card).not.toContainText("cible un ennemi");
	await shot("orders-5-cleared");
}
