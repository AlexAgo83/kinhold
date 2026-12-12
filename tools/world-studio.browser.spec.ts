import { expect, test } from "@playwright/test";
import {
	capturesPageTheme,
	captureTheme,
	pageThemes,
	setPageTheme,
} from "./capture-themes.mjs";

test.use({ locale: "fr-CA", viewport: { width: 1366, height: 768 } });

const folder = process.env.KINFALL_CAPTURE_DIR ?? ".jarvis-artifacts/captures";

test("the Studio's World tab explores the whole Broad in both themes", async ({
	page,
}) => {
	test.setTimeout(180_000);
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.goto("/?viewer=1&theme=parchment");
	const world = page.getByRole("button", { name: "Monde", exact: true });
	await world.click();
	const canvas = page.getByRole("img", { name: "Carte de tout le Broad" });
	// Reuse the tab's redraw handler between captures of the same view.
	const redraw = () =>
		world.evaluate((button) => (button as HTMLElement).click());
	const capture = async (name: string, compare = true) => {
		let light = "";
		for (const theme of pageThemes) {
			if (theme === "dusk") {
				if (!compare && !capturesPageTheme(theme)) return;
				await setPageTheme(page, theme);
				await redraw();
			}
			if (compare) {
				await expect(canvas).toBeVisible();
				const image = await canvas.evaluate((element) =>
					(element as HTMLCanvasElement).toDataURL(),
				);
				expect(image).toMatch(/^data:image\/png;base64,/);
				if (theme === "parchment") light = image;
				else expect(image).not.toBe(light);
			}
			await captureTheme(page, theme, {
				path: `${folder}/world-${name}-${theme}.png`,
			});
		}
		await setPageTheme(page, "parchment");
		await redraw();
	};

	// Field readiness, navigation and generated tile data are independent of the palette.
	await expect(canvas).toHaveAttribute("data-world-state", "ready", {
		timeout: 60_000,
	});
	// The generated coarse field is computed in slices: a preview first, then the full 32 m field.
	await expect(canvas).toHaveAttribute("data-world-field", "full", {
		timeout: 150_000,
	});
	const note = page.locator(".kf-world__note");
	await expect(note).not.toContainText("Calcul");
	await capture("1-whole");
	const box = await canvas.boundingBox();
	if (!box) throw new Error("The map has no box");
	// A metre of the plan frame to a page pixel, at the whole-Broad view: 1024 px for 32768 m, centred on (6144, 0).
	const at = (x: number, y: number) => ({
		x: box.x + ((512 + (x - 6144) / 32) * box.width) / 1024,
		y: box.y + ((512 - y / 32) * box.height) / 1024,
	});

	// A real click on a tile of the start square reads it.
	const baked = at(1500, 1500);
	await page.mouse.click(baked.x, baked.y);
	await expect(canvas).toHaveAttribute("data-world-tile", "1,1");
	await expect(page.getByText("Oui", { exact: true })).toBeVisible();
	// A tile of the far east is not in the start square.
	const far = at(14500, -9000);
	await page.mouse.click(far.x, far.y);
	await expect(canvas).toHaveAttribute("data-world-tile", "14,-9");
	await expect(page.getByText("Non", { exact: true })).toBeVisible();
	await capture("2-tile", false);

	// The wheel zooms about the pointer; a drag pans.
	const scale = Number(await canvas.getAttribute("data-world-scale"));
	await page.mouse.move(baked.x, baked.y);
	await page.mouse.wheel(0, -900);
	await expect
		.poll(async () => Number(await canvas.getAttribute("data-world-scale")))
		.toBeGreaterThan(scale * 2);
	const before = await canvas.screenshot();
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(
		box.x + box.width / 2 + 120,
		box.y + box.height / 2 + 60,
		{
			steps: 6,
		},
	);
	await page.mouse.up();
	expect(await canvas.screenshot()).not.toEqual(before);
	await capture("3-zoom", false);

	// The generated field without the start square's outline: the same world everywhere since M-2067, when the
	// baked map that was pinned over the square was deleted.
	await page.getByRole("button", { name: "Tout le Broad" }).click();
	await page
		.getByRole("button", { name: "Carré de départ", exact: true })
		.click();
	await capture("5-generated");

	// The Biomes layer draws the generated biome weights, with its legend.
	await page.getByRole("button", { name: "Biomes", exact: true }).click();
	await expect(canvas).toHaveAttribute("data-world-layer", "biomes");
	await expect(page.getByText("Marches d'ocre", { exact: true })).toBeVisible();
	await capture("4-biomes");

	// A real edit of the seed changes the world.
	const generated = await canvas.screenshot();
	const seedField = page.getByRole("spinbutton", {
		name: "Graine",
		exact: true,
	});
	await seedField.fill("5");
	await seedField.press("Enter");
	await expect(note).toContainText("Calcul");
	await expect(canvas).toHaveAttribute("data-world-field", "full", {
		timeout: 150_000,
	});
	await expect(note).not.toContainText("Calcul");
	expect(await canvas.screenshot()).not.toEqual(generated);

	// Two seeds side by side, with a divider and their labels, on the Height layer where they differ most.
	await page.getByRole("button", { name: "Hauteur", exact: true }).click();
	await page
		.getByRole("button", { name: "Comparer deux graines", exact: true })
		.click();
	await expect(canvas).toHaveAttribute("data-world-compare", "true");
	await expect(note).toContainText("Calcul");
	await expect(note).not.toContainText("Calcul", { timeout: 150_000 });
	await capture("6-compare");

	// The Checksum layer: a real click picks a generated tile, the window of 5 x 5 tiles is computed in a worker.
	await page.getByRole("button", { name: "Tout le Broad" }).click();
	await page
		.getByRole("button", { name: "Somme de contrôle", exact: true })
		.click();
	await expect(canvas).toHaveAttribute("data-world-layer", "checksum");
	const east = at(14500, -9000);
	await page.mouse.click(east.x, east.y);
	await expect(canvas).toHaveAttribute("data-world-tiles", "25/25", {
		timeout: 120_000,
	});
	await expect(note).toContainText("25 / 25");
	// The seed is 5 here, so the pinned checksums of seed 7 are checked by the unit tests; the reading must show a value.
	await expect(
		page
			.locator(".kf-world__row", { hasText: "Somme des hauteurs" })
			.locator("output"),
	).toHaveText(/^[0-9a-f]{8}$/);
	await capture("7-checksum");

	// The Seams layer reads the same window: every seam of the generator is green, none is red.
	await page.getByRole("button", { name: "Raccords", exact: true }).click();
	await expect(canvas).toHaveAttribute("data-world-layer", "seams");
	await expect(canvas).toHaveAttribute("data-world-seams", "0");
	await expect(
		page
			.locator(".kf-world__row", { hasText: "Coutures différentes" })
			.locator("output"),
	).toHaveText(/^0 \/ \d+$/);
	await capture("8-seams");

	// The Tile relief layer draws the real generated 2 m ground of the window, on the game's own seed (1).
	await page
		.getByRole("button", { name: "Comparer deux graines", exact: true })
		.click();
	await expect(canvas).toHaveAttribute("data-world-compare", "false");
	await seedField.fill("1");
	await seedField.press("Enter");
	await expect(note).not.toContainText("Calcul", { timeout: 150_000 });
	await page
		.getByRole("button", { name: "Relief de tuile", exact: true })
		.click();
	await expect(canvas).toHaveAttribute("data-world-layer", "relief");
	const range = page
		.locator(".kf-world__row", { hasText: "Hauteurs de la fenêtre" })
		.locator("output");
	// A real click picks the tile, the wheel zooms onto it, the window of 5 x 5 tiles is drawn around it.
	const view = async (name: string, x: number, y: number) => {
		await page.getByRole("button", { name: "Tout le Broad" }).click();
		const target = at(x, y);
		await page.mouse.click(target.x, target.y);
		await expect(canvas).toHaveAttribute(
			"data-world-tiles",
			/^([1-9]\d*)\/\1$/,
			{ timeout: 120_000 },
		);
		await page.mouse.move(target.x, target.y);
		await page.mouse.wheel(0, -1700);
		await expect(range).toHaveText(/→/);
		await capture(name);
	};
	// The Lanternfell lake basin, an Ochre tile (the Dust Teeth camps), a tile of the Great river, one of the Long Road and the Saltmeadow lagoon by the salt post.
	await view("9-relief-lanternfell", 2048, 13825);
	await view("10-relief-ochre", 6144, -9206);
	await view("11-relief-river", 2555, -7178);
	await view("12-relief-road", 9226, -2028);
	await view("13-relief-saltmeadow", 14336, -2575);
	await page.getByRole("button", { name: "Hauteur", exact: true }).click();
	expect(errors).toEqual([]);
});
