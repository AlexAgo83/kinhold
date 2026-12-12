/**
 * The places of the generated start (M-2035, `biome-look:start-pair`): until M-2067 the same save was loaded
 * twice at each place, once on the baked square it replaced; now once, on the generated start. The company
 * stands 40 m west of the place facing east (the human view), then the free camera looks east over it from
 * 150 m; both at noon.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { REAL_MILLISECONDS_PER_HOUR } from "../src/sim/game-clock";
import { startFord } from "../src/sim/world/start-river";
import { read, reloadAt, waitFloraBuilt } from "./capture-generated-tile";

/**
 * The places compared (M-2049): the ford of world seeds 7, 11 and 1234, where the river's shore and the grain
 * show, and the plateau of tile 1,1 (512 to 1024 m) on seed 11, the one tile whose drainage stays out of band.
 */
const spots = [
	...[7, 11, 1234].map((seed) => ({
		seed,
		name: `${seed}`,
		...startFord(seed),
	})),
	{ seed: 11, name: "11-plateau", x: 800, y: 768 },
];
const degrees = Math.PI / 180;

export async function startPairShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
	save: () => Promise<void>,
	only?: string,
) {
	const ready = async () => {
		await expect
			.poll(
				async () => Number(await canvas.getAttribute("data-detail-tiles")),
				{ timeout: 120_000 },
			)
			.toBeGreaterThan(1);
		// The plants of a far place take longer than 10 s to build on the capture host: the shots of M-2049 were
		// taken before them (flora pending), which read as a ground without plants.
		await waitFloraBuilt(page, canvas, 60_000);
	};
	// A load starts the day at 7 h again: the test clock is moved on 5 hours after each load.
	const noon = async () => {
		await page.evaluate((later) => {
			const clock = window.kinfallTestClock;
			if (clock) clock.now += later;
		}, 5 * REAL_MILLISECONDS_PER_HOUR);
		await page.waitForTimeout(4_000);
	};
	await save();
	const side = "generated";
	for (const ford of spots.filter((spot) => !only || spot.name === only)) {
		await reloadAt(page, ford.x - 40, {
			feet: true,
			north: ford.y,
			seed: ford.seed,
		});
		await face();
		await ready();
		await noon();
		// The flora wait gives up silently: say whether the plants were built when the shot was taken.
		console.log(
			`CHECK start-pair ${ford.name} ${side} flora pending ${await canvas.getAttribute("data-flora-pending")} camera ${await canvas.getAttribute("data-camera")} player ${await canvas.getAttribute("data-player")}`,
		);
		await shot(`start-${ford.name}-${side}-human`);
		await reloadAt(page, ford.x, {
			north: ford.y,
			seed: ford.seed,
			camera: {
				zoom: 150,
				pitch: 58 * degrees,
				yaw: 90 * degrees,
				x: ford.x,
				y: ford.y,
				free: true,
				attached: false,
			},
		});
		await ready();
		await noon();
		// A saved tilt is not kept on load: raise the view with a real middle drag upward, as a player would.
		await page.mouse.move(683, 400);
		await page.mouse.down({ button: "middle" });
		for (let step = 1; step <= 10; step++)
			await page.mouse.move(683, 400 - step * 6);
		await page.mouse.up({ button: "middle" });
		await page.mouse.move(683, 120);
		await page.waitForTimeout(4_000);
		await shot(`start-${ford.name}-${side}-high`);
	}
}

/**
 * The arrival on the generated start (M-2005, `biome-look:arrival-pair`): on world seeds 7, 11 and 1234, the
 * save is stored back as an old one (version 10, from the baked square) and loaded: the company arrives where
 * a new game would, the save's camp moving with it. The human view is taken there, then the free camera from
 * 150 m over the arrival; both at noon. Until M-2067 each seed was also loaded on the baked square.
 */
export async function arrivalPairShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
	face: () => Promise<void>,
	save: () => Promise<void>,
) {
	const ready = async () => {
		await expect
			.poll(
				async () => Number(await canvas.getAttribute("data-detail-tiles")),
				{ timeout: 120_000 },
			)
			.toBeGreaterThan(1);
		// The plants of a far place take longer than 10 s to build on the capture host: the shots of M-2049 were
		// taken before them (flora pending), which read as a ground without plants.
		await waitFloraBuilt(page, canvas, 60_000);
	};
	const noon = async () => {
		await page.evaluate((later) => {
			const clock = window.kinfallTestClock;
			if (clock) clock.now += later;
		}, 5 * REAL_MILLISECONDS_PER_HOUR);
		await page.waitForTimeout(4_000);
	};
	const stored = (version: number, seed: number) =>
		page.evaluate(
			({ version, seed }) => {
				const slots = JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]");
				for (const { save } of slots) {
					save.version = version;
					save.worldSeed = seed;
					save.camera = undefined;
				}
				localStorage.setItem("kinfall.saves", JSON.stringify(slots));
				return slots[0]?.id as string;
			},
			{ version, seed },
		);
	await save();
	const side = "generated";
	for (const seed of [7, 11, 1234]) {
		const id = await stored(10, seed);
		await page.goto(`/?region=1&load=1&slot=${id}&inspectFeet=1`);
		await expect(page.locator(".kf-loading")).toBeHidden({
			timeout: 120_000,
		});
		await expect(page.locator(".kf-base-canvas[data-ready=true]")).toBeFocused({
			timeout: 60_000,
		});
		if (await page.getByRole("button", { name: "Reprendre" }).isVisible())
			await page.keyboard.press("Space");
		const arrival = (
			await read<{ position: { x: number; y: number } }>(canvas, "data-player")
		).position;
		console.log(
			`CHECK arrival-pair seed ${seed} ${side} arrives at ${arrival.x.toFixed(1)}, ${arrival.y.toFixed(1)}`,
		);
		await face();
		await ready();
		await noon();
		console.log(
			`CHECK arrival-pair ${seed} human flora pending ${await canvas.getAttribute("data-flora-pending")} camera ${await canvas.getAttribute("data-camera")}`,
		);
		await shot(`arrival-${seed}-${side}-human`);
		await stored(11, seed);
		await reloadAt(page, arrival.x, {
			north: arrival.y,
			seed,
			camera: {
				zoom: 150,
				pitch: 58 * degrees,
				yaw: 90 * degrees,
				x: arrival.x,
				y: arrival.y,
				free: true,
				attached: false,
			},
		});
		await ready();
		await noon();
		await page.mouse.move(683, 400);
		await page.mouse.down({ button: "middle" });
		for (let step = 1; step <= 10; step++)
			await page.mouse.move(683, 400 - step * 6);
		await page.mouse.up({ button: "middle" });
		await page.mouse.move(683, 120);
		await page.waitForTimeout(4_000);
		console.log(
			`CHECK arrival-pair ${seed} high flora pending ${await canvas.getAttribute("data-flora-pending")} camera ${await canvas.getAttribute("data-camera")}`,
		);
		await shot(`arrival-${seed}-${side}-high`);
	}
}
