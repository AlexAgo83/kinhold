import { expect, test } from "@playwright/test";
import { generatedModels, modelManifest } from "../src/render/model-manifest";

test("inspects every CC0 model and previews Ford lighting, animations and faction patterns", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.setViewportSize({ width: 375, height: 900 });
	await page.goto("http://localhost:4174/model-viewer?lang=en");
	await expect(
		page.getByRole("heading", { name: "Model viewer" }),
	).toBeVisible();
	const canvas = page.getByLabel("Model orbit preview");
	const picker = page.getByRole("combobox", { name: "Model", exact: true });
	await expect(picker.locator("option")).toHaveCount(
		generatedModels.length + modelManifest.length,
	);
	// The first model is marked only once SwiftShader has drawn it: about 5 s on a quiet worker.
	await expect(canvas).toHaveAttribute("data-model", "adventurer", {
		timeout: 30_000,
	});
	const start = await canvas.screenshot();
	const bounds = await canvas.boundingBox();
	if (!bounds) throw new Error("Missing model canvas.");
	const x = bounds.x + bounds.width / 2;
	const y = bounds.y + bounds.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + 75, y + 22, { steps: 4 });
	await page.mouse.up();
	expect(await canvas.screenshot()).not.toEqual(start);
	const animation = page.getByRole("combobox", {
		name: "Animation",
		exact: true,
	});
	for (const clip of [
		"Idle",
		"Walk",
		"Run",
		"Sword_Slash",
		"HitRecieve",
		"Death",
		"Carry",
	])
		await expect(animation.locator(`option[value="${clip}"]`)).toHaveCount(1);
	await animation.selectOption("Walk");
	await page
		.getByRole("combobox", { name: "Faction pattern", exact: true })
		.selectOption("raider");
	const lighting = page.getByRole("combobox", {
		name: "Time of day",
		exact: true,
	});
	await expect(lighting.locator("option")).toHaveCount(4);
	await lighting.selectOption("18");
	await page
		.getByRole("combobox", { name: "Theme", exact: true })
		.selectOption("dusk");
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
	for (const [index, model] of modelManifest.entries()) {
		if (index > 0) await picker.selectOption(model.id);
		await expect(canvas).toHaveAttribute("data-model", model.id, {
			timeout: 30_000,
		});
		await expect(page.getByText(/^[1-9][\d,]* triangles$/)).toBeVisible();
		await expect(
			page.getByRole("link", { name: `Source · ${model.author}` }),
		).toHaveAttribute("href", model.source);
		await expect(
			page.getByRole("link", { name: "CC0 1.0 licence" }),
		).toHaveAttribute("href", model.license);
	}
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
		375,
	);
	expect(errors).toEqual([]);
});

test("keeps the model viewer out of the production build", async ({ page }) => {
	await page.goto("/model-viewer");
	await expect(
		page.getByRole("link", { name: "New game", exact: true }),
	).toBeVisible();
	await expect(page.getByRole("heading", { name: "Model viewer" })).toHaveCount(
		0,
	);
});
