import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import { windAt } from "../src/render/world-wind";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";
import { holdRight } from "./region-pointer";

// Real-build captures for a pull request: run through `tools/capture.sh`, never part of CI.
const scenario = process.env.KINFALL_CAPTURE;
const folder = process.env.KINFALL_CAPTURE_DIR ?? "captures";
test.skip(!scenario, "Set KINFALL_CAPTURE to a scenario name");
test.describe.configure({ timeout: 600_000 });
const expect = assertion.configure({ timeout: 0 });

async function click(page: Page, locator: Locator) {
	// The settings dialog scrolls: its close button can sit below the fold.
	await locator.scrollIntoViewIfNeeded();
	const bounds = await locator.boundingBox();
	if (!bounds) throw new Error("Missing control bounds");
	await page.mouse.click(
		bounds.x + bounds.width / 2,
		bounds.y + bounds.height / 2,
	);
}

/** The wind scenarios show motion, so they keep it on; `wind` and `gust` run on the medium preset. */
const moving = ["wind", "wind-low", "wind-default", "gust"].includes(
	scenario ?? "",
);

/** A new game on the low preset (medium for `wind` and `gust`, the default for `wind-default`), in French. */
async function startGame(page: Page) {
	page.on("console", (message) => {
		if (message.type() === "error") console.log("console", message.text());
	});
	page.on("pageerror", (error) => console.log("pageerror", error.message));
	await installRegionClock(page, {
		companions: scenario === "pack" || scenario === "inspect",
	});
	// Raiders and the pack would pause the game each time they show up: the bushes play on through them.
	if (scenario === "bushes")
		await page.addInitScript(() => {
			const stored = JSON.parse(localStorage.getItem("kinfall.settings") ?? "{}");
			localStorage.setItem(
				"kinfall.settings",
				JSON.stringify({ ...stored, pauseOnFight: false }),
			);
		});
	await page.goto("/");
	await click(
		page,
		page.getByRole("button", { name: "Réglages", exact: true }),
	);
	const settings = page.getByRole("dialog", { name: "Réglages" });
	if (scenario !== "wind-default") await setLowQuality(settings);
	// `wind` and `gust` show the medium preset, half the particle pools.
	if (scenario === "wind" || scenario === "gust")
		await settings
			.getByRole("button", { name: "Valeur suivante pour Qualité" })
			.click();
	await click(
		page,
		settings.getByRole("button", { name: "Fermer", exact: true }),
	);
	await click(
		page,
		page.getByRole("link", { name: "Nouvelle partie", exact: true }),
	);
	await expect(page.locator(".kf-loading")).toBeHidden();
	await page.keyboard.press("Enter");
	await expect(page).toHaveURL(/\?region=1$/);
	const canvas = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(canvas).toBeFocused();
	await stepRegionClock(page, 3000);
	// Streaming finishes a moment after the first frame.
	await page.waitForTimeout(4000);
	return canvas;
}

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

/** Tilts down to the horizon, where the grass stands in profile and its lean shows, and zooms by `zoom`. */
async function lookAlongTheGrass(page: Page, zoom: number) {
	await page.mouse.move(683, 384);
	await page.mouse.down({ button: "middle" });
	for (let step = 1; step <= 30; step++)
		await page.mouse.move(683, 384 - step * 30);
	await page.mouse.up({ button: "middle" });
	await page.mouse.wheel(0, zoom);
}

/**
 * Ten close shots, a third of a game minute apart, through the next strong gust: the wind module tells when it
 * comes, from the game hour the HUD reports (the game starts at 10 h; 20 000 game ms an hour, a test ms a third).
 */
async function gust(page: Page, shot: (name: string) => Promise<void>) {
	await lookAlongTheGrass(page, -700);
	await page.keyboard.press("Space");
	await stepRegionClock(page, 1000);
	const sample = JSON.parse(
		(await page.locator(".kf-base-time").getAttribute("data-clock-sample")) ??
			"{}",
	) as { elapsed: number };
	const now = 10 + sample.elapsed / 20_000;
	let at = now;
	while (windAt(at).strength < 0.8 && at < now + 3) at += 1 / 600;
	await stepRegionClock(page, Math.max(0, (at - now - 1 / 60) * 60_000));
	for (let frame = 0; frame < 10; frame++) {
		await shot(`gust-${String(frame).padStart(2, "0")}`);
		await stepRegionClock(page, 330);
	}
}

/** Two shots three game minutes apart: the plants sway, gusts cross the grass and the particles drift. */
async function wind(page: Page, shot: (name: string) => Promise<void>) {
	await lookAlongTheGrass(page, -300);
	// The raiders seen on arrival pause the game: play on, or the plants hold still.
	await page.keyboard.press("Space");
	await stepRegionClock(page, 1000);
	await shot(`${scenario}-1`);
	await stepRegionClock(page, 3000);
	await shot(`${scenario}-2`);
}

/** Steers the view with the arrows until the loot `id` sits near the middle, then zooms in close on it. */
async function closeTo(page: Page, canvas: Locator, id: string, zoom = -900) {
	for (let step = 0; step < 60; step++) {
		const marker = (
			await read<(Point & { id: string })[]>(canvas, "data-loot")
		).find((entry) => entry.id === id);
		if (!marker) throw new Error(`Missing loot ${id}`);
		const [dx, dy] = [marker.x - 683, marker.y - 430];
		if (Math.abs(dx) < 60 && Math.abs(dy) < 60) break;
		const key =
			Math.abs(dx) > Math.abs(dy)
				? dx > 0
					? "ArrowRight"
					: "ArrowLeft"
				: dy > 0
					? "ArrowDown"
					: "ArrowUp";
		await page.keyboard.down(key);
		await page.waitForTimeout(120);
		await page.keyboard.up(key);
	}
	await page.mouse.move(683, 430);
	await page.mouse.wheel(0, zoom);
}

/** Game hours the HUD reports, from its clock sample (20 000 game ms an hour). */
const elapsedHours = async (page: Page) =>
	(
		JSON.parse(
			(await page.locator(".kf-base-time").getAttribute("data-clock-sample")) ??
				"{}",
		) as { elapsed: number }
	).elapsed / 20_000;

/** Lets `hours` of game time pass, resuming the game whenever an event paused it. */
async function passHours(page: Page, hours: number) {
	const target = (await elapsedHours(page)) + hours;
	for (
		let step = 0;
		step < 200 && (await elapsedHours(page)) < target;
		step++
	) {
		const before = await elapsedHours(page);
		await stepRegionClock(page, Math.min(10, target - before) * 60_000);
		if ((await elapsedHours(page)) - before < 0.01)
			await page.keyboard.press("Space");
	}
}

/**
 * The berry bush by the path ripe, then picked by the lead, then green while it grows back, and an herb patch:
 * each close up.
 */
/**
 * A plant seen close, about 2.5 m away: the camera rests on it, the pointer moves off it (its hover outline
 * would cover it), and three shots go round it a quarter turn apart.
 */
async function around(
	page: Page,
	canvas: Locator,
	id: string,
	name: string,
	shot: (name: string) => Promise<void>,
) {
	await closeTo(page, canvas, id, -1450);
	await page.waitForTimeout(1500);
	await page.mouse.move(683, 120);
	for (const side of ["a", "b", "c"]) {
		await shot(`${name}-${side}`);
		const { width, height } = { width: 1366, height: 768 };
		await page.mouse.move(width / 2, height - 180);
		await page.mouse.down({ button: "middle" });
		for (let step = 1; step <= 10; step++)
			await page.mouse.move(width / 2 + (196 * step) / 10, height - 180);
		await page.mouse.up({ button: "middle" });
		await page.mouse.move(683, 120);
		await page.waitForTimeout(800);
	}
	await page.mouse.wheel(0, 1450);
	await page.waitForTimeout(1500);
}

async function bushes(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await around(page, canvas, "herbs-path", "herbs-ripe", shot);
	await around(page, canvas, "bush-path", "bush-ripe", shot);
	// A held right press opens the bush's actions: Cueillir walks there and picks it clean. The marker is read
	// once the camera has settled.
	await closeTo(page, canvas, "bush-path", 0);
	await page.waitForTimeout(1500);
	const bush = (
		await read<(Point & { id: string })[]>(canvas, "data-loot")
	).find((entry) => entry.id === "bush-path");
	if (!bush) throw new Error("Missing the bush by the path");
	const menu = page.getByRole("region", { name: "Buisson à baies" });
	await holdRight(page, bush, menu);
	await click(page, menu.getByRole("button", { name: /Cueillir/ }));
	const journal = page.locator(".kf-hud-journal");
	for (let step = 0; step < 80; step++) {
		if ((await journal.textContent())?.includes("Baies : rangé dans le sac"))
			break;
		await stepRegionClock(page, 1000);
	}
	await expect(journal).toContainText("Baies : rangé dans le sac");
	await around(page, canvas, "bush-path", "bush-picked", shot);
	// Green berries show over the second half of the 60 hour regrowth: 47 hours on is the third morning.
	await passHours(page, 47);
	await around(page, canvas, "bush-path", "bush-unripe", shot);
}

// Each scenario takes the shots it wants; add one here for a new change.
const scenarios: Record<
	string,
	(
		page: Page,
		canvas: Locator,
		shot: (name: string) => Promise<void>,
	) => Promise<void>
> = {
	start: async (_page, _canvas, shot) => shot("start"),
	// The ground patches, on a wide and a phone screen.
	ground: async (page, _canvas, shot) => {
		await shot("ground-1366");
		await page.setViewportSize({ width: 375, height: 812 });
		await stepRegionClock(page, 3000);
		await shot("ground-375");
	},
	// Dusk, with the pack on the company: wait until most dogs are biting, then take the shot.
	pack: async (page, canvas, shot) => {
		await stepRegionClock(page, 570_000);
		for (let step = 0; step < 60; step++) {
			await stepRegionClock(page, 3000);
			const dogs = await read<string[]>(canvas, "data-pack");
			if (dogs.filter((state) => state === "bite").length >= 2) break;
		}
		for (let step = 0; step < 4; step++) await stepRegionClock(page, 3000);
		await shot("pack-fight");
	},
	// The pack on the company again: hover a hostile, then click it to read its sheet.
	inspect: async (page, canvas, shot) => {
		await stepRegionClock(page, 570_000);
		for (let step = 0; step < 60; step++) {
			await stepRegionClock(page, 3000);
			const dogs = await read<string[]>(canvas, "data-pack");
			if (dogs.some((state) => state === "chase" || state === "bite")) break;
		}
		// A hostile's bar floats over its head: the body is just below it.
		const bar = page.locator(".kf-float-bar[data-hostile=true]").first();
		const box = await bar.boundingBox();
		if (!box) throw new Error("No hostile on screen");
		let target: Point | undefined;
		for (const drop of [20, 30, 40, 50, 60]) {
			const point = { x: box.x + box.width / 2, y: box.y + drop };
			await page.mouse.move(point.x, point.y);
			if ((await canvas.getAttribute("data-hover"))?.startsWith("dog-")) {
				target = point;
				break;
			}
		}
		if (!target) throw new Error("The pointer never rested on a hostile");
		await shot("inspect-hover");
		await page.mouse.click(target.x, target.y);
		await expect(canvas).toHaveAttribute("data-inspected", /\d+/);
		await expect(page.locator(".kf-hostile-card")).toBeVisible();
		await shot("inspect-selected");
		await page.keyboard.press("Escape");
		await expect(page.locator(".kf-hostile-card")).toBeHidden();
	},
	wind: (page, _canvas, shot) => wind(page, shot),
	"wind-low": (page, _canvas, shot) => wind(page, shot),
	"wind-default": (page, _canvas, shot) => wind(page, shot),
	gust: (page, _canvas, shot) => gust(page, shot),
	bushes: (page, canvas, shot) => bushes(page, canvas, shot),
	hover: async (page, canvas, shot) => {
		const loot = await read<(Point & { id: string })[]>(canvas, "data-loot");
		const bag = loot.find(({ id }) => id === "abandoned-bag");
		if (!bag) throw new Error("Missing the abandoned bag");
		await page.mouse.move(bag.x, bag.y);
		await shot("hover-loot");
		const lead = (await read<{ marker: Point }>(canvas, "data-player")).marker;
		await page.mouse.move(lead.x, lead.y);
		await shot("hover-member");
	},
};

for (const theme of ["light", "dark"] as const) {
	test(`${scenario ?? "capture"} in the ${theme} theme`, async ({
		browser,
	}) => {
		const run = scenarios[scenario ?? ""];
		if (!run)
			throw new Error(
				`Unknown scenario ${scenario}; known: ${Object.keys(scenarios).join(", ")}`,
			);
		const context = await browser.newContext({
			colorScheme: theme,
			locale: "fr-CA",
			viewport: { width: 1366, height: 768 },
			reducedMotion: moving ? "no-preference" : "reduce",
		});
		const page = await context.newPage();
		mkdirSync(folder, { recursive: true });
		const canvas = await startGame(page);
		await run(page, canvas, async (name) => {
			await page.waitForTimeout(800);
			await page.screenshot({ path: join(folder, `${name}-${theme}.png`) });
		});
		await context.close();
	});
}
