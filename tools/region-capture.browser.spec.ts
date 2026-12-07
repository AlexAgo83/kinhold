import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import { windAt } from "../src/render/world-wind";
import { closeOnFight as closeOnCombat } from "./capture-fight";
import { caption, closeOnFight, type Drawn, sink } from "./capture-overlap";
import {
	installRegionClock,
	setLowQuality,
	stepRegionClock,
} from "./region-browser-settings";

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
		companions:
			scenario === "pack" ||
			scenario === "playthrough" ||
			scenario === "inspect" ||
			scenario === "melee" ||
			scenario === "combat" ||
			scenario === "overlap",
		hour:
			scenario?.endsWith("dusk") || scenario === "moon-rise"
				? 17
				: scenario?.endsWith("dawn") || scenario === "moon-set"
					? 5
					: undefined,
	});
	// Raiders and the pack would pause the game each time they show up: the melee, the combat and overlap shots and the
	// bushes play on through them.
	if (
		scenario === "melee" ||
		scenario === "combat" ||
		scenario === "overlap" ||
		scenario === "bushes"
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
	await page.waitForTimeout(1500);
	// The zoom moves the plant on screen: centre it again once the camera has settled.
	await closeTo(page, canvas, id, 0);
	await page.waitForTimeout(800);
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
	// Picked and green bushes come from the session state, proven by region-loot-session.test.ts and by the
	// Cueillir step of region-loot.browser.spec.ts; on the capture workers the walk to the bush never ends.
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
	// The pack's night attack seen close: three shots a game second apart once two dogs bite.
	melee: async (page, canvas, shot) => {
		await closeOnFight(page, canvas);
		for (let frame = 1; frame <= 3; frame++) {
			await stepRegionClock(page, 1000);
			await shot(`melee-${frame}`);
		}
	},
	// The same fight in a burst of shots a third of a game second apart, each with the poses the pack plays: pick
	// a swing, a block, a dodge and a blow taken from them.
	combat: async (page, canvas, shot) => {
		await closeOnFight(page, canvas);
		for (let frame = 1; frame <= 24; frame++) {
			await stepRegionClock(page, 330);
			console.log(
				`combat-${frame}`,
				await canvas.getAttribute("data-pack-poses"),
			);
			await shot(`combat-${String(frame).padStart(2, "0")}`);
		}
	},
	// The night fight close up, brightened, with the overlap of the drawn bodies measured and printed on each shot.
	overlap: async (page, canvas, shot) => {
		await closeOnFight(page, canvas);
		await page.addStyleTag({ content: "canvas { filter: brightness(2.4) }" });
		let worst = 0;
		for (let frame = 1; frame <= 8; frame++) {
			await stepRegionClock(page, 500);
			const hostiles = (await read<Drawn[]>(canvas, "data-pack-bodies")).filter(
				({ state }) => state === "bite" || state === "chase",
			);
			// The members as drawn; a build without that list has them where the simulation keeps them.
			const crowd =
				(await read<Point[] | null>(canvas, "data-crowd")) ??
				(
					await read<{ company: { position: Point }[] }>(canvas, "data-player")
				).company.map(({ position }) => position);
			const bodies: Drawn[] = [...hostiles, ...crowd];
			let most = 0;
			let pair = "";
			let detail = "";
			const kind = (body: Drawn, index: number) =>
				index >= hostiles.length ? "member" : body.snout ? "wolf" : "raider";
			for (const [index, body] of bodies.entries())
				for (const [later, other] of bodies.slice(index + 1).entries()) {
					const depth = sink(body, other);
					if (depth <= most) continue;
					most = depth;
					pair = `${kind(body, index)}-${kind(other, index + 1 + later)}`;
					detail = JSON.stringify([body, other]);
				}
			worst = Math.max(worst, most);
			const line = `overlap ${most.toFixed(2)} m ${pair}, worst so far ${worst.toFixed(2)} m`;
			console.log(`overlap-${frame}`, line, detail);
			await caption(page, line);
			await shot(`overlap-${frame}`);
		}
	},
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
	wind: (page, _canvas, shot) => wind(page, shot),
	"wind-low": (page, _canvas, shot) => wind(page, shot),
	"wind-default": (page, _canvas, shot) => wind(page, shot),
	gust: (page, _canvas, shot) => gust(page, shot),
	bushes: (page, canvas, shot) => bushes(page, canvas, shot),
	// A real run with real input: pick, order a move, save and load, pick again at once, then fight and look at the body.
	playthrough: async (page, canvas, shot) => {
		const lead = async () =>
			(await read<{ marker: Point }>(canvas, "data-player")).marker;
		const chip = page.locator(".kf-base-chip").first();
		let at = await lead();
		await page.mouse.click(at.x, at.y);
		await expect(chip).toHaveAttribute("aria-pressed", "true");
		await shot("walk-1-selected");
		await page.mouse.click(at.x + 80, at.y + 30, { button: "right" });
		await stepRegionClock(page, 4000);
		await shot("walk-2-moving");
		await page.keyboard.press("Space");
		await page.getByRole("button", { name: /^Menu/ }).click();
		const pause = page.locator(".kf-pause[open]");
		await pause
			.getByRole("button", { name: "Sauvegarder", exact: true })
			.click();
		await shot("save-1-saved");
		await page.keyboard.press("Escape");
		await expect(pause).toBeHidden();
		await page.keyboard.press("Escape");
		await page.getByRole("button", { name: "Quitter vers l’accueil" }).click();
		const discard = page.getByRole("button", {
			name: "Quitter sans sauvegarder",
		});
		if (await discard.isVisible()) await discard.click();
		await page.reload();
		await page.getByRole("button", { name: /^Charger une partie/ }).click();
		const saves = page.getByRole("dialog", { name: "Charger une partie" });
		await saves.getByRole("link").first().click();
		await saves.getByRole("link", { name: "Charger", exact: true }).click();
		await page
			.locator(".kf-base-canvas[data-ready=true]")
			.waitFor({ timeout: 90_000 });
		await page.waitForTimeout(4000);
		// A loaded game must pick at once, without moving first.
		at = await lead();
		await page.mouse.click(at.x, at.y);
		await expect(chip).toHaveAttribute("aria-pressed", "true");
		await shot("load-1-picked-at-once");
		await page.keyboard.press("Space");
		for (let step = 0; step < 80; step++) {
			await stepRegionClock(page, 3000);
			const dogs = await read<string[]>(canvas, "data-pack");
			if (dogs.some((state) => state === "chase" || state === "bite")) break;
		}
		await shot("fight-1-first-sight");
		await page.keyboard.press("Space");
		for (let step = 0; step < 30; step++) {
			await stepRegionClock(page, 2500);
			const dogs = await read<string[]>(canvas, "data-pack");
			if (step === 2) await shot("fight-2-blows");
			if (dogs.some((state) => state === "dead")) break;
		}
		await shot("fight-3-after");
		const loot = await read<(Point & { id: string; kind?: string })[]>(
			canvas,
			"data-loot",
		);
		const body = loot.find(
			({ id }) =>
				id.startsWith("carcass") || id.includes("dog") || id.includes("body"),
		);
		await page.screenshot({ path: join(folder, "loot-ids.png") });
		if (body) {
			await page.mouse.move(body.x, body.y);
			await shot("loot-1-hover-body");
			await page.mouse.click(body.x, body.y);
			await shot("loot-2-opened");
		}
		console.error(
			`PLAYTHROUGH loot ids: ${loot.map(({ id }) => id).join(", ")}`,
		);
	},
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

// Driving to the edge of the map and stepping the clock through dusk take longer than a plain scene.
test.setTimeout(600_000);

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
			// The playthrough is filmed (light theme only) so the operator can watch the run.
			...(scenario === "playthrough" && theme === "light"
				? { recordVideo: { dir: folder, size: { width: 960, height: 540 } } }
				: {}),
		});
		const page = await context.newPage();
		mkdirSync(folder, { recursive: true });
		const canvas = await startGame(page);
		await run(page, canvas, async (name) => {
			await page.waitForTimeout(800);
			await page.screenshot({ path: join(folder, `${name}-${theme}.png`) });
		});
		await context.close();
		const film = page.video();
		if (film) {
			await film.saveAs(join(folder, `${scenario}-${theme}.webm`));
			await film.delete();
		}
	});
}
