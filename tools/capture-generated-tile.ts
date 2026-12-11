/** Generated tiles with real input: from the baked area to its east edge, looking out over generated ground. */
import { expect as assertion, type Locator, type Page } from "@playwright/test";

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
async function loadAtEast(page: Page) {
	await page.getByRole("button", { name: /^Menu/ }).click();
	const pause = page.locator(".kf-pause[open]");
	await pause.getByRole("button", { name: "Sauvegarder", exact: true }).click();
	await expect(
		pause.getByText("Partie sauvegardée", { exact: true }),
	).toBeVisible();
	const id = await page.evaluate((east) => {
		const slots = JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]");
		for (const { save } of slots) {
			for (const member of save.company) member.position.x = east;
			// The saved camera still looks at the old place: without it the game opens on the leader.
			save.camera = undefined;
		}
		localStorage.setItem("kinfall.saves", JSON.stringify(slots));
		return slots[0]?.id as string | undefined;
	}, eastEdge);
	if (!id) throw new Error("The game was not saved");
	await page.goto(`/?region=1&load=1&slot=${id}`);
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
