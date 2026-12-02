import { expect, test } from "@playwright/test";

test("queues Ford group orders in tactical pause and resumes them", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.setViewportSize({ width: 800, height: 650 });
	await page.clock.install();
	await page.goto("/");
	await page.getByRole("link", { name: "The Ford", exact: true }).click();
	const canvas = page.locator("canvas[data-ready=true]");
	await expect(canvas).toBeVisible();
	const status = page.getByRole("status");
	await page.getByRole("button", { name: "Company (1)", exact: true }).click();
	await page.keyboard.press("F1");
	await canvas.click({ button: "right", position: { x: 190, y: 310 } });
	await expect(status).toContainText("Orders waiting: 4");
	await canvas.focus();
	await page.keyboard.press("Space");
	await expect(status).toContainText("Back on our feet");
	await page.clock.runFor(250);
	await page.keyboard.press("Space");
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
	await page.getByLabel("Automatic camera").uncheck();
	await expect(page.getByLabel("Automatic camera")).not.toBeChecked();
	for (let i = 0; i < 4; i++)
		await page.getByRole("button", { name: "Zoom out" }).click();
	await expect(page.getByText("Command", { exact: true })).toBeVisible();
	expect(errors).toEqual([]);
});
