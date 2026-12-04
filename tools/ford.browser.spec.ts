import { expect, test } from "@playwright/test";
import fr from "../src/ui/catalogs/fr.json" with { type: "json" };

// A fresh CI runner loads the Ford's models and compiles its shaders under SwiftShader in well over 5 s.
const ready = { timeout: 60_000 };

test("queues Ford group orders in tactical pause and resumes them", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.setViewportSize({ width: 800, height: 650 });
	await page.goto("/?ford=1");
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeVisible(ready);
	const status = page.getByRole("status");
	const resume = page.getByRole("button", { name: "Resume", exact: true });
	const pause = page.getByRole("button", { name: "Pause", exact: true });
	await expect(resume).toBeEnabled();
	await expect(status).toContainText("The company catches its breath");
	await page.getByRole("button", { name: "Company (1)", exact: true }).click();
	await page.keyboard.press("F1");
	await expect(
		page.getByText("Choose where the company should go."),
	).toBeVisible();
	const guard = page
		.getByRole("listitem")
		.filter({ hasText: "Order the company to guard" });
	await page.keyboard.press("F3");
	await expect(status).toContainText("Orders waiting: 3");
	await expect(guard).not.toContainText("Done");
	await canvas.focus();
	await page.keyboard.press("Space");
	await expect(pause).toBeEnabled();
	await expect(status).toContainText("Back on our feet");
	await expect(status).toHaveAttribute("data-queued-orders", "0");
	await expect(guard).toContainText("Done");
	await page.keyboard.press("Space");
	await expect(resume).toBeEnabled();
	await expect(status).toContainText("The company catches its breath");

	await page.getByRole("button", { name: "Ilse", exact: true }).click();
	await page.keyboard.press("Control+2");
	await page.keyboard.press("1");
	await page.keyboard.press("2");
	await page.keyboard.press("F5");
	await expect(status).toContainText("Orders waiting: 1");
	await page.keyboard.press("R");
	await expect(page.getByLabel("Group stance")).toBeVisible();
	await page.keyboard.down("q");
	await expect(
		page.getByRole("group", { name: "Field kit and rally" }),
	).toBeVisible();
	await page.keyboard.up("q");
	await expect(
		page.getByRole("group", { name: "Field kit and rally" }),
	).toBeHidden();
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	await page.getByLabel("Automatic camera").uncheck();
	await expect(page.getByLabel("Automatic camera")).not.toBeChecked();
	await page.getByRole("button", { name: "Close settings" }).click();
	for (let i = 0; i < 4; i++)
		await page.getByRole("button", { name: "Zoom out" }).click();
	await expect(page.getByText("Command", { exact: true })).toBeVisible();
	await expect(page.getByText("Ferry wreck", { exact: true })).toBeVisible();
	const seed = page.getByText(/^Session seed: /);
	const firstSeed = await seed.textContent();
	expect(firstSeed).toMatch(/^Session seed: \d+$/);
	await page.getByRole("button", { name: "Return to the crossing" }).click();
	await expect(seed).not.toHaveText(firstSeed ?? "");
	const secondSeed = (await seed.textContent())?.split(" ").at(-1);
	await expect(
		page.getByText("Day 1 · Cart rations: 6", { exact: false }),
	).toBeVisible();
	await expect(
		page.getByRole("region", { name: "On the west bank" }),
	).toBeVisible();
	await expect(
		page
			.getByRole("list", { name: "Opening suggestions" })
			.locator("[aria-current]"),
	).toContainText("Light a fire by the wreck");
	await page.getByRole("button", { name: "Close arrival card" }).click();
	await expect(
		page.getByRole("region", { name: "On the west bank" }),
	).toBeHidden();
	await page.getByRole("button", { name: "Chronicle · 1 unread" }).click();
	await expect(page.getByRole("region", { name: "Chronicle" })).toContainText(
		"Three Lowkin",
	);
	await page.getByRole("button", { name: "Chronicle", exact: true }).click();
	await page
		.getByRole("button", { name: "Set opening suggestions aside" })
		.click();
	await expect(
		page.getByRole("list", { name: "Opening suggestions" }),
	).toBeHidden();
	await expect(
		page.getByRole("list", { name: "Around the valley" }),
	).toBeVisible();
	await page.getByRole("button", { name: "Show opening suggestions" }).click();
	await expect(
		page.getByRole("list", { name: "Opening suggestions" }),
	).toBeVisible();
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	await page.getByRole("checkbox", { name: "Companions’ hints" }).uncheck();
	await page.getByLabel("Language").selectOption("fr");
	await expect(
		page.getByRole("dialog", { name: fr.fordSettings }),
	).toBeVisible();
	await page.getByLabel(fr.fordTheme).selectOption("dusk");
	await page.getByLabel(fr.fordScale).fill("150");
	await page.getByRole("button", { name: fr.fordCloseSettings }).click();
	await expect(
		page.getByText(fr.fordSeed.replace("{seed}", secondSeed ?? "")),
	).toBeVisible();
	await expect(page.locator("canvas[data-ready=true]")).toBeVisible(ready);
	await expect(page.locator(".kf-ferry-speech")).toBeHidden();
	await expect(page.locator("html")).toHaveAttribute("lang", "fr");
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
	await expect(page.locator(".kf-ford-controls")).toHaveCSS("zoom", "1.5");
	expect(errors).toEqual([]);
});

test("shows the non-modal arrival and passive suggestions at 1280×800 in both languages and themes", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.addInitScript(() => {
		localStorage.setItem("kinfall.ford.theme", "parchment");
	});
	await page.goto("/?ford=1");
	await expect(page.locator("canvas[data-ready=true]")).toBeVisible(ready);

	for (const language of ["en", "fr"] as const) {
		const english = language === "en";
		const arrival = page.getByRole("region", {
			name: english ? "On the west bank" : "Sur la rive ouest",
		});
		const opening = page.getByRole("list", {
			name: english ? "Opening suggestions" : "Suggestions de départ",
		});
		const fire = english
			? "Light a fire by the wreck"
			: "Allumer un feu près de l’épave";
		const settingsName = english ? "Settings" : fr.fordSettings;
		if (!english) {
			await page.getByRole("button", { name: "Settings", exact: true }).click();
			await page.getByLabel("Language").selectOption("fr");
			await page.getByRole("button", { name: fr.fordCloseSettings }).click();
		}
		for (const theme of ["parchment", "dusk"]) {
			await page
				.getByRole("button", { name: settingsName, exact: true })
				.click();
			await page
				.getByLabel(english ? "Paper theme" : fr.fordTheme)
				.selectOption(theme);
			await page
				.getByRole("button", {
					name: english ? "Close settings" : fr.fordCloseSettings,
				})
				.click();
			await expect(page.locator("html")).toHaveAttribute("lang", language);
			await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
			await expect(arrival).toBeInViewport();
			await expect(arrival).toContainText("Ilse");
			await expect(arrival).toContainText("Odo");
			await expect(page.getByRole("dialog")).toHaveCount(0);
			await expect(opening).toBeInViewport();
			await expect(opening.getByRole("listitem")).toHaveCount(8);
			await expect(opening.getByRole("button")).toHaveCount(0);
			await expect(opening.locator("[aria-current]")).toContainText(fire);
			await expect(page.locator(".kf-ford-marker")).toHaveText(fire);
			await expect(page.getByRole("status")).toHaveAttribute(
				"data-queued-orders",
				"0",
			);
		}
	}
	await page.getByRole("button", { name: "Fermer le récit d’arrivée" }).click();
	await expect(
		page.getByRole("region", { name: "Sur la rive ouest" }),
	).toBeHidden();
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
	await expect(canvas).toHaveAttribute("data-models", "19", ready);
	for (const asset of [
		"adventurer",
		"wolf",
		"ferry",
		"cart",
		"hut",
		"gate",
		"tent",
		"ruin",
		"tree",
		"tree-low",
		"reeds",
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
