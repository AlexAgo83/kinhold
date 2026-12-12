import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";
import { holdRight } from "./region-pointer";

test.describe.configure({ timeout: 180_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({
	locale: "fr-CA",
	viewport: { width: 960, height: 650 },
	reducedMotion: "reduce",
});

type Point = { x: number; y: number };
type ClockSample = { elapsed: number };

async function click(
	page: Page,
	locator: Locator,
	options?: { clickCount?: number },
) {
	const bounds = await locator.boundingBox();
	if (!bounds) throw new Error("Missing control bounds");
	await page.mouse.click(
		bounds.x + bounds.width / 2,
		bounds.y + bounds.height / 2,
		options,
	);
}

async function read<T>(locator: Locator, attribute: string): Promise<T> {
	const value = await locator.getAttribute(attribute);
	if (!value) throw new Error(`Missing ${attribute}`);
	return JSON.parse(value);
}

function distance(a: Point, b: Point) {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

async function openSettings(page: Page) {
	// In game, settings sit in the pause dialog behind the Menu button.
	const menu = page.getByRole("button", { name: /^Menu/ });
	if (await menu.count()) await click(page, menu);
	await click(
		page,
		page.getByRole("button", { name: "Réglages", exact: true }),
	);
	return page.getByRole("dialog", { name: "Réglages" });
}

async function closeGameSettings(page: Page, dialog: Locator) {
	await click(
		page,
		dialog.getByRole("button", { name: "Fermer", exact: true }),
	);
	await page.keyboard.press("Escape");
	await expect(page.locator(".kf-pause[open]")).toBeHidden();
}

async function step(dialog: Locator, label: string, next = true) {
	await dialog
		.getByRole("button", {
			name: `Valeur ${next ? "suivante" : "précédente"} pour ${label}`,
			exact: true,
		})
		.click();
}

async function start(
	page: Page,
	{ showcaseHud = false, companions = false } = {},
) {
	await installRegionClock(page, { companions });
	await page.goto("/");
	const settings = await openSettings(page);
	await setLowQuality(settings);
	if (showcaseHud) {
		await step(settings, "Panneau de performance");
		await step(settings, "Thème");
	}
	await click(
		page,
		settings.getByRole("button", { name: "Fermer", exact: true }),
	);
	await click(
		page,
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	);
	const name = page.getByRole("textbox", { name: "Nom", exact: true });
	await expect(name).toBeFocused();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.insertText("Maëlle");
	await expect(name).toHaveValue("Maëlle");
	await expect(page.locator(".kf-loading")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	return canvas;
}

async function capture(page: Page, theme: string, subject = "hud") {
	const viewport = page.viewportSize();
	if (!viewport) throw new Error("Missing viewport");
	await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
	await page.screenshot({
		path: `.jarvis-artifacts/${subject}-${viewport.width}x${viewport.height}-${theme}.png`,
		animations: "disabled",
	});
}

async function assertNoOverlap(panels: readonly Locator[]) {
	const bounds = await Promise.all(panels.map((panel) => panel.boundingBox()));
	for (const [index, a] of bounds.entries()) {
		if (!a) throw new Error("Missing HUD panel bounds");
		for (const b of bounds.slice(index + 1)) {
			if (!b) throw new Error("Missing HUD panel bounds");
			const intersects =
				a.x < b.x + b.width &&
				b.x < a.x + a.width &&
				a.y < b.y + b.height &&
				b.y < a.y + a.height;
			expect(intersects).toBe(false);
		}
	}
}

test("runs the HUD clock and follows the squad", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	const canvas = await start(page);
	const speeds = page.getByRole("group", { name: "Vitesse du jeu" });
	const time = page.locator(".kf-base-time");
	const clock = time.locator(".kf-base-clock");
	const portrait = page.locator("button.kf-base-chip");
	const attach = page.getByRole("button", { name: "Suivre", exact: true });
	const player = () =>
		read<{ marker: Point; position: Point; destination?: Point }>(
			canvas,
			"data-player",
		);
	const camera = () =>
		read<{ target: Point; distance: number; pitch: number; yaw: number }>(
			canvas,
			"data-camera",
		);

	// The worst body part shows once: a new character starts with the left arm at 34 %, which the card
	// names in its wound tag and the roster tile's bar carries in its label and tooltip; the card keeps no
	// second bar under its portrait.
	await expect(portrait.locator(".kf-base-wound")).toHaveText(
		"◆ Bras gauche 34 %",
	);
	await expect(portrait.getByRole("meter", { name: "Santé" })).toHaveCount(0);
	const worst = page
		.locator(".kf-company__tile")
		.first()
		.getByRole("img", { name: "Pire blessure : Bras gauche, 34 %" });
	await expect(worst).toHaveAttribute(
		"title",
		"Pire blessure : Bras gauche, 34 %",
	);
	await expect(worst.locator("span")).toHaveAttribute(
		"data-health",
		"critical",
	);

	await test.step("F1 to F3 run the same clock at their respective rates", async () => {
		const sample = () => read<ClockSample>(time, "data-clock-sample");
		await expect(clock).toHaveText("Jour 1, 10 h");
		for (const speed of [1, 2, 3]) {
			await page.keyboard.press(`F${speed}`);
			await expect(
				speeds.getByRole("button", { name: `×${speed}`, exact: true }),
			).toHaveAttribute("aria-pressed", "true");
			const before = await sample();
			await stepRegionClock(page, 60_000);
			expect((await sample()).elapsed - before.elapsed).toBe(20_000 * speed);
		}
		await expect(clock).toHaveAttribute("data-hour", "16");
		// 0 is the tenth tile now and no longer pauses; Backquote and Space do.
		await page.keyboard.press("0");
		await expect(
			speeds.getByRole("button", { name: "×3", exact: true }),
		).toHaveAttribute("aria-pressed", "true");
		await page.keyboard.press("Backquote");
		await expect(
			speeds.getByRole("button", { name: "Reprendre" }),
		).toHaveAttribute("aria-pressed", "true");
		const beforePause = await sample();
		await stepRegionClock(page, 60_000);
		expect((await sample()).elapsed).toBe(beforePause.elapsed);
		await page.keyboard.press("F1");
		const value = speeds.getByRole("button", { name: "×1", exact: true });
		await click(page, value);
		await page.keyboard.press("ArrowRight");
		await expect(
			speeds.getByRole("button", { name: "×2", exact: true }),
		).toHaveAttribute("aria-pressed", "true");
		await page.keyboard.press("F4");
		const fastest = speeds.getByRole("button", { name: "×10", exact: true });
		await expect(fastest).toHaveAttribute("aria-pressed", "true");
		const beforeFast = await sample();
		await stepRegionClock(page, 300);
		expect((await sample()).elapsed - beforeFast.elapsed).toBe(1_000);
		const next = speeds.getByRole("button", { name: /Valeur suivante/ });
		const previous = speeds.getByRole("button", { name: /Valeur précédente/ });
		for (const label of ["Reprendre", "×1", "×2", "×3", "×10", "Reprendre"]) {
			await next.click();
			await expect(
				speeds.getByRole("button", { name: label, exact: true }),
			).toHaveAttribute("aria-pressed", "true");
		}
		await previous.click();
		await expect(fastest).toHaveAttribute("aria-pressed", "true");
		await page.keyboard.press("F2");
	});

	await test.step("F attaches, movement is followed, and dragging detaches", async () => {
		await click(page, portrait);
		await expect(portrait).toHaveAttribute("aria-pressed", "true");
		// A fed, rested member's morale settles near 70, the line between calm and steady.
		await expect(portrait).toHaveAttribute("data-mind", /^(?:calm|steady)$/);
		await page.keyboard.press("f");
		await expect(attach).toHaveAttribute("aria-pressed", "true");
		await page.keyboard.press("F3");
		const start = await player();
		const before = await camera();
		await page.mouse.click(start.marker.x + 90, start.marker.y - 20, {
			button: "right",
		});
		await expect.poll(async () => (await player()).destination).toBeDefined();
		await stepRegionClock(page, 1_500);
		await expect
			.poll(async () => distance((await player()).position, start.position))
			.toBeGreaterThan(0.4);
		await expect
			.poll(async () =>
				distance((await player()).position, (await camera()).target),
			)
			.toBeLessThan(0.1);
		await page.keyboard.press("Backquote");
		expect((await camera()).pitch).toBe(before.pitch);
		expect((await camera()).distance).toBe(before.distance);
		await page.mouse.move(800, 420);
		await page.mouse.down({ button: "right" });
		await page.mouse.move(850, 450, { steps: 3 });
		await page.mouse.up({ button: "right" });
		await expect(attach).toHaveAttribute("aria-pressed", "false");
		await page.keyboard.press("f");
		await page.keyboard.down("ArrowLeft");
		await expect(attach).toHaveAttribute("aria-pressed", "false");
		await page.keyboard.up("ArrowLeft");
		await click(
			page,
			page.getByRole("button", { name: "Orienter vers le nord" }),
		);
		await expect.poll(async () => (await camera()).yaw).toBeCloseTo(0);
		await click(
			page,
			page.getByRole("button", { name: "Recentrer", exact: true }),
		);
		await expect
			.poll(async () =>
				distance((await player()).position, (await camera()).target),
			)
			.toBeLessThan(0.1);
	});
	expect(errors).toEqual([]);
});

// Each test enters the region cold under SwiftShader: two halves keep each one well inside its budget.
test("opens the chest from the world and dismisses it", async ({ page }) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	const canvas = await start(page, { showcaseHud: true });
	const journal = page.locator(".kf-hud-journal");
	const camera = () =>
		read<{ target: Point; distance: number; yaw: number }>(
			canvas,
			"data-camera",
		);
	const chest = async () => {
		const loot = await read<(Point & { id: string; position: Point })[]>(
			canvas,
			"data-loot",
		);
		const found = loot.find(({ id }) => id === "mill-chest");
		if (!found) throw new Error("Missing mill chest");
		return found;
	};

	await page.keyboard.press("Backquote");
	await click(
		page,
		page.getByRole("button", { name: "Orienter vers le nord" }),
	);
	await expect.poll(async () => (await camera()).yaw).toBeCloseTo(0);

	await test.step("the chest opens from the world, Escape and outside clicks dismiss it", async () => {
		// Zoom out so the chest clears the order bar.
		await page.mouse.move(480, 325);
		// The camera starts closer than it did: this reaches the same 40 m and more. Every wheel notch scales the
		// distance by exp(0.0015 * delta) (ford-camera.ts), so the later zoom in is read against where it started.
		const start = (await camera()).distance;
		await page.mouse.wheel(0, 800);
		await expect
			.poll(async () => (await camera()).distance)
			.toBeGreaterThan(40);
		const menu = page.getByRole("region", { name: "Coffre du moulin" });
		const openChest = async () => holdRight(page, await chest(), menu);
		await openChest();
		await expect(menu).toBeVisible();
		for (const name of ["Ouvrir", "Fouiller", "Porter", "Examiner"])
			await expect(
				menu.getByRole("button", { name: new RegExp(name) }),
			).toBeVisible();
		await expect(menu.getByText("action par défaut")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(menu).toBeHidden();
		await openChest();
		await page.mouse.click(410, 260);
		await expect(menu).toBeHidden();
		await openChest();
		await click(page, menu.getByRole("button", { name: "Examiner" }));
		await expect(journal).toContainText("serrure en fer");
		await click(page, journal.getByRole("button", { name: /serrure en fer/ }));
		const { position } = await chest();
		await expect.poll(async () => (await camera()).target).toEqual(position);
		await page.mouse.move(480, 325);
		await page.mouse.wheel(0, -480);
		await expect
			.poll(async () => (await camera()).distance)
			.toBeCloseTo(start * Math.exp(0.0015 * (800 - 480)), 1);
	});

	expect(errors).toEqual([]);
});

test("queues waypoints and lays out the HUD panels in both themes", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	const canvas = await start(page, { showcaseHud: true, companions: true });
	const portrait = page.locator("button.kf-base-chip");
	const journal = page.locator(".kf-hud-journal");
	const orders = page.getByRole("toolbar");
	const company = page.getByRole("group", { name: /^Compagnie/ });
	const performance = page.locator(".kf-hud-performance");
	const player = () =>
		read<{ marker: Point; position: Point }>(canvas, "data-player");
	const camera = () =>
		read<{ target: Point; distance: number; yaw: number }>(
			canvas,
			"data-camera",
		);

	await page.keyboard.press("Backquote");
	await click(
		page,
		page.getByRole("button", { name: "Orienter vers le nord" }),
	);
	await expect.poll(async () => (await camera()).yaw).toBeCloseTo(0);

	await test.step("two Shift right-clicks draw numbered dots and keep the bottom panels separate", async () => {
		await click(page, portrait, { clickCount: 2 });
		await expect
			.poll(async () => (await camera()).target)
			.toEqual((await player()).position);
		await expect(portrait).toHaveAttribute("aria-pressed", "true");
		const { marker } = await player();
		await page.keyboard.down("Shift");
		await page.mouse.click(marker.x + 94, marker.y - 45, { button: "right" });
		await page.mouse.click(marker.x + 132, marker.y + 10, { button: "right" });
		await page.keyboard.up("Shift");
		const dots = page.locator(".kf-hud-waypoint");
		await expect(dots).toHaveText(["1", "2"]);
		const route = page
			.locator('.kf-hud-waypoints g[opacity="1"] path')
			.last();
		await expect(route).toHaveAttribute("d", /^M[^LM]+L[^LM]+L[^LM]+$/);
		await expect(route).toHaveAttribute("stroke-dasharray", "0.1 17");
		await expect(performance).toContainText(/Médiane .* ms · p95 .* ms/);
		await expect(performance).toContainText(/CPU .* ms · GPU/);
		await expect(performance.getByRole("rowheader")).toHaveText([
			"Terrain",
			"Herbe",
			"Arbres",
			"Flore",
			"Personnages et animation",
			"Ombres",
			"Post-traitement",
			"Chargement des tuiles",
		]);
		await page.setViewportSize({ width: 1440, height: 900 });
		await capture(page, "parchment");
		await page.setViewportSize({ width: 1366, height: 768 });
		await assertNoOverlap([portrait, orders, company, journal]);
	});

	const waypoints = page.locator(".kf-hud-waypoints");
	await test.step("a group move draws two fainter routes below the lead route, a bubble at each end", async () => {
		await page.keyboard.press("Control+a");
		await expect(company.locator('[aria-pressed="true"]')).toHaveCount(3);
		const { marker } = await player();
		await page.mouse.click(marker.x + 123, marker.y + 55, { button: "right" });
		const routes = waypoints.locator("svg g");
		await expect(routes).toHaveCount(3);
		await expect(waypoints.locator('g[opacity="0.55"]')).toHaveCount(2);
		await expect(routes.last()).toHaveAttribute("opacity", "0.6");
		await expect(waypoints.locator(".kf-hud-waypoint")).toHaveText([
			"1",
			"1",
			"1",
		]);
	});
	const performanceSettings = await openSettings(page);
	await step(performanceSettings, "Panneau de performance");
	await closeGameSettings(page, performanceSettings);
	await expect(performance).toBeHidden();

	const captureOrders = async (theme: string) => {
		for (const viewport of [
			{ width: 1366, height: 768 },
			{ width: 375, height: 812 },
		]) {
			await page.setViewportSize(viewport);
			// Wait for the camera projection to use the resized viewport.
			await expect
				.poll(async () => (await player()).marker.x)
				.toBeCloseTo(viewport.width / 2, 0);
			await capture(page, theme, "move-orders");
		}
		await page.setViewportSize({ width: 1366, height: 768 });
	};
	await captureOrders("parchment");
	const settings = await openSettings(page);
	await step(settings, "Thème");
	await closeGameSettings(page, settings);
	await captureOrders("dusk");
	await capture(page, "dusk");
	await page.setViewportSize({ width: 1440, height: 900 });
	await capture(page, "dusk");
	expect(errors).toEqual([]);
});

test("pauses with the game state, lists saves and opens settings beside the menu", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1366, height: 768 });
	await start(page);
	await click(page, page.getByRole("button", { name: /^Menu/ }));
	const pause = page.locator(".kf-pause[open]");
	await expect(pause).toContainText("Jour 1, 10 h, Thistlewake");
	await expect(pause).toContainText("Pas encore sauvegardée");
	await click(page, pause.getByRole("button", { name: "Sauvegarder" }));
	await expect(pause).toContainText("Partie sauvegardée");
	// The next opening reads the new save time.
	await page.keyboard.press("Escape");
	await expect(pause).toBeHidden();
	await click(page, page.getByRole("button", { name: /^Menu/ }));
	await expect(pause).toContainText(/Sauvegardée /);
	// The load list is the main menu's: one row for the save just made.
	await click(
		page,
		pause.getByRole("button", { name: "Charger une partie", exact: true }),
	);
	const saves = page.getByRole("dialog", { name: "Charger une partie" });
	await expect(saves.getByRole("navigation").getByRole("link")).toHaveCount(1);
	await click(
		page,
		saves.getByRole("button", { name: "Retour à l'accueil", exact: true }),
	);
	await expect(saves).toBeHidden();
	// The settings open next to the menu, which stays in view.
	await click(
		page,
		pause.getByRole("button", { name: "Réglages", exact: true }),
	);
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await expect(settings).toBeVisible();
	const menuBox = await pause.boundingBox();
	const settingsBox = await settings.boundingBox();
	if (!menuBox || !settingsBox) throw new Error("Missing dialog bounds");
	expect(settingsBox.x).toBeGreaterThanOrEqual(menuBox.x + menuBox.width);
	expect(settingsBox.x + settingsBox.width).toBeLessThanOrEqual(1366);
	await page.screenshot({ path: ".jarvis-artifacts/pause-1366.png" });
});
