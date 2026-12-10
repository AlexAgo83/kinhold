/** The creator's skin tones and layers on both bodies, in daylight and at dusk, chosen with real mouse clicks. */
import { expect, type Locator, type Page } from "@playwright/test";

async function click(page: Page, locator: Locator) {
	await locator.scrollIntoViewIfNeeded();
	const box = await locator.boundingBox();
	if (!box) throw new Error("Missing control bounds");
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

export async function skinShots(
	page: Page,
	shot: (name: string, clip?: Locator) => Promise<void>,
) {
	await page.goto("/?new=1");
	const canvas = page.locator("canvas[aria-label='Aperçu du personnage']");
	const creator = page.getByRole("main", { name: "Création du personnage" });
	await expect(canvas).toHaveAttribute("data-ready", "true", {
		timeout: 120_000,
	});
	const rail = creator.getByRole("navigation", {
		name: "Familles de création",
	});
	const preview = creator.getByRole("group", {
		name: "Commandes de l’aperçu",
	});
	const family = (name: string) =>
		click(page, rail.getByRole("button", { name, exact: true }));
	const frame = (name: "Visage" | "Corps entier") =>
		click(page, preview.getByRole("button", { name, exact: true }));
	const tones = creator.getByRole("group", { name: "Teinte de peau" });
	const tone = async (index: number) => {
		const swatch = tones.getByRole("button", {
			name: `Teinte ${index}`,
			exact: true,
		});
		await click(page, swatch);
		await expect(swatch).toHaveAttribute("aria-pressed", "true");
		await expect(canvas).toHaveAttribute("data-skin", /#/);
	};
	/** Steps a layer on until it shows the wanted choice: each click on next moves one choice on. */
	const layer = async (label: string, choice: string) => {
		const row = creator.getByRole("group", { name: label, exact: true });
		const value = row.locator(".kf-stepper__value");
		for (
			let step = 0;
			step < 4 && (await value.textContent()) !== choice;
			step++
		)
			await click(
				page,
				row.getByRole("button", { name: `Valeur suivante pour ${label}` }),
			);
		await expect(value).toHaveText(choice);
	};
	const light = preview.getByRole("button", {
		name: /^(Jour|Crépuscule|Nuit)$/,
	});
	for (const body of ["Homme", "Femme"]) {
		await family("Corps");
		const silhouette = creator.getByRole("group", { name: "Silhouette" });
		if (!(await silhouette.textContent())?.includes(body))
			await click(
				page,
				silhouette.getByRole("button", {
					name: "Valeur suivante pour Silhouette",
				}),
			);
		await expect(silhouette).toContainText(body);
		await expect(canvas).toHaveAttribute("data-ready", "true", {
			timeout: 120_000,
		});
		const prefix = `skin-${body === "Homme" ? "man" : "woman"}`;
		// Bare arms and chest, so the body layers show: the gambeson comes off.
		await family("Tenue");
		const tunic = creator.getByRole("checkbox", { name: "Gambison" });
		if (await tunic.isChecked()) await click(page, tunic);
		await family("Teint");
		// The tones are judged on bare skin: a random character may arrive with layers.
		for (const label of [
			"Taches de rousseur",
			"Cicatrice",
			"Pilosité du corps",
		])
			await layer(label, "Aucune");
		if (body === "Homme") await shot("skin-creator");
		await frame("Visage");
		for (let index = 1; index <= 20; index++) {
			await tone(index);
			await shot(`${prefix}-tone-${index}`, canvas);
		}
		await click(page, light);
		await expect(light).toHaveText("Crépuscule");
		for (const index of [1, 5, 10, 15, 19, 20]) {
			await tone(index);
			await shot(`${prefix}-dusk-${index}`, canvas);
		}
		await click(page, light);
		await click(page, light);
		await expect(light).toHaveText("Jour");
		await frame("Corps entier");
		for (const index of [2, 11, 19]) {
			await tone(index);
			await shot(`${prefix}-body-${index}`, canvas);
		}
		// Each layer alone at its strongest on a middle tone, then all of them together, up close: the face
		// turned toward the camera, the body zoomed onto the chest and arms.
		await tone(8);
		const turn = (name: string) =>
			click(page, preview.getByRole("button", { name }));
		const zoom = async (delta: number) => {
			const box = await canvas.boundingBox();
			if (!box) return;
			await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
			await page.mouse.wheel(0, delta);
		};
		await frame("Visage");
		await turn("Tourner à droite");
		await turn("Tourner à droite");
		await zoom(-500);
		await layer("Taches de rousseur", "Marquée");
		await shot(`${prefix}-freckles`, canvas);
		await layer("Taches de rousseur", "Aucune");
		await layer("Cicatrice", "Joue");
		await shot(`${prefix}-scar-face`, canvas);
		await zoom(500);
		await turn("Tourner à gauche");
		await turn("Tourner à gauche");
		await frame("Corps entier");
		await zoom(-250);
		await layer("Cicatrice", "Avant-bras");
		await shot(`${prefix}-scar-arm`, canvas);
		await layer("Cicatrice", "Torse");
		await shot(`${prefix}-scar-torso`, canvas);
		await layer("Cicatrice", "Aucune");
		await layer("Pilosité du corps", "Marquée");
		await shot(`${prefix}-body-hair`, canvas);
		await layer("Taches de rousseur", "Marquée");
		await layer("Cicatrice", "Torse");
		await shot(`${prefix}-all-layers`, canvas);
		await zoom(250);
	}
}
