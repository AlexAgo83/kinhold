/**
 * Swimmers off the west coast of seed 11 (M-2202, M-2223): the company 100 m out from the Thistlewake shore of the
 * `shore` scenario (M-2198), in about 4 m of water, with a wolf, a deer and a raider beside it. Each body in deep
 * water swims at the surface: the members and the raider with their swim clips, the wolf and the deer paddling with
 * their walk, sunk to the back. Seen from above twice, from near and from farther. The poses each body plays are
 * printed as CHECK lines.
 */
import { expect, type Locator, type Page } from "@playwright/test";
import { reloadAt, saveFromMenu } from "./capture-generated-tile";

const degrees = Math.PI / 180;
const out = { x: -5750, y: 0 };
const views = [
	{ name: "near", camera: { zoom: 16, pitch: 32 * degrees } },
	{ name: "far", camera: { zoom: 30, pitch: 40 * degrees } },
] as const;

/** The hostiles a save keeps, written as a save holds them: a wolf, a grazing deer and a raider. */
const swimmers = [
	{
		x: out.x + 5,
		y: out.y + 5,
		heading: 0,
		health: 75,
		maxHealth: 75,
		melee: 6,
		parry: 3,
		state: "lurk",
		next: 0,
	},
	{
		x: out.x - 6,
		y: out.y + 6,
		heading: 1.3,
		health: 60,
		maxHealth: 60,
		melee: 0,
		parry: 2,
		state: "graze",
		next: 0,
		kind: "deer",
		band: 1,
	},
	{
		x: out.x + 4,
		y: out.y - 5,
		heading: 2.4,
		health: 100,
		maxHealth: 100,
		state: "lurk",
		next: 0,
		kind: "bandit",
		seed: 8000,
		weapon: "knife",
	},
];

export async function swimShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	await saveFromMenu(page);
	await page.evaluate((dogs) => {
		const slots = JSON.parse(localStorage.getItem("kinfall.saves") ?? "[]");
		for (const { save } of slots)
			if (save.session?.pack) save.session.pack.dogs = dogs;
		localStorage.setItem("kinfall.saves", JSON.stringify(slots));
	}, swimmers);
	for (const { name, camera } of views) {
		await reloadAt(page, out.x, {
			north: out.y,
			seed: 11,
			camera: {
				...camera,
				yaw: -90 * degrees,
				x: out.x,
				y: out.y,
				free: true,
				attached: false,
			},
		});
		await expect
			.poll(
				async () => Number(await canvas.getAttribute("data-detail-tiles")),
				{ timeout: 120_000 },
			)
			.toBeGreaterThan(1);
		let last = -1;
		for (let wait = 0; wait < 20; wait++) {
			const now = Number(await canvas.getAttribute("data-detail-tiles"));
			if (now === last) break;
			last = now;
			await page.waitForTimeout(3_000);
		}
		await page.waitForTimeout(6_000);
		const player = JSON.parse(
			(await canvas.getAttribute("data-player")) ?? "{}",
		);
		console.log(
			`CHECK swim ${name}: member pose ${player.pose}, hostile poses ${await canvas.getAttribute("data-pack-poses")}`,
		);
		await shot(`swim-${name}`);
	}
}
