/** For the roam capture: a wandering band of wolves walks into the company, and raiders roam by. */
import { expect, type Locator, type Page } from "@playwright/test";
import { centreLead } from "./capture-fight";
import { stepRegionClock } from "./region-browser-settings";

type Point = { x: number; y: number };
const read = async <Shape>(canvas: Locator, name: string) =>
	JSON.parse((await canvas.getAttribute(name)) ?? "null") as Shape;

const wanderer = (
	at: Point,
	band: number,
	bound: Point,
	raider?: { seed: number; weapon: "knife" | "sword" },
) => ({
	...at,
	heading: 0,
	health: raider ? 100 : 75,
	maxHealth: raider ? 100 : 75,
	melee: raider ? 7 : 6,
	parry: raider ? 4 : 3,
	state: "roam",
	next: 0,
	band,
	bound,
	...(raider ? { kind: "bandit", ...raider } : {}),
});

/**
 * A save of two members standing in the wild, with a world seed for wandering bands, every square around
 * already visited today so nothing else turns up: three wolves roam in from 26 m east, heading for the
 * company, and two raiders roam north of it, on their way across the wolves' path.
 */
const roamSave = (at: Point) => {
	const roamed: string[] = [];
	for (let cx = -4; cx <= 4; cx++)
		for (let cy = -4; cy <= 4; cy++)
			roamed.push(
				`${Math.floor(at.x / 60) + cx},${Math.floor(at.y / 60) + cy}`,
			);
	const wolves = { x: at.x, y: at.y };
	const crossing = { x: at.x + 22, y: at.y - 20 };
	return {
		version: 5,
		scene: "region",
		region: "thistlewake",
		day: 1,
		hour: 11,
		company: [0, 1.5].map((dx) => ({
			character: null,
			position: { x: at.x + dx, y: at.y },
			heading: 0,
			orders: { gait: "walk", task: "idle", goals: [], wood: 0 },
		})),
		selected: 0,
		session: {
			speed: 1,
			selected: true,
			others: [1],
			groups: [],
			pack: {
				dogs: [
					...[0, 1, 2].map((index) =>
						wanderer(
							{ x: at.x + 26 + index * 1.5, y: at.y + (index % 2) * 1.6 },
							101,
							wolves,
						),
					),
					...[0, 1].map((index) =>
						wanderer(
							{ x: at.x + 22 + index * 2.4, y: at.y + 24 },
							202,
							crossing,
							{ seed: 9100 + index, weapon: index ? "knife" : "sword" },
						),
					),
				],
				spawnedOn: 1,
				raidedOn: 1,
				seen: false,
				clock: 0,
				stances: ["attack", "attack"],
				fallen: [],
				memberNext: [0, 0],
				roamSeed: 4242,
				roamDay: 1,
				roamed,
			},
		},
	};
};

/**
 * Loads the wanderers where the new game stands, frames the company from a little way off, and plays the
 * meeting a fifth of a game second at a time: a shot as the wolves roam in, one as they charge, and the fight.
 */
export async function roamShots(
	page: Page,
	canvas: Locator,
	shot: (name: string) => Promise<void>,
) {
	const lead = (
		await read<{ company: { position: Point }[] }>(canvas, "data-player")
	).company[0]?.position ?? { x: 1030, y: 1030 };
	await page.evaluate((save) => {
		localStorage.setItem(
			"kinfall.saves",
			JSON.stringify([
				{
					id: "roam",
					save,
					kind: "manual",
					place: "thistlewake",
					savedAt: Date.now(),
				},
			]),
		);
	}, roamSave(lead));
	await page.goto("/?region=1&load=1&slot=roam");
	await expect(page.locator(".kf-loading")).toBeHidden({ timeout: 120_000 });
	const loaded = page.locator(".kf-base-canvas[data-ready=true]");
	await expect(loaded).toBeFocused({ timeout: 60_000 });
	await page.waitForTimeout(4000);
	await centreLead(page, loaded, 120);
	await page.mouse.move(683, 430);
	await page.mouse.wheel(0, -400);
	await page.waitForTimeout(1500);
	await centreLead(page, loaded, 40);
	await page.mouse.move(683, 120);
	console.log("roam start", await loaded.getAttribute("data-pack"));
	await shot("roam-1-wandering");
	let charged = false;
	let bitten = false;
	for (let step = 0; step < 200 && !bitten; step++) {
		await stepRegionClock(page, 200);
		const states = await read<string[]>(loaded, "data-pack");
		if (step % 10 === 0) console.log("roam step", step, states.join(" "));
		if (step === 3 || step === 25) {
			// Fine samples of the limbs, a 70 ms apart, to see a clip move.
			for (let fine = 0; fine < 10; fine++) {
				await stepRegionClock(page, 70);
				console.log(
					"roam fine",
					step,
					await loaded.getAttribute("data-pack-poses"),
					await loaded.evaluate((node) =>
						JSON.stringify(
							JSON.parse(node.dataset.packBodies ?? "[]")
								.slice(0, 3)
								.map(
									(body: {
										snout?: { x: number; y: number };
										rump?: { x: number; y: number };
										x: number;
										y: number;
									}) => [
										Math.round(((body.snout?.x ?? 0) - body.x) * 1000),
										Math.round(((body.snout?.y ?? 0) - body.y) * 1000),
										Math.round(((body.rump?.x ?? 0) - body.x) * 1000),
									],
								),
						),
					),
				);
			}
		}
		if (step % 4 === 0)
			console.log(
				"roam anim",
				step,
				await loaded.getAttribute("data-pack-poses"),
				await loaded.evaluate((node) =>
					JSON.stringify(
						JSON.parse(node.dataset.packBodies ?? "[]").map(
							(body: { pulse?: number }) => body.pulse,
						),
					),
				),
			);
		if (!charged && states.slice(0, 3).includes("chase")) {
			charged = true;
			await shot("roam-2-charge");
		}
		bitten = states.slice(0, 3).includes("bite");
	}
	if (!bitten) throw new Error("The wolves never reached the company");
	for (let frame = 3; frame <= 4; frame++) {
		await stepRegionClock(page, 700);
		console.log("roam fight", await loaded.getAttribute("data-pack"));
		await shot(`roam-${frame}-fight`);
	}
}
