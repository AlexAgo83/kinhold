import { expect, test } from "vitest";
import { regionTrade } from "./region-trade";

type Entries = readonly (readonly [string, () => void])[];

/** Two members side by side: the leader carries a bandage, the other is wounded and may be down. */
function setup(options: { dead?: boolean; down?: boolean } = {}) {
	const treated: string[] = [];
	const cues: [number, string | undefined][] = [];
	const revived: number[] = [];
	const lines: string[] = [];
	const menus: Entries[] = [];
	let clock = 0;
	let healerHealth = 100;
	const member = (name: string, bandages: boolean, wounds: unknown[]) => ({
		name: () => name,
		orders: { down: false, wait() {} },
		fieldCharacter: {
			pack: {
				width: 4,
				height: 4,
				items: bandages ? [{ id: "b1", kind: "bandages", at: "pack" }] : [],
			},
			save: () => ({
				profile: {
					wounds,
					stats: {},
					health: { torso: name === "Aid" ? healerHealth : 40 },
				},
			}),
			treat: (id: string) => {
				treated.push(id);
				return true;
			},
		},
	});
	const healer = member("Aid", true, []);
	const patient = member("Hurt", false, [{ bleeding: true }]);
	if (options.dead) patient.orders.down = true;
	const places = [{ position: { x: 0, y: 0 } }, { position: { x: 1, y: 0 } }];
	const trade = regionTrade({
		company: [healer, patient] as never,
		leader: () => 0,
		view: () =>
			({
				markers: () => [],
				placements: () => places,
				cue: (index: number, pose?: string) => cues.push([index, pose]),
			}) as never,
		hud: () =>
			({
				showMenu: (_: string, entries: Entries) => menus.push(entries),
				panel: { open: false, close() {} },
			}) as never,
		translator: () =>
			({ formatMessage: (key: string) => key, locale: "en" }) as never,
		walk() {},
		clock: () => clock,
		down: () => Boolean(options.down),
		revive: (index) => revived.push(index),
		journal: (message) =>
			lines.push(
				typeof message === "function"
					? message(((key: string) => key) as never)
					: String(message),
			),
	});
	return {
		trade,
		treated,
		cues,
		revived,
		lines,
		menus,
		tick: (ms: number) => {
			clock += ms;
			trade.frame();
		},
		hurt: () => {
			healerHealth = 10;
		},
	};
}

test("a wounded ally can be treated: the bandage is used after a few seconds and a fallen one gets up", () => {
	const run = setup({ down: true });
	run.trade.menu(1, { x: 0, y: 0 });
	const entries = run.menus[0] ?? [];
	expect(entries.map(([label]) => label)).toEqual([
		"hudSearchBody",
		"hudTreat",
	]);
	entries[1]?.[1]();
	run.tick(1000);
	expect(run.treated).toEqual([]);
	expect(run.cues).toEqual([[0, "kneel"]]);
	run.tick(4000);
	expect(run.treated).toEqual(["b1"]);
	expect(run.cues.at(-1)).toEqual([0, undefined]);
	expect(run.revived).toEqual([1]);
});

test("a blow to the one treating breaks the treatment and keeps the bandage", () => {
	const run = setup();
	run.trade.menu(1, { x: 0, y: 0 });
	run.menus[0]?.[1]?.[1]();
	run.hurt();
	run.tick(5000);
	expect(run.treated).toEqual([]);
	expect(run.lines).toContain("hudEventTreatBroken");
});

test("a dead member's body offers a search, not a trade or a treatment", () => {
	const run = setup({ dead: true });
	run.trade.menu(1, { x: 0, y: 0 });
	expect((run.menus[0] ?? []).map(([label]) => label)).toEqual([
		"hudSearchBody",
	]);
});
