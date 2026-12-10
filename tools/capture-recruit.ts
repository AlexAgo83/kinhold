/** Sparing and recruiting raiders with the real mouse: spare, a refusal, spare and accept, the recruit on its card. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { startingProfile } from "../src/sim/field-character";
import { centreLead } from "./capture-fight";
import { stepRegionClock } from "./region-browser-settings";
import { holdRight } from "./region-pointer";

const expect = assertion.configure({ timeout: 30_000 });
type Point = { x: number; y: number };
type Player = { company: { position: Point }[] };
const read = async (canvas: Locator) =>
	JSON.parse((await canvas.getAttribute("data-player")) ?? "null") as Player;

/** A broken raider, two metres east or west of the lead, at its morale: the eastern one still has its nerve. */
const raider = (at: Point, side: number, morale: number, seed: number) => {
	const profile = startingProfile(11, "thistlewake", "scout");
	profile.needs.morale = morale;
	return {
		x: at.x + side * 2,
		y: at.y + 0.5,
		heading: side > 0 ? Math.PI / 2 : -Math.PI / 2,
		health: 20,
		maxHealth: 100,
		melee: 7,
		parry: 4,
		state: "flee",
		next: 0,
		kind: "bandit",
		weapon: "knife",
		profile,
		gear: [
			{ kind: "knife", slot: "rightHand" },
			{ kind: "shirt", slot: "under" },
			{ kind: "braies", slot: "legs" },
		],
		seed,
	};
};

/** The lead with a sword, game paused; two broken raiders beside them. */
const recruitSave = (at: Point) => {
	const profile = startingProfile(11, "thistlewake", "scout");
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
			speed: 0,
			selected: true,
			others: [],
			groups: [],
			pack: {
				dogs: [raider(at, 1, 55, 9711), raider(at, -1, 25, 9712)],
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

/** Rests the pointer on the raider at `dog` (by its bar over it), holds the right button, and clicks the row `row`. */
async function act(page: Page, canvas: Locator, dog: number, row: RegExp) {
	const bars = page.locator(".kf-float-bar[data-hostile=true]");
	// Off any body first, away from the screen edges that pan the camera: the hover a raider left behind must not
	// pass for the next one.
	await page.mouse.move(950, 250);
	await expect(canvas).not.toHaveAttribute("data-hover", /^dog-/);
	let target: Point | undefined;
	for (const bar of await bars.all()) {
		const box = await bar.boundingBox();
		if (!box) continue;
		for (const drop of [20, 30, 40, 50, 60]) {
			const point = { x: box.x + box.width / 2, y: box.y + drop };
			await page.mouse.move(point.x, point.y);
			await page.waitForTimeout(150);
			if ((await canvas.getAttribute("data-hover")) === `dog-${dog}`) {
				target = point;
				break;
			}
		}
		if (target) break;
	}
	if (!target) throw new Error(`The pointer never rested on raider ${dog}`);
	const menu = page.locator(".kf-hud-context:not(.kf-ground-menu):visible");
	await holdRight(page, target, menu);
	const box = await menu.getByRole("button", { name: row }).boundingBox();
	if (!box) throw new Error(`Missing the row ${row}`);
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

export async function recruitShots(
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
					id: "recruit",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, recruitSave(lead));
	await page.goto("/?region=1&load=1&slot=recruit");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await stepRegionClock(page, 1000);
	await centreLead(page, loaded, 60);
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, -300);
	await page.waitForTimeout(1500);

	// The eastern raider, still with its nerve: spared, then asked, it refuses and runs.
	await act(page, loaded, 0, /^Épargner/);
	await expect(page.getByText("Le pillard est épargné")).toBeVisible();
	await shot("recruit-1-spared");
	await act(page, loaded, 0, /^Proposer de rejoindre/);
	await expect(page.getByText("Le pillard refuse et s’enfuit.")).toBeVisible();
	await shot("recruit-2-refused");

	// The western one, shaken: spared and asked, it joins; the game loads with it in the roster.
	await act(page, loaded, 1, /^Épargner/);
	await act(page, loaded, 1, /^Proposer de rejoindre/);
	await page.waitForURL(/slot=(?!recruit)/, { timeout: 60_000 });
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await stepRegionClock(page, 1000);
	const tiles = page.locator(".kf-company__tile");
	await expect(tiles).toHaveCount(2);
	await shot("recruit-3-joined");

	// The number key 2 takes the recruit: its card says it is a recruit and how loyal.
	await page.keyboard.press("Digit2");
	const card = page.locator(".kf-base-chip:visible");
	await expect(card).toContainText("recrue, loyauté 20");
	await shot("recruit-4-card");
}
