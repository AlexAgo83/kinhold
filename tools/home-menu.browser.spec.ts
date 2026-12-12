import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { captureTheme, pageThemes, setPageTheme } from "./capture-themes.mjs";

test.use({ locale: "fr-CA", reducedMotion: "reduce", colorScheme: "light" });

async function mouseClick(page: Page, locator: Locator) {
	await expect(locator).toBeVisible();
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
		const cards = load.getByRole("link");
		await expect(cards).toHaveCount(3);
		await expect(cards.first()).toContainText("Jour 4, 14 h");
		await expect(cards.first()).toContainText("Sauvegarde automatique, il y a");
		await expect(cards.nth(1)).toContainText("Sauvegarde manuelle, hier");
		await expect(load.locator("[data-light]")).toHaveCount(3);
		for (const [index, light] of ["day", "dusk", "night"].entries())
			await expect(cards.nth(index).locator("[data-light]")).toHaveAttribute(
				"data-light",
				light,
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
	await page.keyboard.press("Tab");
	await expect(load.getByRole("link", { name: /Maëlle/ })).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(load.getByRole("link", { name: /Avel/ })).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1&load=1&slot=dusk-slot$/);
});

test("a click on a saved game offers to load, rename or delete it", async ({
	page,
}) => {
	const { openLoad, load } = menu(page);
	await mouseClick(page, openLoad);
	await mouseClick(page, load.getByRole("link", { name: /Maëlle/ }));
	await expect(page).not.toHaveURL(/slot=/);
	const actions = load.getByRole("group", { name: "Actions pour Maëlle" });
	await expect(actions.getByRole("link", { name: "Charger" })).toHaveAttribute(
		"href",
		/slot=day-slot$/,
	);
	await mouseClick(page, actions.getByRole("button", { name: "Renommer" }));
	await page.keyboard.press("Control+A");
	await page.keyboard.type("Avant le gué");
	await page.keyboard.press("Enter");
	await expect(load.getByRole("link", { name: /Avant le gué/ })).toBeVisible();
	await mouseClick(page, actions.getByRole("button", { name: "Supprimer" }));
	await expect(actions).toContainText("Cette action est définitive.");
	await mouseClick(
		page,
		actions.getByRole("button", { name: "Oui, la supprimer" }),
	);
	await expect(load.getByRole("link")).toHaveCount(2);
	await page.reload();
	await mouseClick(page, openLoad);
	await expect(load.getByRole("link")).toHaveCount(2);
	await expect(load.getByRole("link", { name: /Maëlle/ })).toHaveCount(0);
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
