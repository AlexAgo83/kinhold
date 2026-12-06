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

test("walks across a slope with the clip as it is and stands with both feet on the ground", async ({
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
	type Foot = { side: string; error: number; lift?: number };
	const moving: Foot[] = [];
	for (let i = 0; i < 24; i++) {
		await stepRegionClock(page, 192);
		moving.push(
			...(JSON.parse(
				(await canvas.getAttribute("data-feet")) ?? "[]",
			) as Foot[]),
		);
	}
	const walked: Player = JSON.parse(
		(await canvas.getAttribute("data-player")) ?? "null",
	);
	expect(walked.position).not.toEqual(player.position);
	// On the move nothing pins the feet: the clip plays as it is, and no sole sinks more than a few centimetres.
	const lifts = moving.map(({ lift }) => lift ?? 0);
	expect([...new Set(moving.map(({ side }) => side))].sort()).toEqual([
		"L",
		"R",
	]);
	console.log(
		`walking sole lift: ${Math.min(...lifts).toFixed(3)} to ${Math.max(...lifts).toFixed(3)} m`,
	);
	expect(Math.min(...lifts)).toBeGreaterThanOrEqual(-0.03);

	// Once arrived, both feet stand on the slope again.
	for (let i = 0; i < 40; i++) {
		const now: Player = JSON.parse(
			(await canvas.getAttribute("data-player")) ?? "null",
		);
		if (!now.destination) break;
		await stepRegionClock(page, 250);
	}
	await stepRegionClock(page, 500);
	const standing: Foot[] = JSON.parse(
		(await canvas.getAttribute("data-feet")) ?? "[]",
	);
	expect(standing.map(({ side }) => side).sort()).toEqual(["L", "R"]);
	expect(Math.max(...standing.map(({ error }) => error))).toBeLessThanOrEqual(
		0.03,
	);
});
