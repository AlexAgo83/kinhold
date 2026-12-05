import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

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
	await settings.getByText("Graphismes avancés", { exact: true }).click();
	await expect(
		settings.getByRole("group", { name: "Ombres", exact: true }),
	).toContainText("Désactivé");
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page.reload();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	await expect(
		quality.getByRole("button", { name: "Basse", exact: true }),
	).toBeVisible();
	expect(errors).toEqual([]);
});
