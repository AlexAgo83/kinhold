import {
	type Locator,
	type Page,
	expect as playwrightExpect,
	test,
} from "@playwright/test";
import { captureTheme, pageThemes, setPageTheme } from "./capture-themes.mjs";

const expect = playwrightExpect.configure({ timeout: 60_000 });

async function mouseClick(page: Page, target: Locator) {
	await expect(target).toBeVisible();
	// A player scrolls the panel to reach a control below the fold.
	await target.scrollIntoViewIfNeeded();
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
		/^Pin.*triangles$/,
		/^Jeune pin.*triangles$/,
		/^Grand pin.*triangles$/,
		/^Épineux.*triangles$/,
		/^Petit épineux.*triangles$/,
		/^Acacia.*triangles$/,
		/^Salicorne rouge.*triangles$/,
		/^Salicorne grise.*triangles$/,
		/^Saule pleureur.*triangles$/,
		/^Jeune saule.*triangles$/,
		/^Chardon(?! monté).*triangles$/,
		/^Chardon monté en graine.*triangles$/,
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
	// The list counts the model file (115,147 triangles); the preview also loads the generated hammered helmet that
	// addGeneratedHelmets seats on every average-outfit figure (figure-helmets.ts), and that file holds 2,873.
	const listed = Number(
		(await rows.filter({ hasText: "Homme moyen" }).textContent())
			?.match(/([\d\s\u00a0\u202f]+)\s*triangles/)?.[1]
			?.replace(/\D/g, ""),
	);
	expect(listed).toBeGreaterThan(0);
	expect(triangles - listed).toBe(2873);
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

test("picks the face, hair and beard in the Face tab, kept across the Equipment tab", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto("/?viewer=1&lang=fr");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
	await expect(page.getByRole("tab")).toHaveText([
		"Animation",
		"Proportions",
		"Visage",
	]);
	await mouseClick(page, page.getByRole("tab", { name: "Visage" }));
	const first = await canvas.getAttribute("data-hair");
	expect(first).toBeTruthy();
	const hair = page.getByRole("group", { name: "Coiffure", exact: true });
	await mouseClick(
		page,
		hair.getByRole("button", { name: "Valeur suivante pour Coiffure" }),
	);
	await expect(hair).toContainText("Style 2");
	await expect(canvas).not.toHaveAttribute("data-hair", first ?? "");
	const chosen = await canvas.getAttribute("data-hair");
	expect(chosen).toBeTruthy();

	await mouseClick(
		page,
		page.getByRole("button", { name: "Équipement", exact: true }),
	);
	await expect(page.getByRole("tab", { name: "Visage" })).toHaveCount(0);
	await expect(page.locator(".kf-models__slot").first()).toBeVisible();
	await expect(page.getByText("Coiffure")).toHaveCount(0);
	// A helmet still hides the hair, and taking it off shows the chosen style again.
	const helmet = page.locator("fieldset", { hasText: "Casque" });
	await mouseClick(page, helmet.getByRole("radio", { name: "Casque" }));
	await expect(canvas).toHaveAttribute("data-hair", "");
	await mouseClick(page, helmet.getByRole("radio", { name: "Aucune" }));
	await expect(canvas).toHaveAttribute("data-hair", chosen ?? "");

	await mouseClick(
		page,
		page.getByRole("button", { name: "Modèles", exact: true }),
	);
	await mouseClick(page, page.getByRole("tab", { name: "Visage" }));
	await expect(hair).toContainText("Style 2");
	await expect(canvas).toHaveAttribute("data-hair", chosen ?? "");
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

test("captures the Studio in both themes at 1440px", async ({ page }) => {
	const viewport = { width: 1440, height: 900 };
	await page.setViewportSize(viewport);
	await page.goto("/?viewer=1&lang=fr&theme=parchment");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	// Initial model, animation metadata and model selection are independent of the UI theme.
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
	await expect(page.locator(".kf-models__rows")).toContainText(
		/\d+ animations/,
	);
	await mouseClick(
		page,
		page.getByText("Homme moyen, vêtements séparés", { exact: true }).first(),
	);
	await expect(canvas).toHaveAttribute("data-model", "man-average-outfit");
	await mouseClick(page, page.getByRole("button", { name: "Équipement" }));
	for (const theme of pageThemes) {
		await setPageTheme(page, theme);
		await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
		await expect(page.locator(".kf-models__slot").first()).toBeVisible();
		expect(
			await page.locator(".kf-models").evaluate((root) => root.scrollWidth),
		).toBe(viewport.width);
		await captureTheme(page, theme, {
			path: `.jarvis-artifacts/studio-${viewport.width}x${viewport.height}-${theme}.png`,
		});
	}
});

test("lists the game's objects and shows each with the region's own model", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await page.goto("/?viewer=1&lang=fr&theme=parchment");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	// The catalog, model IDs and measured triangle counts are independent of the UI theme.
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
	await mouseClick(page, page.getByRole("button", { name: "Objets" }));
	const rows = page.locator(".kf-models__row");
	await expect(rows).toHaveCount(16);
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
	for (const theme of pageThemes) {
		if (theme === "dusk")
			await mouseClick(
				page,
				page.getByRole("button", { name: "Valeur suivante pour Thème" }),
			);
		await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
		await expect(canvas).toBeVisible();
		await captureTheme(page, theme, {
			path: `.jarvis-artifacts/studio-objects-1366x768-${theme}.png`,
		});
	}
});

test("lists the huts, posts and hearths of the places in Buildings", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await page.goto("/?viewer=1&lang=fr&theme=parchment");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	await expect(canvas).toHaveAttribute("data-model", "woman-average-outfit");
	await mouseClick(page, page.getByRole("button", { name: "Bâtiments" }));
	const rows = page.locator(".kf-models__row");
	await expect(rows).toHaveCount(3);
	for (const [name, id] of [
		["Hutte", "place-hut"],
		["Poteau de palissade", "place-post"],
		["Cercle de foyer", "place-hearth"],
	]) {
		await mouseClick(page, rows.filter({ hasText: name }));
		await expect(canvas).toHaveAttribute("data-model", id as string);
		await expect(rows.filter({ hasText: name })).toContainText(/\d+ triangles/);
	}
	await captureTheme(page, "parchment", {
		path: ".jarvis-artifacts/studio-places-1366x768-parchment.png",
	});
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

test("keeps the Studio library frame and search in place while scrolling", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 768 });
	await page.goto("/?viewer=1&lang=fr&theme=parchment");
	const rail = page.getByRole("navigation", { name: "Catégories de modèles" });
	const characters = rail.getByRole("button", { name: "Personnages" });
	await expect(characters).toBeVisible();
	expect(
		await characters.evaluate((button) => {
			const text = Array.from(button.childNodes).find(
				(node) => node.nodeType === Node.TEXT_NODE,
			);
			if (!text) return 0;
			const range = document.createRange();
			range.selectNodeContents(text);
			return range.getClientRects().length;
		}),
	).toBe(1);

	await rail.getByRole("button", { name: "Flore" }).click();
	const library = page.locator(".kf-models__library");
	const search = page.getByRole("searchbox", { name: "Chercher un modèle" });
	const rows = library.locator(".kf-models__rows");
	await expect(rows.getByRole("button").last()).toHaveText(/^Salicorne grise/);
	expect(
		await rows
			.getByRole("button")
			.evaluateAll((buttons) =>
				buttons.every((button) => button.scrollHeight <= button.clientHeight),
			),
	).toBe(true);
	const frameBefore = await library.boundingBox();
	const searchBefore = await search.boundingBox();
	await rows.evaluate((list) => {
		list.scrollTop = list.scrollHeight;
	});
	expect(await rows.evaluate((list) => list.scrollTop)).toBeGreaterThan(0);
	expect(await library.evaluate((panel) => panel.scrollTop)).toBe(0);
	expect(await library.boundingBox()).toEqual(frameBefore);
	expect(await search.boundingBox()).toEqual(searchBefore);
	await search.fill("fougère");
	await expect(rows.getByRole("button")).toHaveCount(1);
});
