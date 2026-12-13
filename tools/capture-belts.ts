/**
 * The hand-modelled belts in the Studio's Equipment tab on both bodies, at rest from the front, the side and
 * the back (CHECK lines give which choices the Belt slot offers).
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { click, orbit } from "./capture-helmet";

const belts = ["Ceinture de corde", "Ceinture de cuir", "Ceinture à bourse"];

export async function beltsStudioShots(
	page: Page,
	shot: (name: string, clip?: Locator) => Promise<void>,
) {
	await page.goto("/?viewer=1&lang=fr");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	for (const [body, row] of [
		["woman", "Femme moyenne, vêtements séparés"],
		["man", "Homme moyen, vêtements séparés"],
	] as const) {
		const rail = page.getByRole("navigation", {
			name: "Catégories de modèles",
		});
		await click(page, rail.getByRole("button", { name: "Personnages" }));
		await click(
			page,
			page.locator(".kf-models__rows").getByText(row, { exact: true }),
		);
		await expect(canvas).toHaveAttribute(
			"data-model",
			`${body}-average-outfit`,
			{ timeout: 120_000 },
		);
		await click(
			page,
			page.getByRole("button", { name: "Équipement", exact: true }),
		);
		const slot = page.getByRole("group", { name: "Ceinture", exact: true });
		const offered = await slot.locator("label").allTextContents();
		console.log(`CHECK belts ${body} offers ${JSON.stringify(offered)}`);
		await shot(`belts-studio-${body}-equipment`);
		for (const label of belts) {
			await click(page, slot.getByLabel(label, { exact: true }));
			await expect(slot.getByLabel(label, { exact: true })).toBeChecked();
			await page.waitForTimeout(500);
			const name = label.split(" ").at(-1);
			await shot(`belts-studio-${body}-${name}-front`, canvas);
			await orbit(page, canvas, Math.PI / 2);
			await shot(`belts-studio-${body}-${name}-side`, canvas);
			await orbit(page, canvas, Math.PI / 2);
			await shot(`belts-studio-${body}-${name}-back`, canvas);
			await orbit(page, canvas, -Math.PI);
		}
	}
}
