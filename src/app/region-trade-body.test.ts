import { expect, test } from "vitest";
import { regionTrade } from "./region-trade";

/** A leader beside a member on the ground who wears a helmet: the bag that opens must hold it. */
function setup(state: { down: boolean }) {
	const shown: { box: { items: { id: string; at: unknown }[] } }[] = [];
	const worn = {
		width: 4,
		height: 2,
		items: [{ id: "helmet", kind: "helmet", at: "head" }],
	};
	const member = (name: string, pack: typeof worn) => ({
		name: () => name,
		orders: { down: false, wait() {} },
		fieldCharacter: {
			pack,
			packLimit: () => 30000,
			save: () => ({ profile: {} }),
		},
	});
	const trade = regionTrade({
		company: [
			member("Lead", { width: 4, height: 2, items: [] }),
			member("Fallen", worn),
		] as never,
		leader: () => 0,
		view: () =>
			({
				markers: () => [],
				placements: () => [
					{ position: { x: 0, y: 0 } },
					{ position: { x: 1, y: 0 } },
				],
			}) as never,
		hud: () =>
			({
				showMenu() {},
				panel: {
					open: false,
					close() {},
					show: (view: never) => shown.push(view),
				},
			}) as never,
		translator: () =>
			({ formatMessage: (key: string) => key, locale: "en" }) as never,
		walk() {},
		clock: () => 0,
		down: () => state.down,
		revive() {},
		journal() {},
	});
	return { trade, shown, worn };
}

test("the bag of a member on the ground shows what it wears, and dresses it again once up", () => {
	const state = { down: true };
	const { trade, shown, worn } = setup(state);
	trade.start(1);
	expect(shown[0]?.box.items[0]?.at).toEqual({ x: 0, y: 0 });
	state.down = false;
	trade.frame();
	expect(worn.items[0]?.at).toBe("head");
});

test("a standing member keeps what it wears when its bag opens", () => {
	const { trade, worn } = setup({ down: false });
	trade.start(1);
	expect(worn.items[0]?.at).toBe("head");
});
