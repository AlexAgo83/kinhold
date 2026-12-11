/** Generated tiles with real input: from the baked area to its east edge, looking out over generated ground. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";
import { stepRegionClock } from "./region-browser-settings";

const expect = assertion.configure({ timeout: 60_000 });

/** The mean and worst frame time over a couple of seconds of the real page, in milliseconds. */
async function frameTimes(page: Page) {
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

const read = async <T>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as T;

/** Where the company stands for the shots, in metres: near the east edge of the baked area (x 4096)*/
const eastEdge = Number(process.env.EAST ?? 3900);

/**
 * Saves from the menu, moves the whole company to the east edge of the baked area in the save, loads
 * it and plays on: the party cannot walk the 3 km there in a test, and the camera never leaves it.
 */
async function loadAtEast(
	page: Page,
	options: { farCamera?: boolean; feet?: boolean } = {},
) {
	await page.getByRole("button", { name: /^Menu/ }).click();
	const pause = page.locator(".kf-pause[open]");
	await pause.getByRole("button", { name: "Sauvegarder", exact: true }).click();
	await expect(
		pause.getByText("Partie sauvegardée", { exact: true }),
	).toBeVisible();
	const id = await page.evaluate(
		({ east, far }) => {
			const slots = JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]");
			for (const { save } of slots) {
				for (const member of save.company) member.position.x = east;
				// The saved camera still looks at the old place: without it the game opens on the leader. A far
				// camera is kept as saved, 3 km from the company: a free camera left behind, as a save would hold it.
				if (!far) save.camera = undefined;
			}
			localStorage.setItem("kinfall.saves", JSON.stringify(slots));
			return slots[0]?.id as string | undefined;
		},
		{ east: eastEdge, far: options.farCamera === true },
	);
	if (!id) throw new Error("The game was not saved");
	await page.goto(
		`/?region=1&load=1&slot=${id}${options.feet ? "&inspectFeet=1" : ""}`,
	);
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	if (await page.getByRole("button", { name: "Reprendre" }).isVisible())
		await page.keyboard.press("Space");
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
	// A generated tile is streamed in: its id sits outside the baked square (tile 4 and beyond east).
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

type Player = {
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
 * The company walks east across the edge of the baked area onto generated ground, ordered with a real right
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
