import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import { installRegionClock, setLowQuality } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 0 });
test.describe.configure({ timeout: 180_000 });
test.use({
	locale: "fr-CA",
	viewport: { width: 1440, height: 900 },
	reducedMotion: "reduce",
});

async function point(locator: Locator) {
	const bounds = await locator.boundingBox();
	if (!bounds) throw new Error("Missing control bounds");
	return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
}

async function click(
	page: Page,
	locator: Locator,
	button: "left" | "right" = "left",
) {
	await locator.scrollIntoViewIfNeeded();
	const { x, y } = await point(locator);
	await page.mouse.click(x, y, { button });
}

async function startDrag(page: Page, from: Locator, to: Locator) {
	const start = await point(from);
	const end = await point(to);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(end.x, end.y, { steps: 2 });
}

async function settings(page: Page) {
	// In game, settings sit in the pause dialog behind the Menu button.
	const menu = page.getByRole("button", { name: /^Menu/ });
	if (await menu.count()) await click(page, menu);
	await click(
		page,
		page.getByRole("button", { name: "Réglages", exact: true }),
	);
	const dialog = page.getByRole("dialog", { name: "Réglages" });
	await expect(dialog).toBeVisible();
	return dialog;
}

async function closeSettings(page: Page, dialog: Locator) {
	await click(
		page,
		dialog.getByRole("button", { name: "Fermer", exact: true }),
	);
	await expect(dialog).toBeHidden();
	const pause = page.locator(".kf-pause[open]");
	if (await pause.count()) {
		await page.keyboard.press("Escape");
		await expect(pause).toBeHidden();
	}
}

async function scrollBackpack(page: Page, grid: Locator) {
	await page.mouse.move(190, 600);
	await page.mouse.wheel(0, 1600);
	await expect(grid).toBeInViewport();
}

async function capture(page: Page, theme: "parchment" | "dusk", suffix = "") {
	const viewport = page.viewportSize();
	if (!viewport) throw new Error("Missing capture viewport");
	await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
	// The live figure loads after the sheet opens: capture it drawn.
	await expect(page.locator(".kf-sheet-stage__view")).toHaveAttribute(
		"data-turn",
		/\d/,
	);
	await page.screenshot({
		path: `.jarvis-artifacts/character-sheet-${viewport.width}x${viewport.height}-${theme}${suffix}.png`,
		animations: "disabled",
	});
}

/** Every wound tag lies wholly inside the figure's stage. */
async function expectTagsInsideStage(sheet: Locator) {
	const stage = sheet.locator(".kf-sheet-stage").first();
	await expect(sheet.locator(".kf-sheet-stage__tag").first()).toBeVisible();
	await expect
		.poll(async () => {
			const box = await stage.boundingBox();
			if (!box) return ["no stage"];
			const tags = await sheet.locator(".kf-sheet-stage__tag").all();
			const outside: string[] = [];
			for (const tag of tags) {
				const t = await tag.boundingBox();
				if (
					!t ||
					t.x < box.x ||
					t.y < box.y ||
					t.x + t.width > box.x + box.width ||
					t.y + t.height > box.y + box.height
				)
					outside.push((await tag.textContent()) ?? "");
			}
			return outside;
		})
		.toEqual([]);
}

/** A new game with low graphics quality, and the sheet's locators; the sheet is still closed. */
async function startSheet(
	page: Page,
	theme: "parchment" | "dusk" = "parchment",
) {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await installRegionClock(page);
	await page.goto("/");
	const initial = await settings(page);
	await setLowQuality(initial);
	// Choosing the theme before the game starts spares the slow in-game pause menu.
	if (theme === "dusk")
		for (const _ of [1, 2])
			await click(
				page,
				initial.getByRole("button", { name: "Valeur suivante pour Thème" }),
			);
	await closeSettings(page, initial);
	await click(
		page,
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	);
	const name = page.getByRole("textbox", { name: "Nom", exact: true });
	await expect(name).toBeFocused();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText("Maëlle");
	await expect(name).toHaveValue("Maëlle");
	await expect(page.locator(".kf-loading")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	await expect(page.locator(".kf-loading")).toBeHidden();

	const sheet = page.getByRole("dialog", {
		name: "Fiche de personnage et inventaire",
	});
	const grid = sheet.getByRole("group", { name: "Sac à dos" });
	const card = sheet.locator(".kf-sheet-item-card");
	const helmet = grid.getByRole("button", { name: "Casque", exact: true });
	const rations = grid.getByRole("button", { name: "Rations", exact: true });
	const head = sheet.locator('[data-slot="head"]');
	const cell = (x: number, y: number) =>
		grid.locator(`[data-x="${x}"][data-y="${y}"]`);
	const close = sheet.getByRole("button", { name: "Fermer (Échap)" });
	const stage = sheet.locator(".kf-sheet-stage__view");
	const tab = (name: string) => sheet.getByRole("tab", { name, exact: true });
	return {
		errors,
		canvas,
		sheet,
		grid,
		card,
		helmet,
		rations,
		head,
		cell,
		close,
		stage,
		tab,
	};
}

test("opens the character sheet, turns the figure, switches tabs and moves items with real input", async ({
	page,
}) => {
	const { errors, canvas, sheet, grid, card, helmet, cell, close, stage, tab } =
		await startSheet(page);

	await test.step("I opens and Escape closes the sheet and restores focus", async () => {
		await page.keyboard.press("i");
		await expect(sheet).toBeVisible();
		await expect(close).toBeFocused();
		await expect(sheet).toHaveCSS("animation-name", "none");
		await expect(
			sheet.getByRole("heading", { name: "Maëlle", exact: true }),
		).toBeVisible();
		await expect(
			sheet.getByText("27 ans, Lowkin de Thistlewake, éclaireur"),
		).toBeVisible();
		await expect(sheet.getByText("15,9 / 30 kg")).toBeVisible();
		await expect(sheet.getByText("allure normale")).toBeVisible();
		await expect(grid.locator(".kf-sheet-cell")).toHaveCount(60);
		// In body order: six down the left of the figure, six down the right, the belt among them.
		const slotOrder = await sheet
			.locator("[data-slot]")
			.evaluateAll((slots) =>
				slots.map((slot) => (slot as HTMLElement).dataset.slot),
			);
		expect(slotOrder).toEqual([
			"head",
			"back",
			"under",
			"torso",
			"belt",
			"legs",
			"hands",
			"rightHand",
			"leftHand",
			"tool",
			"pack",
			"feet",
		]);
		// The card describes the item; its actions are in the right-click menu only.
		await expect(sheet.locator(".kf-sheet-item-card button")).toHaveCount(0);
		// Every tile shows a picture, never a bare colour block or a name.
		await expect(
			grid.locator(".kf-item-tile:not(:has(.kf-item-icon))"),
		).toHaveCount(0);
		await expect(stage).toHaveAttribute("data-turn", /\d/);
		await expect(sheet.getByText("Bras gauche 34 %")).toBeVisible();
		// One tag per wounded part, each with its glyph and text.
		await expect(
			sheet.locator(".kf-sheet-stage__tag:not(:has(.kf-sheet-stage__glyph))"),
		).toHaveCount(0);
		await expect(card).toBeVisible();
		await expect(card).toHaveAttribute("data-item", "sword");
		await expect(card).toHaveAttribute("data-size", "1x3");
		await capture(page, "parchment");
		await page.keyboard.press("Escape");
		await expect(sheet).toBeHidden();
		await expect(canvas).toBeFocused();
		await page.keyboard.press("i");
		await expect(sheet).toBeVisible();
	});

	await test.step("a drag turns the figure, and the tabs switch with the mouse and the keyboard", async () => {
		const before = Number(await stage.getAttribute("data-turn"));
		const from = await point(stage);
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move(from.x + 160, from.y, { steps: 6 });
		await page.mouse.up();
		await expect
			.poll(async () => Number(await stage.getAttribute("data-turn")))
			.not.toBeCloseTo(before, 2);
		await click(page, tab("Blessures"));
		await expect(tab("Blessures")).toHaveAttribute("aria-selected", "true");
		await expect(
			sheet.getByRole("meter", { name: "Bras gauche" }),
		).toHaveAttribute("aria-valuenow", "34");
		await expect(
			sheet.getByRole("meter", { name: "Jambe droite" }),
		).toBeInViewport({ ratio: 1 });
		await expect(grid).toBeHidden();
		await tab("Blessures").focus();
		await page.keyboard.press("ArrowLeft");
		await expect(tab("Compétences")).toBeFocused();
		await expect(tab("Compétences")).toHaveAttribute("aria-selected", "true");
		await expect(sheet.getByRole("meter", { name: "Tir" })).toHaveAttribute(
			"aria-valuenow",
			"6",
		);
		await page.keyboard.press("ArrowLeft");
		await expect(tab("Équipement")).toHaveAttribute("aria-selected", "true");
		await expect(grid).toBeVisible();
	});

	await test.step("the helmet moves into empty cells and the sword blocks an overlapping drop", async () => {
		await startDrag(page, helmet, cell(1, 3));
		await expect(cell(1, 3)).toHaveAttribute("data-target", "valid");
		await expect(grid.locator('[data-target="valid"]')).toHaveCount(4);
		await page.mouse.up();
		await expect(helmet).toHaveCSS("grid-area", "4 / 2 / span 2 / span 2");
		await expect(card).toHaveAttribute("data-item", "helmet");
		await startDrag(page, helmet, cell(0, 0));
		await expect(cell(0, 0)).toHaveAttribute("data-target", "invalid");
		await page.mouse.up();
		await expect(helmet).toHaveCSS("grid-area", "4 / 2 / span 2 / span 2");
	});

	expect(errors).toEqual([]);
});

// Split from the test above so each keeps its own time budget on the software-rendered CI runners.
test("rotates items, and equips and unequips them on the figure with real input", async ({
	page,
}) => {
	const { errors, canvas, sheet, grid, card, helmet, head, cell } =
		await startSheet(page);
	await page.keyboard.press("i");
	await expect(sheet).toBeVisible();
	// Where the test above leaves the helmet.
	await startDrag(page, helmet, cell(1, 3));
	await page.mouse.up();
	await expect(helmet).toHaveCSS("grid-area", "4 / 2 / span 2 / span 2");

	await test.step("R rotates the hood during a drag and the head slot equips and unequips the helmet", async () => {
		const hood = grid.getByRole("button", { name: "Capuche", exact: true });
		await startDrag(page, hood, cell(4, 3));
		await page.keyboard.press("r");
		await expect(cell(4, 4)).toHaveAttribute("data-target", "valid");
		await expect(card).toHaveAttribute("data-size", "1x2");
		await page.mouse.up();
		await expect(hood).toHaveCSS("grid-area", "4 / 5 / span 2 / span 1");
		await startDrag(page, helmet, head);
		await expect(head).toHaveAttribute("data-target", "valid");
		await page.mouse.up();
		await expect(head).toHaveAttribute("data-item", "helmet");
		await expect(helmet).toHaveCount(0);
		await startDrag(page, head, cell(1, 0));
		await page.mouse.up();
		await expect(head).not.toHaveAttribute("data-item");
		await expect(helmet).toHaveCSS("grid-area", "1 / 2 / span 2 / span 2");
		await click(page, helmet);
		await expect(card).toHaveAttribute("data-size", "2x2");
		await page.keyboard.press("ArrowDown");
		await expect(cell(1, 1)).toHaveAttribute("data-target", "invalid");
		await page.keyboard.press("ArrowDown");
		await page.keyboard.press("ArrowDown");
		await page.keyboard.press("Enter");
		await expect(helmet).toHaveCSS("grid-area", "4 / 2 / span 2 / span 2");
	});

	await test.step("the boots come off the feet slot and the figure follows its equipped garments", async () => {
		const feet = sheet.locator('[data-slot="feet"]');
		const boots = grid.getByRole("button", { name: "Bottes", exact: true });
		await expect(feet.locator(".kf-item-icon")).toBeVisible();
		await startDrag(page, feet, cell(6, 5));
		await page.mouse.up();
		await expect(feet).not.toHaveAttribute("data-item");
		await expect(boots.locator(".kf-item-icon")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(canvas).toHaveAttribute(
			"data-worn",
			"pack tunic knife:tool trousers shirt",
		);
		await page.keyboard.press("i");
		await startDrag(page, boots, feet);
		await page.mouse.up();
		await expect(feet).toHaveAttribute("data-item", "boots");
		await page.keyboard.press("Escape");
		await expect(canvas).toHaveAttribute(
			"data-worn",
			"pack tunic knife:tool trousers boots shirt",
		);
		await page.keyboard.press("i");
		await expect(sheet).toBeVisible();
	});

	await test.step("the cloak, hood and gloves equip from the backpack and dress the figure", async () => {
		for (const [name, slot] of [
			["Cape", "back"],
			["Capuche", "head"],
			["Gants", "hands"],
		]) {
			const target = sheet.locator(`[data-slot="${slot}"]`);
			await startDrag(
				page,
				grid.getByRole("button", { name, exact: true }),
				target,
			);
			await page.mouse.up();
			await expect(target.locator(".kf-item-icon")).toBeVisible();
		}
		await page.keyboard.press("Escape");
		await expect(canvas).toHaveAttribute(
			"data-worn",
			"pack tunic knife:tool trousers boots shirt cloak hood gloves",
		);
		await page.keyboard.press("i");
		await expect(sheet).toBeVisible();
	});

	expect(errors).toEqual([]);
});

test("drags under the pointer, opens the item menu, drops and picks up, and uses an item with real input", async ({
	page,
}) => {
	const {
		errors,
		canvas,
		sheet,
		grid,
		helmet,
		rations,
		head,
		cell,
		close,
		tab,
	} = await startSheet(page);

	await page.keyboard.press("i");
	await expect(sheet).toBeVisible();
	await test.step("a dragged item rides under the pointer at its grid size while its cell stays dimmed", async () => {
		const tile = sheet.locator(".kf-sheet-tile");
		await startDrag(page, helmet, cell(2, 3));
		await expect(tile).toBeVisible();
		await expect(helmet).toHaveAttribute("data-lifted", "");
		const end = await point(cell(2, 3));
		const box = await tile.boundingBox();
		const size = await cell(2, 3).boundingBox();
		if (!box || !size) throw new Error("Missing drag tile bounds");
		expect(end.x).toBeGreaterThan(box.x);
		expect(end.x).toBeLessThan(box.x + box.width / 2);
		expect(end.y).toBeGreaterThan(box.y);
		expect(end.y).toBeLessThan(box.y + box.height / 2);
		expect(box.width).toBeGreaterThan(size.width * 1.8);
		expect(box.height).toBeGreaterThan(size.height * 1.8);
		// Its picture sits in the middle of the carried frame.
		const picture = await tile.locator(".kf-item-icon").boundingBox();
		if (!picture) throw new Error("Missing drag picture bounds");
		expect(
			Math.abs(picture.x + picture.width / 2 - (box.x + box.width / 2)),
		).toBeLessThan(2);
		expect(
			Math.abs(picture.y + picture.height / 2 - (box.y + box.height / 2)),
		).toBeLessThan(2);
		await expect(cell(2, 3)).toHaveAttribute("data-target", "valid");
		await page.mouse.up();
		await expect(tile).toBeHidden();
		await expect(helmet).not.toHaveAttribute("data-lifted");
		await expect(helmet).toHaveCSS("grid-area", "4 / 3 / span 2 / span 2");
	});

	await test.step("right-click and Shift+F10 open the item menu with only the actions that apply", async () => {
		const menu = sheet.getByRole("menu");
		await click(page, helmet, "right");
		await expect(menu).toHaveAccessibleName("Actions : Casque");
		await expect(menu.getByRole("menuitem")).toHaveText(["Équiper", "Jeter"]);
		await expect(menu.getByRole("menuitem").first()).toBeFocused();
		await page.keyboard.press("ArrowDown");
		await expect(menu.getByRole("menuitem", { name: "Jeter" })).toBeFocused();
		await page.keyboard.press("Escape");
		await expect(menu).toBeHidden();
		await expect(sheet).toBeVisible();
		await expect(helmet).toBeFocused();
		await page.keyboard.press("Shift+F10");
		await expect(menu.getByRole("menuitem")).toHaveText(["Équiper", "Jeter"]);
		await page.keyboard.press("Enter");
		await expect(head).toHaveAttribute("data-item", "helmet");
		await expect(head).toBeFocused();
		await click(page, head, "right");
		await expect(menu.getByRole("menuitem")).toHaveText(["Retirer", "Jeter"]);
		await click(page, menu.getByRole("menuitem", { name: "Retirer" }));
		await expect(head).not.toHaveAttribute("data-item");
		await expect(helmet).toBeVisible();
	});

	await test.step("Jeter drops the rations at the character's feet, and they are picked up again", async () => {
		await click(page, rations, "right");
		await expect(sheet.getByRole("menuitem")).toHaveText(["Utiliser", "Jeter"]);
		await click(page, sheet.getByRole("menuitem", { name: "Jeter" }));
		await expect(rations).toHaveCount(0);
		await page.keyboard.press("Escape");
		await expect(sheet).toBeHidden();
		const marker = page.locator('.kf-loot-marker[data-loot="ground-1"]');
		await expect(marker).toBeVisible();
		await expect(marker).toHaveAttribute("data-near", "true");
		await expect(marker).toHaveAccessibleName("Rations");
		await expect(canvas).toHaveAttribute("data-loot", /"id":"ground-1"/);
		await click(page, marker);
		await click(
			page,
			page
				.locator(".kf-hud-context")
				.getByRole("button", { name: /^Ramasser/ }),
		);
		await expect(marker).toHaveCount(0);
		await expect(page.getByText("Rations : rangé dans le sac.")).toBeVisible();
		await page.keyboard.press("i");
		await expect(sheet).toBeVisible();
		await expect(rations).toBeVisible();
	});

	await test.step("Utiliser in the menu uses a bandage", async () => {
		await click(page, grid.getByRole("button", { name: "Bandes" }), "right");
		await expect(sheet.getByRole("menuitem")).toHaveText(["Utiliser", "Jeter"]);
		await click(page, sheet.getByRole("menuitem", { name: "Utiliser" }));
		await click(page, tab("Blessures"));
		await expect(sheet.getByText(/guérit en 1 jour/)).toBeVisible();
		await expect(grid.getByRole("button", { name: "Bandes" })).toHaveCount(0);
		await click(page, tab("Compétences"));
		await expect(sheet.getByRole("meter", { name: "Soins" })).toHaveAttribute(
			"aria-valuenow",
			"2",
		);
		await expect(sheet.locator(".kf-sheet-tick")).toHaveText("▲");
		await click(page, tab("Équipement"));
		await click(page, close);
		await expect(sheet).toBeHidden();
	});
	expect(errors).toEqual([]);
});

test("adapts the sheet to both themes and viewport sizes", async ({ page }) => {
	const { errors, sheet, grid } = await startSheet(page, "dusk");
	await test.step("the sheet fits 1440 pixels in dusk and parchment", async () => {
		await page.keyboard.press("i");
		await expect(sheet).toBeVisible();
		await capture(page, "dusk");

		await expectTagsInsideStage(sheet);
		await scrollBackpack(page, grid);
		await capture(page, "dusk", "-backpack");
		await page.keyboard.press("Escape");
		const theme = await settings(page);
		await click(
			page,
			theme.getByRole("button", { name: "Valeur précédente pour Thème" }),
		);
		await closeSettings(page, theme);
		await page.keyboard.press("i");
		await expect(sheet).toBeVisible();
		await expectTagsInsideStage(sheet);
		await capture(page, "parchment");
		await scrollBackpack(page, grid);
		await capture(page, "parchment", "-backpack");
		await page.keyboard.press("Escape");
		await expect(sheet).toBeHidden();
	});
	expect(errors).toEqual([]);
});
