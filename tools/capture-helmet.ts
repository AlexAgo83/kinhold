/**
 * The generated kettle helmet beside the figure's own helmet, on both bodies: in the Studio's Equipment tab
 * from three angles, then in game on the company, each put on by real mouse clicks or,
 * in game, by a saved company that wears it.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { centreLead } from "./capture-fight";

export async function click(page: Page, target: Locator) {
	await target.scrollIntoViewIfNeeded();
	const box = await target.boundingBox();
	if (!box) throw new Error("Missing control bounds");
	await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** Drags across the canvas: the orbit turns about 1 radian per 1000 pixels. */
export async function orbit(page: Page, canvas: Locator, radians: number) {
	const box = await canvas.boundingBox();
	if (!box) throw new Error("Missing canvas bounds");
	const y = box.y + box.height * 0.8;
	let left = radians * 1000;
	while (Math.abs(left) > 1) {
		const step = Math.sign(left) * Math.min(Math.abs(left), box.width * 0.6);
		const x = box.x + box.width / 2 - step / 2;
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x + step, y, { steps: 12 });
		await page.mouse.up();
		left -= step;
	}
}

const helmets = [
	["before", "Casque"],
	["after", "Chapel de fer"],
] as const;

export async function helmetStudioShots(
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
		const slot = page.getByRole("group", { name: "Casque", exact: true });
		for (const [stage, label] of helmets) {
			await click(page, slot.getByLabel(label, { exact: true }));
			await expect(slot.getByLabel(label, { exact: true })).toBeChecked();
			// shortcut: the drag only roughly turns the orbit (about 1 rad per 1000 px), so the views are numbered, not named; calibrate it to name them.
			for (const [view, turn] of [
				["view-1", 0.95],
				["view-2", Math.PI / 2],
				["view-3", Math.PI / 2],
			] as const) {
				await orbit(page, canvas, turn);
				await shot(`helmet-studio-${body}-${stage}-${view}`, canvas);
			}
			await orbit(page, canvas, -0.95 - Math.PI);
		}
		await click(page, slot.getByLabel("Aucune", { exact: true }));
	}
}

export type Item = { id: string; kind: string; at: unknown };
export type Slot = {
	id: string;
	save: {
		company: {
			character: { body: string } | null;
			sheet?: { inventory: { items: Item[] } };
		}[];
	};
};

/** Every head item of the game. */
const helmetKinds = [
	"helmet",
	"kettleHelmet",
	"leatherCap",
	"mailCoif",
	"ironCap",
	"nasalHelm",
	"greatHelm",
	"skullCrown",
];

/** Every member of the saved company puts `kind` on the head, in place of the helmet they carry; the lead takes `body`. */
function wearing(slots: Slot[], kind: string, body: string) {
	for (const { save } of slots)
		for (const member of save.company) {
			if (member === save.company[0] && member.character)
				member.character.body = body;
			const inventory = member.sheet?.inventory;
			if (!inventory) continue;
			inventory.items = inventory.items.filter(
				(item) => item.at !== "head" && !helmetKinds.includes(item.kind),
			);
			inventory.items.push({ id: kind, kind, at: "head" });
		}
	return slots;
}

export async function helmetGameShots(
	page: Page,
	canvas: Locator,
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
	for (const [stage, kind, body] of [
		["man-before", "helmet", "man"],
		["man-after", "kettleHelmet", "man"],
		["woman-before", "helmet", "woman"],
		["woman-after", "kettleHelmet", "woman"],
		["man-leather", "leatherCap", "man"],
		["man-coif", "mailCoif", "man"],
		["man-skullcap", "ironCap", "man"],
		["woman-coif", "mailCoif", "woman"],
		["man-crest", "nasalHelm", "man"],
		["man-great", "greatHelm", "man"],
		["man-skull", "skullCrown", "man"],
		["woman-crest", "nasalHelm", "woman"],
		["woman-great", "greatHelm", "woman"],
		["woman-skull", "skullCrown", "woman"],
	] as const) {
		await page.evaluate(
			(stored) => localStorage.setItem("kinfall.saves", stored),
			JSON.stringify(wearing(structuredClone(slots), kind, body)),
		);
		await page.goto(`/?region=1&load=1&slot=${id}`);
		await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
		const loaded = page.locator(".kf-base-canvas[data-ready=true]");
		await expect(loaded).toBeFocused({ timeout: 60_000 });
		await page.waitForTimeout(3000);
		await centreLead(page, loaded, 120);
		await page.mouse.move(683, 430);
		await page.mouse.wheel(0, -1400);
		await page.waitForTimeout(1500);
		await centreLead(page, loaded, 40);
		await page.mouse.move(683, 120);
		// Q turns the camera about the company: four quarter views, whichever way the members face.
		for (const view of ["a", "b", "c", "d"]) {
			await shot(`helmet-game-${stage}-${view}`);
			await page.keyboard.down("KeyQ");
			await page.waitForTimeout(700);
			await page.keyboard.up("KeyQ");
			await page.waitForTimeout(500);
		}
	}
	void canvas;
}
