import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

test.use({ locale: "fr-CA", viewport: { width: 1366, height: 768 } });

const folder = process.env.KINFALL_CAPTURE_DIR ?? "captures";

for (const theme of ["parchment", "dusk"] as const) {
	test(`the Studio's Combat tab fights a battle out in the ${theme} theme`, async ({
		page,
	}) => {
		test.setTimeout(180_000);
		mkdirSync(folder, { recursive: true });
		const errors: string[] = [];
		page.on("pageerror", (error) => errors.push(error.message));
		await page.goto(`/?viewer=1&theme=${theme}`);
		await page.getByRole("button", { name: "Combat", exact: true }).click();
		const canvas = page.getByRole("img", { name: "Simulation de combat" });
		await expect(canvas).toBeVisible();
		await expect(page.getByText("Prêt")).toBeVisible();
		await page.screenshot({ path: `${folder}/sim-1-ready-${theme}.png` });

		// Real clicks: the loup preset, then a launch.
		await page.getByRole("button", { name: "Loups", exact: true }).click();
		await page.getByRole("button", { name: "Lancer" }).click();
		await expect(page.getByText("En cours")).toBeVisible();
		await page.waitForTimeout(2500);
		await page.screenshot({ path: `${folder}/sim-2-fight-${theme}.png` });
		// The fight is played on its own: the clock reads on, the standing counts move.
		const seconds = await canvas.getAttribute("data-sim-seconds");
		await page.waitForTimeout(1500);
		expect(await canvas.getAttribute("data-sim-seconds")).not.toBe(seconds);

		// Pause holds it; a step moves it a tenth of a second.
		await page
			.locator(".kf-sim")
			.getByRole("button", { name: "Pause", exact: true })
			.click();
		await expect(page.getByText("En pause")).toBeVisible();
		const held = await canvas.getAttribute("data-sim-seconds");
		await page.waitForTimeout(600);
		expect(await canvas.getAttribute("data-sim-seconds")).toBe(held);
		await page.getByRole("button", { name: "Pas", exact: true }).click();
		expect(await canvas.getAttribute("data-sim-seconds")).not.toBe(held);

		// A batch reads out a win rate and a mean duration.
		await page.getByRole("button", { name: "Lot : 50 combats" }).click();
		await expect(page.getByText(/Victoires de la compagnie \d+ %/)).toBeVisible(
			{
				timeout: 60_000,
			},
		);
		await page.screenshot({ path: `${folder}/sim-3-batch-${theme}.png` });
		expect(errors).toEqual([]);
	});
}
