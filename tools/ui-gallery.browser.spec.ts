import { expect, test } from "@playwright/test";

const gallery = "http://localhost:4174/ui-gallery";

test("renders and animates the six gallery components", async ({ page }) => {
	await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
	await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
	await page.goto(gallery);
	const examples = page.locator(".kf-example");
	await expect(examples).toHaveCount(6);
	await expect(page.getByText("Breaking", { exact: true })).toBeVisible();
	const hunger = page.getByRole("meter", { name: "Hunger" });
	await expect(hunger).toHaveAttribute("aria-valuenow", "74");
	await page.clock.runFor(2250);
	await expect
		.poll(() => page.evaluate(() => document.getAnimations().length))
		.toBeGreaterThan(0);

	await expect(hunger).toHaveAttribute("aria-valuenow", "26", {
		timeout: 10_000,
	});
	const food = page.getByRole("meter", { name: "Food" });
	await expect(food).toHaveAttribute("aria-valuenow", "62");
});

test("supports French at 375px and keeps interactions under reduced motion", async ({
	page,
}) => {
	await page.setViewportSize({ width: 375, height: 900 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto(gallery);
	await page.getByLabel("Theme").selectOption("dusk");
	await page.getByLabel("Language").selectOption("fr");
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dusk");
	await expect(page.locator("html")).toHaveAttribute("lang", "fr");
	await expect(
		page.getByRole("heading", { name: "Galerie de l’interface" }),
	).toBeVisible();
	await expect
		.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
		.toBe(375);
	expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);

	const order = page.getByRole("button", { name: "Avancer" });
	await order.focus();
	await order.press("F3");
	await expect(page.getByRole("button", { name: "Garder" })).toHaveAttribute(
		"aria-pressed",
		"true",
	);
	await expect(order).toHaveAttribute("aria-pressed", "false");

	const bond = page.getByRole("button", { name: "Lien avec Varn" });
	await bond.focus();
	const tooltip = page.locator(
		`#${await bond.getAttribute("aria-describedby")}`,
	);
	await expect(tooltip).toBeHidden();
	await expect(tooltip).toBeVisible();
	await expect(tooltip).toContainText("lentille de spill");
	await bond.press("Escape");
	await expect(tooltip).toBeHidden();
	await expect(bond).toBeFocused();

	const opener = page.getByRole("button", { name: "Ouvrir l’escouade" });
	await opener.click();
	const panel = page.getByRole("region", { name: "Escouade" });
	await expect(panel).toBeFocused();
	await panel.press("Escape");
	await expect(panel).toBeHidden();
	await expect(opener).toBeFocused();

	await page.getByRole("checkbox", { name: "Réduire les animations" }).check();
	await page.emulateMedia({ reducedMotion: "no-preference" });
	await page.reload();
	await expect(
		page.getByRole("checkbox", { name: "Réduire les animations" }),
	).toBeChecked();
	await expect(page.locator("html")).toHaveAttribute("data-reduce-motion", "");
	expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test("keeps the interface gallery out of the production route", async ({
	page,
}) => {
	await page.goto("/ui-gallery");
	await expect(
		page.getByRole("heading", { name: "Interface gallery" }),
	).toHaveCount(0);
	// Unknown routes open the main screen.
	await expect(
		page.getByRole("link", { name: "New game", exact: true }),
	).toBeVisible();
});
