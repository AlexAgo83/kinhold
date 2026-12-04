import { expect, test } from "vitest";
import { fordContent } from "../../content/ford";
import { ferrySites, fordFieldEncounter } from "../../content/ford-field";
import { createFerrySurvivors } from "../sim/ferry-survivors";

// A save replays the player's orders from the seed: the game must come back identical whether
// time passed in many small frames or in one jump to each order.
test("replaying the order journal in one jump rebuilds the same game", () => {
	const encounter = fordFieldEncounter();
	const setup = {
		...encounter,
		fighters: encounter.fighters.filter(({ id }) => id === 1),
	};
	const [lead] = setup.fighters;
	if (!lead) throw new Error("No lead");
	const order = {
		kind: "move" as const,
		point: { x: Math.round(lead.x + 12), y: Math.round(lead.y - 6) },
	};
	const played = createFerrySurvivors(fordContent, setup, ferrySites, 77);
	let clock = 0;
	const frame = (us: number) => {
		played.advance(us);
		clock += us;
	};
	for (let i = 0; i < 300; i++) frame(16_000 + ((i * 7919) % 17_000));
	const at = clock;
	played.combat.queue([lead.id], order);
	for (let i = 0; i < 900; i++) frame(33_000 + ((i * 104_729) % 21_000));

	const loaded = createFerrySurvivors(fordContent, setup, ferrySites, 77);
	loaded.advance(at);
	loaded.combat.queue([lead.id], order);
	loaded.advance(clock - at);

	expect(loaded.combat.snapshot()).toEqual(played.combat.snapshot());
	expect(loaded.snapshot()).toEqual(played.snapshot());
});
