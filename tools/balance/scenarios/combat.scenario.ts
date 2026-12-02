import { fordEncounter } from "../../../content/ford-combat.ts";
import {
	COMBAT_TICK_MICROSECONDS,
	createCombat,
} from "../../../src/sim/combat.ts";
import type { CombatSetup } from "../../../src/sim/combat-types.ts";
import { createFordFailure } from "../../../src/sim/ford-failure.ts";
import { pairedPercentages, type Scenario } from "../scenario.ts";

const duration = 123_000_000;
const product = "logics/product/prod_001_kinfall.md";
const medicine = "docs/design/items-and-medicine.md";

function engage(setup: CombatSetup, seed: number, giveOrders = false) {
	const battle = createCombat(setup, seed);
	if (giveOrders) {
		battle.setStance("company", "aggressive");
		battle.queue([1, 2], { kind: "guard", point: { x: 16, y: 7 } });
		battle.focus("company", 6);
	}
	battle.advance(duration);
	return battle.snapshot().winner ?? "draw";
}

function casualties(seed: number, giveAid: boolean) {
	const battle = createCombat(fordEncounter(false), seed);
	if (giveAid) {
		const interval = 5 * COMBAT_TICK_MICROSECONDS;
		for (let elapsed = 0; elapsed < duration; elapsed += interval) {
			battle.advance(interval);
			const state = battle.snapshot();
			if (state.winner) break;
			// Self-bandage at the next opportunity after a bleeding wound.
			for (const { id, side, bleeding } of state.fighters)
				if (side === "company" && bleeding) battle.aid("bandage", id, id);
		}
	} else {
		battle.advance(duration);
	}
	const state = battle.snapshot();
	const failure = createFordFailure({ deathProtectedDays: 0 });
	failure.collect(state);
	failure.wait();
	return {
		winner: state.winner ?? "draw",
		dead: [...failure.casualties].flatMap(([id, status]) =>
			status === "dead" ? [id] : [],
		),
	};
}

const scenarios: Scenario[] = [
	{
		id: "positioned-vs-charge",
		description:
			"The same Ford squads and aggressive stance, starting on high ground or charging from the road.",
		metric: {
			label: "Positioned win-rate advantage (percentage points)",
			target: 30,
			comparison: ">=",
			source: `${product} (Combat)`,
			measure: (samples) =>
				pairedPercentages(samples, "positionedWin", "chargeWin"),
		},
		run(seed) {
			const prepared = fordEncounter(true);
			const charge = fordEncounter(false);
			prepared.groups.company.stance = charge.groups.company.stance;
			const positioned = engage(prepared, seed);
			const frontal = engage(charge, seed);
			const positionedWin = Number(positioned === "company");
			const chargeWin = Number(frontal === "company");
			return {
				score: positionedWin - chargeWin,
				outcome: { positioned, frontal, positionedWin, chargeWin },
			};
		},
	},
	{
		id: "first-aid-mortality",
		description:
			"The same road fight with or without self-bandages, followed by one day on Standard. Deaths are a share of the starting company. This measures the field-aid effect on mortality. Infection and doctors are outside the Ford simulation.",
		metric: {
			label: "Mortality reduction with first aid (percentage points)",
			target: 0,
			comparison: ">",
			source: `${product} (Failure and death) and ${medicine} (Medicine, field care)`,
			measure: (samples) =>
				pairedPercentages(samples, "withoutAidMortality", "withAidMortality"),
		},
		run(seed) {
			const withAid = casualties(seed, true);
			const withoutAid = casualties(seed, false);
			const companySize = fordEncounter(false).fighters.filter(
				({ side }) => side === "company",
			).length;
			const withAidMortality = withAid.dead.length / companySize;
			const withoutAidMortality = withoutAid.dead.length / companySize;
			return {
				score: withoutAidMortality - withAidMortality,
				outcome: { withAid, withoutAid, withAidMortality, withoutAidMortality },
			};
		},
	},
	{
		id: "ford-test-raid-orders",
		description:
			"Paired Ford test raids from the same prepared deployment. The active player sets Aggressive stance, orders the spear and hatchet group to guard their positions on the rise, and focuses the opposing hatchet. Draws count as zero wins in both arms.",
		metric: {
			label: "Active win-rate advantage (percentage points)",
			target: 15,
			comparison: ">=",
			source: `Operator playtest note (15-point operational threshold for a clear gain); ${product} (Combat)`,
			measure: (samples) =>
				pairedPercentages(samples, "activeWin", "passiveWin"),
		},
		run(seed) {
			const setup = fordEncounter(true);
			const passive = engage(setup, seed);
			const active = engage(setup, seed, true);
			const activeWin = Number(active === "company");
			const passiveWin = Number(passive === "company");
			return {
				score: activeWin - passiveWin,
				outcome: { active, passive, activeWin, passiveWin },
			};
		},
	},
];
export default scenarios;
