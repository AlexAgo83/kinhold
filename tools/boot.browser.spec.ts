import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const { version } = JSON.parse(
	readFileSync(new URL("../package.json", import.meta.url), "utf8"),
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
		page.getByText(`Version ${version}`, { exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "Studio", exact: true }),
	).toBeVisible();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await expect(settings).toBeVisible();
	await settings.getByLabel("Qualité").selectOption("low");
	await expect(settings.getByLabel("Ombres")).not.toBeChecked();
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page.reload();
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	await expect(page.getByRole("dialog").getByLabel("Qualité")).toHaveValue(
		"low",
	);
	expect(errors).toEqual([]);
});

test("starts a created character in the first region from the main menu", async ({
	page,
}) => {
	// On a CI runner SwiftShader spends about 19 s in the creator preview before the region loads.
	test.setTimeout(90_000);
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/");
	await page
		.getByRole("link", { name: "Nouvelle partie", exact: true })
		.click();
	await page.getByRole("textbox", { name: "Nom", exact: true }).fill("Avel");
	await page.getByRole("button", { name: "Commencer la partie" }).click();
	await expect(page).toHaveURL(/\?region=1$/);
	// The region loads two models and its terrain under SwiftShader beside three other workers: about 3 s alone.
	await expect(page.locator("canvas[data-ready=true]")).toBeVisible({
		timeout: 30_000,
	});
	await expect(page.locator("canvas")).toBeFocused();
	expect(errors).toEqual([]);
});
