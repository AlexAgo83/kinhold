import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
	expect as assertion,
	type Locator,
	type Page,
	test,
} from "@playwright/test";
import { windAt } from "../src/render/world-wind";
import { chaseShots } from "./capture-chase";
import { closeOnFight } from "./capture-fight";
import { fleeShots } from "./capture-flee";
import { massShots } from "./capture-mass";
import { overlapShots } from "./capture-overlap";
import { pickShots } from "./capture-pick";
import {
	film,
	keepFilm,
	playOn,
	playthroughShots,
} from "./capture-playthrough";
import { roamShots } from "./capture-roam";
import { settingsShots } from "./capture-settings";
import { sheetShots } from "./capture-sheet";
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
const moving = ["wind", "wind-low", "wind-default", "gust", "roam"].includes(
	scenario ?? "",
);

/** A new game on the low preset (medium for `wind` and `gust`, the default for `wind-default`), in French. */
/** The fight scenarios: they bring the companions and play on through the fights. */

async function startGame(page: Page) {
	page.on("console", (message) => {
		if (message.type() === "error") console.log("console", message.text());
	});
	page.on("pageerror", (error) => console.log("pageerror", error.message));
	await installRegionClock(page, {
		companions: ["pack", "inspect", ...playOn].includes(scenario ?? ""),
		hour:
			scenario?.endsWith("dusk") || scenario === "moon-rise"
				? 17
				: scenario?.endsWith("dawn") || scenario === "moon-set"
					? 5
					: undefined,
	});
	// The playthrough is one story told twice, once a theme: the same companions and the same wild loot in both,
	// so the fight ends the same way. Chance is seeded; the game's own simulation never reads it.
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
	if ([...playOn, "bushes", "roam", "mass"].includes(scenario ?? ""))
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
		shot: (
			name: string,
			clip?: { x: number; y: number; width: number; height: number },
		) => Promise<void>,
	) => Promise<void>
> = {
	start: async (_page, _canvas, shot) => shot("start"),
	probe3: async (page, _canvas, shot) => {
		await page.waitForTimeout(4000);
		await shot("q0-base");
		let at = 0;
		for (const family of ["fern_", "weed_plant", "celandine", "nettle", "dandelion", "shrub_"]) {
			await page.evaluate((fam) => {
				// biome-ignore lint/suspicious/noExplicitAny: throwaway probe
				const scene = (window as any).kinfallScene;
				for (const m of scene.meshes) if (m.name.includes(fam)) m.setEnabled(false);
			}, family);
			await shot(`q${++at}-no-${family.replace("_", "")}`);
		}
	},
	probe4: async (page, _canvas, shot) => {
		await page.waitForTimeout(4000);
		await shot("r0-base");
		await page.evaluate(() => {
			// biome-ignore lint/suspicious/noExplicitAny: throwaway probe
			const scene = (window as any).kinfallScene;
			for (const mat of scene.materials) if ("albedoTexture" in mat && mat.bumpTexture) mat.bumpTexture = null;
		});
		await shot("r1-no-normalmap");
		await page.evaluate(() => {
			// biome-ignore lint/suspicious/noExplicitAny: throwaway probe
			const scene = (window as any).kinfallScene;
			for (const mat of scene.materials) if ("albedoTexture" in mat && mat.getClassName() === "PBRMaterial") mat.unlit = true;
		});
		await shot("r2-unlit");
	},
	probe5: async (page, _canvas, shot) => {
		await page.waitForTimeout(4000);
		const lines = await page.evaluate(() => {
			// biome-ignore lint/suspicious/noExplicitAny: throwaway probe
			const scene = (window as any).kinfallScene;
			const mat = scene.materials.find((m: any) => m.name === "fern_02" || m.name.startsWith("fern_02"));
			const src: string = mat?.getEffect?.()?.fragmentSourceCode ?? "";
			const all = src.split("\n");
			const out: string[] = [`mat=${mat?.name} lines=${all.length}`];
			all.forEach((l, i) => { if (/surfaceAlbedo|float alpha|alpha =|alpha \*|discard|vFloraGust|ALPHATEST|premult/i.test(l)) out.push(`${i}: ${l.trim().slice(0, 140)}`); });
			return out.slice(0, 90);
		});
		for (const l of lines) console.log(`SRC ${l}`);
		await shot("probe5");
	},
	probe2: async (page, _canvas, shot) => {
		await page.waitForTimeout(4000);
		await shot("p0-base");
		for (const [name, prefix] of [
			["p1-no-loot", "loot-"],
			["p2-no-shrub", "region-flora-shrub"],
			["p3-no-cover", "ground-cover-"],
		] as const) {
			await page.evaluate((pre) => {
				// biome-ignore lint/suspicious/noExplicitAny: throwaway probe
				const scene = (window as any).kinfallScene;
				for (const m of scene.meshes) if (m.name.startsWith(pre)) m.setEnabled(false);
			}, prefix);
			await shot(name);
		}
	},
	probe: async (page, _canvas, shot) => {
		await page.waitForTimeout(4000);
		const rows = await page.evaluate(() => {
			// biome-ignore lint/suspicious/noExplicitAny: throwaway probe
			const scene = (window as any).kinfallScene;
			const groups = new Map<string, any>();
			for (const mesh of scene.meshes) {
				const mat = mesh.material;
				const colour = mat?.albedoColor ?? mat?.diffuseColor;
				const tex = mat?.albedoTexture ?? mat?.diffuseTexture;
				const key = [mesh.name.replace(/\d+/g, "#"), mat?.getClassName?.(), mat?.name].join("|");
				const row = groups.get(key) ?? { key, n: 0, inst: 0, on: 0, colour: colour ? [colour.r, colour.g, colour.b].map((v: number) => +v.toFixed(2)) : null, tex: tex ? `${tex.name?.slice(-40)} ready=${tex.isReady()}` : null, unlit: mat?.unlit, emissive: mat?.emissiveColor ? [mat.emissiveColor.r, mat.emissiveColor.g, mat.emissiveColor.b].map((v: number) => +v.toFixed(2)) : null, alphaMode: mat?.transparencyMode, vcol: mesh.isVerticesDataPresent?.("color") };
				row.n++;
				row.inst += mesh.thinInstanceCount || mesh.instances?.length || 0;
				if (mesh.isEnabled() && mesh.isVisible) row.on++;
				groups.set(key, row);
			}
			return [...groups.values()].sort((a, b) => b.inst + b.n - (a.inst + a.n)).slice(0, 80);
		});
		for (const row of rows) console.log(`PROBE ${JSON.stringify(row)}`);
		await shot("probe");
	},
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
	// Wandering wolves walk into the company and charge it, while raiders roam by.
	roam: (page, canvas, shot) => roamShots(page, canvas, shot),
	// Eight members against eight raiders: the charge, the meeting and the melee, one opponent each.
	mass: (page, canvas, shot) => massShots(page, canvas, shot),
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
			...film(scenario, theme, folder),
		});
		const page = await context.newPage();
		mkdirSync(folder, { recursive: true });
		const canvas = await startGame(page);
		await run(page, canvas, async (name, clip) => {
			await page.waitForTimeout(800);
			await page.screenshot({
				path: join(folder, `${name}-${theme}.png`),
				clip,
			});
		});
		await context.close();
		if (scenario === "playthrough") await keepFilm(page.video(), folder);
	});
}
