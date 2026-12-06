import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { installRegionClock, setLowQuality } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 0 });

// Shared steps of the character sheet browser test: pointer helpers, settings, captures and the opened sheet.
export async function point(locator: Locator) {
	const bounds = await locator.boundingBox();
	if (!bounds) throw new Error("Missing control bounds");
	return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
}

export async function click(
	page: Page,
	locator: Locator,
	button: "left" | "right" = "left",
) {
	await locator.scrollIntoViewIfNeeded();
	const { x, y } = await point(locator);
	await page.mouse.click(x, y, { button });
}

export async function startDrag(page: Page, from: Locator, to: Locator) {
	const start = await point(from);
	const end = await point(to);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(end.x, end.y, { steps: 2 });
}

export async function settings(page: Page) {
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

export async function closeSettings(page: Page, dialog: Locator) {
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

export async function scrollBackpack(page: Page, grid: Locator) {
	await page.mouse.move(190, 600);
	await page.mouse.wheel(0, 1600);
	await expect(grid).toBeInViewport();
}

export async function capture(
	page: Page,
	theme: "parchment" | "dusk",
	suffix = "",
) {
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
export async function expectTagsInsideStage(sheet: Locator) {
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
export async function startSheet(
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
