import { expect, test } from "@playwright/test";
import { captureTheme, pageThemes, setPageTheme } from "./capture-themes.mjs";

test.use({ locale: "fr-CA", viewport: { width: 1366, height: 768 } });

const folder = process.env.KINFALL_CAPTURE_DIR ?? ".jarvis-artifacts/captures";

test("the Studio's Combat tab fights a battle out in both themes", async ({
	page,
}) => {
	test.setTimeout(180_000);
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.clock.install();
	await page.goto("/?viewer=1&theme=parchment");
	const combat = page.getByRole("button", { name: "Combat", exact: true });
	await combat.click();
	const canvas = page.getByRole("img", { name: "Simulation de combat" });
	const capture = async (screen: string) => {
		for (const theme of pageThemes) {
			await setPageTheme(page, theme);
			await combat.click(); // Redraw the same simulation with the new palette.
			await expect(canvas).toBeVisible();
			const ground = await canvas.evaluate((element) =>
				Array.from(
					(element as HTMLCanvasElement)
						.getContext("2d")
						?.getImageData(0, 0, 1, 1).data ?? [],
				),
			);
			expect(ground).toEqual(
				theme === "parchment" ? [169, 178, 122, 255] : [44, 58, 44, 255],
			);
			await captureTheme(page, theme, {
				path: `${folder}/sim-${screen}-${theme}.png`,
			});
		}
		await setPageTheme(page, "parchment");
		await combat.click();
	};
	await expect(page.getByText("Prêt")).toBeVisible();
	await capture("1-ready");

	// Preset, playhead and batch results are independent of the canvas palette.
	await page.getByRole("button", { name: "Loups", exact: true }).click();
	await page.getByRole("button", { name: "Lancer" }).click();
	await expect(page.getByText("En cours")).toBeVisible();
	const seconds = await canvas.getAttribute("data-sim-seconds");
	await expect(canvas).not.toHaveAttribute("data-sim-seconds", seconds ?? "");
	await capture("2-fight");

	// Advance the browser clock while paused to check that the simulation holds.
	await page
		.locator(".kf-sim")
		.getByRole("button", { name: "Pause", exact: true })
		.click();
	await expect(page.getByText("En pause")).toBeVisible();
	const held = await canvas.getAttribute("data-sim-seconds");
	await page.clock.runFor(1_000);
	await expect(canvas).toHaveAttribute("data-sim-seconds", held ?? "");
	await page.getByRole("button", { name: "Pas", exact: true }).click();
	await expect(canvas).not.toHaveAttribute("data-sim-seconds", held ?? "");

	await page.getByRole("button", { name: "Lot : 50 combats" }).click();
	await expect(page.getByText(/Victoires de la compagnie \d+ %/)).toBeVisible({
		timeout: 60_000,
	});
	await capture("3-batch");
	expect(errors).toEqual([]);
});
