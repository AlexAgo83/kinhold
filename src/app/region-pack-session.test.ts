import { expect, test } from "vitest";
import { ditchdogs } from "../sim/pack";
import { regionPackSession } from "./region-pack-session";

const make = () =>
	regionPackSession([{}, {}] as never, {
		view: () => ({
			dogAt: () => -1,
			placements: () => [],
			markers: () => [],
			dogMarkers: () => [],
			blood: { spray: () => {}, stain: () => {} },
			cue: () => {},
			draw: () => {},
			showPack: () => {},
		}),
		clock: { elapsed: () => 0, hours: () => 0 },
		journal: () => {},
		walk: () => {},
		pause: () => {},
		chosen: () => [],
		menu: () => {},
		translator: () => ({}) as never,
		slain: () => {},
		sound: () => {},
		floats: { update: () => {}, pop: () => {} },
	});

test("a pack, its stances and its fallen come back as a save kept them", () => {
	const pack = make();
	const saved = {
		dogs: ditchdogs({ x: 10, y: 20 }),
		spawnedOn: 2,
		raidedOn: -1,
		seen: true,
		clock: 12.5,
		stances: ["flee", "hold"] as ("flee" | "hold")[],
		fallen: [1],
		memberNext: [3, 4],
	};
	pack.restore(saved);
	expect(pack.snapshot()).toEqual(saved);
});

test("a save with nonsense in it leaves the pack empty and the stances as they were", () => {
	const pack = make();
	pack.restore({
		dogs: [{ x: Number.NaN }] as never,
		stances: ["dance"] as never,
		fallen: [9],
	});
	expect(pack.snapshot().dogs).toEqual([]);
	expect(pack.snapshot().stances).toEqual(["attack", "attack"]);
	expect(pack.snapshot().fallen).toEqual([]);
});
