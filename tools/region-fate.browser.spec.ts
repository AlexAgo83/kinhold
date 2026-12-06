import { expect as assertion, test } from "@playwright/test";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";

// Like the other region specs: the region loads cold under SwiftShader, well past the 5 s assertion default.
test.describe.configure({ timeout: 180_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({ locale: "fr-CA" });

test("a character left without food dies and the game ends", async ({
	page,
}) => {
	await installRegionClock(page);
	await page.setViewportSize({ width: 960, height: 650 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page.goto("/?region=1");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();

	// About four days pass (a game hour is a real minute): the stomach empties, then the belly gives out.
	await stepRegionClock(page, 72 * 60_000);
	await expect(page.getByText("n’a plus rien à manger")).toBeVisible();
	await stepRegionClock(page, 30 * 60_000);
	const end = page.getByRole("dialog", { name: "La compagnie a péri" });
	await expect(end).toBeVisible();
	expect(
		JSON.parse((await canvas.getAttribute("data-player")) ?? "null").pose,
	).toBe("down");

	// No save yet: the only way out is the main menu, chosen with a real click.
	await end.getByRole("button", { name: "Menu principal" }).click();
	await page.waitForURL((url) => url.search === "");
});
