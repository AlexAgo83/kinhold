/** Generated tiles with real input: from the start square to its east edge, looking out over the tiles beyond it. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { stepRegionClock } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 60_000 });

/** The mean and worst frame time over a couple of seconds of the real page, in milliseconds. */
export async function frameTimes(page: Page) {
	return page.evaluate(
		() =>
			new Promise<{ mean: number; worst: number }>((done) => {
				const times: number[] = [];
				let last = performance.now();
				const tick = (now: number) => {
					times.push(now - last);
					last = now;
					if (times.length < 120) requestAnimationFrame(tick);
					else
						done({
							mean: times.reduce((sum, time) => sum + time, 0) / times.length,
							worst: Math.max(...times),
						});
				};
				requestAnimationFrame(tick);
			}),
	);
}

/** Runs one capture step and prints how long it took, as a CHECK line the build launcher keeps. */
export async function timed<T>(label: string, step: () => Promise<T>) {
	const began = Date.now();
	try {
		return await step();
	} finally {
		console.log(`CHECK step ${label} ${Date.now() - began} ms`);
	}
}

/**
 * Waits until the renderer says no plant is left to build (`data-flora-pending` false). The old fixed sleep is
 * the ceiling: the wait ends there at the latest, as the sleep did, so a signal that never clears costs no more.
 */
export async function waitFloraBuilt(
	page: Page,
	canvas: Locator,
	ceiling: number,
) {
	const handle = await canvas.elementHandle();
	if (!handle) return page.waitForTimeout(ceiling);
	await page
		.waitForFunction(
			(element) => element.getAttribute("data-flora-pending") === "false",
			handle,
			{ timeout: ceiling, polling: 100 },
		)
		.catch(() => undefined);
}

/**
 * Waits for the camera to stand still: two animation frames in a row with an unchanged `data-camera`. The old
 * fixed sleep is the ceiling. A page without that canvas (a creator or Studio screen) keeps the plain sleep.
 */
export async function settleFrames(page: Page, ceiling: number) {
	const found = await page.evaluate(
		() => document.querySelector(".kf-base-canvas[data-camera]") !== null,
	);
	if (!found) return page.waitForTimeout(ceiling);
	await page.evaluate(
		(limit) =>
			new Promise<void>((done) => {
				const canvas = document.querySelector(".kf-base-canvas");
				const began = performance.now();
				const check = (before: string | null) =>
					requestAnimationFrame(() =>
						requestAnimationFrame(() => {
							const now = canvas?.getAttribute("data-camera") ?? null;
							if (now === before || performance.now() - began >= limit) done();
							else check(now);
						}),
					);
				check(canvas?.getAttribute("data-camera") ?? null);
			}),
		ceiling,
	);
}

export const read = async <T>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as T;

/** Where the company stands for the shots, in metres: near the east edge of the start square (x 4096). */
const eastEdge = Number(process.env.EAST ?? 3900);

/** Saves the running game from the menu, so the slot can be rewritten and loaded again. */
export async function saveFromMenu(page: Page) {
	await page.getByRole("button", { name: /^Menu/ }).click();
	const pause = page.locator(".kf-pause[open]");
	await pause.getByRole("button", { name: "Sauvegarder", exact: true }).click();
	await expect(
		pause.getByText("Partie sauvegardée", { exact: true }),
	).toBeVisible();
}

type Reload = {
	farCamera?: boolean;
	feet?: boolean;
	/** Writes this world seed into the save before it loads; without one the save keeps the seed it has. */
	seed?: number;
	/** Moves the company to this y too (north-south, in metres); without it the saved y is kept. */
	north?: number;
	/** A camera to save in place of the old one (see CameraView in src/render/ford-camera.ts). */
	camera?: Record<string, number | boolean>;
	/** The ground debug flags to load with (see groundFlag in src/render/world-handedness.ts), joined with a plus sign. */
	groundDebug?: string;
	/** Loads with `fauna=boost` (see worldParticles): the birds and butterflies are drawn larger and closer. */
	fauna?: boolean;
};

/**
 * Moves the whole company to `east` in the saved game and loads it: the party cannot walk the 3 km there in a
 * test, and the camera never leaves it.
 */
export async function reloadAt(page: Page, east: number, options: Reload = {}) {
	const id = await page.evaluate(
		({ east, far, seed, north, camera }) => {
			const slots = JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]");
			for (const { save } of slots) {
				for (const member of save.company) {
					member.position.x = east;
					if (north !== undefined) member.position.y = north;
				}
				// The saved camera still looks at the old place: without it the game opens on the leader. A far
				// camera is kept as saved, 3 km from the company: a free camera left behind, as a save would hold it.
				if (!far) save.camera = camera;
				if (seed !== undefined) save.worldSeed = seed;
			}
			localStorage.setItem("kinfall.saves", JSON.stringify(slots));
			return slots[0]?.id as string | undefined;
		},
		{
			east,
			far: options.farCamera === true,
			seed: options.seed,
			north: options.north,
			camera: options.camera,
		},
	);
	if (!id) throw new Error("The game was not saved");
	await page.goto(
		`/?region=1&load=1&slot=${id}${options.feet ? "&inspectFeet=1" : ""}${options.groundDebug ? `&groundDebug=${options.groundDebug}` : ""}${options.fauna ? "&fauna=boost" : ""}`,
	);
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	if (await page.getByRole("button", { name: "Reprendre" }).isVisible())
		await page.keyboard.press("Space");
}

/** Saves from the menu, then loads the game at the east edge of the start square. */
export async function loadAtEast(page: Page, options: Reload = {}) {
	await saveFromMenu(page);
	await reloadAt(page, eastEdge, options);
}

export async function generatedShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
) {
	const began = Date.now();
	await loadAtEast(page);
	console.log(`CHECK generated load ${Date.now() - began} ms`);
	await face();
	const player = await read<{ position: { x: number } }>(canvas, "data-player");
	console.log(`CHECK generated party at x ${player.position.x.toFixed(0)}`);
	// A generated tile is streamed in: its id sits outside the start square (tile 4 and beyond east).
	const waited = Date.now();
	const none = process.env.KINFALL_EXPECT_NO_GENERATED === "1";
	if (!none)
		await expect
			.poll(async () => {
				const ids = (await canvas.getAttribute("data-detail-tile-ids")) ?? "";
				return ids.split(" ").some((id) => Number(id.split(":")[0]) >= 4);
			})
			.toBe(true);
	console.log(`CHECK generated first tile after ${Date.now() - waited} ms`);
	console.log(
		`CHECK generated live tiles ${(await canvas.getAttribute("data-detail-tile-ids")) ?? ""}`,
	);
	await page.waitForTimeout(2000);
	const frames = await frameTimes(page);
	console.log(
		`CHECK generated edge frame mean ${frames.mean.toFixed(1)} worst ${frames.worst.toFixed(1)}`,
	);
	await shot("generated-1-edge");
}

export type Player = {
	position: { x: number; y: number };
	marker: { x: number; y: number };
	destination?: { x: number; y: number };
};
type Foot = { side: string; error: number; lift?: number };

/** The save's camera looks 3 km from the company: the loading card must still lift. */
export async function farCameraShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	const began = Date.now();
	await loadAtEast(page, { farCamera: true });
	console.log(`CHECK far camera load ${Date.now() - began} ms`);
	await expect(canvas).toHaveAttribute("data-ready", "true");
	await shot("far-camera-1");
}

/**
 * The company walks east across the edge of the start square onto the ground beyond it, ordered with a real right
 * click and stepped on the test clock: four shots (before, at the border, on generated ground, 300 m beyond).
 */
export async function walkEastShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
) {
	await loadAtEast(page, { feet: true });
	await face();
	const where = () => read<Player>(canvas, "data-player");
	const ids = async () =>
		(await canvas.getAttribute("data-detail-tile-ids")) ?? "";
	const feet = async () => read<Foot[]>(canvas, "data-feet");
	const log = async (label: string) => {
		const { position } = await where();
		const soles = (await feet().catch(() => [])) ?? [];
		const worst = Math.max(0, ...soles.map(({ error }) => Math.abs(error)));
		console.log(
			`CHECK walk ${label} x ${position.x.toFixed(1)} y ${position.y.toFixed(1)} foot error ${worst.toFixed(3)} m tiles ${await ids()}`,
		);
	};
	await expect
		.poll(async () =>
			(await ids()).split(" ").some((id) => Number(id.split(":")[0]) >= 4),
		)
		.toBe(true);
	await log("before");
	await shot("walk-1-before");
	await page.keyboard.press("Control+a");
	// The map view (M, 600 m up) shows about 200 m ahead: the company walks east in legs, each
	// ordered with a real right click on the map, and the camera follows it between the legs.
	const leg = async () => {
		await page.keyboard.press("KeyM");
		await page.waitForTimeout(2500);
		const { marker } = await where();
		await page.mouse.click(marker.x, marker.y - 250, { button: "right" });
		await expect.poll(async () => (await where()).destination).toBeDefined();
		const to = (await where()).destination?.x ?? 0;
		console.log(`CHECK walk leg ordered to x ${to.toFixed(0)}`);
		await page.keyboard.press("KeyM");
		await page.waitForTimeout(2500);
		return to;
	};
	await leg();
	await page.getByRole("button", { name: "Suivre", exact: true }).click();
	const stops = [
		{ name: "walk-2-border", x: 4086 },
		{ name: "walk-3-generated", x: 4200 },
		{ name: "walk-4-beyond", x: 4396 },
	];
	let steps = 0;
	for (const stop of stops) {
		while ((await where()).position.x < stop.x) {
			if (steps++ > 600)
				throw new Error(`The company never reached x ${stop.x}`);
			if (!(await where()).destination) {
				await log("leg done");
				const to = await leg();
				if (to <= (await where()).position.x + 5)
					throw new Error(`The company cannot go further east than x ${to}`);
			}
			await stepRegionClock(page, 5000);
		}
		await log(stop.name);
		await shot(stop.name);
	}
	const frames = await frameTimes(page);
	console.log(
		`CHECK walk frame mean ${frames.mean.toFixed(1)} worst ${frames.worst.toFixed(1)}`,
	);
}

/** The mean absolute difference of two captures, over the three colour channels (0 to 255), read in a blank page. */
async function frameDifference(page: Page, one: Buffer, other: Buffer) {
	const scratch = await page.context().newPage();
	try {
		await scratch.goto("about:blank");
		return await scratch.evaluate(
			async ([first, second]) => {
				const pixels = async (base64: string) => {
					const blob = await (
						await fetch(`data:image/png;base64,${base64}`)
					).blob();
					const bitmap = await createImageBitmap(blob);
					const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
					const context = canvas.getContext("2d");
					if (!context) throw new Error("No 2d context");
					context.drawImage(bitmap, 0, 0);
					return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
				};
				const a = await pixels(first as string);
				const b = await pixels(second as string);
				let total = 0;
				let changed = 0;
				for (let at = 0; at < a.length; at += 4) {
					let worst = 0;
					for (let channel = 0; channel < 3; channel++) {
						const gap = Math.abs(
							(a[at + channel] ?? 0) - (b[at + channel] ?? 0),
						);
						total += gap;
						worst = Math.max(worst, gap);
					}
					if (worst > 16) changed++;
				}
				return {
					mean: total / ((a.length / 4) * 3),
					changed: changed / (a.length / 4),
				};
			},
			[one.toString("base64"), other.toString("base64")],
		);
	} finally {
		await scratch.close();
	}
}

/**
 * The world seed of a game: a new game draws one and the save keeps it; the same place under two seeds differs,
 * in the start square and beyond it; the first seed put back by a reload gives the same ground again.
 */
export async function seedShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
) {
	const drawn = Number(await canvas.getAttribute("data-world-seed"));
	await saveFromMenu(page);
	const saved = await page.evaluate(
		() => JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]")[0]?.save,
	);
	console.log(
		`CHECK seed new game drew ${drawn}, the save holds ${saved?.worldSeed} at version ${saved?.version}`,
	);
	if (!Number.isInteger(drawn) || saved?.worldSeed !== drawn)
		throw new Error("The new game's world seed was not saved");
	const seedA = 11;
	const seedB = 4_000_000_000;
	const look = async (name: string, east: number, seed: number) => {
		await reloadAt(page, east, { seed });
		await face();
		await expect(canvas).toHaveAttribute("data-world-seed", String(seed));
		if (east >= 4096)
			await expect
				.poll(async () =>
					((await canvas.getAttribute("data-detail-tile-ids")) ?? "")
						.split(" ")
						.some((id) => Number(id.split(":")[0]) >= 4),
				)
				.toBe(true);
		await page.waitForTimeout(2000);
		await shot(name);
		const bytes = await page.screenshot();
		console.log(
			`CHECK seed ${seed} at x ${east}: tiles ${(await canvas.getAttribute("data-detail-tile-ids")) ?? ""}`,
		);
		return bytes;
	};
	const startA = await look("seed-1-start-a", 1500, seedA);
	const startB = await look("seed-2-start-b", 1500, seedB);
	const beyondA = await look("seed-3-beyond-a", 4300, seedA);
	const beyondB = await look("seed-4-beyond-b", 4300, seedB);
	const beyondAgain = await look("seed-5-beyond-a-again", 4300, seedA);
	const report = async (label: string, one: Buffer, other: Buffer) => {
		const gap = await frameDifference(page, one, other);
		console.log(
			`CHECK seed difference ${label}: mean ${gap.mean.toFixed(2)} of 255, ${(gap.changed * 100).toFixed(2)} % of pixels over 16`,
		);
		return gap;
	};
	await report("start square, seed A against seed B", startA, startB);
	await report("beyond the border, seed A against seed B", beyondA, beyondB);
	const again = await report(
		"beyond the border, seed A against seed A after a reload",
		beyondA,
		beyondAgain,
	);
	const apart = await report(
		"beyond the border, seed B against seed A reloaded",
		beyondB,
		beyondAgain,
	);
	if (!(apart.mean > again.mean))
		throw new Error("Two world seeds drew the same ground beyond the border");
}

/**
 * The dressing of generated ground: the company stands at the border and at three places beyond it,
 * the camera facing east, and each stop reports the frame times (the same route runs before and after).
 */
export async function dressingShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
) {
	await saveFromMenu(page);
	for (const [name, east] of [
		["dressing-1-start", 3900],
		["dressing-2-border", 4400],
		["dressing-3-apron", 4800],
		["dressing-4-meadow", 5600],
	] as const) {
		await reloadAt(page, east);
		await face();
		await expect
			.poll(async () =>
				((await canvas.getAttribute("data-detail-tile-ids")) ?? "")
					.split(" ")
					.some((id) => Number(id.split(":")[0]) >= 4),
			)
			.toBe(true);
		// The plants are built a few at a time after the ground: give the last of them time to appear.
		await page.waitForTimeout(8000);
		const frames = await frameTimes(page);
		console.log(
			`CHECK dressing ${name} x ${east} frame mean ${frames.mean.toFixed(1)} worst ${frames.worst.toFixed(1)}`,
		);
		await shot(name);
	}
}
