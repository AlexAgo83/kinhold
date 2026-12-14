/**
 * Captures of the Studio's History layer (docs/design/world-history.md): the resource fields over the years.
 * `history-studio:KIND` takes years 0, 100 and 1000; `history-studio:KIND-hunt` lets the test hunters lean on one cell
 * and takes years 0, 5 and 60, to show depletion and recovery.
 */
import type { Locator, Page } from "@playwright/test";

const kinds: Record<string, string> = {
	game: "Gibier",
	berries: "Baies",
	herbs: "Herbes",
	water: "Eau",
	wood: "Bois",
	stone: "Pierre",
};

export async function historyStudioShots(
	page: Page,
	shot: (name: string, clip?: Locator) => Promise<void>,
	arg: string | undefined,
) {
	const [id = "game", mode] = (arg ?? "game").split("-");
	page.setDefaultTimeout(60_000);
	const label =
		kinds[id] ??
		(id === "people" || id === "camps" || id === "factions"
			? "Gibier"
			: undefined);
	if (!label) throw new Error(`Unknown field ${id}`);
	await page.goto("/?viewer=1&theme=parchment");
	await page.getByRole("button", { name: "Monde", exact: true }).click();
	const canvas = page.getByRole("img", { name: "Carte de tout le Broad" });
	await page.getByRole("button", { name: "Histoire", exact: true }).click();
	await page.getByRole("button", { name: label, exact: true }).click();
	const slider = page.getByRole("slider", { name: "Année" });
	const at = async (year: number, season: string) => {
		await slider.evaluate((input, value) => {
			(input as HTMLInputElement).value = String(value);
			input.dispatchEvent(new Event("input", { bubbles: true }));
		}, year);
		await page.getByRole("button", { name: season, exact: true }).click();
		await page.waitForTimeout(600);
	};
	if (id === "camps" || id === "factions") {
		// The region is lived in slices while the page paints: wait for the whole thousand years, then take frames.
		await at(0, "Été");
		await page.waitForFunction(
			() =>
				document
					.querySelector<HTMLElement>("canvas[data-camps]")
					?.dataset.camps?.endsWith(":1000"),
			{ timeout: 180_000 },
		);
		if (id === "factions")
			await page
				.getByRole("button", { name: "Par faction", exact: true })
				.click();
		for (const year of id === "factions"
			? [100, 300, 600, 1000]
			: [0, 100, 300, 1000]) {
			await at(year, "Été");
			// The panel sits low in the controls: bring its map and legend into the frame.
			await page
				.locator(".kf-world__camps")
				.evaluate((panel) => panel.scrollIntoView({ block: "end" }));
			await shot(`history-${id}-${year}`);
		}
		return;
	}
	if (id === "people") {
		// The camp panel: the chosen year moves the cursor on its chart and the biography of the longest-lived.
		await page.getByRole("button", { name: "Gibier", exact: true }).click();
		for (const year of [0, 60, 300, 1000]) {
			await at(year, "Été");
			await shot(`history-people-${year}`);
		}
		return;
	}
	if (mode === "hunt") {
		const box = await canvas.boundingBox();
		if (!box) throw new Error("No map canvas");
		await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
		await page
			.getByRole("button", {
				name: "Pression de chasse sur la cellule choisie",
			})
			.click();
		// Zoom in on the chosen cell so the hunted patch is more than a few pixels wide.
		await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
		for (let i = 0; i < 7; i++) await page.mouse.wheel(0, -400);
		for (const year of [0, 5, 60]) {
			await at(year, "Été");
			await shot(`history-${id}-hunt-${year}`);
		}
		return;
	}
	for (const year of [0, 100, 1000]) {
		await at(year, "Été");
		await shot(`history-${id}-${year}`);
	}
}
