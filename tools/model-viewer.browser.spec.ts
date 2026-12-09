import {
	type Locator,
	type Page,
	expect as playwrightExpect,
	test,
} from "@playwright/test";

const expect = playwrightExpect.configure({ timeout: 60_000 });

async function mouseClick(page: Page, target: Locator) {
	await expect(target).toBeVisible();
	await expect
		.poll(async () => {
			const box = await target.boundingBox();
			return (
				box !== null &&
				box.y + box.height / 2 >= 0 &&
				box.y + box.height / 2 < (page.viewportSize()?.height ?? 0)
			);
		})
		.toBe(true);
	const box = await target.boundingBox();
	if (!box) throw new Error("Missing control bounds.");
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test.use({ reducedMotion: "reduce" });

test("filters the manifest and reports measured model facts", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/?viewer=1&lang=fr");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
	const rail = page.getByRole("navigation", { name: "Catégories de modèles" });
	await mouseClick(page, rail.getByRole("button", { name: "Flore" }));
	const rows = page.locator(".kf-models__rows").getByRole("button");
	await expect(rows).toHaveText([
		/^Fougère.*triangles$/,
		/^Ortie.*triangles$/,
		/^Arbuste.*triangles$/,
		/^Bloc rocheux.*triangles$/,
		/^Rocher.*triangles$/,
	]);
	await expect(canvas).toHaveAttribute("data-model", "fern_02");
	await mouseClick(
		page,
		page.getByRole("searchbox", { name: "Chercher un modèle" }),
	);
	await page.keyboard.type("fou");
	await expect(rows).toHaveCount(1);
	await expect(rows.first()).toContainText("Fougère");
	await mouseClick(page, page.getByRole("tab", { name: "Échelle" }));
	const slider = page.getByRole("slider", { name: "Échelle" });
	await mouseClick(page, slider);
	await page.keyboard.press("End");
	await expect(slider).toHaveValue("1.5");
	await page.keyboard.press("Escape");
	await expect(page.getByRole("tabpanel")).toBeHidden();
	await mouseClick(page, page.getByRole("tab", { name: "Origine" }));
	await expect(page.getByRole("tabpanel").getByRole("link")).toHaveAttribute(
		"href",
		/\/fern_02$/,
	);

	await mouseClick(page, rail.getByRole("button", { name: "Personnages" }));
	await mouseClick(
		page,
		rows.getByText("Homme moyen, vêtements séparés", { exact: true }),
	);
	await expect(canvas).toHaveAttribute("data-model", "man-average-outfit");
	const triangles = Number(await canvas.getAttribute("data-triangles"));
	expect(triangles).toBeGreaterThan(0);
	const fact = new Intl.NumberFormat("fr").format(triangles);
	await expect(page.locator(".kf-models__facts dd").first()).toHaveText(fact);
	await expect(rows.filter({ hasText: "Homme moyen" })).toContainText(
		`${fact} triangles`,
	);
	await expect(rows.filter({ hasText: "Homme moyen" })).toContainText(
		/\d+ animations/,
	);
	await expect(page.locator(".kf-models__facts dt")).toHaveText([
		"Triangles",
		"Matériaux",
		"Textures",
		"Os",
		"Taille du fichier",
		"Licence",
	]);
	await expect(page.locator(".kf-models__facts dd").nth(3)).toHaveText(
		/^[1-9]\d*$/,
	);
	await expect(page.locator(".kf-models__facts dd").nth(4)).toHaveText(
		/^[\d,]+ Mo$/,
	);
});

test("raises, resets and saves the hat fitting", async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/?viewer=1&lang=fr");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
	await mouseClick(
		page,
		page.getByRole("button", { name: "Équipement", exact: true }),
	);
	// Nothing is worn at first: put the hat on to fit it.
	await mouseClick(page, page.getByLabel("Chapeau", { exact: true }));
	const height = page.getByRole("slider", { name: "Hauteur", exact: true });
	await expect(height).toHaveValue("0");
	const initial = Number(await canvas.getAttribute("data-prop-height"));
	expect(initial).toBeGreaterThan(0);
	const bounds = await height.boundingBox();
	if (!bounds) throw new Error("Missing fitting slider.");
	const y = bounds.y + bounds.height / 2;
	await page.mouse.move(bounds.x + bounds.width / 2, y);
	await page.mouse.down();
	await page.mouse.move(bounds.x + bounds.width - 1, y, { steps: 4 });
	await page.mouse.up();
	await expect(height).toHaveValue("20");
	const hatHeight = async () =>
		Number(await canvas.getAttribute("data-prop-height"));
	await expect.poll(hatHeight).toBeGreaterThan(initial);
	await mouseClick(page, page.getByRole("button", { name: "Réinitialiser" }));
	await expect(height).toHaveValue("0");
	await expect.poll(hatHeight).toBeCloseTo(initial, 4);

	await mouseClick(page, height);
	await page.keyboard.press("End");
	await mouseClick(
		page,
		page.getByRole("button", { name: "Enregistrer", exact: true }),
	);
	await expect(page.getByText("Ajustement enregistré.")).toBeVisible();
	await page.reload();
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
	await mouseClick(
		page,
		page.getByRole("button", { name: "Équipement", exact: true }),
	);
	await expect(height).toHaveValue("20");
	await expect.poll(hatHeight).toBeGreaterThan(initial);
});

test("pauses the rendered playhead and advances one animation frame", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/?viewer=1&lang=fr");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
	const transport = page.locator(".kf-models__transport");
	const timeline = transport.getByRole("progressbar");
	await expect(timeline).toHaveAttribute("max", /^(?!0$).+/);
	const animation = transport.getByRole("group", { name: "Animation" });
	const next = animation.getByRole("button", {
		name: "Valeur suivante pour Animation",
	});
	await mouseClick(page, next);
	await expect(canvas).toHaveAttribute("data-clip", "Walk");
	await page.keyboard.press("ArrowLeft");
	await expect(canvas).toHaveAttribute("data-clip", "Idle");
	await expect(next).toBeFocused();
	const focus = await next.evaluate(
		(button) => getComputedStyle(button).outlineStyle,
	);
	// Desktop game: keyboard focus draws no ring.
	expect(focus).toBe("none");

	const halfSpeed = transport.getByRole("button", { name: "×0,5" });
	await mouseClick(page, halfSpeed);
	await expect(halfSpeed).toHaveAttribute("aria-pressed", "true");
	await expect(canvas).toHaveAttribute("data-frame", /.+/);
	const before = await canvas.getAttribute("data-frame");
	await mouseClick(page, transport.getByRole("button", { name: "Lire" }));
	await expect(canvas).not.toHaveAttribute("data-frame", before ?? "");
	await mouseClick(page, transport.getByRole("button", { name: "Pause" }));
	await mouseClick(
		page,
		page.getByRole("button", { name: "Crépuscule", exact: true }),
	);
	await expect(canvas).toHaveAttribute("data-hour", "18");
	const paused = await canvas.getAttribute("data-frame");
	await mouseClick(
		page,
		page.getByRole("button", { name: "Midi", exact: true }),
	);
	await expect(canvas).toHaveAttribute("data-hour", "12");
	await expect(canvas).toHaveAttribute("data-frame", paused ?? "");
	// Re-select Idle while paused to step away from the wrap at the end of the clip.
	await mouseClick(
		page,
		page.getByRole("tabpanel").getByRole("button", { name: "Repos" }),
	);
	await expect(timeline).toHaveAttribute("value", "0");
	const start = Number(await canvas.getAttribute("data-frame"));
	await mouseClick(
		page,
		transport.getByRole("button", { name: "Image suivante" }),
	);
	await expect
		.poll(async () => Number(await canvas.getAttribute("data-frame")))
		.toBeCloseTo(start + 1, 5);
	await expect(timeline).not.toHaveAttribute("value", "0");
});

for (const viewport of [{ width: 1440, height: 900 }]) {
	test(`captures the Studio in both themes at ${viewport.width}px`, async ({
		page,
	}) => {
		await page.setViewportSize(viewport);
		for (const theme of ["parchment", "dusk"]) {
			await page.goto(`/?viewer=1&lang=fr&theme=${theme}`);
			const canvas = page.getByLabel("Aperçu orbital du modèle");
			await expect(canvas).toHaveAttribute(
				"data-model",
				"woman-average-outfit",
			);
			await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
			await expect(page.locator(".kf-models__rows")).toContainText(
				/\d+ animations/,
			);
			if (viewport.width === 1440) {
				await mouseClick(
					page,
					page
						.getByText("Homme moyen, vêtements séparés", { exact: true })
						.first(),
				);
				await expect(canvas).toHaveAttribute(
					"data-model",
					"man-average-outfit",
				);
				await mouseClick(
					page,
					page.getByRole("button", { name: "Équipement", exact: true }),
				);
				await expect(
					page.getByRole("slider", { name: "Hauteur", exact: true }),
				).toBeVisible();
			}
			expect(
				await page.locator(".kf-models").evaluate((root) => root.scrollWidth),
			).toBe(viewport.width);
			await page.screenshot({
				path: `.jarvis-artifacts/studio-${viewport.width}x${viewport.height}-${theme}.png`,
			});
		}
	});
}

test("lists the game's objects and shows each with the region's own model", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	for (const theme of ["parchment", "dusk"]) {
		await page.goto(`/?viewer=1&lang=fr&theme=${theme}`);
		const canvas = page.getByLabel("Aperçu orbital du modèle");
		await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
		await mouseClick(page, page.getByRole("button", { name: "Objets" }));
		const rows = page.locator(".kf-models__row");
		await expect(rows).toHaveCount(13);
		await mouseClick(page, rows.filter({ hasText: "Épée courte" }));
		await expect(canvas).toHaveAttribute("data-model", "object-sword");
		const meat = rows.filter({ hasText: "Viande crue" });
		await expect(meat).toContainText("Pas de modèle propre");
		await mouseClick(page, meat);
		await expect(canvas).toHaveAttribute("data-model", "object-meat");
		const bush = rows.filter({ hasText: "Buisson de baies" });
		await bush.scrollIntoViewIfNeeded();
		await mouseClick(page, bush);
		await expect(canvas).toHaveAttribute("data-model", "object-berry-bush");
		await expect(rows.first()).toContainText(/\d+ triangles/);
		await page.screenshot({
			path: `.jarvis-artifacts/studio-objects-1366x768-${theme}.png`,
		});
	}
});

test("keeps the model viewer out of the production build", async ({ page }) => {
	await page.goto("/model-viewer");
	await expect(
		page.getByRole("link", { name: "New game", exact: true }),
	).toBeVisible();
	await expect(page.getByRole("heading", { name: "Studio" })).toHaveCount(0);
});

test("the Equipment tab starts with nothing worn and dresses one slot at a time", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/?viewer=1&lang=fr");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
	await mouseClick(
		page,
		page.getByRole("button", { name: "Équipement", exact: true }),
	);
	const slots = page.locator(".kf-models__slot");
	await expect(slots.first()).toBeVisible();
	for (const slot of await slots.all()) {
		await expect(slot.getByRole("radio", { name: "Aucune" })).toBeChecked();
	}
	const helmet = page.locator("fieldset", { hasText: "Casque" });
	await mouseClick(page, helmet.getByRole("radio", { name: "Casque" }));
	await expect(helmet.getByRole("radio", { name: "Casque" })).toBeChecked();
	await mouseClick(page, helmet.getByRole("radio", { name: "Aucune" }));
	await expect(helmet.getByRole("radio", { name: "Aucune" })).toBeChecked();
});
