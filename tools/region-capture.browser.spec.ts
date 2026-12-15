import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import { windAt } from "../src/render/world-wind";
import { beltsStudioShots } from "./capture-belts";
import { biomeLayoutShots } from "./capture-biome-layout";
import { biomeWalkShots } from "./capture-biome-walk";
import { bodyShots } from "./capture-body";
import { bootsGameShots, bootsStudioShots } from "./capture-boots";
import { campShots } from "./capture-camp";
import { chaseShots } from "./capture-chase";
import { cursorShots } from "./capture-cursors";
import { exposureShots } from "./capture-exposure";
import { colourShots, faceShots } from "./capture-face";
import { faunaShots } from "./capture-fauna";
import { closeOnFight } from "./capture-fight";
import { fleeShots } from "./capture-flee";
import {
	biomeEveningShots,
	biomeLightShots,
	biomeLookShots,
	floraStudioShots,
} from "./capture-flora";
import { followShots } from "./capture-follow";
import { garmentGameShots, garmentStudioShots } from "./capture-garment";
import {
	dressingShots,
	farCameraShots,
	generatedShots,
	seedShots,
	settleFrames,
	walkEastShots,
} from "./capture-generated-tile";
import { handednessShots } from "./capture-handedness";
import { helmetGameShots, helmetStudioShots } from "./capture-helmet";
import { historyStudioShots } from "./capture-history";
import { horizonShots } from "./capture-horizon";
import { deerScaleShots, huntShots } from "./capture-hunt";
import { massShots } from "./capture-mass";
import { moraleShots } from "./capture-morale";
import { orderShots } from "./capture-orders";
import { overlapShots } from "./capture-overlap";
import { pickShots } from "./capture-pick";
import {
	film,
	keepFilm,
	playOn,
	playthroughShots,
} from "./capture-playthrough";
import { raiderShots } from "./capture-raiders";
import { rainShots } from "./capture-rain";
import { recruitShots } from "./capture-recruit";
import { residentShots } from "./capture-resident";
import { keepingShots } from "./capture-resident-keeping";
import { restShots } from "./capture-rest";
import { riverStepsShots } from "./capture-river-steps";
import { roadBedShots } from "./capture-road-bed";
import { roamShots } from "./capture-roam";
import { saltNightShots } from "./capture-salt-night";
import { settingsShots } from "./capture-settings";
import { sheetShots } from "./capture-sheet";
import { shoreShots } from "./capture-shore";
import { skinShots } from "./capture-skin";
import { subBiomeShots } from "./capture-sub-biomes";
import { swimShots } from "./capture-swim";
import { captureThemes } from "./capture-themes.mjs";
import { walkBroadShots } from "./capture-walk-broad";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";

// Real-build captures for a pull request: run through `tools/capture.sh`, never part of CI.
// A scenario may carry one argument after a colon, as in `garment:leatherMail`.
const [scenario, scenarioArg] = (process.env.KINFALL_CAPTURE ?? "").split(":");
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
const moving = [
	"wind",
	"wind-low",
	"wind-default",
	"gust",
	"roam",
	"rain",
	"generated",
	"walk-east",
	"walk-broad",
	"history-live",
	"history-places",
	"history-people",
	"history-far",
	"history-map",
	"road-bed",
	"biome-walk",
	"biome-look",
	"biome-layout",
	"sub-biomes",
	"fauna",
	"horizon",
	"shore",
	"river-steps",
	"handedness",
	"swim",
	"biome-light",
	"biome-light-dusk",
	"biome-evening",
	"salt-night",
	"far-camera",
	"resident",
	"resident-keeping",
	"world-seed",
	"dressing",
].includes(scenario ?? "");

/** A new game on the low preset (medium for `wind` and `gust`, the default for `wind-default`), in French. */
/** The fight scenarios: they bring the companions and play on through the fights. */

async function startGame(page: Page) {
	page.on("console", (message) => {
		if (message.type() === "error") console.log("console", message.text());
	});
	page.on("pageerror", (error) => console.log("pageerror", error.message));
	await installRegionClock(page, {
		calm:
			scenario === "history-live" ||
			scenario === "history-places" ||
			scenario === "history-people" ||
			scenario === "history-far" ||
			scenario === "history-map",
		companions: [
			"pack",
			"inspect",
			"helmet",
			"boots",
			"shirt",
			"garment",
			"arrival",
			"arrival-2",
			"walk-broad",
			"road-bed",
			"biome-walk",
			"biome-look",
			"biome-layout",
			"sub-biomes",
			"fauna",
			"horizon",
			"shore",
			"river-steps",
			"handedness",
			"swim",
			"biome-light",
			"biome-light-dusk",
			"biome-evening",
			"salt-night",
			...playOn,
		].includes(scenario ?? ""),
		// The second arrival capture turns the arrival with another seed than the region's own.
		arrivalSeed: scenario === "arrival-2" ? 2 : undefined,
		// The history playthrough: a pinned world, and the lead set down beside the nearest settlement once the history ran.
		atHistory:
			scenario === "history-live"
				? true
				: scenario === "history-far"
					? "far"
					: scenario === "history-map"
						? "village"
						: scenario === "history-people"
							? "camp"
							: scenario === "history-places"
								? ((scenarioArg ?? "village") as "hamlet" | "village" | "ruin")
								: undefined,
		worldSeed:
			scenario === "history-live" ||
			scenario === "history-places" ||
			scenario === "history-people" ||
			scenario === "history-far" ||
			scenario === "history-map"
				? 11
				: undefined,
		hour:
			scenario?.endsWith("dusk") ||
			scenario === "moon-rise" ||
			scenario === "resident" ||
			scenario === "resident-keeping"
				? 17
				: scenario === "biome-walk" ||
						scenario === "biome-look" ||
						scenario === "biome-layout"
					? 7
					: scenario === "salt-night" ||
							scenario === "biome-light" ||
							scenario === "sub-biomes" ||
							scenario === "fauna"
						? 12
						: scenario?.endsWith("dawn") || scenario === "moon-set"
							? 5
							: scenario === "biome-evening"
								? Number(scenarioArg ?? 17)
								: undefined,
	});
	// Each theme gets the same companions and wild loot so the playthrough fight ends the same way.
	// Chance is seeded; the game's own simulation never reads it.
	if (scenario === "playthrough")
		await page.addInitScript(() => {
			let state = 20261208;
			Math.random = () => {
				state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
				return state / 2 ** 32;
			};
		});
	// Raiders and the pack would pause the game each time they show up: the melee, the combat, overlap,
	// pick, flee, roam and mass shots and the bushes play on through them.
	if (
		[
			...playOn,
			"bushes",
			"plant-pick",
			"markers-scaled",
			"dev-options",
			"roam",
			"mass",
			"outnumber",
			"raiders",
			"body",
			"orders",
			"morale",
			"resident",
			"resident-keeping",
			"walk-broad",
			"history-live",
			"history-places",
			"history-people",
			"history-far",
			"history-map",
			"road-bed",
			"biome-walk",
			"biome-look",
			"biome-layout",
			"sub-biomes",
			"fauna",
			"horizon",
			"shore",
			"river-steps",
			"handedness",
			"swim",
			"biome-light",
			"biome-light-dusk",
			"biome-evening",
			"salt-night",
		].includes(scenario ?? "")
	)
		await page.addInitScript(() => {
			const stored = JSON.parse(
				localStorage.getItem("kinfall.settings") ?? "{}",
			);
			localStorage.setItem(
				"kinfall.settings",
				JSON.stringify({ ...stored, pauseOnFight: false }),
			);
		});
	// The biome layout shows the whole Broad on the map (the developer setting).
	if (scenario === "biome-layout")
		await page.addInitScript(() => {
			const stored = JSON.parse(
				localStorage.getItem("kinfall.settings") ?? "{}",
			);
			localStorage.setItem(
				"kinfall.settings",
				JSON.stringify({ ...stored, revealMap: true }),
			);
		});
	if (scenario === "dev-view")
		await page.addInitScript(() => {
			const stored = JSON.parse(
				localStorage.getItem("kinfall.settings") ?? "{}",
			);
			localStorage.setItem(
				"kinfall.settings",
				JSON.stringify({ ...stored, performancePanel: true }),
			);
		});
	if (scenario === "dev-options")
		await page.addInitScript(() => {
			const stored = JSON.parse(
				localStorage.getItem("kinfall.settings") ?? "{}",
			);
			localStorage.setItem(
				"kinfall.settings",
				JSON.stringify({
					...stored,
					pauseOnFight: false,
					peaceful: true,
					teleport: true,
				}),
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

/** Half a turn (0.008 rad a pixel) from the start, which faces east, and a tilt down to the horizon. */
async function faceWest(page: Page, canvas: Locator, edge = false) {
	const camera = async () =>
		read<{ yaw: number; pitch: number; target: Point }>(canvas, "data-camera");
	const before = await camera();
	const { width, height } = page.viewportSize() ?? { width: 1366, height: 768 };
	await page.mouse.move(width / 2, height / 2);
	await page.mouse.down({ button: "middle" });
	// Small steps: the drag starts a few pixels in, and the tilt stops at the horizon however far it goes.
	for (let step = 1; step <= 40; step++)
		await page.mouse.move(
			width / 2 + (393 * step) / 40,
			height / 2 - (900 * step) / 40,
		);
	await page.mouse.up({ button: "middle" });
	await expect
		.poll(async () => (await camera()).yaw - before.yaw)
		.toBeGreaterThan(3);
	// The hill west of the start hides the horizon: climb its crest, where the far land and the sky show.
	// With `edge`, go on to the west edge of the map, where the camera stops, still looking out.
	const start = await camera();
	if (edge) await page.mouse.wheel(0, 2000);
	await page.keyboard.down("ArrowUp");
	if (edge) {
		let last = start.target.x + 100;
		for (let second = 0; second < 120; second++) {
			const { x } = (await camera()).target;
			if (last - x < 1) break;
			last = x;
			await page.waitForTimeout(1000);
		}
	} else
		await expect
			.poll(async () => start.target.x - (await camera()).target.x, {
				timeout: 60_000,
			})
			.toBeGreaterThan(160);
	await page.keyboard.up("ArrowUp");
	if (edge) await page.mouse.wheel(0, -2000);
	console.log("camera", JSON.stringify(await camera()));
}

/** A full turn (0.008 rad a pixel) back to the east the start faces, tilted down to the horizon. */
async function faceEast(page: Page, canvas: Locator) {
	const camera = async () =>
		read<{ yaw: number; pitch: number }>(canvas, "data-camera");
	const before = await camera();
	const { width, height } = page.viewportSize() ?? { width: 1366, height: 768 };
	await page.mouse.move(width / 2 - 393, height / 2);
	await page.mouse.down({ button: "middle" });
	for (let step = 1; step <= 40; step++)
		await page.mouse.move(
			width / 2 - 393 + (785 * step) / 40,
			height / 2 - (900 * step) / 40,
		);
	await page.mouse.up({ button: "middle" });
	await expect
		.poll(async () => before.pitch - (await camera()).pitch)
		.toBeGreaterThan(0.2);
	console.log("camera", JSON.stringify(await camera()));
}

/** Steps the clock (a real minute of test clock a game hour) to each hour from `start`, with a shot at each. */
async function hours(
	page: Page,
	start: number,
	marks: readonly number[],
	shot: (name: string) => Promise<void>,
	views = false,
) {
	let hour = start;
	for (const next of marks) {
		await stepRegionClock(page, (next - hour) * 60_000);
		hour = next;
		const minutes = Math.round((next % 1) * 60);
		const name = `sky-${String(Math.floor(next)).padStart(2, "0")}h${String(minutes).padStart(2, "0")}`;
		await shot(name);
		if (!views) continue;
		// The same hour from higher up, and turned about 35 degrees to either side.
		await page.mouse.wheel(0, 1500);
		await page.waitForTimeout(500);
		await shot(`${name}-high`);
		await page.mouse.wheel(0, -1500);
		await turn(page, -75);
		await shot(`${name}-left`);
		await turn(page, 150);
		await shot(`${name}-right`);
		await turn(page, -75);
	}
}

/** Turns the camera by `pixels` of middle drag (0.008 rad a pixel) without tilting it. */
async function turn(page: Page, pixels: number) {
	const { width, height } = page.viewportSize() ?? { width: 1366, height: 768 };
	await page.mouse.move(width / 2, height / 2);
	await page.mouse.down({ button: "middle" });
	for (let step = 1; step <= 10; step++)
		await page.mouse.move(width / 2 + (pixels * step) / 10, height / 2);
	await page.mouse.up({ button: "middle" });
	await page.waitForTimeout(300);
}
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
	await settleFrames(page, 1500);
	// The zoom moves the plant on screen: centre it again once the camera has settled.
	await closeTo(page, canvas, id, 0);
	await settleFrames(page, 800);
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
		await settleFrames(page, 800);
	}
	await page.mouse.wheel(0, 1450);
	await settleFrames(page, 1500);
}

async function bushes(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await around(page, canvas, "herbs-path", "herbs-ripe", shot);
	await around(page, canvas, "bush-path", "bush-ripe", shot);
	// Picked and green bushes come from the session state, proven by region-loot-session.test.ts and by the
	// Cueillir step of region-loot.browser.spec.ts; on the capture workers the walk to the bush never ends.
}

/**
 * The developer options with real input: peaceful mode keeps hostiles away over a day, and a plain right
 * click on the ground puts the lead there at once (CHECK lines give the metres it moved).
 */
async function developerOptions(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	const lead = async () =>
		(await read<{ position: Point }>(canvas, "data-player")).position;
	const before = await lead();
	await page.mouse.click(1000, 300, { button: "right" });
	await settleFrames(page, 600);
	const after = await lead();
	const moved = Math.hypot(after.x - before.x, after.y - before.y);
	console.log(`CHECK teleport moved ${moved.toFixed(1)} m`);
	expect(moved).toBeGreaterThan(5);
	await shot("teleported");
	await stepRegionClock(page, 20000);
	const journal = await page.locator(".kf-hud-journal").innerText();
	console.log(`CHECK journal ${JSON.stringify(journal)}`);
	expect(journal).not.toMatch(/pillards|meute|loup/i);
	await shot("peaceful");
}

/** The journal screen with real keys: J opens it, a tab filters, Escape closes it, J opens it again. */
async function journalScreenShots(
	page: Page,
	shot: (name: string) => Promise<void>,
) {
	const screen = page.locator(".kf-journal");
	await page.keyboard.press("j");
	await expect(screen).toBeVisible();
	await settleFrames(page, 600);
	await shot("journal-all");
	await page.locator(".kf-journal__tab").nth(2).click();
	await settleFrames(page, 300);
	await shot("journal-alerts");
	await page.keyboard.press("Escape");
	await expect(screen).toBeHidden();
	await page.keyboard.press("j");
	await expect(screen).toBeVisible();
	await page.keyboard.press("j");
	await expect(screen).toBeHidden();
}

/**
 * Loot markers at an interface scale below 1: CSS zoom scales left/top too, so a marker once drifted up and
 * left of its object. Holds Alt to show them all, logs each box against the object's anchor (CHECK lines),
 * and fails when one is off by more than 2 px.
 */
async function scaledMarkers(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await page.evaluate(() =>
		document.documentElement.style.setProperty("--ford-scale", "0.7"),
	);
	await closeTo(page, canvas, "herbs-path");
	await settleFrames(page, 1500);
	await page.keyboard.down("Alt");
	await settleFrames(page, 600);
	const loot = await read<(Point & { id: string })[]>(canvas, "data-loot");
	const seen = await page.evaluate(() =>
		[
			...document.querySelectorAll<HTMLElement>(
				".kf-loot-marker:not([hidden])",
			),
		].map((el) => {
			const box = el.getBoundingClientRect();
			return {
				id: el.dataset.loot ?? "",
				x: box.left + box.width / 2,
				bottom: box.bottom,
				height: box.height,
			};
		}),
	);
	await shot("markers-scaled");
	await page.keyboard.up("Alt");
	expect(seen.length).toBeGreaterThan(0);
	for (const box of seen) {
		const anchor = loot.find(({ id }) => id === box.id);
		if (!anchor) continue;
		const dx = box.x - anchor.x;
		const dy = box.bottom + box.height * 0.3 - anchor.y;
		console.log(
			`CHECK marker ${box.id} dx=${dx.toFixed(1)} dy=${dy.toFixed(1)}`,
		);
		expect(Math.abs(dx)).toBeLessThan(2);
		expect(Math.abs(dy)).toBeLessThan(2);
	}
}

/**
 * How much of a plant picks at the browser suite zoom: sweeps the pointer down and across its loot marker,
 * logs the span the hover holds the plant over, and shoots it hovered at the middle of that span.
 */
async function plantPick(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	for (const [id, name] of [
		["herbs-path", "herbs-pick"],
		["bush-path", "bush-pick"],
	] as const) {
		await closeTo(page, canvas, id);
		await settleFrames(page, 1500);
		const marker = (
			await read<(Point & { id: string })[]>(canvas, "data-loot")
		).find((entry) => entry.id === id);
		if (!marker) throw new Error(`Missing loot ${id}`);
		const held = async (x: number, y: number) => {
			await page.mouse.move(x, y);
			return (await canvas.getAttribute("data-hover")) === id;
		};
		const down: number[] = [];
		for (let y = marker.y - 40; y <= marker.y + 160; y += 4)
			if (await held(marker.x, y)) down.push(y - marker.y);
		const middle = marker.y + (down[down.length >> 1] ?? 0);
		const across: number[] = [];
		for (let x = marker.x - 120; x <= marker.x + 120; x += 4)
			if (await held(x, middle)) across.push(x - marker.x);
		console.log(
			`${name}: picks ${down.length * 4} px down (${down[0]}..${down.at(-1)} from the marker), ${across.length * 4} px across`,
		);
		await held(marker.x, middle);
		await shot(name);
		await page.mouse.wheel(0, 900);
		await settleFrames(page, 1500);
	}
}

// Each scenario takes the shots it wants; add one here for a new change.
const scenarios: Record<
	string,
	(
		page: Page,
		canvas: Locator,
		shot: (
			name: string,
			clip?: { x: number; y: number; width: number; height: number },
		) => Promise<void>,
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
	// The camera pans over a hurt member in the fight: its bar read against its figure frame by frame.
	follow: followShots,
	// The game's cursor in each state, read under the real pointer and drawn into the shot.
	cursors: cursorShots,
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
	// The pack's night attack seen close: three shots a game second apart once two dogs bite.
	melee: async (page, canvas, shot) => {
		await closeOnFight(page, canvas);
		for (let frame = 1; frame <= 3; frame++) {
			await stepRegionClock(page, 1000);
			await shot(`melee-${frame}`);
		}
	},
	// The same fight at three moments 0.8 game second apart: the hairline under each fighter's
	// bar fills between its strikes. Each shot logs every bar's fill, read from the page.
	strikes: async (page, canvas, shot) => {
		await closeOnFight(page, canvas);
		for (let frame = 1; frame <= 3; frame++) {
			await stepRegionClock(page, 800);
			const fills = await page
				.locator(
					".kf-float-bar:not([hidden]) .kf-float-bar__attack:not([hidden])",
				)
				.evaluateAll((bars) =>
					bars.map((bar) => (bar as HTMLElement).style.transform),
				);
			console.log(`strikes-${frame}`, JSON.stringify(fills));
			assertion(fills.length).toBeGreaterThan(0);
			await shot(`strikes-${frame}`);
		}
	},
	// The same fight in a burst of shots a third of a game second apart, each with the poses the pack plays: pick
	// a swing, a block, a dodge and a blow taken from them.
	combat: async (page, canvas, shot) => {
		await closeOnFight(page, canvas);
		for (let frame = 1; frame <= 24; frame++) {
			// Uneven steps, so a clip that loops is never sampled at the same phase twice.
			await stepRegionClock(page, [330, 170, 260, 410][frame % 4] ?? 330);
			console.log(
				`combat-${frame}`,
				await canvas.getAttribute("data-pack-poses"),
				"pulses",
				await canvas.evaluate((node) =>
					JSON.stringify(
						JSON.parse(node.dataset.packBodies ?? "[]").map(
							(body: { pulse?: number }) => body.pulse,
						),
					),
				),
			);
			console.log(
				`combat-${frame} bars`,
				JSON.stringify(
					await page
						.locator(".kf-float-bar:not([hidden])")
						.evaluateAll((bars) =>
							bars.map((bar) => [
								bar.getAttribute("aria-label"),
								!(bar.querySelector(".kf-float-bar__weak") as HTMLElement)
									?.hidden,
							]),
						),
				),
			);
			await shot(`combat-${String(frame).padStart(2, "0")}`);
		}
	},
	// The night fight close up, brightened, with the overlap of the drawn bodies measured and printed on each shot.
	overlap: async (page, canvas, shot) => {
		await closeOnFight(page, canvas);
		await overlapShots(page, canvas, shot);
	},
	// The fight close up, the pointer on the head, belly and legs of a member, a raider and a wolf.
	pick: async (page, canvas, shot) => {
		await closeOnFight(page, canvas);
		await pickShots(page, canvas, shot);
	},
	// The company, fresh, running after the morning raiders that break off, until one is caught.
	flee: async (page, canvas, shot) => {
		await closeOnFight(page, canvas, 0);
		await fleeShots(page, canvas, shot);
	},
	// A wolf fleeing on hurt legs, loaded beside a fresh company that runs it down.
	chase: (page, canvas, shot) => chaseShots(page, canvas, shot),
	helmet: (page, canvas, shot) => helmetGameShots(page, canvas, shot),
	boots: (page, _canvas, shot) => bootsGameShots(page, shot),
	shirt: (page, _canvas, shot) => garmentGameShots(page, shot),
	garment: (page, _canvas, shot) => garmentGameShots(page, shot, scenarioArg),
	// Wandering wolves walk into the company and charge it, while raiders roam by.
	roam: (page, canvas, shot) => roamShots(page, canvas, shot),
	"road-bed": (page, canvas, shot) => roadBedShots(page, canvas, shot),
	hunt: (page, canvas, shot) => huntShots(page, canvas, shot),
	"deer-scale": (page, canvas, shot) => deerScaleShots(page, canvas, shot),
	// Eight members against eight raiders: the charge, the meeting and the melee, one opponent each.
	mass: (page, canvas, shot) => massShots(page, canvas, shot),
	// Three members against two raiders: outnumbering, nobody stands idle.
	outnumber: (page, canvas, shot) =>
		massShots(page, canvas, shot, 3, 2, "outnumber"),
	// Three raiders in light, middling and heavy gear: each looks like what it wears.
	raiders: (page, canvas, shot) => raiderShots(page, canvas, shot),
	// A raider falls, then the mouse selects its body, loots it and strips it in the inventory window.
	body: (page, canvas, shot) => bodyShots(page, canvas, shot),
	// Both bodies in full gear sit down with N, lie down from the ground menu, and get up on H.
	rest: (page, canvas, shot) => restShots(page, canvas, shot),
	// Hold here, fall back here and focus a raider, each with the real mouse; K clears the focus.
	orders: (page, canvas, shot) => orderShots(page, canvas, shot),
	// A campfire at dusk: lit from the ground menu, then the company resting round it.
	camp: (page, canvas, shot) => campShots(page, canvas, shot),
	// The resident: walk to it at dusk, its fire, its night by the bed, the morning.
	resident: (page, canvas, shot) => residentShots(page, canvas, shot),
	"resident-keeping": (page, canvas, shot) => keepingShots(page, canvas, shot),
	// A cold night, then rain, with one member in a shirt and one dressed: their cards say how they stand.
	exposure: (page, canvas, shot) => exposureShots(page, canvas, shot),
	rain: (page, canvas, shot) => rainShots(page, canvas, shot),
	// Spare a raider, a refusal, spare and accept another, the recruit on its card.
	recruit: (page, canvas, shot) => recruitShots(page, canvas, shot),
	// A member at the end of their nerve breaks and flees, flees again once loaded, holds on K and rallies.
	morale: (page, canvas, shot) => moraleShots(page, canvas, shot),
	sheet: sheetShots,
	playthrough: playthroughShots,
	settings: settingsShots,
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
	// The west horizon as the sun sets (17:30, 18:00, 18:15) and as the moon sets (05:45, 06:00, 06:15).
	dusk: async (page, canvas, shot) => {
		await faceWest(page, canvas);
		await hours(page, 17, [17.5, 18, 18.25], shot);
	},
	dawn: async (page, canvas, shot) => {
		await faceWest(page, canvas);
		await hours(page, 5, [5.75, 6, 6.25], shot);
	},
	"edge-dusk": async (page, canvas, shot) => {
		await faceWest(page, canvas, true);
		await hours(page, 17, [17.75, 18, 18.25], shot);
	},
	"edge-dawn": async (page, canvas, shot) => {
		await faceWest(page, canvas, true);
		await hours(page, 5, [5.75, 6, 6.25], shot);
	},
	// The moon on its own, each hour also from higher up and turned to either side: rising in the east from the
	// start (17:30 to 19:00), and setting behind the west crest (05:00 to 07:00).
	"moon-rise": async (page, canvas, shot) => {
		await faceEast(page, canvas);
		await hours(page, 17, [17.5, 18, 18.5, 19], shot, true);
	},
	"moon-set": async (page, canvas, shot) => {
		await faceWest(page, canvas);
		await hours(page, 5, [5, 5.5, 6, 6.5, 7], shot, true);
	},
	// The east edge of the baked area, looking out over the tiles the generator draws.
	generated: (page, canvas, shot) =>
		generatedShots(page, canvas, shot, () => faceEast(page, canvas)),
	"walk-east": (page, canvas, shot) =>
		walkEastShots(page, canvas, shot, () => faceEast(page, canvas)),
	"walk-broad": (page, canvas, shot) =>
		walkBroadShots(page, canvas, shot, () => faceEast(page, canvas)),
	"biome-walk": (page, canvas, shot) =>
		biomeWalkShots(
			page,
			canvas,
			shot,
			() => faceEast(page, canvas),
			scenarioArg,
		),
	"biome-layout": (page, canvas, shot) =>
		biomeLayoutShots(
			page,
			canvas,
			shot,
			() => faceEast(page, canvas),
			scenarioArg,
		),
	"sub-biomes": (page, canvas, shot) =>
		subBiomeShots(
			page,
			canvas,
			shot,
			() => faceEast(page, canvas),
			scenarioArg,
		),
	fauna: (page, canvas, shot) =>
		faunaShots(page, canvas, shot, () => faceEast(page, canvas), scenarioArg),
	"biome-look": (page, canvas, shot) =>
		biomeLookShots(
			page,
			canvas,
			shot,
			() => faceEast(page, canvas),
			scenarioArg,
		),
	horizon: (page, canvas, shot) => horizonShots(page, canvas, shot),
	shore: (page, canvas, shot) => shoreShots(page, canvas, shot),
	"river-steps": (page, canvas, shot) => riverStepsShots(page, canvas, shot),
	handedness: (page, canvas, shot) => handednessShots(page, canvas, shot),
	swim: (page, canvas, shot) => swimShots(page, canvas, shot),
	"biome-evening": (page, canvas, shot) =>
		biomeEveningShots(
			page,
			canvas,
			shot,
			() => faceEast(page, canvas),
			scenarioArg,
		),
	"biome-light": (page, canvas, shot) =>
		biomeLightShots(page, canvas, shot, () => faceEast(page, canvas), "noon"),
	"biome-light-dusk": (page, canvas, shot) =>
		biomeLightShots(page, canvas, shot, () => faceEast(page, canvas), "dusk"),
	"salt-night": (page, canvas, shot) =>
		saltNightShots(page, canvas, shot, () => faceEast(page, canvas)),
	"far-camera": (page, canvas, shot) => farCameraShots(page, canvas, shot),
	"world-seed": (page, canvas, shot) =>
		seedShots(page, canvas, shot, () => faceEast(page, canvas)),
	dressing: (page, canvas, shot) =>
		dressingShots(page, canvas, shot, () => faceEast(page, canvas)),
	wind: (page, _canvas, shot) => wind(page, shot),
	"wind-low": (page, _canvas, shot) => wind(page, shot),
	"wind-default": (page, _canvas, shot) => wind(page, shot),
	// The developer panel with the seed and the camera line (settings: performance panel on).
	"dev-view": async (page, _canvas, shot) => {
		await page.waitForTimeout(1500);
		await shot("dev-view");
	},
	gust: (page, _canvas, shot) => gust(page, shot),
	bushes: (page, canvas, shot) => bushes(page, canvas, shot),
	"plant-pick": (page, canvas, shot) => plantPick(page, canvas, shot),
	"markers-scaled": (page, canvas, shot) => scaledMarkers(page, canvas, shot),
	journal: (page, _canvas, shot) => journalScreenShots(page, shot),
	"dev-options": (page, canvas, shot) => developerOptions(page, canvas, shot),
	// Where a new game's company arrives: the view as it loads, then drawn back to show the ground round it.
	arrival: (page, canvas, shot) => arrivalShots(page, canvas, shot, "arrival"),
	"history-live": (page, canvas, shot) => historyLiveShots(page, canvas, shot),
	"history-far": (page, canvas, shot) =>
		historyLiveShots(page, canvas, shot, "far", true),
	"history-map": (page, canvas, shot) =>
		historyLiveShots(page, canvas, shot, "village", false, true),
	"history-people": (page, canvas, shot) =>
		historyLiveShots(page, canvas, shot, "camp", true),
	"history-places": (page, canvas, shot) =>
		historyLiveShots(page, canvas, shot, scenarioArg ?? "village"),
	"arrival-2": (page, canvas, shot) =>
		arrivalShots(page, canvas, shot, "arrival-2"),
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

/**
 * The history in a real game: the history runs in its worker, the lead is set down beside the nearest settlement, and
 * its people become characters. CHECK lines give where the lead and the settlement are and how many groups materialised.
 */
async function historyLiveShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	kind?: string,
	people = false,
	map = false,
) {
	await shot("before");
	let probe:
		| {
				settlement: { camp: number; at: Point };
				player: Point;
				materialised: number;
				pieces: number;
				folk: number;
				fromArrival?: number;
				onScreen: { index: number; x: number; y: number }[];
		  }
		| undefined;
	for (let i = 0; i < 40; i++) {
		await page.waitForTimeout(1500);
		await stepRegionClock(page, 1000);
		const raw = await canvas.getAttribute("data-history-probe");
		if (raw) probe = JSON.parse(raw);
		if (
			probe &&
			(people
				? probe.folk > 0
				: kind
					? probe.pieces > 0
					: probe.materialised > 0)
		)
			break;
	}
	console.log("CHECK history probe", JSON.stringify(probe));
	console.log(
		"CHECK history frames",
		await canvas.getAttribute("data-history-frames"),
	);
	if (probe) {
		const away = Math.hypot(
			probe.player.x - probe.settlement.at.x,
			probe.player.y - probe.settlement.at.y,
		);
		console.log(
			`CHECK lead ${away.toFixed(0)} m from settlement ${probe.settlement.camp}`,
		);
	}
	await settleFrames(page, 1500);
	if (kind) {
		// The places follow the lead a frame or two behind: read the probe again once the ground has streamed in.
		for (let i = 0; i < 6; i++) {
			await stepRegionClock(page, 1000);
			await page.waitForTimeout(1000);
		}
		const raw = await canvas.getAttribute("data-history-probe");
		if (raw) probe = JSON.parse(raw);
		console.log("CHECK history probe final", JSON.stringify(probe));
	}
	await shot("settlement");
	if (map) {
		// The world map, opened beside the settlement: its camp names, and whether any two labels overlap.
		expect(await canvas.getAttribute("data-history-probe")).toBeTruthy();
		console.log(
			"CHECK camp names known before the map",
			((await canvas.getAttribute("data-history-probe")) ?? "none").slice(
				0,
				330,
			),
		);
		await page.keyboard.press("KeyM");
		await page.waitForTimeout(4000);
		// The map has its own canvas, which carries the markers.
		const picture = page.locator("canvas[data-place-markers]");
		const zoomOut = page.getByRole("button", { name: "Dézoomer", exact: true });
		await zoomOut.click();
		await page.waitForTimeout(1500);
		const raw = (await picture.getAttribute("data-place-markers")) ?? "[]";
		const marks = JSON.parse(raw) as { text: string; px: number; py: number }[];
		const box = (m: { text: string; px: number; py: number }) => ({
			x0: m.px - m.text.length * 3.5,
			x1: m.px + m.text.length * 3.5,
			y0: m.py - 7,
			y1: m.py + 7,
		});
		let overlaps = 0;
		for (let i = 0; i < marks.length; i++)
			for (let j = i + 1; j < marks.length; j++) {
				const a = box(marks[i] as (typeof marks)[0]);
				const b = box(marks[j] as (typeof marks)[0]);
				if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1)
					overlaps++;
			}
		console.log(
			`CHECK map place labels ${marks.length}, overlapping pairs ${overlaps}: ${marks.map((m) => m.text).join(", ")}`,
		);
		await shot("map");
		expect(marks.length).toBeGreaterThan(0);
	} else if (people) {
		console.log(`CHECK history folk within 30 m ${probe?.folk}`);
		console.log(`CHECK settlement ${probe?.fromArrival} m from the arrival`);
		console.log(
			"CHECK history folk on screen",
			JSON.stringify(probe?.onScreen),
		);
		await page.mouse.move(683, 384);
		await page.mouse.wheel(0, -500);
		await settleFrames(page, 1500);
		await shot("close");
		expect(probe?.folk ?? 0).toBeGreaterThan(0);
	} else if (kind) {
		console.log(`CHECK ${kind} pieces standing ${probe?.pieces}`);
		await page.mouse.move(683, 384);
		await page.mouse.wheel(0, 2400);
		await settleFrames(page, 1500);
		await shot("wide");
		expect(probe?.pieces ?? 0).toBeGreaterThan(0);
	} else expect(probe?.materialised ?? 0).toBeGreaterThan(0);
}

async function arrivalShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	name: string,
) {
	const { position } = await read<{ position: Point }>(canvas, "data-player");
	console.log("arrival", JSON.stringify(position));
	await shot(name);
	await page.mouse.move(683, 384);
	await page.mouse.wheel(0, 2400);
	await settleFrames(page, 1500);
	await shot(`${name}-wide`);
}

// Driving to the edge of the map and stepping the clock through dusk take longer than a plain scene.
test.setTimeout(600_000);

for (const theme of captureThemes()) {
	test(`${scenario ?? "capture"} in the ${theme} theme`, async ({
		browser,
	}) => {
		const run = scenarios[scenario ?? ""];
		if (
			!run &&
			![
				"face",
				"colours",
				"skin",
				"helmet-studio",
				"boots-studio",
				"belts-studio",
				"shirt-studio",
				"garment-studio",
				"flora-studio",
				"history-studio",
			].includes(scenario ?? "")
		)
			throw new Error(
				`Unknown scenario ${scenario}; known: ${Object.keys(scenarios).join(", ")}`,
			);
		const context = await browser.newContext({
			colorScheme: theme,
			locale: "fr-CA",
			viewport: { width: 1366, height: 768 },
			reducedMotion: moving ? "no-preference" : "reduce",
			...film(scenario, theme, folder),
		});
		const page = await context.newPage();
		mkdirSync(folder, { recursive: true });
		const shot = async (
			name: string,
			clip?: { x: number; y: number; width: number; height: number },
		) => {
			await settleFrames(page, 800);
			await page.screenshot({
				path: join(folder, `${name}-${theme}.png`),
				clip,
			});
		};
		// The face settings live in the creator, before any game starts.
		const creatorShot = async (name: string, element?: Locator) =>
			shot(name, (await element?.boundingBox()) ?? undefined);
		if (scenario === "face") await faceShots(page, creatorShot);
		else if (scenario === "colours") await colourShots(page, creatorShot);
		else if (scenario === "skin") await skinShots(page, creatorShot);
		else if (scenario === "helmet-studio")
			await helmetStudioShots(page, creatorShot);
		else if (scenario === "boots-studio")
			await bootsStudioShots(page, creatorShot);
		else if (scenario === "belts-studio")
			await beltsStudioShots(page, creatorShot);
		else if (scenario === "shirt-studio")
			await garmentStudioShots(page, creatorShot);
		else if (scenario === "garment-studio")
			await garmentStudioShots(page, creatorShot, scenarioArg);
		else if (scenario === "flora-studio")
			await floraStudioShots(page, creatorShot, scenarioArg);
		else if (scenario === "history-studio")
			await historyStudioShots(page, creatorShot, scenarioArg);
		else if (run) await run(page, await startGame(page), shot);
		await context.close();
		if (scenario === "playthrough") await keepFilm(page.video(), folder);
	});
}
