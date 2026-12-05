import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";

test.describe.configure({ timeout: 180_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({
	locale: "fr-CA",
	viewport: { width: 960, height: 650 },
	reducedMotion: "reduce",
});

type Point = { x: number; y: number };
type ClockSample = { elapsed: number; now: number };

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
	await click(
		page,
		page.getByRole("button", { name: "Réglages", exact: true }),
	);
	return page.getByRole("dialog", { name: "Réglages" });
}

async function step(page: Page, dialog: Locator, label: string, next = true) {
	await click(
		page,
		dialog.getByRole("button", {
			name: `Valeur ${next ? "suivante" : "précédente"} pour ${label}`,
			exact: true,
		}),
	);
}

async function start(page: Page, showcaseHud = false) {
	await page.goto("/");
	const settings = await openSettings(page);
	await step(page, settings, "Qualité", false);
	await step(page, settings, "Qualité", false);
	if (showcaseHud) {
		await step(page, settings, "Panneau de performance");
		await step(page, settings, "Thème");
	}
	// Keep the real WebGL scene affordable for software rendering in CI.
	await settings.getByText("Graphismes avancés", { exact: true }).click();
	await settings
		.getByLabel("Densité de la végétation (prochaine partie)")
		.press("Home");
	await settings.getByLabel("Échelle de résolution").press("Home");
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

async function capture(page: Page, theme: string) {
	const viewport = page.viewportSize();
	if (!viewport) throw new Error("Missing viewport");
	await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
	await page.screenshot({
		path: `.jarvis-artifacts/hud-${viewport.width}x${viewport.height}-${theme}.png`,
		animations: "disabled",
	});
}

async function assertNoOverlap(panels: readonly Locator[]) {
	for (const [index, panel] of panels.entries()) {
		const a = await panel.boundingBox();
		if (!a) throw new Error("Missing HUD panel bounds");
		for (const other of panels.slice(index + 1)) {
			const b = await other.boundingBox();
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
	const portrait = page.getByRole("button", { name: /^Maëlle/ });
	const attach = page.getByRole("button", { name: /Caméra attachée/ });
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

	await test.step("F1 to F3 run the same clock at their respective rates", async () => {
		const sample = () => read<ClockSample>(time, "data-clock-sample");
		async function rate(key: string, label: string) {
			await page.keyboard.press(key);
			await expect(
				speeds.getByRole("button", { name: label, exact: true }),
			).toHaveAttribute("aria-pressed", "true");
			// Compare two painted samples at this speed using the same interval on both clocks.
			const previous = await sample();
			await expect
				.poll(async () => (await sample()).now)
				.toBeGreaterThan(previous.now);
			const start = await sample();
			let end = start;
			await expect
				.poll(async () => {
					end = await sample();
					return end.now;
				})
				.toBeGreaterThan(start.now);
			return (end.elapsed - start.elapsed) / (end.now - start.now);
		}
		const base = await rate("F1", "×1");
		for (const speed of [2, 3]) {
			expect(
				Math.abs((await rate(`F${speed}`, `×${speed}`)) / base / speed - 1),
			).toBeLessThanOrEqual(0.15);
		}
		await page.keyboard.press("0");
		await expect(
			speeds.getByRole("button", { name: "Reprendre" }),
		).toHaveAttribute("aria-pressed", "true");
		const beforePause = await sample();
		await expect
			.poll(async () => (await sample()).now)
			.toBeGreaterThan(beforePause.now);
		const paused = await sample();
		await expect
			.poll(async () => (await sample()).now)
			.toBeGreaterThan(paused.now);
		expect((await sample()).elapsed).toBe(paused.elapsed);
		await page.keyboard.press("F1");
		const value = speeds.getByRole("button", { name: "×1", exact: true });
		await click(page, value);
		await page.keyboard.press("ArrowRight");
		await expect(
			speeds.getByRole("button", { name: "×2", exact: true }),
		).toHaveAttribute("aria-pressed", "true");
	});

	await test.step("F attaches, movement is followed, and dragging detaches", async () => {
		await click(page, portrait);
		await expect(portrait).toHaveAttribute("aria-pressed", "true");
		await expect(portrait).toContainText("calme");
		await expect(portrait.getByRole("meter")).toHaveAttribute("value", "100");
		await page.keyboard.press("f");
		await expect(attach).toHaveAttribute("aria-pressed", "true");
		await page.keyboard.press("F3");
		const start = await player();
		const before = await camera();
		await page.mouse.click(start.marker.x + 90, start.marker.y - 20, {
			button: "right",
		});
		await expect
			.poll(async () => distance((await player()).position, start.position))
			.toBeGreaterThan(0.4);
		await expect
			.poll(async () =>
				distance((await player()).position, (await camera()).target),
			)
			.toBeLessThan(0.1);
		await page.keyboard.press("0");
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

test("opens the chest, queues waypoints and lays out the HUD panels", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	const canvas = await start(page, true);
	const portrait = page.getByRole("button", { name: /^Maëlle/ });
	const journal = page.locator(".kf-hud-journal");
	const orders = page.getByRole("toolbar");
	const performance = page.locator(".kf-hud-performance");
	const player = () =>
		read<{ marker: Point; position: Point }>(canvas, "data-player");
	const camera = () =>
		read<{ target: Point; distance: number; yaw: number }>(
			canvas,
			"data-camera",
		);
	const chest = () => read<Point & { position: Point }>(canvas, "data-chest");

	await page.keyboard.press("0");
	await click(
		page,
		page.getByRole("button", { name: "Orienter vers le nord" }),
	);
	await expect.poll(async () => (await camera()).yaw).toBeCloseTo(0);

	await test.step("the chest opens from the world, Escape and outside clicks dismiss it", async () => {
		// Zoom out so the chest clears the order bar.
		await page.mouse.move(480, 325);
		await page.mouse.wheel(0, 480);
		await expect
			.poll(async () => (await camera()).distance)
			.toBeGreaterThan(40);
		const openChest = async () => {
			const point = await chest();
			await page.mouse.click(point.x, point.y, { button: "right" });
		};
		const menu = page.getByRole("region", { name: "Coffre du moulin" });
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
		await expect.poll(async () => (await camera()).distance).toBeCloseTo(22);
	});

	await test.step("two Shift right-clicks draw numbered dots and keep the bottom panels separate", async () => {
		await click(page, portrait, { clickCount: 2 });
		await expect
			.poll(async () => (await camera()).target)
			.toEqual((await player()).position);
		const { marker } = await player();
		await page.keyboard.down("Shift");
		await page.mouse.click(marker.x + 94, marker.y - 45, { button: "right" });
		await page.mouse.click(marker.x + 132, marker.y + 10, { button: "right" });
		await page.keyboard.up("Shift");
		const dots = page.locator(".kf-hud-waypoint");
		await expect(dots).toHaveText(["1", "2"]);
		await expect(page.locator(".kf-hud-waypoints line")).toHaveCount(2);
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
		await assertNoOverlap([portrait, orders, journal]);
	});

	await page.setViewportSize({ width: 375, height: 812 });
	await capture(page, "parchment");
	const settings = await openSettings(page);
	await step(page, settings, "Thème");
	await click(
		page,
		settings.getByRole("button", { name: "Fermer", exact: true }),
	);
	await capture(page, "dusk");
	await page.setViewportSize({ width: 1440, height: 900 });
	await capture(page, "dusk");
	const performanceSettings = await openSettings(page);
	await step(page, performanceSettings, "Panneau de performance");
	await click(
		page,
		performanceSettings.getByRole("button", { name: "Fermer", exact: true }),
	);
	await expect(performance).toBeHidden();
	expect(errors).toEqual([]);
});
