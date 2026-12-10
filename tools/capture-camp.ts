/** A campfire at dusk with the real mouse: lit from the ground menu, the fire, then the company sitting round it. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { startingProfile } from "../src/sim/field-character";
import { stepRegionClock } from "./region-browser-settings";
import { holdRight } from "./region-pointer";

const expect = assertion.configure({ timeout: 30_000 });
type Point = { x: number; y: number };
type Player = { company: { position: Point; marker: Point; pose: string }[] };
const read = async (canvas: Locator) =>
	JSON.parse((await canvas.getAttribute("data-player")) ?? "null") as Player;

/** A sword on the thigh, a helmet, a gambeson over the shirt, braies, riding boots and a cloak on the back. */
const gear = (member: number) => ({
	width: 10,
	height: 6,
	items: [
		["sword", "rightHand"],
		["shirt", "under"],
		["gambeson", "torso"],
		["braies", "legs"],
		["ridingBoots", "feet"],
		["helmet", "head"],
		["cloak", "back"],
	].map(([kind, at]) => ({ id: `${member}-${kind}`, kind, at })),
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
 * The new game's lead twice, side by side and both selected, tired and low, at dusk; the lead carries wood. No
 * pack nor raiders: a hostile in sight gets resting members up.
 */
function campSave(slots: Slot[]) {
	for (const { save } of slots) {
		const lead = save.company[0];
		if (!lead?.character) throw new Error("The new game has no lead");
		// Dusk on the first day, which the weather draws dry.
		Object.assign(save, { day: 1, hour: 21 });
		save.company = ["man", "woman"].map((body, member) => {
			const profile = startingProfile(21, "thistlewake", "scout");
			profile.needs.fatigue = 70;
			profile.needs.morale = 40;
			return {
				...structuredClone(lead),
				character: { ...structuredClone(lead.character), body },
				position: { x: lead.position.x + member * 1.6, y: lead.position.y },
				heading: Math.PI,
				// The lead carries the two pieces of wood a fire takes.
				orders: { gait: "walk", task: "idle", goals: [], wood: member ? 0 : 2 },
				sheet: { ...lead.sheet, hour: 21, profile, inventory: gear(member) },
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

export async function campShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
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
		JSON.stringify(campSave(slots)),
	);
	await page.goto(`/?region=1&load=1&slot=${id}`);
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	void canvas;
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	// The game was saved paused from the menu, and loads paused: Space plays on.
	await page.keyboard.press("Space");
	await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
	await play(page, 1000);
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, -700);
	await page.waitForTimeout(1500);
	await expect(page.locator("[data-weather=clear]")).toBeVisible();

	// A held right press on the ground beside them: the menu offers the fire, since the lead has the wood.
	const { company } = await read(loaded);
	const beside = company[0]?.marker ?? { x: 683, y: 384 };
	const menu = page.getByRole("menu", { name: "Actions" });
	await holdRight(page, { x: beside.x - 160, y: beside.y + 60 }, menu);
	const light = menu.getByRole("menuitem", { name: /^Allumer un feu/ });
	await expect(light).toBeVisible();
	await shot("camp-1-menu");
	const box = await light.boundingBox();
	if (!box) throw new Error("Missing menu item bounds");
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	await expect(page.getByText("La compagnie allume un feu.")).toBeVisible();
	await play(page, 1500);
	await shot("camp-2-lighting");
	await play(page, 5000);
	await expect(page.getByText("Le feu prend.")).toBeVisible();
	await shot("camp-3-fire");

	// The fire is lit: the menu no longer offers another, and N sits the company down round it.
	await holdRight(page, { x: beside.x - 160, y: beside.y + 60 }, menu);
	await expect(light).toBeHidden();
	await page.keyboard.press("Escape");
	await page.keyboard.press("KeyN");
	await play(page, 4500);
	await shot("camp-4-resting");
}
