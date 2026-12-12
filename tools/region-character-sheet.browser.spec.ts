import { expect as assertion, test } from "@playwright/test";
import {
	capture,
	click,
	closeSettings,
	expectTagsInsideStage,
	point,
	scrollBackpack,
	settings,
	startDrag,
	startSheet,
} from "./region-sheet-helpers";

const expect = assertion.configure({ timeout: 0 });
test.describe.configure({ timeout: 180_000 });
test.use({
	locale: "fr-CA",
	viewport: { width: 1440, height: 900 },
	reducedMotion: "reduce",
});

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
		// The window is centred across the screen, within 2 px.
		const box = await sheet.boundingBox();
		const width = page.viewportSize()?.width ?? 0;
		if (!box) throw new Error("Missing sheet bounds");
		expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(2);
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
		expect(slotOrder.join(" ")).toBe(
			"head back under torso belt legs hands rightHand leftHand tool pack feet",
		);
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
		// The same key closes it again.
		await page.keyboard.press("i");
		await expect(sheet).toBeHidden();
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
		// The live figure and its wound tags stand on this page too, beside the cards.
		await expect(
			sheet.locator('[data-page="wounds"] .kf-sheet-stage'),
		).toBeVisible();
		await expect(
			sheet.getByRole("button", { name: "Soigner avec des bandages" }),
		).toBeEnabled();
		await expectTagsInsideStage(sheet);
		await capture(page, "parchment", "-wounds");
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
		// Markers hide until Alt is held; the rations lie under the member, so Alt is how they are reached.
		await page.keyboard.down("Alt");
		await expect(marker).toBeVisible();
		await expect(marker).toHaveAttribute("data-near", "true");
		await expect(marker).toHaveAccessibleName("Rations");
		await expect(canvas).toHaveAttribute("data-loot", /"id":"ground-1"/);
		await click(page, marker);
		await page.keyboard.up("Alt");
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

test("filters, sorts and uses the shortcuts and Nearby with real input", async ({
	page,
}) => {
	const { errors, sheet, grid, helmet, rations, head } = await startSheet(page);
	await page.keyboard.press("i");
	await expect(sheet).toBeVisible();

	await test.step("the search and the chips dim what does not match, and sorting repacks the backpack", async () => {
		await click(
			page,
			sheet.getByRole("searchbox", { name: "Chercher un objet" }),
		);
		await page.keyboard.insertText("cas");
		await expect(helmet).not.toHaveAttribute("data-dim");
		await expect(rations).toHaveAttribute("data-dim", "");
		await page.keyboard.press("ControlOrMeta+a");
		await page.keyboard.press("Backspace");
		await click(
			page,
			sheet.getByRole("button", { name: "Vivres", exact: true }),
		);
		await expect(rations).not.toHaveAttribute("data-dim");
		await expect(helmet).toHaveAttribute("data-dim", "");
		await click(page, sheet.getByRole("button", { name: "Tout", exact: true }));
		await expect(helmet).not.toHaveAttribute("data-dim");
		// Largest first: the cloak, then the helmet beside it.
		await click(page, sheet.getByRole("button", { name: "Ranger le sac" }));
		await expect(helmet).toHaveCSS("grid-area", "1 / 3 / span 2 / span 2");
	});

	await test.step("double-click equips and takes off, Shift+click drops, Nearby picks it up and Belt shows the knife", async () => {
		const centre = await point(helmet);
		await page.mouse.dblclick(centre.x, centre.y);
		await expect(head).toHaveAttribute("data-item", "helmet");
		const slot = await point(head);
		await page.mouse.dblclick(slot.x, slot.y);
		await expect(head).not.toHaveAttribute("data-item");
		await expect(helmet).toBeVisible();
		await page.keyboard.down("Shift");
		await click(page, rations);
		await page.keyboard.up("Shift");
		await expect(rations).toHaveCount(0);
		await click(page, sheet.getByRole("tab", { name: "À proximité · 1" }));
		await expect(grid).toBeHidden();
		await click(page, sheet.getByRole("button", { name: "Ramasser Rations" }));
		await expect(
			sheet.getByRole("tab", { name: "À proximité · 0" }),
		).toBeVisible();
		await expect(sheet.getByText("Rien à portée de main.")).toBeVisible();
		await click(page, sheet.getByRole("tab", { name: "Ceinture" }));
		await expect(
			sheet.getByRole("button", { name: "Couteau", exact: true }),
		).toBeVisible();
		await click(page, sheet.getByRole("tab", { name: "Sac à dos" }));
		await expect(rations).toBeVisible();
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
