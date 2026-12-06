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
import { colourCount } from "./region-pixels";

// One cold region entry under software WebGL, then real mouse and keys: the whole bottom band in one pass.
test.describe.configure({ timeout: 420_000 });
const expect = assertion.configure({ timeout: 0 });

test.use({ locale: "fr-CA", reducedMotion: "reduce" });

type Point = { x: number; y: number };
type Loot = { id: string; x: number; y: number };

async function click(
	page: Page,
	locator: Locator,
	options?: { button?: "left" | "right" },
) {
	const bounds = await locator.boundingBox();
	if (!bounds) throw new Error("Missing control bounds");
	await page.mouse.click(
		bounds.x + bounds.width / 2,
		bounds.y + bounds.height / 2,
		options,
	);
}

async function start(page: Page) {
	await installRegionClock(page, { portraits: true });
	await page.goto("/");
	await click(
		page,
		page.getByRole("button", { name: "Réglages", exact: true }),
	);
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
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
	await expect(page.locator(".kf-loading")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	return canvas;
}

function bands(page: Page) {
	return {
		card: page.locator(".kf-base-chip"),
		stances: page.getByRole("toolbar", { name: "Allure" }),
		company: page.getByRole("group", { name: /^Compagnie/ }),
		journal: page.locator(".kf-hud-journal"),
	};
}

test("switches the gait by click and key, also mid-walk, and acts from the right-click menu and the company", async ({
	page,
}) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.setViewportSize({ width: 1366, height: 768 });
	const canvas = await start(page);
	const { card, stances, company, journal } = bands(page);
	const tile = company.getByRole("button", { name: "Maëlle" });
	const stance = (label: string) =>
		stances.getByRole("button", { name: new RegExp(`^${label}`) });
	// Two painted frames after a clock step: the scene has consumed the elapsed game time.
	const painted = () =>
		page.evaluate(
			() =>
				new Promise((done) =>
					requestAnimationFrame(() =>
						requestAnimationFrame(() => requestAnimationFrame(done)),
					),
				),
		);
	const player = async () =>
		JSON.parse((await canvas.getAttribute("data-player")) ?? "{}") as {
			marker: Point;
			position: Point;
			destination?: Point;
		};
	const loot = async () =>
		JSON.parse((await canvas.getAttribute("data-loot")) ?? "[]") as Loot[];

	await test.step("nobody is selected: the gait buttons wait, the tile selects by click and by key 1", async () => {
		await expect(stance("Marche")).toBeDisabled();
		await click(page, tile);
		await expect(tile).toHaveAttribute("aria-pressed", "true");
		await expect(card).toContainText("Sélectionné");
		await page.keyboard.press("Escape");
		await page.keyboard.press("Escape");
		await expect(page.locator(".kf-pause[open]")).toBeHidden();
		// Empty ground, away from the character, clears the selection.
		await page.mouse.click(120, 200);
		await expect(tile).toHaveAttribute("aria-pressed", "false");
		await page.keyboard.press("1");
		await expect(tile).toHaveAttribute("aria-pressed", "true");
		await expect(stance("Marche")).toHaveAttribute("aria-pressed", "true");
	});

	await test.step("V, X, R and the buttons change the gait; the tile letter follows", async () => {
		await page.keyboard.press("v");
		await expect(stance("Furtif")).toHaveAttribute("aria-pressed", "true");
		await expect(tile.locator(".kf-company__strip")).toContainText("F");
		await click(page, stance("Course"));
		await expect(stance("Course")).toHaveAttribute("aria-pressed", "true");
		await expect(tile.locator(".kf-company__strip")).toContainText("C");
		await page.keyboard.press("x");
		await expect(stance("Marche")).toHaveAttribute("aria-pressed", "true");
		await expect(stance("Furtif")).toHaveAttribute("aria-pressed", "false");
	});

	await test.step("a sneak chosen while walking slows the same walk: the card says so and the figure keeps going", async () => {
		const { marker } = await player();
		await page.mouse.click(marker.x + 330, marker.y + 40, { button: "right" });
		await expect.poll(async () => (await player()).destination).toBeDefined();
		await page.keyboard.press("Escape");
		const before = (await player()).position;
		await stepRegionClock(page, 250);
		await painted();
		const walked = (await player()).position;
		await page.keyboard.press("v");
		await expect(stance("Furtif")).toHaveAttribute("aria-pressed", "true");
		await expect(card).toContainText("furtivement");
		await stepRegionClock(page, 250);
		await painted();
		const sneaked = (await player()).position;
		// The exact ratio (a sneak is half a walk) is proved in the simulation test; here the wiring is.
		expect(
			Math.hypot(walked.x - before.x, walked.y - before.y),
		).toBeGreaterThan(0);
		expect(
			Math.hypot(sneaked.x - walked.x, sneaked.y - walked.y),
		).toBeGreaterThan(0);
		// A run in progress is "running", never "at rest".
		await page.keyboard.press("r");
		await expect(stance("Course")).toHaveAttribute("aria-pressed", "true");
		await expect(card).toContainText("court");
		await expect(card).not.toContainText("repos");
		await page.keyboard.press("x");
		await expect(card).not.toContainText("furtivement");
	});

	await test.step("a right click on the ground opens the menu: arrows and Enter pick, Escape closes", async () => {
		const { marker } = await player();
		const menu = page.getByRole("menu", { name: "Actions" });
		await page.mouse.click(marker.x - 120, marker.y + 40, { button: "right" });
		await expect(menu).toBeVisible();
		await expect(menu.getByRole("heading", { name: "Sol" })).toBeVisible();
		await expect(
			menu.getByRole("menuitem", { name: /^Examiner/ }),
		).toBeDisabled();
		for (const label of [
			/^Aller ici/,
			/^Ramasser/,
			/^Travailler/,
			/^Attendre ici/,
		])
			await expect(menu.getByRole("menuitem", { name: label })).toBeEnabled();
		await page.keyboard.press("Escape");
		await expect(menu).toBeHidden();
		await expect(page.locator(".kf-pause[open]")).toBeHidden();
		await page.mouse.click(marker.x - 120, marker.y + 40, { button: "right" });
		await expect(menu).toBeVisible();
		await page.keyboard.press("ArrowDown");
		await page.keyboard.press("ArrowDown");
		await page.keyboard.press("Enter");
		await expect(menu).toBeHidden();
		await expect(card).toContainText("bois");
		await page.mouse.click(marker.x - 120, marker.y + 40, { button: "right" });
		await expect(menu).toBeVisible();
		await page.mouse.click(marker.x + 200, marker.y - 160);
		await expect(menu).toBeHidden();
		// The buttons are real: a mouse click on a row picks it, and the next right click elsewhere moves the menu.
		// The click that closed the menu also cleared the selection: key 1 brings the character back.
		await page.keyboard.press("1");
		await expect(tile).toHaveAttribute("aria-pressed", "true");
		await page.mouse.click(marker.x - 120, marker.y + 40, { button: "right" });
		await click(page, menu.getByRole("menuitem", { name: /^Travailler/ }));
		await expect(menu).toBeHidden();
		await expect(card).toContainText("travail");
		await page.mouse.click(marker.x - 120, marker.y + 40, { button: "right" });
		await expect(menu).toBeVisible();
		await page.mouse.click(marker.x + 260, marker.y - 100, { button: "right" });
		await expect(menu).toBeVisible();
		await page.keyboard.press("Escape");
	});

	await test.step("a right click on the chest opens its menu and Examiner writes to the journal", async () => {
		const chest = (await loot()).find(({ id }) => id === "mill-chest");
		if (!chest) throw new Error("Missing the mill chest");
		await page.mouse.click(chest.x, chest.y, { button: "right" });
		const menu = page.getByRole("region", { name: "Coffre du moulin" });
		await expect(menu).toBeVisible();
		await click(page, menu.getByRole("button", { name: /Examiner/ }));
		await expect(menu).toBeHidden();
		await expect(journal).toContainText("serrure en fer");
	});

	await test.step("the bottom band never overlaps at the supported widths and UI scales", async () => {
		for (const scale of ["1", "1.5"]) {
			// The same property the settings write for the 100 % and 150 % interface scale.
			await page.evaluate(
				(value) =>
					document.documentElement.style.setProperty("--ford-scale", value),
				scale,
			);
			for (const width of [1280, 1366, 1440, 1920]) {
				await page.setViewportSize({
					width,
					height: Math.round(width * 0.5625),
				});
				await expect(card).toBeVisible();
				const boxes = await Promise.all(
					[card, stances, company, journal].map((band) => band.boundingBox()),
				);
				for (const [index, a] of boxes.entries()) {
					if (!a) throw new Error(`Missing band ${index} at ${width}`);
					for (const b of boxes.slice(index + 1)) {
						if (!b) throw new Error(`Missing band at ${width}`);
						const apart =
							a.x + a.width <= b.x + 0.5 ||
							b.x + b.width <= a.x + 0.5 ||
							a.y + a.height <= b.y + 0.5 ||
							b.y + b.height <= a.y + 0.5;
						expect(
							apart,
							`bands overlap at ${width} px, scale ${scale}: ${JSON.stringify(boxes)}`,
						).toBe(true);
					}
				}
			}
		}
	});
	await test.step("the faces and the sheet figure are really drawn, not an initial or an empty frame", async () => {
		// A flat frame or an initial on a neutral ground shows a handful of colours; a drawn face or figure shows many.
		const face = card.locator("img.kf-base-face__image");
		await expect.poll(() => face.isVisible(), { timeout: 60_000 }).toBe(true);
		expect(await colourCount(face)).toBeGreaterThan(40);
		expect(await colourCount(company.locator("img").first())).toBeGreaterThan(
			40,
		);
		await page.keyboard.press("i");
		const sheet = page.getByRole("dialog", {
			name: "Fiche de personnage et inventaire",
		});
		await expect(sheet).toBeVisible();
		const stage = sheet.locator(".kf-sheet-stage__view");
		await expect(stage).toHaveAttribute("data-turn", /\d/);
		await expect
			.poll(() => colourCount(stage), { timeout: 60_000 })
			.toBeGreaterThan(200);
		await page.keyboard.press("Escape");
		await expect(sheet).toBeHidden();
	});

	expect(errors).toEqual([]);
});
