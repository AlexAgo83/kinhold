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

// One cold region entry under software WebGL, then real mouse and keys: the whole bottom band in one pass.
test.describe.configure({ timeout: 360_000 });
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
	await installRegionClock(page);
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
		card: page.locator("button.kf-base-chip"),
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

	await test.step("a short right click goes there, a held one opens the menu without moving, a drag moves the camera", async () => {
		const menu = page.getByRole("menu", { name: "Actions" });
		const camera = () => canvas.getAttribute("data-camera");
		const { marker } = await player();
		await page.keyboard.press("x");
		await page.mouse.click(marker.x - 150, marker.y + 60, { button: "right" });
		await expect(menu).toBeHidden();
		await expect.poll(async () => (await player()).destination).toBeDefined();
		const goal = (await player()).destination;
		await holdRight(page, { x: marker.x + 200, y: marker.y + 90 }, menu);
		await expect(menu).toBeVisible();
		expect((await player()).destination).toEqual(goal);
		await page.keyboard.press("Escape");
		await expect(menu).toBeHidden();
		const view = await camera();
		await page.mouse.move(marker.x + 100, marker.y - 80);
		await page.mouse.down({ button: "right" });
		await page.mouse.move(marker.x + 190, marker.y - 60, { steps: 6 });
		await page.mouse.up({ button: "right" });
		// Whether a drag opens no menu is proved with the exact timing in the input unit test: a starved
		// software-GL page can hold the press past 350 ms before the first move reaches it.
		expect((await player()).destination).toEqual(goal);
		await expect.poll(camera).not.toBe(view);
		if (await menu.isVisible()) await page.keyboard.press("Escape");
		await expect(menu).toBeHidden();
	});

	await test.step("a held right press on the ground opens the menu: arrows and Enter pick, Escape closes", async () => {
		const { marker } = await player();
		const menu = page.getByRole("menu", { name: "Actions" });
		const spot = { x: marker.x - 120, y: marker.y + 40 };
		await holdRight(page, spot, menu);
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
		await holdRight(page, spot, menu);
		await page.keyboard.press("ArrowDown");
		await page.keyboard.press("ArrowDown");
		await page.keyboard.press("Enter");
		await expect(menu).toBeHidden();
		await expect(card).toContainText("bois");
		await holdRight(page, spot, menu);
		await page.mouse.click(marker.x + 200, marker.y - 160);
		await expect(menu).toBeHidden();
		// The buttons are real: a mouse click on a row picks it, and the next hold elsewhere moves the menu.
		// The click that closed the menu also cleared the selection: key 1 brings the character back.
		await page.keyboard.press("1");
		await expect(tile).toHaveAttribute("aria-pressed", "true");
		await holdRight(page, spot, menu);
		await click(page, menu.getByRole("menuitem", { name: /^Travailler/ }));
		await expect(menu).toBeHidden();
		await expect(card).toContainText("travail");
		await holdRight(page, spot, menu);
		await holdRight(page, { x: marker.x + 260, y: marker.y - 100 }, menu);
		await page.keyboard.press("Escape");
	});

	await test.step("a held right press on the chest opens its menu and Examiner writes to the journal", async () => {
		const chest = (await loot()).find(({ id }) => id === "mill-chest");
		if (!chest) throw new Error("Missing the mill chest");
		const menu = page.getByRole("region", { name: "Coffre du moulin" });
		await holdRight(page, chest, menu);
		await click(page, menu.getByRole("button", { name: /Examiner/ }));
		await expect(menu).toBeHidden();
		await expect(journal).toContainText("serrure en fer");
	});

	expect(errors).toEqual([]);
});
