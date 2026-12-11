/**
 * The generated boots beside the figure's own boots, on both bodies, at rest and walking: in the Studio's
 * Equipment tab from the front and the side, then in game on the company, each put on by real mouse
 * clicks or, in game, by a saved company that wears them.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { centreLead } from "./capture-fight";
import { click, type Item, orbit, type Slot } from "./capture-helmet";

const boots = [
	["before", "Bottes", "boots"],
	["riding", "Bottes de cavalier", "ridingBoots"],
] as const;

/** Steps the Studio's animation choice with its arrow until it shows `name`. */
async function animate(page: Page, name: string) {
	const group = page.getByRole("group", { name: "Animation", exact: true });
	const value = group.locator(".kf-stepper__value");
	for (let i = 0; i < 40 && (await value.textContent()) !== name; i++)
		await click(page, group.getByRole("button", { name: /suivant/i }));
	await expect(value).toHaveText(name);
}

export async function bootsStudioShots(
	page: Page,
	shot: (name: string, clip?: Locator) => Promise<void>,
) {
	await page.goto("/?viewer=1&lang=fr");
	const canvas = page.getByLabel("Aperçu orbital du modèle");
	for (const [body, row] of [
		["woman", "Femme moyenne, vêtements séparés"],
		["man", "Homme moyen, vêtements séparés"],
	] as const) {
		const rail = page.getByRole("navigation", {
			name: "Catégories de modèles",
		});
		await click(page, rail.getByRole("button", { name: "Personnages" }));
		await click(
			page,
			page.locator(".kf-models__rows").getByText(row, { exact: true }),
		);
		await expect(canvas).toHaveAttribute(
			"data-model",
			`${body}-average-outfit`,
			{ timeout: 120_000 },
		);
		await click(
			page,
			page.getByRole("button", { name: "Équipement", exact: true }),
		);
		const slot = page.getByRole("group", { name: "Bottes", exact: true });
		// The whole equipment list, to read which garment variants the Studio offers.
		await shot(`boots-studio-${body}-equipment`);
		for (const [stage, label] of boots) {
			await click(page, slot.getByLabel(label, { exact: true }));
			await expect(slot.getByLabel(label, { exact: true })).toBeChecked();
			for (const [pose, clip] of [
				["rest", "Repos"],
				["walk", "Marche"],
			] as const) {
				await animate(page, clip);
				// Under reduced motion the Studio opens paused, its button reading "Lire": start the clip first.
				const play = page.getByRole("button", { name: "Lire" });
				if (await play.count()) await click(page, play);
				await page.waitForTimeout(700);
				// Pause mid-stride so both views show the same frame.
				await click(page, page.getByRole("button", { name: "Pause" }));
				// shortcut: the drag only roughly turns the orbit (about 1 rad per 1000 px); calibrate it to name the views exactly.
				await shot(`boots-studio-${body}-${stage}-${pose}-front`, canvas);
				await orbit(page, canvas, Math.PI / 2);
				await shot(`boots-studio-${body}-${stage}-${pose}-side`, canvas);
				await orbit(page, canvas, -Math.PI / 2);
				await click(page, page.getByRole("button", { name: "Lire" }));
			}
		}
	}
}

/** Every member of the saved company wears `kind` on the feet; the lead takes `body`. */
function wearing(slots: Slot[], kind: string, body: string) {
	const kinds = new Set<string>(boots.map(([, , item]) => item));
	for (const { save } of slots)
		for (const member of save.company) {
			if (member === save.company[0] && member.character)
				member.character.body = body;
			const inventory = member.sheet?.inventory;
			if (!inventory) continue;
			inventory.items = inventory.items.filter(
				(item: Item) => item.at !== "feet" && !kinds.has(item.kind),
			);
			inventory.items.push({ id: kind, kind, at: "feet" });
		}
	return slots;
}

export async function bootsGameShots(
	page: Page,
	shot: (name: string) => Promise<void>,
) {
	await page.getByRole("button", { name: /^Menu/ }).click();
	const pause = page.locator(".kf-pause[open]");
	await pause.getByRole("button", { name: "Sauvegarder", exact: true }).click();
	await expect(
		pause.getByText("Partie sauvegardée", { exact: true }),
	).toBeVisible();
	const saved = await page.evaluate(() =>
		localStorage.getItem("kinfall.saves"),
	);
	const slots = JSON.parse(saved ?? "[]") as Slot[];
	const id = slots[0]?.id;
	if (!id) throw new Error("The game was not saved");
	for (const body of ["man", "woman"] as const)
		for (const [stage, , kind] of boots) {
			await page.evaluate(
				(stored) => localStorage.setItem("kinfall.saves", stored),
				JSON.stringify(wearing(structuredClone(slots), kind, body)),
			);
			await page.goto(`/?region=1&load=1&slot=${id}`);
			await expect(page.locator(".kf-loading")).toBeHidden({
				timeout: 120_000,
			});
			const loaded = page.locator(".kf-base-canvas[data-ready=true]");
			await expect(loaded).toBeFocused({ timeout: 60_000 });
			await page.waitForTimeout(3000);
			await centreLead(page, loaded, 120);
			await page.mouse.move(683, 430);
			await page.mouse.wheel(0, -1400);
			await page.waitForTimeout(1500);
			await centreLead(page, loaded, 40);
			await page.mouse.move(683, 120);
			// Q turns the camera about the company: a quarter turn between the two views.
			for (const view of ["a", "b"]) {
				await shot(`boots-game-${body}-${stage}-rest-${view}`);
				await page.keyboard.down("KeyQ");
				await page.waitForTimeout(700);
				await page.keyboard.up("KeyQ");
				await page.waitForTimeout(500);
			}
			// Pick the lead, send the company a few steps across the screen and catch it mid-walk.
			const box = await loaded.boundingBox();
			if (!box) throw new Error("Missing canvas bounds");
			const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
			await page.mouse.click(centre.x, centre.y + 20);
			await page.mouse.click(centre.x + 260, centre.y + 60, {
				button: "right",
			});
			for (const view of ["a", "b"]) {
				await page.waitForTimeout(view === "a" ? 900 : 400);
				await shot(`boots-game-${body}-${stage}-walk-${view}`);
			}
		}
}
