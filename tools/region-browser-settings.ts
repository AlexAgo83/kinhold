import { expect as assertion, type Locator, type Page } from "@playwright/test";

const expect = assertion.configure({ timeout: 0 });

export async function installRegionClock(
	page: Page,
	options: {
		portraits?: boolean;
		companions?: boolean;
		hour?: number;
		arrivalSeed?: number;
		atStart?: boolean;
		/** Calm unless a scenario is about the scripted dusk pack or raiders: a fight pauses the game. */
		calm?: boolean;
	} = {},
) {
	await page.addInitScript((options) => {
		window.kinfallTestClock = { now: 0, calm: true, ...options };
	}, options);
}

export async function stepRegionClock(page: Page, milliseconds: number) {
	const now = await page.evaluate((step) => {
		const clock = window.kinfallTestClock;
		if (!clock) throw new Error("Missing browser test clock");
		clock.now += step;
		return clock.now;
	}, milliseconds);
	await expect(page.locator(".kf-base-time")).toHaveAttribute(
		"data-clock-sample",
		new RegExp(`"now":${now}\\}$`),
	);
}

// Use the low preset to give SwiftShader room for pointer input.
export async function setLowQuality(
	settings: Locator,
	minimumResolution = true,
) {
	const quality = settings.getByRole("group", { name: "Qualité", exact: true });
	const previousQuality = quality.getByRole("button", {
		name: "Valeur précédente pour Qualité",
	});
	await previousQuality.click();
	await previousQuality.click();
	await expect(quality).toContainText("Basse");
	await settings.getByText("Graphismes avancés", { exact: true }).click();
	const vegetation = settings.getByLabel(
		"Densité de la végétation (prochaine partie)",
	);
	await vegetation.press("Home");
	await expect(vegetation).toHaveValue("0.25");
	if (minimumResolution) {
		const resolution = settings.getByLabel("Échelle de résolution");
		await resolution.press("Home");
		await expect(resolution).toHaveValue("0.5");
	}
}

/**
 * Loads the first saved game from the home menu the way a player does: a click on a card opens its actions
 * (Charger, Renommer, Supprimer), and the Charger link starts the game. Only Enter on a card loads it at once.
 */
export async function loadFirstSave(page: Page) {
	await page.getByRole("button", { name: /^Charger une partie/ }).click();
	const saves = page.getByRole("dialog", { name: "Charger une partie" });
	await saves.locator(".kf-save-card").first().click();
	await saves.getByRole("link", { name: "Charger", exact: true }).click();
}
