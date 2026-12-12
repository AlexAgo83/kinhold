import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import { bodyShots } from "./capture-body";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";
import { holdRight } from "./region-pointer";

// Three walks on a software renderer: CI needs more than the shared 180 s.
test.describe.configure({ timeout: 360_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({
	locale: "fr-CA",
	viewport: { width: 960, height: 650 },
	reducedMotion: "reduce",
});

type Loot = { id: string; x: number; y: number; near: boolean };

async function click(page: Page, locator: Locator) {
	const bounds = await locator.boundingBox();
	if (!bounds) throw new Error("Missing control bounds");
	await page.mouse.click(
		bounds.x + bounds.width / 2,
		bounds.y + bounds.height / 2,
	);
}

/**
 * A point on the canvas where the pointer really rests on loot `id`. The marker's anchor is the object's position,
 * and a bush or an herb patch seen from the zoomed-out camera is only a few pixels wide: a person aims at the
 * plant itself, so the spec sweeps a small window round the anchor, nearest points first, until the hover says it.
 */
async function aim(
	page: Page,
	canvas: Locator,
	anchor: { x: number; y: number },
	id: string,
) {
	const offsets: { x: number; y: number }[] = [];
	for (let dy = -40; dy <= 40; dy += 4)
		for (let dx = -40; dx <= 40; dx += 4) offsets.push({ x: dx, y: dy });
	offsets.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
	for (const { x, y } of offsets) {
		await page.mouse.move(anchor.x + x, anchor.y + y);
		if ((await canvas.getAttribute("data-hover")) === id)
			return { x: anchor.x + x, y: anchor.y + y };
	}
	throw new Error("No point of " + id + " under the pointer near its marker");
}

async function start(page: Page, calm = true) {
	// The raider's body is about the scripted raiders and the dusk pack, and "pause on fight" freezes the game when
	// they show: a walk to a bag, a sword or a plant runs calm, or the clock stops under it.
	await installRegionClock(page, { calm });
	await page.goto("/");
	await click(
		page,
		page.getByRole("button", { name: "Réglages", exact: true }),
	);
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await click(
		page,
		settings.getByRole("button", { name: "Fermer", exact: true }),
	);
	await click(
		page,
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	);
	await expect(page.locator(".kf-loading")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	return canvas;
}

test("searches a bag, picks up a sword, drags an item out of the chest, picks a bush and an herb patch with real input", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	const canvas = await start(page);
	const journal = page.locator(".kf-hud-journal");
	const loot = async () =>
		JSON.parse((await canvas.getAttribute("data-loot")) ?? "[]") as Loot[];
	const spot = async (id: string) => {
		const found = (await loot()).find((entry) => entry.id === id);
		if (!found) throw new Error(`Missing loot ${id}`);
		return found;
	};
	// Walk in game time until the panel or the journal shows the result.
	const walkUntil = async (done: () => Promise<boolean>) => {
		for (let step = 0; step < 20 && !(await done()); step++)
			await stepRegionClock(page, 1000);
		expect(await done()).toBe(true);
	};

	await test.step("the pointer lights up loot and a member, and lets go of them", async () => {
		// The camera starts close and the bag can lie under the bottom-right panels: zoom out until it is clear.
		await page.mouse.move(480, 325);
		await page.mouse.wheel(0, 500);
		await expect
			.poll(async () => {
				const { x, y } = await spot("abandoned-bag");
				return x < 600 || y < 400;
			})
			.toBe(true);
		const bag = await spot("abandoned-bag");
		// The marker over the bag lights it up, and so does the bag itself below the marker.
		await page.mouse.move(bag.x, bag.y);
		await expect(canvas).toHaveAttribute("data-hover", "abandoned-bag");
		// Hovering outlines the bag; its marker stays hidden until it is selected.
		await expect(
			page.locator('.kf-loot-marker[data-loot="abandoned-bag"]'),
		).toBeHidden();
		// A bag is searched: its cursor says so.
		await expect(canvas).toHaveAttribute("data-cursor", "search");
		await page.mouse.move(bag.x + 160, bag.y + 90);
		await expect(canvas).not.toHaveCSS("cursor", "pointer");
		const lead = JSON.parse((await canvas.getAttribute("data-player")) ?? "{}")
			.marker as { x: number; y: number };
		await page.mouse.move(lead.x, lead.y);
		await expect(canvas).toHaveAttribute("data-hover", "member-0");
		// The selected member shows the move cursor (region-hover.ts); the trade cursor of an unselected ally is
		// read in region-company.browser.spec.ts, where the company has two members.
		await expect(canvas).toHaveAttribute("data-cursor", "move");
		await page.mouse.move(lead.x + 200, lead.y + 120);
	});

	await test.step("a left click selects the chest and shows its card, Escape lets go, Alt shows every marker", async () => {
		// Markers follow the next rendered frame.
		const soon = { timeout: 5000 };
		const shown = page.locator(".kf-loot-marker:not([hidden])");
		const card = page.getByRole("region", { name: "Objet sélectionné" });
		await expect(shown).toHaveCount(0, soon);
		await expect(card).toBeHidden(soon);
		const chest = await spot("mill-chest");
		await page.mouse.click(chest.x, chest.y);
		await expect(card).toBeVisible(soon);
		await expect(card).toContainText("Coffre du moulin", soon);
		await expect(card).toContainText("Contient 3 objets", soon);
		await expect(card.getByRole("button", { name: "Ouvrir" })).toBeVisible(
			soon,
		);
		await expect(shown).toHaveCount(1, soon);
		await expect(shown).toHaveAttribute("data-loot", "mill-chest", soon);
		// The member card gives its place to the object's.
		await expect(
			page.locator(".kf-region-bottom > .kf-base-chip").first(),
		).toBeHidden(soon);
		await page.keyboard.press("Escape");
		await expect(card).toBeHidden(soon);
		await expect(shown).toHaveCount(0, soon);

		const patch = await spot("herbs-path");
		await page.mouse.click(patch.x, patch.y);
		await expect(card).toContainText("Herbes médicinales", soon);
		await expect(card).toContainText("Prêt à cueillir", soon);
		// A click on bare ground lets go of it.
		const lead = JSON.parse((await canvas.getAttribute("data-player")) ?? "{}")
			.marker as { x: number; y: number };
		await page.mouse.click(lead.x - 120, lead.y + 60);
		await expect(card).toBeHidden(soon);
		// Selecting the member lets go of an object, and the member card comes back.
		await page.mouse.click(patch.x, patch.y);
		await expect(card).toBeVisible(soon);
		await page.mouse.click(lead.x, lead.y);
		await expect(card).toBeHidden(soon);
		await expect(
			page.locator(".kf-region-bottom > .kf-base-chip").first(),
		).toBeVisible(soon);

		await page.keyboard.down("Alt");
		await expect.poll(() => shown.count(), soon).toBeGreaterThan(1);
		await page.keyboard.up("Alt");
		await expect.poll(() => shown.count(), soon).toBe(0);
		// Two quick presses keep the markers on; one more single press turns them off.
		await page.keyboard.press("Alt");
		await page.keyboard.press("Alt");
		await expect.poll(() => shown.count(), soon).toBeGreaterThan(1);
		await page.waitForTimeout(500);
		await page.keyboard.press("Alt");
		await expect.poll(() => shown.count(), soon).toBe(0);
		// Alt reached neither the browser's menu nor a text selection.
		expect(await page.evaluate(() => getSelection()?.toString() ?? "")).toBe(
			"",
		);
	});

	await test.step("Fouiller walks to the bag; a tap and Tout prendre empty it and it disappears", async () => {
		const bag = await spot("abandoned-bag");
		const menu = page.getByRole("region", { name: "Sac abandonné" });
		await holdRight(page, bag, menu);
		await click(page, menu.getByRole("button", { name: /Fouiller/ }));
		const panel = page.locator(".kf-loot:not([hidden])");
		await walkUntil(async () => (await panel.count()) > 0);
		const box = panel.getByRole("group", { name: "Sac abandonné" });
		const pack = panel.getByRole("group", { name: "Mon sac" });
		await expect(box.locator("[data-item]")).toHaveCount(3);
		const packCount = await pack.locator("[data-item]").count();
		await click(page, box.getByRole("button", { name: "Couteau" }));
		await expect(box.locator("[data-item]")).toHaveCount(2);
		await expect(pack.locator("[data-item]")).toHaveCount(packCount + 1);
		await page.keyboard.press("e");
		await expect(panel).toHaveCount(0);
		await expect
			.poll(async () => (await loot()).some(({ id }) => id === "abandoned-bag"))
			.toBe(false);
		await expect(journal).toContainText("fouillé le sac abandonné");
	});

	await test.step("Ramasser walks to the sword and stows it without a window", async () => {
		const sword = await spot("dropped-sword");
		const menu = page.getByRole("region", { name: "Épée courte" });
		await holdRight(page, sword, menu);
		await click(page, menu.getByRole("button", { name: /Ramasser/ }));
		await walkUntil(
			async () =>
				(await journal.textContent())?.includes("rangé dans le sac") ?? false,
		);
		await expect
			.poll(async () => (await loot()).some(({ id }) => id === "dropped-sword"))
			.toBe(false);
	});

	await test.step("Ouvrir walks to the chest; dragging the rations drops them in the backpack", async () => {
		const chest = await spot("mill-chest");
		const menu = page.getByRole("region", { name: "Coffre du moulin" });
		await holdRight(page, chest, menu);
		await click(page, menu.getByRole("button", { name: /Ouvrir/ }));
		const panel = page.locator(".kf-loot:not([hidden])");
		await walkUntil(async () => (await panel.count()) > 0);
		const box = panel.getByRole("group", { name: "Coffre du moulin" });
		const pack = panel.getByRole("group", { name: "Mon sac" });
		await expect(box.locator("[data-item]")).toHaveCount(3);
		const rations = await box
			.getByRole("button", { name: "Rations" })
			.boundingBox();
		// The pack has just taken the bag's knife and the sword: aim at the first free row of three cells.
		const target = await pack.evaluate((grid) => {
			const taken = new Set<string>();
			for (const item of grid.querySelectorAll<HTMLElement>("[data-item]")) {
				const [row = 1, column = 1, height = 1, width = 1] = (
					item.style.gridArea.match(/\d+/g) ?? []
				).map(Number);
				for (let dy = 0; dy < height; dy++)
					for (let dx = 0; dx < width; dx++)
						taken.add(`${column + dx} / ${row + dy}`);
			}
			const cells = [...grid.querySelectorAll<HTMLElement>(".kf-sheet-cell")];
			const free = cells.find((cell) => {
				const [row = 1, column = 1] = (
					cell.style.gridArea.match(/\d+/g) ?? []
				).map(Number);
				return [0, 1, 2].every(
					(dx) =>
						!taken.has(`${column + dx} / ${row}`) &&
						cells.some((other) =>
							other.style.gridArea.startsWith(`${row} / ${column + dx}`),
						),
				);
			});
			const box = free?.getBoundingClientRect();
			return box && { x: box.x + box.width / 2, y: box.y + box.height / 2 };
		});
		if (!rations || !target) throw new Error("Missing loot bounds");
		// Grab the rations by their first cell, so that cell lands on the target.
		await page.mouse.move(
			rations.x + rations.width / 6,
			rations.y + rations.height / 2,
		);
		await page.mouse.down();
		await page.mouse.move(target.x, target.y, { steps: 6 });
		await page.mouse.up();
		await expect(box.locator("[data-item]")).toHaveCount(2);
		// The starting ration, the bag's and the chest's.
		await expect(pack.getByRole("button", { name: "Rations" })).toHaveCount(3);
		await page.keyboard.press("Escape");
		await expect(panel).toHaveCount(0);
		expect((await loot()).some(({ id }) => id === "mill-chest")).toBe(true);
	});

	await test.step("Cueillir walks to a bush and picks it clean; the bush stays and the berries are eaten from the sheet", async () => {
		const bush = await aim(page, canvas, await spot("bush-path"), "bush-path");
		const menu = page.getByRole("region", { name: "Buisson à baies" });
		await holdRight(page, bush, menu);
		await click(page, menu.getByRole("button", { name: /Cueillir/ }));
		await walkUntil(
			async () =>
				(await journal.textContent())?.includes("Baies : rangé dans le sac") ??
				false,
		);
		expect((await loot()).some(({ id }) => id === "bush-path")).toBe(true);
		await page.keyboard.press("i");
		const sheet = page.getByRole("dialog", {
			name: "Fiche de personnage et inventaire",
		});
		const berries = sheet
			.getByRole("group", { name: "Sac à dos" })
			.getByRole("button", { name: "Baies", exact: true });
		await expect(berries).toHaveCount(3);
		// Playwright's own click waits for the opening sheet to settle under the pointer.
		await berries.first().click({ button: "right" });
		await sheet.getByRole("menuitem", { name: "Utiliser" }).click();
		await expect(berries).toHaveCount(2);
		await page.keyboard.press("Escape");
		await expect(sheet).toBeHidden();
	});

	await test.step("Cueillir picks an herb patch clean, and an herb treats the wound from the sheet", async () => {
		const patch = await aim(
			page,
			canvas,
			await spot("herbs-path"),
			"herbs-path",
		);
		const menu = page.getByRole("region", { name: "Herbes médicinales" });
		await holdRight(page, patch, menu);
		await click(page, menu.getByRole("button", { name: /Cueillir/ }));
		await walkUntil(
			async () =>
				(await journal.textContent())?.includes("Herbes : rangé dans le sac") ??
				false,
		);
		expect((await loot()).some(({ id }) => id === "herbs-path")).toBe(true);
		await page.keyboard.press("i");
		const sheet = page.getByRole("dialog", {
			name: "Fiche de personnage et inventaire",
		});
		const herbs = sheet
			.getByRole("group", { name: "Sac à dos" })
			.getByRole("button", { name: "Herbes", exact: true });
		await expect(herbs).toHaveCount(3);
		await herbs.first().click({ button: "right" });
		await sheet.getByRole("menuitem", { name: "Utiliser" }).click();
		await expect(herbs).toHaveCount(2);
		await page.keyboard.press("Escape");
		await expect(sheet).toBeHidden();
	});

	expect(errors).toEqual([]);
});

// The inventory window wants the full 1366 by 768 to hold the body beside the backpack without scrolling.
test.describe("a raider's body", () => {
	test.use({ viewport: { width: 1366, height: 768 } });
	test("selects a slain raider's body, loots it and strips it in the inventory window with real input", async ({
		page,
	}) => {
		const canvas = await start(page, false);
		await bodyShots(page, canvas, async () => {});
	});
});
