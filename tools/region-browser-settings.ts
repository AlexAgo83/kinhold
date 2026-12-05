import { expect, type Page } from "@playwright/test";

// Use the low preset to give SwiftShader room for pointer input.
export async function setLowQuality(page: Page, minimumResolution = false) {
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	const quality = settings.getByRole("group", { name: "Qualité", exact: true });
	const previousQuality = quality.getByRole("button", {
		name: "Valeur précédente pour Qualité",
	});
	await previousQuality.click();
	await previousQuality.click();
	await expect(quality).toContainText("Basse");
	if (minimumResolution) {
		await settings.getByText("Graphismes avancés", { exact: true }).click();
		await settings.getByLabel("Échelle de résolution").press("Home");
	}
	await settings.getByRole("button", { name: "Fermer" }).click();
}
