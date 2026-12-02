import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const { version } = JSON.parse(
	readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

test.use({ locale: "fr-CA" });

test("boots the empty Babylon scene without console errors", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("console", (message) => {
		if (message.type() === "error") errors.push(message.text());
	});

	await page.goto("/");
	await expect(page).toHaveTitle("Kinfall");
	await expect(page.locator("html")).toHaveAttribute("lang", "fr");
	await expect(
		page.getByText(`Version ${version}`, { exact: true }),
	).toBeVisible();
	const canvas = page.locator("canvas");
	await expect(canvas).toHaveAccessibleName("Scène de Kinfall");
	await expect
		.poll(() =>
			canvas.evaluate((element: HTMLCanvasElement) => {
				const gl = element.getContext("webgl2");
				return gl?.getParameter(gl.COLOR_CLEAR_VALUE)[0] as number | undefined;
			}),
		)
		.toBeGreaterThan(0);
	expect(errors).toEqual([]);
});

test("keeps the interface gallery out of the production app", async ({
	page,
}) => {
	await page.goto("/ui-gallery");
	await expect(
		page.getByRole("heading", { name: "Galerie de l’interface" }),
	).toHaveCount(0);
	await expect(page.locator("canvas")).toBeVisible();
	await expect(
		page.getByRole("checkbox", { name: "Réduire les animations" }),
	).toBeVisible();
});
