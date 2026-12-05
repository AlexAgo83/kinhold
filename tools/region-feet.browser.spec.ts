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

type Player = {
	position: { x: number; y: number };
	marker: { x: number; y: number };
	destination?: { x: number; y: number };
};

test("keeps both stance feet within 3 cm while walking across a slope", async ({
	page,
}) => {
	await installRegionClock(page);
	await page.setViewportSize({ width: 640, height: 480 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page.evaluate(() => {
		const settings = JSON.parse(
			localStorage.getItem("kinfall.settings") ?? "{}",
		);
		localStorage.setItem(
			"kinfall.settings",
			JSON.stringify({ ...settings, frameLimit: 0 }),
		);
	});
	await page.goto("/?region=1&inspectFeet=1");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	await page.keyboard.press("Space");
	await expect(
		page.getByRole("button", { name: "Reprendre", exact: true }),
	).toBeVisible();

	const player: Player = JSON.parse(
		(await canvas.getAttribute("data-player")) ?? "null",
	);
	await page.mouse.click(player.marker.x, player.marker.y);
	await page.mouse.click(player.marker.x + 98, player.marker.y - 36, {
		button: "right",
	});
	await expect
		.poll(async () => {
			const next: Player = JSON.parse(
				(await canvas.getAttribute("data-player")) ?? "null",
			);
			return next.destination;
		})
		.toBeDefined();

	// Step the simulation clock explicitly, independent of Chromium's rendering speed.
	await page.keyboard.press("Space");
	type Foot = { side: string; planted: boolean; error: number; height: number };
	const planted: Foot[] = [];
	for (let i = 0; i < 24; i++) {
		await stepRegionClock(page, 192);
		const feet: Foot[] = JSON.parse(
			(await canvas.getAttribute("data-feet")) ?? "[]",
		);
		planted.push(...feet.filter(({ planted }) => planted));
	}
	const walked: Player = JSON.parse(
		(await canvas.getAttribute("data-player")) ?? "null",
	);
	expect(walked.position).not.toEqual(player.position);
	expect([...new Set(planted.map(({ side }) => side))].sort()).toEqual([
		"L",
		"R",
	]);
	expect(Math.max(...planted.map(({ error }) => error))).toBeLessThanOrEqual(
		0.03,
	);
	const heights = planted.map(({ height }) => height);
	expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.05);
});
