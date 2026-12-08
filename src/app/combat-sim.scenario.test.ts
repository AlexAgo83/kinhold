import { expect, test } from "vitest";
import { batch, combatSim, defaultSim, playOut } from "./combat-sim";

test("ten against ten is fought out, and the readout follows it", () => {
	const result = playOut(defaultSim());
	expect(result.over).toBe(true);
	expect(result.seconds).toBeGreaterThan(5);
	expect(result.duels).toBeGreaterThan(10);
	expect(result.companyDamage + result.hostileDamage).toBeGreaterThan(0);
});

test("the same seed plays the same fight", () => {
	expect(playOut(defaultSim())).toEqual(playOut(defaultSim()));
});

test("a fight of one against one starts with both standing", () => {
	const sim = combatSim({
		...defaultSim(),
		company: { ...defaultSim().company, count: 1 },
		hostile: { ...defaultSim().hostile, count: 1 },
	});
	expect(sim.readout()).toMatchObject({
		companyStanding: 1,
		hostileStanding: 1,
	});
});

test("a batch gives a win rate and a mean duration", () => {
	const result = batch(
		{
			...defaultSim(),
			company: { ...defaultSim().company, count: 4 },
			hostile: { ...defaultSim().hostile, count: 4 },
		},
		5,
	);
	expect(result.winRate).toBeGreaterThanOrEqual(0);
	expect(result.winRate).toBeLessThanOrEqual(1);
	expect(result.meanSeconds).toBeGreaterThan(0);
});
