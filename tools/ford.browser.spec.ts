import { expect, test } from "@playwright/test";
import fr from "../src/ui/catalogs/fr.json" with { type: "json" };

test("queues Ford group orders in tactical pause and resumes them", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.setViewportSize({ width: 800, height: 650 });
	await page.goto("/");
	await page.getByRole("link", { name: "The Ford", exact: true }).click();
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeVisible();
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
	await page.keyboard.press("F3");
	await expect(status).toContainText("Orders waiting: 3");
	await canvas.focus();
	await page.keyboard.press("Space");
	await expect(pause).toBeEnabled();
	await expect(status).toContainText("Back on our feet");
	await expect(status).toHaveAttribute("data-queued-orders", "0");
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
	const seed = page.getByText(/^Session seed: /);
	const firstSeed = await seed.textContent();
	expect(firstSeed).toMatch(/^Session seed: \d+$/);
	await page.getByRole("button", { name: "Return to the crossing" }).click();
	await expect(seed).not.toHaveText(firstSeed ?? "");
	const secondSeed = (await seed.textContent())?.split(" ").at(-1);
	await expect(
		page.getByText("Day 1 · Cart rations: 6", { exact: false }),
	).toBeVisible();
	await page
		.getByRole("button", { name: "Gather wood and light the fire" })
		.click();
	await page
		.getByRole("button", { name: "Have Ilse dress Varn’s wound" })
		.click();
	await expect(
		page.getByText("Ilse stopped the bleeding.", { exact: false }).first(),
	).toBeVisible();
	await expect(
		page.getByRole("meter", { name: "Companions without bleeding" }),
	).toHaveAttribute("aria-valuenow", "3");
	await page.getByRole("button", { name: "Settings", exact: true }).click();
	await page.getByRole("checkbox", { name: "Companions’ hints" }).uncheck();
	await page.getByRole("button", { name: "Close settings" }).click();
	await expect(
		page.getByText("Odo: Stay near the light.", { exact: false }).first(),
	).toBeHidden();
	await page.getByText("Field notes", { exact: true }).click();
	await expect(
		page.getByText("Odo: Stay near the light.", { exact: false }).last(),
	).toBeVisible();
	await page.getByRole("button", { name: "Settings", exact: true }).click();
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
	await expect(page.locator("canvas[data-ready=true]")).toBeVisible();
	await expect(page.locator(".kf-ferry-speech")).toBeHidden();
	await expect(page.locator("html")).toHaveAttribute("lang", "fr");
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
	await expect(page.locator(".kf-ford-controls")).toHaveCSS("zoom", "1.5");
	expect(errors).toEqual([]);
});
