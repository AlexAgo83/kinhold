/** The resident kept by the save, followed out of sight, dying, and running from hostiles, played with real input. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { saveFromMenu } from "./capture-generated-tile";
import { frameTimes } from "./capture-rain";
import {
	type Player,
	pass,
	player,
	type Resident,
	resident,
	type Shot,
	until,
} from "./capture-resident";

const expect = assertion.configure({ timeout: 60_000 });

const canvasOf = (page: Page) => page.locator(".kf-base-canvas");
const readLoot = async (canvas: Locator) =>
	JSON.parse((await canvas.getAttribute("data-loot")) ?? "[]") as {
		id: string;
	}[];

type Edit<T> = (save: Record<string, any>, arg: T) => void;

/** Edits the stored save, then loads it through the real page the way a player's Continue would. */
async function reload<T>(page: Page, edit?: Edit<T>, arg?: T) {
	const id = await page.evaluate(
		({ source, given }) => {
			const slots = JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]");
			if (source) {
				const change = new Function(`return (${source})`)() as Edit<unknown>;
				for (const { save } of slots) change(save, given);
			}
			localStorage.setItem("kinfall.saves", JSON.stringify(slots));
			return slots[0]?.id as string | undefined;
		},
		{ source: edit?.toString() ?? "", given: arg },
	);
	if (!id) throw new Error("The game was not saved");
	await page.goto(`/?region=1&load=1&slot=${id}`);
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	if (await page.getByRole("button", { name: "Reprendre" }).isVisible())
		await page.keyboard.press("Space");
	return loaded;
}

const away = (a: { x: number; y: number }, b: { x: number; y: number }) =>
	Math.hypot(a.x - b.x, a.y - b.y);

/** Orders the lead, by right clicks on the ground, toward a point of the world until it is `within` metres of it. */
async function walkTo(
	page: Page,
	canvas: Locator,
	goal: (now: Player) => { x: number; y: number },
	within: number,
	farther = false,
) {
	// The camera follows the lead, so the lead stays on the screen and a click can always be aimed from it.
	const follow = page.getByRole("button", { name: "Suivre", exact: true });
	if ((await follow.getAttribute("aria-pressed")) !== "true")
		await follow.click();
	for (let tries = 0; tries < 80; tries++) {
		const now = await player(canvas);
		const target = goal(now);
		const gap = away(now.position, target);
		if (farther ? gap > within : gap < within) return;
		const dx = target.x - now.position.x;
		const dy = target.y - now.position.y;
		// A click 300 px from the lead, in the direction of the goal (screen y grows as world y falls).
		const norm = Math.hypot(dx, dy) || 1;
		await page.mouse.click(now.marker.x, now.marker.y);
		await page.mouse.click(
			Math.max(60, Math.min(1300, now.marker.x + (dx / norm) * 320)),
			Math.max(60, Math.min(700, now.marker.y - (dy / norm) * 320)),
			{ button: "right" },
		);
		await pass(page, 0.5);
	}
	const last = await player(canvas);
	throw new Error(
		`The company never got there: ${Math.round(away(last.position, goal(last)))} m left`,
	);
}

export async function keepingShots(page: Page, canvas0: Locator, shot: Shot) {
	let canvas = canvas0;
	page.on("framenavigated", (frame) => {
		if (frame === page.mainFrame())
			console.log(`CHECK navigated ${frame.url()}`);
	});
	page.on("crash", () => console.log("CHECK page crashed"));
	page.on("close", () => console.log("CHECK page closed"));
	await pass(page, 0.02);
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, 900);
	await page.waitForTimeout(1500);
	const first = await player(canvas);
	if (!first.resident) throw new Error("No resident drawn");
	// Real mouse: pick the lead and walk it to the resident, as the player would.
	await page.mouse.click(first.marker.x, first.marker.y);
	await page.mouse.click(first.resident.x - 90, first.resident.y + 70, {
		button: "right",
	});
	await pass(page, 0.6);
	// Dusk to evening: it lights its fire and settles in; the game is then saved from the real menu.
	await until(page, canvas, (now) => now.hour >= 19.5 || now.hour < 12);
	await saveFromMenu(page);
	const kept = await resident(canvas);
	const stored = await page.evaluate(
		() => JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]")[0]?.save,
	);
	console.log(`CHECK keeping before-save ${JSON.stringify(kept)}`);
	console.log(
		`CHECK keeping saved version ${stored?.version} resident ${JSON.stringify(
			stored?.session?.resident && {
				doing: stored.session.resident.doing,
				pack: stored.session.resident.pack,
				lit: stored.session.resident.fire !== undefined,
			},
		)}`,
	);
	expect(stored?.session?.resident).toBeDefined();
	await shot("keeping-1-before-save");

	// Loaded again: it goes on where it stopped.
	canvas = await reload(page);
	const back = await resident(canvas);
	console.log(`CHECK keeping after-load ${JSON.stringify(back)}`);
	expect(back.doing).toBe(kept.doing);
	expect(back.pack).toEqual(kept.pack);
	expect(back.lit).toBe(kept.lit);
	expect(Math.abs(back.hour - kept.hour)).toBeLessThan(0.1);
	await shot("keeping-2-after-load");

	// The night passes by the fire with the company near, then the company walks 150 m away for the working day: the
	// resident is out of sight from the morning to the evening, and what it did shows when the company comes back.
	await until(page, canvas, (now) => now.hour >= 7.3 && now.hour < 12);
	const dawn = await resident(canvas);
	console.log(`CHECK keeping morning ${JSON.stringify(dawn)}`);
	const home = dawn.at;
	await walkTo(page, canvas, () => ({ x: home.x + 240, y: home.y }), 170, true);
	const gone = await player(canvas);
	console.log(
		`CHECK keeping away ${Math.round(away(gone.position, home))} m at hour ${(await resident(canvas)).hour}`,
	);
	await until(page, canvas, (now) => now.hour >= 16.2 && now.hour < 17);
	const evening = await resident(canvas);
	console.log(`CHECK keeping evening-away ${JSON.stringify(evening)}`);
	expect(evening.dead).toBe(false);
	expect(evening.hunger).toBeGreaterThan(20);
	expect(evening.pack.wood).toBeGreaterThan(dawn.pack.wood);
	await walkTo(page, canvas, () => evening.at, 25);
	const returned = await resident(canvas);
	console.log(`CHECK keeping returned ${JSON.stringify(returned)}`);
	await shot("keeping-3-back-after-the-day");
	console.log(`CHECK keeping frames ${JSON.stringify(await frameTimes(page))}`);

	// A hostile beside it: a dog is put in the saved pack ten metres from it, and the game is loaded.
	await saveFromMenu(page);
	const spot = returned.at;
	canvas = await reload(
		page,
		(save, at: { x: number; y: number }) => {
			const dog = {
				x: at.x + 8,
				y: at.y,
				heading: 0,
				health: 40,
				maxHealth: 40,
				melee: 5,
				parry: 3,
				state: "lurk",
				next: 0,
			};
			save.session.pack = {
				...(save.session.pack ?? {
					spawnedOn: -1,
					seen: false,
					clock: 0,
					stances: [],
					fallen: [],
					memberNext: [],
				}),
				dogs: [dog],
			};
		},
		spot,
	);
	await pass(page, 0.05);
	const running = await resident(canvas);
	console.log(`CHECK keeping hostile ${JSON.stringify(running)}`);
	expect(running.doing).toBe("fleeing");
	await shot("keeping-4-running");
	await pass(page, 0.1);
	const later = await resident(canvas);
	console.log(
		`CHECK keeping ran ${Math.round(away(later.at, spot))} m from where it stood`,
	);

	// Death: the saved resident is starved (belly gone, nothing in the stomach) and the game loaded: it dies where it
	// stands, leaves a body in the loot, and stays dead through another save and load.
	await saveFromMenu(page);
	canvas = await reload(page, (save) => {
		save.session.pack = undefined;
		const body = save.session.resident;
		body.profile.needs.hunger = 0;
		body.profile.health.belly = 0;
	});
	await pass(page, 0.1);
	const dead = await resident(canvas);
	console.log(`CHECK keeping dead ${JSON.stringify(dead)}`);
	expect(dead.dead).toBe(true);
	expect(dead.doing).toBe("dead");
	expect(dead.lit).toBe(false);
	const bodies = (await readLoot(canvas)).filter(({ id }) =>
		id.startsWith("carcass-9000"),
	);
	console.log(`CHECK keeping body ${JSON.stringify(bodies)}`);
	expect(bodies).toHaveLength(1);
	await shot("keeping-5-dead");
	await saveFromMenu(page);
	canvas = await reload(page);
	await pass(page, 24 * 0.04);
	await pass(page, 1);
	const still = await resident(canvas);
	const bodiesAgain = (await readLoot(canvas)).filter(({ id }) =>
		id.startsWith("carcass-9000"),
	);
	console.log(
		`CHECK keeping dead-again ${JSON.stringify(still)} bodies ${bodiesAgain.length}`,
	);
	expect(still.dead).toBe(true);
	expect(bodiesAgain).toHaveLength(1);
	await shot("keeping-6-dead-after-reload");
}
