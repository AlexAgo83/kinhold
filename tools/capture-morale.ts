/** A member at the end of their nerve, set on a raider with the B key: they waver, break and flee. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { startingProfile } from "../src/sim/field-character";
import { centreLead } from "./capture-fight";
import { stepRegionClock } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 30_000 });
type Point = { x: number; y: number };
type Player = { company: { position: Point }[] };
const read = async (canvas: Locator) =>
	JSON.parse((await canvas.getAttribute("data-player")) ?? "null") as Player;

/** One member with a sword and morale 12, holding; a raider lurking 4 m north. */
const moraleSave = (at: Point) => {
	const profile = startingProfile(11, "thistlewake", "scout");
	profile.needs.morale = 12;
	return {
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
					profile,
					inventory: {
						width: 10,
						height: 6,
						items: [
							{ id: "own-sword", kind: "sword", at: "rightHand" },
							{ id: "own-shirt", kind: "shirt", at: "under" },
							{ id: "own-braies", kind: "braies", at: "legs" },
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
						y: at.y + 4,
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
						seed: 9700,
					},
				],
				spawnedOn: 1,
				raidedOn: 1,
				seen: true,
				clock: 0,
				stances: ["hold"],
				fallen: [],
				memberNext: [0],
			},
		},
	};
};

export async function moraleShots(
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
					id: "morale",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, moraleSave(lead));
	await page.goto("/?region=1&load=1&slot=morale");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await stepRegionClock(page, 1000);
	await centreLead(page, loaded, 60);
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, -300);
	await page.waitForTimeout(1500);
	await page.keyboard.press("KeyF");
	const card = page.locator(".kf-base-chip:visible");
	await expect(card).toContainText("à bout");
	await shot("morale-1-at-the-end");

	// B sets the attack stance: they go at the raider, waver, then break and run.
	await page.keyboard.press("KeyB");
	const attack = page.getByRole("button", { name: /^Attaquer/ });
	await expect(attack).toHaveAttribute("aria-pressed", "true");
	const journal = page.getByText(/craque et s’enfuit/);
	for (let step = 0; step < 60; step++) {
		if (await journal.isVisible()) break;
		await stepRegionClock(page, 250);
	}
	await expect(journal).toBeVisible();
	await expect(page.getByRole("button", { name: /^Fuir/ })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await stepRegionClock(page, 1500);
	await shot("morale-2-broken");
}
