/** Resting on the ground: both bodies in full gear sit down with the N key, then lie down from the ground menu. */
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
	sheet?: { profile: ReturnType<typeof startingProfile>; inventory: unknown };
};
type Slot = {
	id: string;
	save: { company: Member[]; session?: Record<string, unknown> };
};

/**
 * The new game's lead twice, side by side and both selected: on the man's body, then on the woman's, each in full
 * gear and tired, since a rested member gets up at once. No pack nor raiders: a hostile in sight gets them up too.
 */
function restSave(slots: Slot[]) {
	for (const { save } of slots) {
		const lead = save.company[0];
		if (!lead?.character) throw new Error("The new game has no lead");
		save.company = ["man", "woman"].map((body, member) => {
			const profile = startingProfile(11, "thistlewake", "scout");
			profile.needs.fatigue = 80;
			return {
				...structuredClone(lead),
				character: { ...structuredClone(lead.character), body },
				position: { x: lead.position.x + member * 1.6, y: lead.position.y },
				heading: Math.PI,
				orders: { gait: "walk", task: "idle", goals: [], wood: 0 },
				sheet: { ...lead.sheet, profile, inventory: gear(member) },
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

export async function restShots(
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
		JSON.stringify(restSave(slots)),
	);
	await page.goto(`/?region=1&load=1&slot=${id}`);
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	void canvas;
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await play(page, 1000);
	// Close in on the pair, the camera facing them.
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, -700);
	await page.waitForTimeout(1500);
	const poses = async () =>
		(await read(loaded)).company.map(({ pose }) => pose);
	await shot("rest-1-standing");

	// N sits both down on the ground: the move down plays, then they sit.
	await page.keyboard.press("KeyN");
	await play(page, 1200);
	expect(await poses()).toEqual(["sitDown", "sitDown"]);
	await shot("rest-2-sitting-down");
	await play(page, 3000);
	expect(await poses()).toEqual(["sit", "sit"]);
	await shot("rest-3-sitting");

	// A held right press on the ground beside them, then "Se coucher" with the mouse: they lie down.
	const { company } = await read(loaded);
	const beside = company[0]?.marker ?? { x: 683, y: 384 };
	const menu = page.getByRole("menu", { name: "Actions" });
	await holdRight(page, { x: beside.x - 160, y: beside.y + 60 }, menu);
	const lie = menu.getByRole("menuitem", { name: /^Se coucher/ });
	const box = await lie.boundingBox();
	if (!box) throw new Error("Missing menu item bounds");
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
	await play(page, 6000);
	expect(await poses()).toEqual(["lie", "lie"]);
	await shot("rest-4-lying");

	// H, a new order, gets them up from the ground.
	await page.keyboard.press("KeyH");
	await play(page, 1500);
	expect(await poses()).toEqual(["rise", "rise"]);
	await shot("rest-5-getting-up");
	await play(page, 4500);
	expect(await poses()).toEqual(["idle", "idle"]);
}
