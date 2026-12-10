/** For the hunt capture: a herd of deer grazes, takes fright at a hunter and bolts; a wounded doe bleeds out and is skinned. */
import { expect, type Locator, type Page } from "@playwright/test";
import { centreLead } from "./capture-fight";
import { stepRegionClock } from "./region-browser-settings";

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

const deer = (at: Point, band: number, health = 60) => ({
	...at,
	heading: 1.2,
	health,
	maxHealth: 60,
	melee: 0,
	parry: 2,
	state: "graze",
	next: 0,
	kind: "deer",
	band,
});

/**
 * One member in the wild, every square around already visited today so nothing else turns up: three deer
 * graze 15 m east, and a doe wounded by an earlier hunt stands 12 m north-west.
 */
const huntSave = (at: Point) => {
	const roamed: string[] = [];
	for (let cx = -4; cx <= 4; cx++)
		for (let cy = -4; cy <= 4; cy++)
			roamed.push(
				`${Math.floor(at.x / 60) + cx},${Math.floor(at.y / 60) + cy}`,
			);
	return {
		version: 5,
		scene: "region",
		region: "thistlewake",
		day: 1,
		hour: 10,
		company: [
			{
				character: null,
				position: { ...at },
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
				dogs: [
					deer({ x: at.x + 15, y: at.y }, 301),
					deer({ x: at.x + 16.5, y: at.y + 2 }, 301),
					deer({ x: at.x + 17, y: at.y - 1.8 }, 301),
					deer({ x: at.x - 9, y: at.y - 8 }, 302, 9),
				],
				spawnedOn: 1,
				raidedOn: 1,
				seen: false,
				clock: 0,
				stances: ["hold"],
				fallen: [],
				memberNext: [0],
				roamSeed: 4242,
				roamDay: 1,
				roamed,
			},
		},
	};
};

/** Sweeps the canvas with the pointer for a deer of the herd, as a player's mouse would find it. */
const findDeer = (canvas: Locator, index: number) =>
	canvas.evaluate((element, wanted) => {
		const bounds = element.getBoundingClientRect();
		for (let y = 120; y <= 740; y += 8)
			for (let x = 200; x <= 1160; x += 8) {
				if (
					document.elementFromPoint(bounds.left + x, bounds.top + y) !== element
				)
					continue;
				element.dispatchEvent(
					new PointerEvent("pointermove", {
						clientX: bounds.left + x,
						clientY: bounds.top + y,
						bubbles: true,
					}),
				);
				if (element.dataset.hover === `dog-${wanted}`) return { x, y };
			}
		return undefined;
	}, index);

/**
 * Loads the hunt where the new game stands and plays it with the mouse: the herd grazing, a right click on a
 * deer to hunt it (the herd lifts its heads, then bolts), the wounded doe down, and its body skinned.
 */
export async function huntShots(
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
					id: "hunt",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, huntSave(lead));
	await page.goto("/?region=1&load=1&slot=hunt");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await page.waitForTimeout(3000);
	await centreLead(page, loaded, 120);
	await stepRegionClock(page, 400);
	const states = () => read<string[]>(loaded, "data-pack");
	console.log("hunt start", await states());
	await shot("hunt-1-grazing");

	// A right click on a deer of the herd hunts it: the hunter walks at it.
	const target = await findDeer(loaded, 0);
	if (!target) throw new Error("No deer under the pointer");
	await page.mouse.move(target.x, target.y);
	await shot("hunt-2-aim");
	await page.mouse.click(target.x, target.y, { button: "right" });
	let alerted = false;
	let fled = false;
	for (let step = 0; step < 80 && !fled; step++) {
		await stepRegionClock(page, 200);
		const now = (await states()).slice(0, 3);
		if (step % 5 === 0) console.log("hunt step", step, now.join(" "));
		if (!alerted && now.includes("alert")) {
			alerted = true;
			await shot("hunt-3-alert");
		}
		fled = now.includes("flee");
	}
	if (!fled) throw new Error("The herd never bolted");
	await stepRegionClock(page, 600);
	await shot("hunt-4-flight");

	// The wounded doe has run and bled out: its body lies to be skinned.
	for (let step = 0; step < 60; step++) {
		if ((await states())[3] === "dead") break;
		await stepRegionClock(page, 500);
	}
	expect((await states())[3]).toBe("dead");
	// It fell out of sight: its line in the journal takes the view there.
	await page.getByText("Une biche blessée s’est vidée de son sang.").click();
	await page.waitForTimeout(1500);
	const marker = page.locator('.kf-loot-marker[data-loot^="carcass-3"]');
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
	await expect(
		page.getByRole("button", { name: "Dépecer" }).first(),
	).toBeVisible();
	await shot("hunt-5-body");

	// A right click skins it: the hunter walks over, kneels six seconds, and the cuts lie ready.
	await page.mouse.click(body.x, body.y, { button: "right" });
	const remains = page.locator(".kf-loot");
	let kneeling = false;
	// The walk over can take half a minute: the doe ran far before it fell.
	for (let step = 0; step < 240; step++) {
		if (await remains.isVisible()) break;
		await stepRegionClock(page, 250);
		if (!kneeling && (await page.getByText("Dépeçage de la biche…").count())) {
			kneeling = true;
			await stepRegionClock(page, 2000);
			await shot("hunt-6-skinning");
		}
	}
	await expect(remains).toBeVisible();
	await expect(remains.locator('[data-item*="venison"]')).toHaveCount(4);
	await shot("hunt-7-skinned");

	// Everything taken, then a cut of venison and the hide thrown down a few steps apart: the cuts on the ground.
	await remains.getByRole("button", { name: /Tout prendre/ }).click();
	// Emptied, the body's panel closes itself; Escape on the bare field would pause the game.
	if (await remains.isVisible()) await page.keyboard.press("Escape");
	const sheet = page.locator(".kf-sheet");
	const drop = async (kind: string) => {
		// The panel just closed: give the keys back to the game.
		await loaded.focus();
		await page.keyboard.press("i");
		await expect(sheet).toBeVisible();
		await sheet
			.locator(`.kf-sheet-inventory [data-item*="${kind}"]`)
			.first()
			.click({ button: "right" });
		await sheet.getByRole("menuitem", { name: "Jeter" }).click();
		await page.keyboard.press("Escape");
		await expect(sheet).toBeHidden();
	};
	await drop("venison");
	const player = async () =>
		(await read<{ position: Point }>(loaded, "data-player")).position;
	// Clicking the body selected it in the member's place: pick the hunter again.
	await loaded.focus();
	await page.keyboard.press("1");
	const walkTo = async (screen: Point) => {
		const from = await player();
		await page.mouse.click(screen.x, screen.y, { button: "right" });
		for (let step = 0; step < 60; step++) {
			await stepRegionClock(page, 250);
			const at = await player();
			if (step > 8 && Math.hypot(at.x - from.x, at.y - from.y) > 2) break;
		}
		const at = await player();
		console.log("hunt walked", Math.hypot(at.x - from.x, at.y - from.y));
	};
	const here = (await read<{ marker: Point }>(loaded, "data-player")).marker;
	// Away from the body, so the right click lands on bare ground.
	await walkTo({ x: here.x + 160, y: here.y - 120 });
	await drop("hide");
	await walkTo({ x: here.x + 320, y: here.y - 40 });
	await page.mouse.move(here.x + 80, here.y - 60);
	await page.mouse.wheel(0, -500);
	await page.waitForTimeout(1500);
	await page.mouse.move(683, 700);
	await shot("hunt-8-spoils");
}

/**
 * Both bodies, a doe and a ditchdog side by side, for the deer's size: the game clock held still, so nobody
 * moves while the view closes in.
 */
const scaleSave = (at: Point) => ({
	...huntSave(at),
	company: [0, 1.4].map((dx) => ({
		character: null,
		position: { x: at.x, y: at.y + dx },
		heading: 0,
		orders: { gait: "walk", task: "idle", goals: [], wood: 0 },
	})),
	session: {
		...huntSave(at).session,
		others: [1],
		pack: {
			...huntSave(at).session.pack,
			dogs: [
				{ ...deer({ x: at.x + 0.4, y: at.y + 3.4 }, 301), heading: 0 },
				{
					...deer({ x: at.x + 0.4, y: at.y - 2.2 }, 401),
					heading: Math.PI,
					kind: undefined,
					health: 75,
					maxHealth: 75,
					melee: 6,
					parry: 3,
					state: "lurk",
				},
			],
			stances: ["hold", "hold"],
			memberNext: [0, 0],
		},
	},
});

export async function deerScaleShots(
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
					id: "scale",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, scaleSave(lead));
	await page.goto("/?region=1&load=1&slot=scale");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await page.waitForTimeout(3000);
	await centreLead(page, loaded, 120);
	await page.mouse.move(683, 430);
	await page.mouse.wheel(0, -600);
	await page.waitForTimeout(1500);
	await centreLead(page, loaded, 40);
	await page.mouse.move(683, 740);
	await shot("deer-scale");
}
