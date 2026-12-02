import { expect, test } from "@playwright/test";

test("plays the Ford skirmish with a forecast, narrated hits and a pause prompt", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.clock.install();
	await page.goto("/");
	await page.getByRole("link", { name: "Skirmish at the Ford" }).click();
	await expect(
		page.getByRole("heading", { name: "Skirmish at the Ford" }),
	).toBeVisible();

	await page.getByLabel("Focus target").selectOption("5");
	await expect(
		page.getByText(/chance to land a blow.*weapon arm/),
	).toBeVisible();
	await page.getByLabel("Focus target").selectOption("");
	await page.getByRole("button", { name: "Start fight" }).click();
	await page.clock.runFor(4500);

	const journal = page.getByRole("list");
	await expect(
		journal
			.getByText(
				/\((head|torso|weapon arm|off arm|left leg|right leg), (cut|blunt|pierce) \d+\)/,
			)
			.first(),
	).toBeVisible();
	await expect(page.getByRole("status")).toContainText("Press Pause");
	await page.getByRole("button", { name: "Pause", exact: true }).click();
	await expect(page.getByRole("status")).toContainText("Fight paused");
	const count = await journal.getByRole("listitem").count();
	await page.clock.runFor(1500);
	await expect(journal.getByRole("listitem")).toHaveCount(count);

	await page.getByLabel("Group stance").selectOption("guard");
	await page.getByLabel("Formation").selectOption("loose");
	await page.getByRole("button", { name: "Resume" }).click();
	await page.clock.runFor(3500);
	expect(await journal.getByRole("listitem").count()).toBeGreaterThan(count);
	await page.getByRole("button", { name: "Reset fight" }).click();
	await expect(journal.getByRole("listitem")).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Start fight" })).toBeEnabled();
	expect(errors).toEqual([]);
});

test("shows the French field and forecast on a narrow dark viewport", async ({
	page,
}) => {
	await page.emulateMedia({ colorScheme: "dark" });
	await page.setViewportSize({ width: 375, height: 812 });
	await page.addInitScript(() =>
		Object.defineProperty(navigator, "languages", { value: ["fr"] }),
	);
	await page.goto("/?combat=1");
	await expect(page.locator("html")).toHaveAttribute("lang", "fr");
	await expect(
		page.getByRole("heading", { name: "Escarmouche au Gué" }),
	).toBeVisible();
	await page.getByLabel("Cible prioritaire").selectOption("5");
	await expect(
		page.getByText(/chances de porter un coup.*bras armé/),
	).toBeVisible();
	expect(await page.locator("body").evaluate((body) => body.scrollWidth)).toBe(
		375,
	);
});
