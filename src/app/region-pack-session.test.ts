import { expect, test, vi } from "vitest";
import { startingProfile } from "../sim/field-character";
import * as simulation from "../sim/pack";
import { spawnRoamers } from "../sim/pack-roamers";
import { regionPackSession } from "./region-pack-session";
import type { PackHooks } from "./region-pack-support";

vi.mock("../ui/motion", () => ({ isMotionReduced: () => false }));

const make = (hooks: Partial<PackHooks> = {}, company = [{}, {}]) =>
	regionPackSession(company as never, {
		view: () => ({
			dogAt: () => -1,
			placements: () => [],
			markers: () => [],
			dogMarkers: () => [],
			blood: {
				bleeding: () => {},
				spray: () => {},
				stain: () => {},
				frame: () => {},
			},
			cue: () => {},
			draw: () => {},
			face: () => {},
			showPack: () => {},
		}),
		clock: { elapsed: () => 0, hours: () => 0 },
		journal: () => {},
		walk: () => {},
		pause: () => {},
		chosen: () => [],
		menu: () => {},
		translator: () => ({}) as never,
		recruit: () => false,
		disarmed: () => {},
		slain: () => {},
		sound: () => {},
		floats: { update: () => {}, pop: () => {} },
		...hooks,
	});

test("a pack, its stances, its members' nerve and its fallen come back as a save kept them", () => {
	const pack = make();
	const saved = {
		dogs: simulation.ditchdogs({ x: 10, y: 20 }),
		spawnedOn: 2,
		raidedOn: -1,
		seen: true,
		clock: 12.5,
		stances: ["flee", "hold"] as ("flee" | "hold")[],
		// The first broke in the middle of a rout and rallies to the attack; the second holds on the player's order.
		nerves: [{ broke: "attack" as const }, { held: true }],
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
		nerves: [{ broke: "dance", wavering: "soon", held: 1 }] as never,
		fallen: [9],
	});
	expect(pack.snapshot().nerves).toEqual([{}, {}]);
	expect(pack.snapshot().dogs).toEqual([]);
	expect(pack.snapshot().stances).toEqual(["attack", "attack"]);
	expect(pack.snapshot().fallen).toEqual([]);
});

function fightFixture() {
	const profile = startingProfile(0, "thistlewake", "scout");
	const point = { x: 10, y: 20 };
	const stain = vi.fn();
	const bleeding = vi.fn();
	const spray = vi.fn();
	const slain = vi.fn();
	let elapsed = 0;
	const pack = make(
		{
			clock: { elapsed: () => elapsed, hours: () => 0 },
			view: () => ({
				dogAt: () => -1,
				placements: () => [{ position: point }],
				markers: () => [],
				dogMarkers: () => [],
				blood: { bleeding, spray, stain, frame: () => {} },
				cue: () => {},
				draw: () => {},
				face: () => {},
				showPack: () => {},
			}),
			slain,
		},
		[
			{
				fieldCharacter: {
					save: () => ({ profile, inventory: { items: [] } }),
					paceFactor: () => 1,
				},
				orders: { down: false },
			},
		],
	);
	return {
		pack,
		point,
		profile,
		spray,
		stain,
		bleeding,
		slain,
		advance: (dt: number) => {
			elapsed += dt;
			pack.step(dt);
			pack.paint();
		},
	};
}

test("an open wound supplies simulation positions without an active pack and stops after bandaging", () => {
	const { profile, point, spray, bleeding, advance } = fightFixture();
	const wound = profile.wounds[0];
	if (!wound) throw new Error("Missing starting wound");
	advance(0);
	wound.bleeding = true;
	advance(1000);
	wound.bleeding = false;
	advance(1000);
	expect(bleeding.mock.calls).toEqual([
		[0, undefined],
		[0, point],
		[0, undefined],
	]);
	expect(spray).not.toHaveBeenCalled();
});

test("wounding bites and strikes spray at their targets while missed attacks leave no blood", () => {
	const { pack, point, spray, stain, slain, advance } = fightFixture();
	const body = { x: 11, y: 20 };
	pack.restore({ dogs: simulation.ditchdogs(body, 1) });
	const step = vi.spyOn(simulation, "stepPack").mockReturnValueOnce([
		{ type: "bite", dog: 0, member: 0, hit: false },
		{ type: "bite", dog: 0, member: 0, hit: true, lost: 0 },
		{
			type: "bite",
			dog: 0,
			member: 0,
			hit: true,
			part: "rightLeg",
			lost: 12,
			bleeding: true,
		},
		{ type: "strike", dog: 0, member: 0, hit: false, slain: false },
		{ type: "strike", dog: 0, member: 0, hit: true, slain: true },
	]);
	try {
		advance(100);
		expect(spray.mock.calls).toEqual([
			[point, 0.45],
			[body, 0.55],
		]);
		expect(stain.mock.calls).toEqual([
			[point, 0.35, 480_000],
			[body, 0.9, 480_000],
		]);
		expect(slain).toHaveBeenCalledExactlyOnceWith(
			0,
			body,
			["meat", "meat"],
			false,
		);
	} finally {
		step.mockRestore();
	}
});

test("the music hears a lurking pack in view as near, a chasing one as a fight, a far one as none", () => {
	const pack = make({
		view: () => ({
			dogAt: () => -1,
			placements: () => [{ position: { x: 0, y: 0 } }],
			markers: () => [],
			dogMarkers: () => [],
			blood: {
				bleeding: () => {},
				spray: () => {},
				stain: () => {},
				frame: () => {},
			},
			cue: () => {},
			draw: () => {},
			face: () => {},
			showPack: () => {},
		}),
	});
	expect(pack.threat()).toBe("none");
	pack.restore({ dogs: simulation.ditchdogs({ x: 30, y: 0 }) });
	expect(pack.threat()).toBe("near");
	pack.restore({ dogs: simulation.ditchdogs({ x: 60, y: 0 }) });
	expect(pack.threat()).toBe("none");
	const dogs = simulation.ditchdogs({ x: 60, y: 0 });
	dogs.forEach((dog, index) => {
		dog.state = index ? "dead" : "chase";
	});
	pack.restore({ dogs });
	expect(pack.threat()).toBe("fight");
});

test("a hostile is looked at while it stands, and a save forgets the look", () => {
	const pack = make();
	const dogs = simulation.ditchdogs({ x: 10, y: 20 });
	pack.restore({ dogs });
	pack.inspect(1);
	expect(pack.inspected()?.index).toBe(1);
	pack.inspect();
	expect(pack.inspected()).toBeUndefined();
	// A dead dog cannot be looked at.
	pack.restore({
		dogs: dogs.map((dog, index) =>
			index === 1 ? { ...dog, state: "dead" as const } : dog,
		),
	});
	pack.inspect(1);
	expect(pack.inspected()).toBeUndefined();
	pack.inspect(0);
	expect(pack.inspected()?.index).toBe(0);
	pack.restore({ dogs });
	expect(pack.inspected()).toBeUndefined();
});

test("two members attacking one wolf from one spot are sent to two places round it, clear of it and of each other", () => {
	const profile = startingProfile(0, "thistlewake", "scout");
	const spot = { x: 10, y: 20 };
	const walks = new Map<number, { x: number; y: number }>();
	let elapsed = 0;
	const member = {
		fieldCharacter: {
			save: () => ({ profile, inventory: { items: [] } }),
			paceFactor: () => 1,
		},
		orders: { down: false },
	};
	const pack = make(
		{
			clock: { elapsed: () => elapsed, hours: () => 0 },
			walk: (index, point) => walks.set(index, point),
			view: () => ({
				dogAt: () => -1,
				placements: () => [{ position: spot }, { position: spot }],
				markers: () => [],
				dogMarkers: () => [],
				blood: {
					bleeding: () => {},
					spray: () => {},
					stain: () => {},
					frame: () => {},
				},
				cue: () => {},
				draw: () => {},
				face: () => {},
				showPack: () => {},
			}),
		},
		[member, member],
	);
	const [wolf] = simulation.ditchdogs({ x: 13, y: 20 }, 1);
	pack.restore({
		dogs: [{ ...(wolf as simulation.Dog), heading: -Math.PI / 2 }],
	});
	for (let frame = 0; frame < 4 && walks.size < 2; frame++) {
		elapsed += 600;
		pack.step(600);
		pack.paint();
	}
	// A member already standing at its place is not sent there again.
	const [first, second] = [walks.get(0) ?? spot, walks.get(1) ?? spot];
	expect(Math.hypot(first.x - second.x, first.y - second.y)).toBeGreaterThan(
		0.8,
	);
});

test("a new game brings wandering bands and a save keeps them; an old save keeps the scripted dusk pack", () => {
	const profile = startingProfile(0, "thistlewake", "scout");
	let hours = 0;
	const member = {
		fieldCharacter: {
			save: () => ({ profile, inventory: { items: [] } }),
			paceFactor: () => 1,
		},
		orders: { down: false, gait: "walk" },
	};
	const view = () => ({
		dogAt: () => -1,
		placements: () => [{ position: { x: 0, y: 0 } }],
		markers: () => [],
		dogMarkers: () => [],
		blood: { bleeding() {}, spray() {}, stain() {}, frame() {} },
		cue() {},
		draw() {},
		face() {},
		showPack() {},
	});
	const clock = { elapsed: () => 0, hours: () => hours };
	// A world whose first day brings a band near the start.
	const seed = Array.from({ length: 50 }, (_, s) => s).find((s) => {
		const dogs: simulation.Dog[] = [];
		spawnRoamers(dogs, [{ x: 0, y: 0 }], s, 0, new Set());
		return dogs.length > 0;
	});
	const fresh = make({ seed, view, clock }, [member]);
	fresh.step(0);
	fresh.paint();
	const saved = fresh.snapshot();
	expect(saved.roamSeed).toBe(seed);
	expect(saved.roamed?.length).toBeGreaterThan(0);
	expect(saved.dogs.length).toBeGreaterThan(0);
	expect(
		saved.dogs.every((dog) => dog.state === "roam" && dog.band !== undefined),
	).toBe(true);
	const loaded = make({ seed: 99, view, clock }, [member]);
	loaded.restore(saved);
	expect(loaded.snapshot()).toEqual(saved);
	// A save from before the wanderers: at dusk the scripted pack comes.
	const old = make({ seed: 99, view, clock }, [member]);
	old.restore({ dogs: [], spawnedOn: -1 });
	hours = 20;
	old.step(0);
	old.paint();
	expect(old.snapshot().roamSeed).toBeUndefined();
	expect(old.snapshot().dogs.map(({ band }) => band)).toEqual([
		undefined,
		undefined,
		undefined,
	]);
});
