import { readFileSync } from "node:fs";
import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import {
	installRegionClock,
	loadFirstSave,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";

// The camp of residents played with real input: a new game, the camp seen, the evening fire and beds, a walk away and
// back with right clicks, a save loaded again and a dead resident staying dead. Captures are written only when
// KINFALL_CAPTURE_DIR names a folder. Run alone: `KINFALL_GPU=1 npx playwright test --no-deps --project=region
// tools/region-camp.browser.spec.ts`.
test.describe.configure({ timeout: 180_000 });
const expect = assertion.configure({ timeout: 60_000 });
test.use({ locale: "fr-CA", viewport: { width: 1366, height: 768 } });

/** A world seed that draws a camp of five residents (`campSizeOf` in `src/sim/resident-camp.ts`). */
const fiveSeed = 4;

type Point = { x: number; y: number };
type Seen = {
	name: number;
	index: number;
	doing: string;
	pose: string;
	hour: number;
	lit: boolean;
	dead: boolean;
	at: Point;
};
type Player = {
	position: Point;
	marker: Point;
	resident?: Point;
	/** The centre of every resident's body on the screen. */
	folk?: (Point & { index: number })[];
};

const read = async <T>(canvas: Locator, attribute: string, empty = "null") =>
	JSON.parse((await canvas.getAttribute(attribute)) || empty) as T;
const residents = (canvas: Locator) =>
	read<Seen[]>(canvas, "data-residents", "[]");
const player = (canvas: Locator) => read<Player>(canvas, "data-player");
const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** The French catalog, read as text: the tools project takes no JSON import. */
const french = JSON.parse(
	readFileSync("src/ui/catalogs/fr.json", "utf8"),
) as Record<string, string>;
const nameOf = (name: number) => french[`residentName${name}`] ?? "";

/** Runs the game clock `hours` forward in steps of at most a tenth of an hour, so what happens in between plays. */
async function pass(page: Page, hours: number) {
	for (let left = hours; left > 1e-6; left -= 0.1)
		await stepRegionClock(page, Math.min(0.1, left) * 60_000);
}

/** Runs the clock on until the first resident's hour (on a day's clock, 0 to 24) fits. */
async function until(
	page: Page,
	canvas: Locator,
	done: (first: Seen) => boolean,
) {
	for (let tries = 0; tries < 200; tries++) {
		const [first] = await residents(canvas);
		if (first && done(first)) return;
		await pass(page, 0.1);
	}
	throw new Error("The hour never came");
}

const shotsAt = process.env.KINFALL_CAPTURE_DIR;
async function shot(page: Page, name: string) {
	if (!shotsAt) return;
	await page.waitForTimeout(600);
	await page.screenshot({ path: `${shotsAt}/${name}-light.png` });
}

/** Opens the game on the low preset with a calm world, the seed pinned, at `hour`. */
async function newGame(page: Page, hour: number) {
	await installRegionClock(page, { calm: true, hour });
	await page.addInitScript((seed) => {
		const clock = window.kinfallTestClock as { worldSeed?: number } | undefined;
		if (clock) clock.worldSeed = seed;
	}, fiveSeed);
	await page.goto("/");
	await page.getByRole("button", { name: "Réglages", exact: true }).click();
	const settings = page.getByRole("dialog", { name: "Réglages" });
	await setLowQuality(settings);
	await settings.getByRole("button", { name: "Fermer", exact: true }).click();
	await page
		.getByRole("link", { name: "Nouvelle partie", exact: true })
		.click();
	await expect(page.locator(".kf-loading")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	return ready(page);
}

/** The canvas of a loaded game, with the camera drawn back so the camp is in view. */
async function ready(page: Page) {
	const canvas = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	if (await page.getByRole("button", { name: "Reprendre" }).isVisible())
		await page.keyboard.press("Space");
	await stepRegionClock(page, 3000);
	// Streaming finishes a moment after the first frame.
	await page.waitForTimeout(4000);
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, 900);
	await page.waitForTimeout(1500);
	return canvas;
}

/**
 * Saves from the real menu, then loads that save from the home menu the way a player does. `kill` is the one injection
 * of the spec: the stored resident with that index has its torso emptied between the two, as the unit tests do.
 */
async function saveAndLoad(page: Page, kill?: number) {
	await page.getByRole("button", { name: /^Menu/ }).click();
	const pause = page.locator(".kf-pause[open]");
	await pause.getByRole("button", { name: "Sauvegarder", exact: true }).click();
	await expect(
		pause.getByText("Partie sauvegardée", { exact: true }),
	).toBeVisible();
	if (kill !== undefined)
		await page.evaluate((index) => {
			const slots = JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]");
			for (const { save } of slots) {
				const list = save.session.residents as {
					index: number;
					profile: { health: { torso: number } };
				}[];
				const one = list.find((entry) => entry.index === index);
				if (one) one.profile.health.torso = 0;
			}
			localStorage.setItem("kinfall.saves", JSON.stringify(slots));
		}, kill);
	await page.goto("/");
	await loadFirstSave(page);
	return ready(page);
}

/** Orders the lead, by right clicks on the ground, until it is `within` metres of the goal (or farther than it). */
async function walkTo(
	page: Page,
	canvas: Locator,
	goal: Point,
	within: number,
	farther = false,
) {
	const follow = page.getByRole("button", { name: "Suivre", exact: true });
	if ((await follow.getAttribute("aria-pressed")) !== "true")
		await follow.click();
	for (let tries = 0; tries < 120; tries++) {
		const now = await player(canvas);
		const gap = away(now.position, goal);
		if (farther ? gap > within : gap < within) return;
		// Going farther means walking directly away from the point.
		const sign = farther ? -1 : 1;
		const dx = (goal.x - now.position.x) * sign;
		const dy = (goal.y - now.position.y) * sign;
		const norm = Math.hypot(dx, dy) || 1;
		await page.mouse.click(now.marker.x, now.marker.y);
		// Clicks stay on the ground: clear of the panels at the corners and the screen's edge.
		await page.mouse.click(
			Math.max(80, Math.min(1000, now.marker.x + (dx / norm) * 220)),
			Math.max(220, Math.min(560, now.marker.y - (dy / norm) * 220)),
			{ button: "right" },
		);
		await pass(page, 0.05);
	}
	throw new Error("The company never got there");
}

test("a camp of five residents is seen, rests by its fire, is left and found again, and is kept by a save", async ({
	page,
}) => {
	let canvas = await newGame(page, 17);

	await test.step("the camp is seen: five residents, five names, five beds", async () => {
		await expect.poll(async () => (await residents(canvas)).length).toBe(5);
		const camp = await residents(canvas);
		expect(new Set(camp.map(({ name }) => name)).size).toBe(5);
		expect(camp.every(({ dead }) => !dead)).toBe(true);
		const lead = await player(canvas);
		expect(lead.resident).toBeDefined();
		await shot(page, "camp-1-arrival");
	});

	const camp = await residents(canvas);
	const home = camp[0]?.at as Point;

	await test.step("the company leaves the camp and walks back with real clicks", async () => {
		await walkTo(page, canvas, home, 25, true);
		await shot(page, "camp-2-away");
		await walkTo(page, canvas, home, 12);
		await shot(page, "camp-3-back");
		const back = await residents(canvas);
		expect(back).toHaveLength(5);
	});

	await test.step("in the evening the fire is lit and the residents lie by their beds", async () => {
		await until(page, canvas, (first) => first.hour >= 21.8 && first.hour < 23);
		const night = await residents(canvas);
		expect(night.every(({ lit }) => lit)).toBe(true);
		expect(night.every(({ doing }) => doing === "sleeping")).toBe(true);
		for (const [i, one] of night.entries())
			for (const other of night.slice(i + 1))
				expect(away(one.at, other.at)).toBeGreaterThan(1.5);
		expect(Math.max(...night.map(({ at }) => away(at, home)))).toBeLessThan(8);
		await shot(page, "camp-4-night");
	});

	await test.step("a saved game loaded again has the same residents and names", async () => {
		const before = await residents(canvas);
		canvas = await saveAndLoad(page);
		const after = await residents(canvas);
		expect(after.map(({ name, index }) => [index, name])).toEqual(
			before.map(({ name, index }) => [index, name]),
		);
		expect(after.every(({ lit }) => lit)).toBe(true);
		await shot(page, "camp-5-loaded");
	});

	await test.step("a resident that died stays dead after the save is loaded again, and the journal names it", async () => {
		const before = await residents(canvas);
		const victim = before[2];
		if (!victim) throw new Error("No third resident");
		canvas = await saveAndLoad(page, victim.index);
		await pass(page, 0.5);
		const dead = (await residents(canvas)).find(
			({ index }) => index === victim.index,
		);
		expect(dead?.dead).toBe(true);
		await expect(page.locator(".kf-hud-journal")).toContainText(
			nameOf(victim.name),
		);
		await shot(page, "camp-6-dead");
		canvas = await saveAndLoad(page);
		const later = (await residents(canvas)).find(
			({ index }) => index === victim.index,
		);
		expect(later?.dead).toBe(true);
		expect(
			(await residents(canvas)).filter(({ dead: gone }) => !gone),
		).toHaveLength(4);
	});
});

test("clicking a resident shows its card with its name and needs, Escape gives the member card back, and another resident has another name", async ({
	page,
}) => {
	const canvas = await newGame(page, 17);
	await expect.poll(async () => (await residents(canvas)).length).toBe(5);
	// Draw close to the camp so a body is wide enough to click: the pointer is put over the first resident.
	const far = await player(canvas);
	if (!far.resident) throw new Error("No resident on the screen");
	await page.mouse.move(far.resident.x, far.resident.y);
	await page.mouse.wheel(0, -700);
	await page.waitForTimeout(1500);
	await pass(page, 0.02);

	// The residents whose body is on the ground of the screen, clear of the panels at its edges.
	const clickable = async () =>
		((await player(canvas)).folk ?? []).filter(
			({ x, y }) => x > 80 && x < 1280 && y > 160 && y < 560,
		);
	const member = page
		.locator(".kf-base-chip:not(.kf-object-card):not(.kf-hostile-card)")
		.first();
	const names = await residents(canvas);
	const seen: string[] = [];

	// The two residents farthest apart on the screen, so that one body never covers the other's.
	const onScreen = (await clickable()).sort((one, two) => one.x - two.x);
	const targets = [onScreen[0], onScreen[onScreen.length - 1]];
	for (const target of targets) {
		if (!target) throw new Error("Fewer than two residents on the screen");
		// Resting the pointer on a resident lights it up like any other body, with the cursor of a friend.
		await page.mouse.move(target.x - 40, target.y);
		await page.mouse.move(target.x, target.y, { steps: 4 });
		await expect(canvas).toHaveAttribute(
			"data-hover",
			`resident-${target.index}`,
		);
		await expect(canvas).toHaveAttribute("data-hover-meshes", /Mesh/);
		await page.mouse.click(target.x, target.y);
		const card = page.locator('.kf-object-card[data-object^="resident:"]');
		await expect(card).toBeVisible();
		const index = Number(
			(await card.getAttribute("data-object"))?.split(":")[1],
		);
		const name = nameOf(names.find((one) => one.index === index)?.name ?? -1);
		await expect(card).toContainText(name);
		await expect(card).toContainText(/Faim \d+, fatigue \d+, moral \d+/);
		await expect(member).toBeHidden();
		seen.push(name);
		await shot(page, `camp-7-card-${index}`);
		await page.keyboard.press("Escape");
		await expect(card).toBeHidden();
		await expect(member).toBeVisible();
	}
	expect(seen).toHaveLength(2);
	expect(new Set(seen).size).toBe(2);
});
