import { expect, type Page, test } from "@playwright/test";

test.use({ locale: "fr-CA" });

const poses = [
	["Idle", "Debout"],
	["FoldArms", "Bras croisés"],
	["Talk", "En pleine discussion"],
	["HoldLantern", "Lanterne à la main"],
	["Drink", "En train de boire"],
	["Crouch", "Accroupi"],
	["ShakeHead", "Secouant la tête"],
	["Nod", "Hochant la tête"],
] as const;

// Exercise the real low preset so SwiftShader has headroom for the creator's animated preview.
async function openCreator(page: Page) {
	// Keep the animated preview small enough for software WebGL to process real input.
	await page.setViewportSize({ width: 375, height: 640 });
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	const quality = settings.getByRole("group", { name: "Qualité", exact: true });
	const previousQuality = quality.getByRole("button", {
		name: "Valeur précédente pour Qualité",
	});
	await previousQuality.click();
	await previousQuality.click();
	await settings.getByRole("button", { name: "Fermer" }).click();
	await page
		.getByRole("link", { name: "Nouvelle partie", exact: true })
		.click();
}

test("cycles the standing poses in the character creator", async ({ page }) => {
	// Allow the real input sequence and both captures to finish on software CI.
	test.setTimeout(360_000);
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await openCreator(page);
	const preview = page.getByLabel("Aperçu du personnage");
	await expect(preview).toHaveAttribute("data-ready", "true", {
		timeout: 60_000,
	});
	const pose = page.getByRole("group", { name: "Pose au repos" });
	const name = pose.locator(".kf-stepper__value");
	await expect(name).toHaveText("Debout");
	await expect(preview).toHaveAttribute("data-clip", "Idle");
	const next = pose.getByRole("button", { name: "Pose suivante" });
	// The figure moves to the new pose: one capture before and after the first click.
	const before = await preview.screenshot();
	await next.click();
	await expect(name).toHaveText("Bras croisés");
	await expect(preview).toHaveAttribute("data-clip", "FoldArms");
	expect((await preview.screenshot()).equals(before)).toBe(false);
	// Forward with the mouse through the other poses and back to the first.
	for (const [clip, label] of [...poses.slice(2), poses[0]]) {
		await next.click();
		await expect(name).toHaveText(label);
		await expect(preview).toHaveAttribute("data-clip", clip);
	}
	// The separate movement preview does not save a locomotion clip as a rest pose.
	const movement = page.getByRole("group", { name: "Mouvement dans l’aperçu" });
	const nextMovement = movement.getByRole("button", {
		name: /^Valeur suivante/,
	});
	for (const clip of ["Walk", "Run", "Idle"]) {
		await nextMovement.click();
		await expect(preview).toHaveAttribute("data-clip", clip);
	}
	// Back with the keyboard: the left arrow from the stepper wraps to the last pose.
	await next.focus();
	await page.keyboard.press("ArrowLeft");
	await expect(name).toHaveText("Hochant la tête");
	await page.keyboard.press("ArrowLeft");
	await expect(name).toHaveText("Secouant la tête");
	await expect(preview).toHaveAttribute("data-clip", "ShakeHead");
	// The arrows still move a slider without changing the pose.
	await page.getByRole("slider", { name: "Taille" }).press("ArrowRight");
	await expect(name).toHaveText("Secouant la tête");
	expect(errors).toEqual([]);
});

test("starts the game with the chosen standing pose", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await openCreator(page);
	await expect(page.getByLabel("Aperçu du personnage")).toHaveAttribute(
		"data-ready",
		"true",
		{ timeout: 60_000 },
	);
	const pose = page.getByRole("group", { name: "Pose au repos" });
	await pose.getByRole("button", { name: "Pose précédente" }).click();
	await pose.getByRole("button", { name: "Pose précédente" }).click();
	await expect(pose.locator(".kf-stepper__value")).toHaveText(
		"Secouant la tête",
	);
	await page.getByRole("textbox", { name: "Nom", exact: true }).fill("Avel");
	await page.getByRole("button", { name: "Commencer la partie" }).click();
	await expect(page).toHaveURL(/\?region=1$/);
	expect(
		await page.evaluate(
			() => JSON.parse(localStorage.getItem("kinfall.character") ?? "{}").idle,
		),
	).toBe("ShakeHead");
	expect(errors).toEqual([]);
});

test("lists and plays every standing pose in the studio", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	// Keep the playing preview small enough for software WebGL to process real input: at 1440 px a CI runner
	// spends about 2 s per frame on the rebuilt figures.
	await page.setViewportSize({ width: 375, height: 812 });
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/?viewer=1&lang=fr");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit", {
		timeout: 60_000,
	});
	const click = async (target: ReturnType<Page["getByRole"]>) => {
		await expect(target).toBeVisible();
		// At this width the facts panel sits over part of the list, and the nearest scroll, or even a centred one,
		// can leave the row under it: try the scroll positions until the middle of the row is what a click would hit.
		let point: { x: number; y: number } | undefined;
		for (const block of ["center", "start", "end", "nearest"] as const) {
			await target.evaluate(
				(element, where) => element.scrollIntoView({ block: where }),
				block,
			);
			const box = await target.boundingBox();
			if (!box) throw new Error("Missing studio control.");
			const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
			const hit = await target.evaluate(
				(element, { x, y }) =>
					element.contains(document.elementFromPoint(x, y)),
				at,
			);
			if (hit) {
				point = at;
				break;
			}
		}
		if (point) {
			await page.mouse.click(point.x, point.y);
			return;
		}
		// The panel keeps covering the row at every scroll position: reach it from the keyboard, which a real user of
		// this narrow layout can do as well.
		await target.focus();
		await page.keyboard.press("Enter");
	};
	await click(
		page.getByRole("button", { name: /^Homme moyen, vêtements séparés/ }),
	);
	await expect(canvas).toHaveAttribute("data-model", "man-average-outfit", {
		timeout: 60_000,
	});
	const animations = page.getByRole("tabpanel");
	await click(page.getByRole("button", { name: "Lire", exact: true }));
	for (const [clip, label] of poses) {
		const button = animations.getByRole("button", {
			name: clip === "Idle" ? "Repos" : label,
			exact: true,
		});
		await click(button);
		await expect(canvas).toHaveAttribute("data-clip", clip);
		await expect(button).toHaveAttribute("aria-pressed", "true");
	}
	expect(errors).toEqual([]);
});
