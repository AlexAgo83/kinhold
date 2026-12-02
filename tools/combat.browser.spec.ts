import { expect, test } from "@playwright/test";

// Batch more simulation ticks per rendered frame in long combat scenarios.
const fastCombatUrl = "http://localhost:4174/?combat=1&fastCombat=1";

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

test("records a seeded rescue in the chronicle and on both portraits", async ({
	page,
}) => {
	await page.clock.install();
	await page.goto(fastCombatUrl);
	await expect(
		page.getByText(/we each have a share of rations/i),
	).toBeVisible();
	await page.getByLabel("Squad hints").uncheck();
	await expect(page.getByText(/we each have a share of rations/i)).toHaveCount(
		0,
	);
	await page.reload();
	await expect(page.getByLabel("Squad hints")).not.toBeChecked();
	await page.getByLabel("Squad hints").check();

	await page.getByLabel("Fight seed", { exact: true }).fill("1");
	await page.getByRole("button", { name: "Reset fight" }).click();
	await page.getByRole("button", { name: "Start fight" }).click();
	await page.clock.runFor(8000);
	const company = page
		.locator(".kf-squad")
		.getByRole("heading", { name: "The company" })
		.locator("..");
	await expect(
		company.getByText(/can carry our wounded to safety/),
	).toBeVisible();
	await expect(page.getByRole("status")).toContainText(
		"The company holds the field.",
	);
	await page.getByLabel("Give the order to").selectOption({ label: "Ilse" });
	await page.getByLabel("Companion").selectOption({ label: "Varn" });
	await page.getByRole("button", { name: "Carry to safety" }).click();

	const chronicle = page
		.getByRole("heading", { name: "Squad chronicle" })
		.locator("..");
	await expect(chronicle.getByText(/went back for Varn/)).toBeVisible();
	await expect(chronicle.getByText(/Fall at turn 58/)).toHaveCount(3);
	await expect(
		company.getByRole("button", { name: "Bond with Ilse" }),
	).toBeVisible();
	const bond = company.getByRole("button", { name: "Bond with Varn" });
	await expect(bond).toBeVisible();
	await bond.focus();
	await page.clock.runFor(500);
	await expect(page.getByRole("tooltip")).toContainText("Varn");
	await expect(
		company.getByText(/linked rings show who we trust/),
	).toBeVisible();
	await page.getByRole("button", { name: "Reset fight" }).click();
	await expect(company.getByText(/linked rings show who we trust/)).toHaveCount(
		0,
	);
	await expect(chronicle.getByRole("list")).toHaveCount(0);
});

test("offers both choices after a seeded capture and plays the rescue raid", async ({
	page,
}) => {
	await page.clock.install();
	await page.goto(fastCombatUrl);
	await page.getByLabel("Deployment").selectOption("road");
	await page.getByLabel("Fight seed", { exact: true }).fill("10");
	await page.getByRole("button", { name: "Reset fight" }).click();
	await page.getByRole("button", { name: "Start fight" }).click();
	await page.clock.runFor(8000);

	await expect(page.getByText("Held at the raider camp")).toHaveCount(2);
	await page.getByLabel("Give the order to").selectOption({ label: "Odo" });
	await page.getByLabel("Companion").selectOption({ label: "Varn" });
	await expect(
		page.getByRole("button", { name: "Leave behind" }),
	).toBeVisible();
	await page.getByRole("button", { name: "Raid the camp" }).click();
	await expect(page.getByText("Raider camp", { exact: true })).toBeVisible();
	await page.clock.runFor(8000);

	await expect(
		page.getByText("Carried to safety", { exact: true }),
	).toHaveCount(2);
	const chronicle = page
		.getByRole("heading", { name: "Squad chronicle" })
		.locator("..");
	await expect(
		chronicle.getByText(/set out for the raider camp to rescue Varn/i),
	).toBeVisible();
	await expect(chronicle.getByText(/went back for Varn/)).toBeVisible();
});
