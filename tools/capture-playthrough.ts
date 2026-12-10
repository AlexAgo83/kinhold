/** A real run with real input, for the operator: pick, order a move, save, load, pick again, fight, search the body. */
import { join } from "node:path";
import type { Locator, Page, Video } from "@playwright/test";
import { softwareRenderer } from "./gpu-guard";
import { stepRegionClock } from "./region-browser-settings";

type Point = { x: number; y: number };
const read = async <T>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as T;

export async function playthroughShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	const folder = process.env.KINFALL_CAPTURE_DIR ?? "captures";
	// No 3D run on a software renderer: the card must be the one drawing.
	const renderer = await page.evaluate(() => {
		const gl = document.createElement("canvas").getContext("webgl2");
		const info = gl?.getExtension("WEBGL_debug_renderer_info");
		return String(gl?.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? 0));
	});
	console.log(`PLAYTHROUGH renderer: ${renderer}`);
	if (softwareRenderer.test(renderer))
		throw new Error(
			`Rendering on the CPU (${renderer}), not the graphics card`,
		);
	const lead = async () =>
		(await read<{ marker: Point }>(canvas, "data-player")).marker;
	const chip = page.locator(".kf-base-chip").first();
	const picked = () =>
		chip.waitFor().then(async () => {
			if ((await chip.getAttribute("aria-pressed")) !== "true")
				throw new Error("The lead is not picked");
		});
	let at = await lead();
	await page.mouse.click(at.x, at.y);
	await picked();
	await shot("walk-1-selected");
	await page.mouse.click(at.x + 80, at.y + 30, { button: "right" });
	await stepRegionClock(page, 4000);
	await shot("walk-2-moving");
	await page.keyboard.press("Space");
	await page.getByRole("button", { name: /^Menu/ }).click();
	const pause = page.locator(".kf-pause[open]");
	await pause.getByRole("button", { name: "Sauvegarder", exact: true }).click();
	await shot("save-1-saved");
	await page.keyboard.press("Escape");
	await pause.waitFor({ state: "hidden" });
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
	await picked();
	await shot("load-1-picked-at-once");
	await page.keyboard.press("Space");
	for (let step = 0; step < 80; step++) {
		await stepRegionClock(page, 3000);
		const dogs = await read<string[]>(canvas, "data-pack");
		if (dogs.some((state) => state === "chase" || state === "bite")) break;
	}
	await shot("fight-1-first-sight");
	// Everyone on the attack, so the fight ends on a body.
	await page.keyboard.press("Control+KeyA");
	await page.keyboard.press("KeyB");
	for (let step = 0; step < 60; step++) {
		await stepRegionClock(page, 2500);
		const dogs = await read<string[]>(canvas, "data-pack");
		if (step === 2) await shot("fight-2-blows");
		if (dogs.some((state) => state === "dead")) break;
	}
	await stepRegionClock(page, 1500);
	await shot("fight-3-after");
	const loot = await read<{ id: string }[]>(canvas, "data-loot");
	console.log(`PLAYTHROUGH loot ids: ${loot.map(({ id }) => id).join(", ")}`);
	await page.screenshot({ path: join(folder, "loot-ids.png") });
	// The body's marker floats over it: a real click on that marker is what a player does.
	const marker = page.locator(".kf-loot-marker[data-loot^=carcass]").first();
	// Markers show only while Alt is held, or over the selected object.
	await page.keyboard.down("Alt");
	await marker.waitFor({ timeout: 10_000 });
	await marker.hover();
	await shot("loot-1-hover-body");
	await marker.click();
	await page.keyboard.up("Alt");
	await stepRegionClock(page, 4000);
	await shot("loot-2-opened");
	await page
		.locator(".kf-hud-row", { hasText: "Fouiller" })
		.first()
		.click({ timeout: 15_000 });
	await stepRegionClock(page, 6000);
	await shot("loot-3-searched");
	const panel = page.locator(".kf-loot");
	console.log(
		`PLAYTHROUGH body panel: ${(await panel.allInnerTexts()).join(" | ").replace(/\s+/g, " ").slice(0, 400)}`,
	);
	await page.keyboard.press("Escape");
	// The fallen ally: its name in the company bar opens the care and trade menu.
	const fallen = page.locator("[class*=kf-base-chip]", { hasText: "À terre" });
	if (await fallen.count()) {
		await fallen.first().click({ button: "right" });
		await shot("heal-1-fallen-menu");
		console.log(
			`PLAYTHROUGH fallen menu: ${(await page.locator("[role=menu]:visible, .kf-menu:visible").allInnerTexts()).join(" | ").replace(/\s+/g, " ").slice(0, 300)}`,
		);
	}
}

/** The playthrough is filmed (light theme only, small) so the operator can watch the run. */
export const film = (
	scenario: string | undefined,
	theme: string,
	folder: string,
) =>
	scenario === "playthrough" && theme === "light"
		? { recordVideo: { dir: folder, size: { width: 960, height: 540 } } }
		: {};

/** Keeps the film under a stable name and drops the random one. */
export async function keepFilm(video: Video | null, folder: string) {
	if (!video) return;
	await video.saveAs(join(folder, "playthrough-light.webm"));
	await video.delete();
}

/** The scenarios that bring the companions and play on through the fights. */
export const playOn = [
	"melee",
	"strikes",
	"follow",
	"cursors",
	"combat",
	"overlap",
	"pick",
	"flee",
	"chase",
	"playthrough",
];
