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

type Point = { x: number; y: number };

test("resting sits the character down and runs time at sleep speed", async ({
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
	const player = async (): Promise<{ marker: Point; pose: string }> =>
		JSON.parse((await canvas.getAttribute("data-player")) ?? "null");
	// Game milliseconds since arrival, from the HUD clock.
	const gameTime = async () =>
		JSON.parse(
			(await page
				.locator("[data-clock-sample]")
				.getAttribute("data-clock-sample")) ?? "null",
		).elapsed as number;

	// Real input: select the character and press N.
	const { marker } = await player();
	await page.mouse.click(marker.x, marker.y);
	await page.keyboard.press("n");
	// The character goes through the sitDown clip before it rests as "sit".
	await expect
		.poll(async () => {
			await stepRegionClock(page, 500);
			return (await player()).pose;
		})
		.toBe("sit");
	// The selected object card also carries a (hidden, empty) `.kf-region-task`: read the character's own chip.
	await expect(
		page.locator(".kf-base-chip:not(.kf-object-card) .kf-region-task"),
	).toContainText("se repose");

	// Ten real seconds of rest pass more than an hour of game time (a minute an hour when awake).
	const before = await gameTime();
	await stepRegionClock(page, 10_000);
	expect((await gameTime()) - before).toBeGreaterThan(20_000);

	// Another order wakes it.
	await page.keyboard.press("h");
	// It stands up through the sitUp clip before it idles.
	await expect
		.poll(async () => {
			await stepRegionClock(page, 500);
			return (await player()).pose;
		})
		.toBe("idle");
});
