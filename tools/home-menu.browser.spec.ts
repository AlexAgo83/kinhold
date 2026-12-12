import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { captureTheme, pageThemes, setPageTheme } from "./capture-themes.mjs";

test.use({ locale: "fr-CA", reducedMotion: "reduce", colorScheme: "light" });

async function mouseClick(page: Page, locator: Locator) {
	await expect(locator).toBeVisible();
	// A coordinate click does not scroll: bring targets inside a scrolling panel into view first.
	await locator.scrollIntoViewIfNeeded();
	const box = await locator.boundingBox();
	if (!box) throw new Error("Missing bounds for mouse target");
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

const slots = [
	{ id: "night-slot", name: "Corentin", day: 1, hour: 2, minutesAgo: 4320 },
	{ id: "day-slot", name: "Maëlle", day: 4, hour: 14, minutesAgo: 12 },
	{ id: "dusk-slot", name: "Avel", day: 3, hour: 20, minutesAgo: 1440 },
];

test.beforeEach(async ({ baseURL, page }) => {
	await page.addInitScript((fixtures) => {
		if (localStorage.getItem("kinfall.saves")) return;
		localStorage.setItem(
			"kinfall.saves",
			JSON.stringify(
				fixtures.map((slot) => ({
					id: slot.id,
					save: {
						version: 2,
						scene: "region",
						region: "thistlewake",
						position: { x: 0, y: 0 },
						heading: 0,
						day: slot.day,
						hour: slot.hour,
						character: {
							name: slot.name,
							body: "woman",
							worn: [],
							proportions: {},
						},
					},
					kind: slot.id === "day-slot" ? "automatic" : "manual",
					place: slot.id === "day-slot" ? "ford" : "thistlewake",
					savedAt: Date.now() - slot.minutesAgo * 60_000,
				})),
			),
		);
	}, slots);
	await page.goto(baseURL ?? "/");
});

/** The rows of the save list, one link per saved game. */
const rows = (load: Locator) => load.getByRole("navigation").getByRole("link");

function menu(page: Page) {
	const home = page.getByRole("navigation", { name: "Kinhold" });
	const openLoad = page.getByRole("button", { name: /^Charger une partie/ });
	const load = page.getByRole("dialog", { name: "Charger une partie" });
	const openSettings = page.getByRole("button", {
		name: "Réglages",
		exact: true,
	});
	const settings = page.getByRole("dialog", { name: "Réglages" });
	return { home, openLoad, load, openSettings, settings };
}

for (const viewport of [
	{ width: 1366, height: 768 },
	{ width: 1920, height: 1080 },
]) {
	for (const scale of [85, 100]) {
		test(`fits the title and menu at ${viewport.width}px and ${scale}%`, async ({
			page,
		}) => {
			await page.setViewportSize(viewport);
			await page.evaluate((value) => {
				localStorage.setItem("kinfall.ford.scale", String(value));
			}, scale);
			await page.reload();

			await expect(
				page.getByRole("heading", { name: "Kinhold", level: 1, exact: true }),
			).toBeVisible();
			await expect(page.locator(".kf-menu__subtitle")).toHaveCount(0);
			const { home } = menu(page);
			await expect(home).toBeInViewport({ ratio: 1 });
			const box = await home.boundingBox();
			// Preserve the card's original desktop position within one CSS pixel.
			expect(Math.abs((box?.y ?? -1) - (282 * scale) / 100)).toBeLessThan(1);
			const shell = page.locator(".kf-menu");
			await expect
				.poll(() =>
					shell.evaluate(
						(root) =>
							root.scrollWidth <= root.clientWidth &&
							root.scrollHeight <= root.clientHeight,
					),
				)
				.toBe(true);
		});
	}
}

test.describe(() => {
	const viewport = { width: 1366, height: 768 };
	test.use({ viewport });

	test("expands and collapses the desktop changelog", async ({ page }) => {
		const card = page.getByRole("complementary", { name: "Nouveautés" });
		const history = spawnSync("git", ["rev-parse", "--is-shallow-repository"], {
			encoding: "utf8",
		});
		if (history.stdout?.trim() !== "false") {
			await expect(card).toHaveCount(0);
			return;
		}
		await expect(card).toBeInViewport({ ratio: 1 });
		await expect(page.locator(".kf-menu__footer-controls")).toBeInViewport({
			ratio: 1,
		});
		const entries = card.getByRole("listitem");
		await expect(entries).toHaveCount(5);
		await card.getByRole("button", { name: "Voir tout" }).click();
		await expect(entries).toHaveCount(15);
		await card.getByRole("button", { name: "Voir moins" }).click();
		await expect(entries).toHaveCount(5);
	});

	test(`opens save cards and returns home at ${viewport.width}px`, async ({
		page,
	}) => {
		const { home, openLoad, load, openSettings, settings } = menu(page);
		const capture = async (
			screen: string,
			theme: (typeof pageThemes)[number],
		) => {
			const options = {
				path: join(
					".jarvis-artifacts",
					`menu-${screen}-${viewport.width}x${viewport.height}-${theme}.png`,
				),
				animations: "disabled" as const,
			};
			try {
				await captureTheme(page, theme, options);
			} catch (error) {
				if (
					!(error instanceof Error) ||
					!error.message.includes("Unable to capture screenshot")
				)
					throw error;
				// Chromium can miss the compositor surface during a visual update.
				await page.bringToFront();
				await page.evaluate(
					() =>
						new Promise<void>((resolve) => {
							requestAnimationFrame(() =>
								requestAnimationFrame(() => resolve()),
							);
						}),
				);
				await captureTheme(page, theme, options);
			}
		};
		await expect(home.getByRole("link", { name: /^Continuer/ })).toHaveText(
			/Maëlle, jour 4, 14 h, près du gué/,
		);
		await expect(
			home.getByRole("button", { name: /^Multijoueur/ }),
		).toBeDisabled();
		await expect(openLoad).toHaveText(/3 sauvegardes/);
		await expect(page.locator("html")).toHaveAttribute(
			"data-theme",
			"parchment",
		);
		await capture("home", "parchment");
		await page.getByRole("button", { name: "Crépuscule", exact: true }).click();
		await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
		await capture("home", "dusk");
		await page.getByRole("button", { name: "Parchemin", exact: true }).click();
		await expect(page.locator("html")).toHaveAttribute(
			"data-theme",
			"parchment",
		);

		// Save metadata, dialog controls and focus restoration are independent of the theme.
		await mouseClick(page, openLoad);
		const cards = rows(load);
		await expect(cards).toHaveCount(3);
		await expect(load).toContainText(
			"3 parties sauvegardées, les plus récentes en premier",
		);
		await expect(cards.first()).toContainText("Jour 4, 14 h");
		await expect(cards.first()).toContainText(/Aujourd’hui, \d\d:\d\d/);
		await expect(cards.first()).toContainText("Auto");
		await expect(cards.nth(1)).toContainText("Hier, ");
		// No drawn landscape: a save without a screenshot shows a block tinted by its place.
		for (const [index, place] of [
			"ford",
			"thistlewake",
			"thistlewake",
		].entries())
			await expect(cards.nth(index).locator("[data-place]")).toHaveAttribute(
				"data-place",
				place,
			);
		await expect(load.locator("img")).toHaveCount(0);
		// The first row is selected and its detail shows beside the list.
		await expect(cards.first()).toHaveAttribute("aria-current");
		const detail = load.getByRole("region", { name: "Maëlle" });
		await expect(detail).toContainText("Près du gué de Thistlewake");
		await expect(detail).toContainText("Automatique");
		await expect(detail.getByRole("link", { name: "Charger" })).toHaveAttribute(
			"href",
			/slot=day-slot$/,
		);
		for (const theme of pageThemes) {
			await setPageTheme(page, theme);
			await expect(load).toBeVisible();
			await capture("load", theme);
		}
		await setPageTheme(page, "parchment");
		await mouseClick(
			page,
			load.getByRole("button", { name: "Retour à l'accueil" }),
		);
		await expect(load).toBeHidden();
		await expect(openLoad).toBeFocused();
		await mouseClick(page, openSettings);
		await expect(settings.getByRole("tab")).toHaveCount(4);
		await expect(settings.locator("select")).toHaveCount(0);
		await expect(settings).toBeVisible();
		await capture("settings", "parchment");
		await settings
			.getByRole("button", { name: "Valeur suivante pour Thème" })
			.click();
		await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
		await expect(settings).toBeVisible();
		await capture("settings", "dusk");
		await page.keyboard.press("Escape");
		await expect(settings).toBeHidden();
		await expect(openSettings).toBeFocused();
	});
});

test("persists quality after two mouse steps and one keyboard step", async ({
	page,
}) => {
	const { openSettings, settings } = menu(page);
	await mouseClick(page, openSettings);
	const quality = settings.getByRole("group", { name: "Qualité" });
	const next = quality.getByRole("button", {
		name: "Valeur suivante pour Qualité",
	});
	await expect(quality).toContainText("Haute");
	await mouseClick(page, next);
	await expect(quality).toContainText("Personnalisée");
	await mouseClick(page, next);
	await expect(quality).toContainText("Basse");
	await expect(next).toBeFocused();
	await page.keyboard.press("ArrowRight");
	await expect(quality).toContainText("Moyenne");
	await page.reload();
	await mouseClick(page, openSettings);
	await expect(quality).toContainText("Moyenne");
	await page.keyboard.press("Escape");
	await expect(settings).toBeHidden();
});

test("loads the selected slot with Enter", async ({ page }) => {
	const { openLoad, load } = menu(page);
	await mouseClick(page, openLoad);
	await expect(rows(load).filter({ hasText: "Maëlle" })).toBeFocused();
	await page.keyboard.press("ArrowDown");
	await page.keyboard.press("ArrowDown");
	await expect(rows(load).filter({ hasText: "Corentin" })).toBeFocused();
	await page.keyboard.press("ArrowUp");
	const avel = rows(load).filter({ hasText: "Avel" });
	await expect(avel).toBeFocused();
	await expect(avel).toHaveAttribute("aria-current");
	await expect(load.getByRole("region", { name: "Avel" })).toBeVisible();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1&load=1&slot=dusk-slot$/);
});

test("a click on a saved game offers to load, rename or delete it", async ({
	page,
}) => {
	const { openLoad, load } = menu(page);
	await mouseClick(page, openLoad);
	await mouseClick(page, rows(load).filter({ hasText: "Avel" }));
	await mouseClick(page, rows(load).filter({ hasText: "Maëlle" }));
	await expect(page).not.toHaveURL(/slot=/);
	await expect(
		load.getByRole("group", { name: "Actions pour Maëlle" }),
	).toBeVisible();
	// The group is named after the save, which the rename below changes.
	const actions = load.getByRole("group", { name: /^Actions pour / });
	await expect(actions.getByRole("link", { name: "Charger" })).toHaveAttribute(
		"href",
		/slot=day-slot$/,
	);
	await mouseClick(page, actions.getByRole("button", { name: "Renommer" }));
	await page.keyboard.press("Control+A");
	await page.keyboard.type("Avant le gué");
	await page.keyboard.press("Enter");
	await expect(rows(load).filter({ hasText: "Avant le gué" })).toBeVisible();
	await mouseClick(page, actions.getByRole("button", { name: "Supprimer" }));
	await expect(actions).toContainText("Cette action est définitive.");
	await mouseClick(
		page,
		actions.getByRole("button", { name: "Oui, la supprimer" }),
	);
	await expect(rows(load)).toHaveCount(2);
	await page.reload();
	await mouseClick(page, openLoad);
	await expect(rows(load)).toHaveCount(2);
	await expect(rows(load).filter({ hasText: "Maëlle" })).toHaveCount(0);
});

test("renames with F2 and deletes with Delete from the keyboard", async ({
	page,
}) => {
	const { openLoad, load } = menu(page);
	await mouseClick(page, openLoad);
	await page.keyboard.press("ArrowDown");
	await page.keyboard.press("F2");
	await expect(load.getByLabel("Nom de la partie")).toBeFocused();
	await page.keyboard.press("Control+A");
	await page.keyboard.type("Au gué");
	await page.keyboard.press("Enter");
	const renamed = rows(load).filter({ hasText: "Au gué" });
	await expect(renamed).toBeFocused();
	await page.keyboard.press("Delete");
	const actions = load.getByRole("group", { name: "Actions pour Au gué" });
	await expect(actions).toContainText(
		"Supprimer « Au gué » ? Cette action est définitive.",
	);
	await page.keyboard.press("Shift+Tab");
	await expect(
		actions.getByRole("button", { name: "Oui, la supprimer" }),
	).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(rows(load)).toHaveCount(2);
	await expect(renamed).toHaveCount(0);
	// The next row takes the selection, so the keys keep working.
	await expect(rows(load).filter({ hasText: "Corentin" })).toBeFocused();
});

test("shows an empty state that starts a new game", async ({ page }) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await page.evaluate(() => localStorage.setItem("kinfall.saves", "[]"));
	await page.reload();
	const { openLoad, load } = menu(page);
	await mouseClick(page, openLoad);
	await expect(load).toContainText("Aucune partie sauvegardée");
	await expect(load.getByRole("navigation")).toBeHidden();
	await expect(
		load.getByRole("link", { name: "Nouvelle partie" }),
	).toHaveAttribute("href", "/?new=1");
	await page.screenshot({
		path: join(".jarvis-artifacts", "load-empty-1366x768.png"),
	});
});

for (const viewport of [
	{ width: 1366, height: 768 },
	{ width: 1920, height: 1080 },
])
	for (const scale of [0.85, 1, 1.5])
		test(`fits the load screen in ${viewport.width} x ${viewport.height} at scale ${scale}`, async ({
			page,
		}) => {
			await page.setViewportSize(viewport);
			await page.evaluate(
				(value) =>
					document.documentElement.style.setProperty(
						"--ford-scale",
						String(value),
					),
				scale,
			);
			const { openLoad, load } = menu(page);
			await mouseClick(page, openLoad);
			const charger = load
				.getByRole("group", { name: "Actions pour Maëlle" })
				.getByRole("link", { name: "Charger" });
			for (const part of [
				load.locator(".kf-load__hints"),
				charger,
				rows(load).first(),
			])
				await expect(part).toBeInViewport({ ratio: 1 });
			const bottom = await load.evaluate(
				(dialog) => dialog.getBoundingClientRect().bottom,
			);
			expect(bottom).toBeLessThanOrEqual(viewport.height);
			if (scale !== 0.85)
				await page.screenshot({
					path: join(
						".jarvis-artifacts",
						`load-${viewport.width}x${viewport.height}-scale${scale}.png`,
					),
				});
		});

test("covers windows smaller than 1280 x 720 with a notice", async ({
	page,
}) => {
	const notice = page.getByText("Kinhold se joue sur ordinateur", {
		exact: false,
	});
	await page.setViewportSize({ width: 1000, height: 700 });
	await page.goto("/?windowNotice");
	await expect(notice).toBeVisible();
	await page.setViewportSize({ width: 1280, height: 720 });
	await expect(notice).toBeHidden();
});
