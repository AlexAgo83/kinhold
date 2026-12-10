/** Exposure with real keys: a cold night with one member in a shirt and one dressed, then the same pair in the rain. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { startingProfile } from "../src/sim/field-character";
import { stepRegionClock } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 30_000 });
type Point = { x: number; y: number };

/** The lead in a shirt only; the other in shirt, gambeson, braies and boots. */
const gear = (member: number) => ({
	width: 10,
	height: 6,
	items: (member
		? [
				["shirt", "under"],
				["gambeson", "torso"],
				["braies", "legs"],
				["ridingBoots", "feet"],
			]
		: [["shirt", "under"]]
	).map(([kind, at]) => ({ id: `${member}-${kind}`, kind, at })),
});

type Member = {
	character: { body: string } | null;
	position: Point;
	heading: number;
	orders: unknown;
	sheet?: {
		hour?: number;
		profile: ReturnType<typeof startingProfile>;
		inventory: unknown;
	};
};
type Slot = {
	id: string;
	save: {
		company: Member[];
		session?: Record<string, unknown>;
		day?: number;
		hour?: number;
	};
};

/**
 * The new game's lead twice, side by side and both selected, at `hour` of `day`. No pack nor raiders.
 */
function exposureSave(slots: Slot[], day: number, hour: number) {
	const clock = (day - 1) * 24 + hour;
	for (const { save } of slots) {
		const lead = save.company[0];
		if (!lead?.character) throw new Error("The new game has no lead");
		Object.assign(save, { day, hour });
		save.company = ["man", "woman"].map((body, member) => {
			const profile = startingProfile(clock, "thistlewake", "scout");
			profile.needs.fatigue = 70;
			profile.needs.morale = 40;
			return {
				...structuredClone(lead),
				character: { ...structuredClone(lead.character), body },
				position: { x: lead.position.x + member * 1.6, y: lead.position.y },
				heading: Math.PI,
				orders: { gait: "walk", task: "idle", goals: [], wood: 0 },
				// The lead wears only a shirt; the other is dressed, without cloak or hood.
				sheet: { ...lead.sheet, hour: clock, profile, inventory: gear(member) },
			} as Member;
		});
		save.session = {
			...save.session,
			selected: true,
			others: [1],
			groups: [],
			pack: {
				dogs: [],
				spawnedOn: 1,
				raidedOn: 1,
				seen: false,
				clock: 0,
				stances: ["hold", "hold"],
				fallen: [],
				memberNext: [0, 0],
			},
		};
	}
	return slots;
}

/** Lets the clock run in short steps, so the moves to and from the ground play frame by frame; a game
 * millisecond lasts three real ones. */
async function play(page: Page, milliseconds: number) {
	for (let left = milliseconds; left > 0; left -= 100)
		await stepRegionClock(page, Math.min(100, left));
}

/** Saves from the menu, rewrites the save to the pair at `hour` of `day`, loads it and plays on. */
export async function loadAt(page: Page, day: number, hour: number) {
	await page.getByRole("button", { name: /^Menu/ }).click();
	const pause = page.locator(".kf-pause[open]");
	await pause.getByRole("button", { name: "Sauvegarder", exact: true }).click();
	await expect(
		pause.getByText("Partie sauvegardée", { exact: true }),
	).toBeVisible();
	const slots = JSON.parse(
		(await page.evaluate(() => localStorage.getItem("kinfall.saves"))) ?? "[]",
	) as Slot[];
	const id = slots[0]?.id;
	if (!id) throw new Error("The game was not saved");
	await page.evaluate(
		(stored) => localStorage.setItem("kinfall.saves", stored),
		JSON.stringify(exposureSave(slots, day, hour)),
	);
	await page.goto(`/?region=1&load=1&slot=${id}`);
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	// Saved paused from the menu, the game loads paused: Space plays on.
	if (await page.getByRole("button", { name: "Reprendre" }).isVisible())
		await page.keyboard.press("Space");
	await play(page, 1000);
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, -700);
	await page.waitForTimeout(1500);
	return loaded;
}

export async function exposureShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	void canvas;
	const card = page.locator(".kf-base-chip:visible");
	// 23 h on the first day, dry: the member in a shirt is chilled, the dressed one covered.
	await loadAt(page, 1, 23);
	await expect(page.locator("[data-weather=clear]")).toBeVisible();
	await page.keyboard.press("1");
	await expect(card).toContainText("transi");
	await shot("exposure-1-night-shirt");
	await page.keyboard.press("2");
	await expect(card).toContainText("couvert contre le froid");
	await shot("exposure-2-night-dressed");

	// 17 h on the second day, in the rain: the shirt is soaked, the dressed one still covered by day.
	await loadAt(page, 2, 17);
	await expect(page.locator("[data-weather=rain]")).toContainText("pluie");
	await page.keyboard.press("1");
	await expect(card).toContainText("trempé et transi");
	await shot("exposure-3-rain-shirt");
	await page.keyboard.press("2");
	await expect(card).toContainText("couvert contre le froid");
	await shot("exposure-4-rain-dressed");
}
