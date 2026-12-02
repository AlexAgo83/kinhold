import { expect, test } from "vitest";
import { fordEncounter } from "../../content/ford-combat";
import { COMBAT_TICK_MICROSECONDS } from "../sim/combat";
import { createSquadCombat } from "../sim/combat-squad";

const encounter = 123_000_000;
const onRoad = (seed: number) => createSquadCombat(fordEncounter(false), seed);

test("the same seeded capture offers rescue and leave and records each choice", () => {
	function rescue(batch: number) {
		const fight = onRoad(10);
		const advance = () => {
			for (let elapsed = 0; elapsed < encounter; elapsed += batch)
				fight.advance(batch);
		};
		advance();
		expect(fight.snapshot().winner).toBe("raiders");
		expect(fight.squad().casualties).toContainEqual([1, "captured"]);
		expect(fight.squad().options).toContainEqual(
			expect.objectContaining({ id: 3, injured: [1, 2] }),
		);
		fight.order("rescue", 3, 1);
		expect(fight.snapshot().camp).toBeDefined();
		expect(fight.squad().chronicle).toContainEqual(
			expect.objectContaining({
				kind: "memory",
				memory: expect.objectContaining({ kind: "setOutToRescue", other: 1 }),
			}),
		);
		advance();
		expect(fight.snapshot().winner).toBe("company");
		expect(fight.squad().casualties).toContainEqual([1, "rescued"]);
		expect(fight.squad().chronicle).toContainEqual(
			expect.objectContaining({
				kind: "memory",
				memory: expect.objectContaining({
					kind: "savedMe",
					speaker: 1,
					other: 3,
				}),
			}),
		);
		return fight.squad();
	}
	expect(rescue(COMBAT_TICK_MICROSECONDS)).toEqual(rescue(encounter));

	const leave = onRoad(10);
	leave.advance(encounter);
	leave.order("leave", 3, 1);
	leave.order("leave", 3, 1);
	expect(leave.squad().resolved).toEqual([[1, "left"]]);
	expect(leave.squad().casualties).toContainEqual([1, "captured"]);
	expect(
		leave
			.squad()
			.chronicle.filter(
				(entry) =>
					entry.kind === "memory" && entry.memory.kind === "abandonedMe",
			),
	).toMatchObject([
		{ memory: { speaker: 1, other: 3, fallTick: 53, captivity: true } },
	]);
	leave.escape(1);
	expect(leave.squad().casualties).toContainEqual([1, "captured"]);
	leave.wait();
	leave.escape(1);
	expect(leave.squad().casualties).toContainEqual([1, "escaped"]);
});

test("bandaging stops bleeding and a splint supports a fracture during combat", () => {
	const bandage = onRoad(10);
	const fighter = () => bandage.snapshot().fighters.find(({ id }) => id === 1);
	bandage.advance(29 * COMBAT_TICK_MICROSECONDS);
	expect(fighter()?.bleeding).toBeGreaterThan(0);
	const bloodLoss = fighter()?.bloodLoss;
	bandage.order("bandage", 1, 1);
	expect(fighter()).toMatchObject({ bleeding: 0, bloodLoss });

	const splint = onRoad(10);
	splint.advance(50 * COMBAT_TICK_MICROSECONDS);
	const legWound = splint.snapshot().fighters.find(({ id }) => id === 1)
		?.wounds.leftLeg;
	splint.order("splint", 1, 1);
	expect(splint.snapshot().fighters.find(({ id }) => id === 1)).toMatchObject({
		splinted: ["leftLeg"],
		wounds: { leftLeg: legWound },
	});
});

test("only unattended critical wounds can kill and the first-time preset protects days one to ten", () => {
	const firstTime = onRoad(10);
	const events = firstTime.advance(encounter);
	expect(events).toContainEqual({
		type: "down",
		target: 1,
		tick: 53,
		cause: "headBlow",
	});
	expect(events).toContainEqual({
		type: "down",
		target: 2,
		tick: 130,
		cause: "bloodLoss",
	});
	for (let count = 0; count < 9; count++) firstTime.wait();
	expect(firstTime.squad().day).toBe(10);
	expect(firstTime.squad().casualties).toContainEqual([2, "captured"]);
	firstTime.wait();
	expect(firstTime.squad().day).toBe(11);
	expect(firstTime.squad().casualties).toContainEqual([2, "dead"]);

	const standard = createSquadCombat(fordEncounter(false), 10, {
		deathProtectedDays: 0,
	});
	standard.advance(encounter);
	standard.wait();
	expect(standard.squad().casualties).toContainEqual([2, "dead"]);

	const tended = createSquadCombat(fordEncounter(false), 10, {
		deathProtectedDays: 0,
	});
	tended.advance(encounter);
	tended.order("rescue", 3, 1);
	tended.advance(encounter);
	tended.order("treat", 3, 2);
	tended.wait();
	expect(tended.squad().casualties).toContainEqual([2, "recovered"]);
	expect(tended.squad().health).toContainEqual(
		expect.objectContaining({
			id: 2,
			bleeding: 0,
			wounds: expect.objectContaining({ weaponArm: 0 }),
		}),
	);
});

test("a replacement hook persists through camp treatment and the next fight", () => {
	const fight = onRoad(21);
	fight.advance(encounter);
	expect(fight.squad().health).toContainEqual(
		expect.objectContaining({ id: 1, hand: "lostHand" }),
	);
	fight.wait();
	fight.escape(1);
	fight.order("treat", 3, 1);
	fight.order("fitHook", 3, 1);
	expect(fight.squad().health).toContainEqual(
		expect.objectContaining({ id: 1, hand: "woodenHook" }),
	);
	fight.order("rescue", 1, 2);
	expect(fight.snapshot().camp).toBeDefined();
	expect(fight.snapshot().fighters).toContainEqual(
		expect.objectContaining({ id: 1, hand: "woodenHook" }),
	);
	expect(fight.advance(encounter)).toContainEqual(
		expect.objectContaining({ type: "hit", actor: 1, damage: "pierce" }),
	);
});

test("an escaped captive can reach the campfire when the entire squad is captured", () => {
	const fight = onRoad(2);
	fight.advance(encounter);
	expect(fight.squad().options).toEqual([]);
	fight.wait();
	expect(fight.squad().escapees).toContain(1);
	fight.escape(1);
	fight.order("treat", 1, 1);
	expect(fight.squad().casualties).toContainEqual([1, "recovered"]);
	expect(fight.squad().options).toContainEqual(
		expect.objectContaining({ id: 1, injured: [2, 3, 4], canFight: true }),
	);
});
