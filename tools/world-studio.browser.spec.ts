import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

test.use({ locale: "fr-CA", viewport: { width: 1366, height: 768 } });

const folder = process.env.KINFALL_CAPTURE_DIR ?? "captures";
// The themes run one after the other: the dusk run compares its captures with the parchment ones.
test.describe.configure({ mode: "serial" });

/** A capture of the dusk theme must not be the same bytes as the parchment one: the theme really switched. */
function expectThemesDiffer(name: string, theme: string) {
	if (theme !== "dusk") return;
	const day = `${folder}/${name}-parchment.png`;
	const night = `${folder}/${name}-dusk.png`;
	expect(existsSync(day) && existsSync(night)).toBe(true);
	expect(readFileSync(day).equals(readFileSync(night))).toBe(false);
}

for (const theme of ["parchment", "dusk"] as const) {
	test(`the Studio's World tab explores the whole Broad in the ${theme} theme`, async ({
		page,
	}) => {
		test.setTimeout(180_000);
		mkdirSync(folder, { recursive: true });
		const errors: string[] = [];
		page.on("pageerror", (error) => errors.push(error.message));
		await page.goto(`/?viewer=1&theme=${theme}`);
		await page.getByRole("button", { name: "Monde", exact: true }).click();
		const canvas = page.getByRole("img", { name: "Carte de tout le Broad" });
		await expect(canvas).toBeVisible();
		await expect(canvas).toHaveAttribute("data-world-state", "ready", {
			timeout: 60_000,
		});
		// The generated coarse field is computed in slices: a preview first, then the full 32 m field.
		await expect(canvas).toHaveAttribute("data-world-field", "full", {
			timeout: 150_000,
		});
		const note = page.locator(".kf-world__note");
		await expect(note).not.toContainText("Calcul");
		await page.screenshot({ path: `${folder}/world-1-whole-${theme}.png` });
		expectThemesDiffer("world-1-whole", theme);
		const box = await canvas.boundingBox();
		if (!box) throw new Error("The map has no box");
		// A metre of the plan frame to a page pixel, at the whole-Broad view: 1024 px for 32768 m, centred on (6144, 0).
		const at = (x: number, y: number) => ({
			x: box.x + ((512 + (x - 6144) / 32) * box.width) / 1024,
			y: box.y + ((512 - y / 32) * box.height) / 1024,
		});

		// A real click on a baked tile reads it.
		const baked = at(1500, 1500);
		await page.mouse.click(baked.x, baked.y);
		await expect(canvas).toHaveAttribute("data-world-tile", "1,1");
		await expect(page.getByText("Oui", { exact: true })).toBeVisible();
		// A tile of the far east is not baked.
		const far = at(14500, -9000);
		await page.mouse.click(far.x, far.y);
		await expect(canvas).toHaveAttribute("data-world-tile", "14,-9");
		await expect(page.getByText("Non", { exact: true })).toBeVisible();
		await page.screenshot({ path: `${folder}/world-2-tile-${theme}.png` });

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
		await page.screenshot({ path: `${folder}/world-3-zoom-${theme}.png` });

		// The generated field alone, without the baked map pinned in: the new world everywhere.
		await page.getByRole("button", { name: "Tout le Broad" }).click();
		await page
			.getByRole("button", { name: "Carte cuite épinglée", exact: true })
			.click();
		await page.screenshot({ path: `${folder}/world-5-generated-${theme}.png` });
		expectThemesDiffer("world-5-generated", theme);

		// The Biomes layer draws the generated biome weights, with its legend.
		await page.getByRole("button", { name: "Biomes", exact: true }).click();
		await expect(canvas).toHaveAttribute("data-world-layer", "biomes");
		await expect(
			page.getByText("Marches d'ocre", { exact: true }),
		).toBeVisible();
		await page.screenshot({ path: `${folder}/world-4-biomes-${theme}.png` });
		expectThemesDiffer("world-4-biomes", theme);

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
		await page.screenshot({ path: `${folder}/world-6-compare-${theme}.png` });
		expectThemesDiffer("world-6-compare", theme);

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
		await page.screenshot({ path: `${folder}/world-7-checksum-${theme}.png` });
		expectThemesDiffer("world-7-checksum", theme);

		// The Seams layer reads the same window: every seam of the generator is green, none is red.
		await page.getByRole("button", { name: "Raccords", exact: true }).click();
		await expect(canvas).toHaveAttribute("data-world-layer", "seams");
		await expect(canvas).toHaveAttribute("data-world-seams", "0");
		await expect(
			page
				.locator(".kf-world__row", { hasText: "Coutures différentes" })
				.locator("output"),
		).toHaveText(/^0 \/ \d+$/);
		await page.screenshot({ path: `${folder}/world-8-seams-${theme}.png` });
		expectThemesDiffer("world-8-seams", theme);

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
			await page.screenshot({ path: `${folder}/world-${name}-${theme}.png` });
			expectThemesDiffer(`world-${name}`, theme);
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
}
