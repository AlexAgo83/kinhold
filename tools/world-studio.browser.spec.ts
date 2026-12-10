import { mkdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

test.use({ locale: "fr-CA", viewport: { width: 1366, height: 768 } });

const folder = process.env.KINFALL_CAPTURE_DIR ?? "captures";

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
		await page.screenshot({ path: `${folder}/world-1-whole-${theme}.png` });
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

		// A layer the generator has not built says so instead of pretending.
		await page.getByRole("button", { name: "Biomes", exact: true }).click();
		await expect(
			page.getByText(/générateur n'est pas encore construit/),
		).toBeVisible();
		await page.getByRole("button", { name: "Tout le Broad" }).click();
		await page.screenshot({ path: `${folder}/world-4-waiting-${theme}.png` });
		expect(errors).toEqual([]);
	});
}
