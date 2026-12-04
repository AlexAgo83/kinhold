import { expect, test } from "@playwright/test";
import en from "../src/ui/catalogs/en.json" with { type: "json" };
import fr from "../src/ui/catalogs/fr.json" with { type: "json" };

test("queues Ford group orders in tactical pause and resumes them", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.setViewportSize({ width: 800, height: 650 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/?ford=1");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeVisible();

	const pause = page.getByRole("button", { name: "Pause", exact: true });
	const resume = page.getByRole("button", { name: "Resume", exact: true });
	await pause.click();
	await expect(resume).toBeEnabled();
	await expect(page.getByText("Paused", { exact: true })).toBeVisible();

	const roster = page.locator(".kf-base-roster");
	const selected = roster.locator(".kf-base-chip--on");
	const varn = roster.getByRole("button", { name: /^Varn/ });
	await varn.click();
	await expect(selected).toHaveCount(1);
	await expect(selected).toContainText("Varn");
	await page.keyboard.press("Control+2");
	await canvas.click({ position: { x: 400, y: 430 } });
	await expect(selected).toHaveCount(0);
	await page.keyboard.press("2");
	await expect(selected).toHaveCount(1);
	await expect(selected).toContainText("Varn");

	const stance = page.getByRole("button", { name: "Aggressive", exact: true });
	await stance.click();
	await expect(stance).toHaveClass(/kf-base-btn--on/);
	await expect(canvas).toHaveAttribute("data-company", /"id":1/);
	const positions = await canvas.getAttribute("data-company");
	await canvas.click({ button: "right", position: { x: 400, y: 430 } });
	await expect(canvas).toHaveAttribute("data-company", positions ?? "");
	await canvas.focus();
	await page.keyboard.press("Space");
	await expect(pause).toBeEnabled();
	await expect(canvas).not.toHaveAttribute("data-company", positions ?? "");
	await page.keyboard.press("Space");
	await expect(resume).toBeEnabled();
	expect(errors).toEqual([]);
});

test("shows Ford controls and the chronicle at 1280×800 in both languages and themes", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
	await page.goto("/?ford=1");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeVisible();

	for (const [language, catalog] of [
		["en", en],
		["fr", fr],
	] as const) {
		if (language === "fr") {
			await page.getByRole("button", { name: en.baseLanguage }).click();
		}
		await expect(page.locator("html")).toHaveAttribute("lang", language);
		await expect(canvas).toHaveAccessibleName(catalog.fordField);
		for (const [colorScheme, theme] of [
			["light", "parchment"],
			["dark", "dusk"],
		] as const) {
			await page.emulateMedia({ colorScheme });
			await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
			const controls = page.getByRole("button", {
				name: catalog.baseControls,
				exact: true,
			});
			await controls.click();
			const drawer = page.getByRole("complementary").filter({
				has: page.getByRole("heading", { name: catalog.baseControls }),
			});
			await expect(drawer).toBeInViewport();
			await expect(drawer.getByRole("paragraph")).toHaveCount(
				catalog.baseControlsHelp.split(" · ").length,
			);
			await expect(drawer).toContainText(
				catalog.baseControlsHelp.split(" · ")[0] ?? "",
			);
			await expect(page.getByRole("dialog")).toHaveCount(0);

			await page
				.getByRole("button", { name: catalog.ferryChronicle, exact: true })
				.click();
			const chronicle = page.getByRole("complementary").filter({
				has: page.getByRole("heading", { name: catalog.ferryChronicle }),
			});
			await expect(drawer).toBeHidden();
			await expect(chronicle).toBeInViewport();
			await expect(chronicle).toContainText(
				language === "en"
					? "Three Lowkin made it off the ferry"
					: "Trois Lowkins ont quitté le bac",
			);
			await chronicle.getByRole("button", { name: catalog.baseClose }).click();
			await expect(chronicle).toBeHidden();
			await expect(canvas).toBeFocused();
		}
	}
});

test("loads the dressed Ford assets in the production scene", async ({
	page,
}) => {
	const models = new Set<string>();
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("response", (response) => {
		const name = new URL(response.url()).pathname.split("/").at(-1);
		if (name?.endsWith(".glb") && response.ok()) models.add(name);
	});
	await page.setViewportSize({ width: 800, height: 650 });
	await page.goto("/?ford=1");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toHaveAttribute("data-models", "13");
	for (const asset of [
		"adventurer",
		"wolf",
		"woman-average-outfit",
		"man-average-outfit",
		"gen-boat",
		"gen-hut-a",
		"gen-hut-b",
		"gate",
		"ruin",
		"tent",
		"fire",
		"wheat",
		"fence",
	])
		expect(
			[...models].some(
				(file) =>
					file.startsWith(`${asset}-`) &&
					file.slice(asset.length + 1, -4).length === 8,
			),
			asset,
		).toBe(true);
	expect(errors).toEqual([]);
});
