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
	} = {},
) {
	await page.addInitScript((options) => {
		window.kinfallTestClock = { now: 0, ...options };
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
