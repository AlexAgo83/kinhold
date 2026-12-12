import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

import { checkSettingsFit } from "./region-browser-settings";

const { version, commit } = JSON.parse(
	readFileSync(
		new URL("../.cache/browser-dist/version.json", import.meta.url),
		"utf8",
	),
);

test.use({ locale: "fr-CA" });

test("opens on the main screen without console errors", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});

	await page.goto("/");
	await expect(page).toHaveTitle("Kinhold");
	await expect(page.locator("html")).toHaveAttribute("lang", "fr");
	await expect(
		page.getByText(`Version ${version} · ${commit.slice(0, 7)}`, {
			exact: true,
		}),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	).toBeVisible();
	await expect(page.getByRole("link", { name: /^Studio/ })).toBeVisible();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await expect(settings).toBeVisible();
	const quality = settings.getByRole("group", { name: "Qualité", exact: true });
	const previousQuality = quality.getByRole("button", {
		name: "Valeur précédente pour Qualité",
	});
	await previousQuality.click();
	await previousQuality.click();
	await expect(
		settings.getByRole("group", { name: "Ombres", exact: true }),
	).toContainText("Allégées");
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page.reload();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	await expect(
		quality.getByRole("button", { name: "Basse", exact: true }),
	).toBeVisible();
	expect(errors).toEqual([]);
});

test("keeps camera and combat settings across reload and resets them", async ({
	page,
}) => {
	await page.addInitScript(() => {
		if (!localStorage.getItem("kinfall.settings"))
			localStorage.setItem("kinfall.settings", '{"frameLimit":30}');
	});
	await page.goto("/");
	const open = page.getByRole("button", { name: "Réglages", exact: true });
	await open.click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	const controls = settings.getByRole("tab", { name: "Contrôles" });
	const game = settings.getByRole("tab", { name: "Jeu" });
	const speed = settings.getByRole("slider", { name: "Vitesse de la caméra" });
	const zoom = settings.getByRole("slider", { name: "Zoom arrière maximal" });
	const pause = settings.getByRole("checkbox", {
		name: "Pause quand on est attaqué",
	});
	const jump = settings.getByRole("checkbox", {
		name: "Centrer la caméra sur l'unité attaquée",
	});

	await expect(
		settings.getByRole("group", { name: "Limite d'images" }),
	).toContainText("30");
	await expect(settings.getByRole("checkbox")).toHaveCount(0);
	await expect(settings.getByRole("group", { name: "Ombres" })).toContainText(
		"Complètes",
	);
	await controls.click();
	await expect(speed).toHaveAttribute("aria-valuetext", "×1,0");
	await expect(zoom).toHaveAttribute("aria-valuetext", "×1,0");
	await speed.press("Home");
	await zoom.press("End");
	await game.click();
	await expect(
		settings.getByRole("heading", { name: "Général" }),
	).toBeVisible();
	await expect(settings.getByRole("heading", { name: "Combat" })).toBeVisible();
	await expect(pause).toBeChecked();
	await expect(jump).not.toBeChecked();
	await pause.uncheck();
	await jump.check();

	await page.reload();
	await open.click();
	await game.click();
	await expect(pause).not.toBeChecked();
	await expect(jump).toBeChecked();
	await controls.click();
	await expect(speed).toHaveAttribute("aria-valuetext", "×0,5");
	await expect(zoom).toHaveAttribute("aria-valuetext", "×2,0");
	await settings.getByRole("button", { name: "Valeurs par défaut" }).click();
	await expect(speed).toHaveAttribute("aria-valuetext", "×1,0");
	await expect(zoom).toHaveAttribute("aria-valuetext", "×1,0");
	await game.click();
	await expect(pause).toBeChecked();
	await expect(jump).not.toBeChecked();
});

test("keeps settings in the viewport from home and pause across scales and themes", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await checkSettingsFit(page);
});
