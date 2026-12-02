import { createCombat } from "../../../src/sim/combat.ts";
import type {
	CombatSetup,
	FighterSetup,
	Weapon,
} from "../../../src/sim/combat-types.ts";
import type { Scenario } from "../scenario.ts";

const weapons: readonly Weapon[] = ["hatchet", "cudgel", "spear", "sling"];
const matchups: {
	id: string;
	description: string;
	favorite: Weapon | "pry-bar" | "flail";
	opponent: Weapon;
	distance: number;
	rows: number[];
	armour?: FighterSetup["armour"];
}[] = [
	{
		id: "cut",
		description: "Close quarters against unarmoured fighters.",
		favorite: "hatchet",
		opponent: "cudgel",
		distance: 1,
		rows: [3],
	},
	{
		id: "blunt",
		description: "Cut-resistant padding at close range.",
		favorite: "cudgel",
		opponent: "hatchet",
		distance: 1,
		rows: [3],
		armour: {
			torso: { damage: "cut", reduction: 20 },
			head: { damage: "cut", reduction: 20 },
			weaponArm: { damage: "cut", reduction: 20 },
			offArm: { damage: "cut", reduction: 20 },
			leftLeg: { damage: "cut", reduction: 20 },
			rightLeg: { damage: "cut", reduction: 20 },
		},
	},
	{
		id: "pierce",
		description: "Meet a charge at polearm reach.",
		favorite: "spear",
		opponent: "hatchet",
		distance: 2,
		rows: [3],
	},
	{
		id: "strip",
		description: "Face hard armour with a stripping weapon.",
		favorite: "pry-bar",
		opponent: "spear",
		distance: 1,
		rows: [3],
		armour: { torso: { damage: "pierce", reduction: 30 } },
	},
	{
		id: "sweep",
		description: "Face an adjacent cluster with a sweeping weapon.",
		favorite: "flail",
		opponent: "cudgel",
		distance: 1,
		rows: [2, 3, 4],
	},
	{
		id: "ranged",
		description: "Start at sling range against advancing melee.",
		favorite: "sling",
		opponent: "cudgel",
		distance: 7,
		rows: [3],
	},
];

function duel(
	seed: number,
	weapon: Weapon,
	matchup: (typeof matchups)[number],
) {
	const setup: CombatSetup = {
		width: 22,
		height: 7,
		rise: [],
		groups: {
			company: { stance: "hold", formation: "line" },
			raiders: { stance: "aggressive", formation: "line" },
		},
		fighters: [
			{ id: 1, side: "company", weapon, x: 8, y: 3, skill: 25, resolve: 80 },
			...matchup.rows.map(
				(y, index): FighterSetup => ({
					id: index + 2,
					side: "raiders",
					weapon: matchup.opponent,
					x: 8 + matchup.distance,
					y,
					skill: 25,
					resolve: 80,
					armour: matchup.armour,
				}),
			),
		],
	};
	const battle = createCombat(setup, seed);
	battle.advance(123_000_000);
	return battle.snapshot().winner ?? "draw";
}

const scenarios: Scenario[] = matchups.map((matchup) => {
	const favorite = weapons.find((weapon) => weapon === matchup.favorite);
	return {
		id: `weapon-${matchup.id}`,
		description: `${matchup.description} Expected leader: ${matchup.favorite}.${favorite ? "" : " The expected weapon class is unavailable in the Ford simulation."}`,
		metric: {
			label: "Expected class win-rate lead (percentage points)",
			target: 0,
			comparison: ">",
			source: "docs/design/items-and-medicine.md (First-version target 1)",
			measure(samples) {
				const rates = Object.fromEntries(
					weapons.map((weapon) => [
						weapon,
						(100 *
							samples.filter(({ outcome }) => outcome[weapon] === "company")
								.length) /
							samples.length,
					]),
				);
				const expected = favorite === undefined ? undefined : rates[favorite];
				const bestAlternative = Math.max(
					...weapons
						.filter((weapon) => weapon !== favorite)
						.map((weapon) => rates[weapon] ?? 0),
				);
				return {
					value: expected === undefined ? null : expected - bestAlternative,
					breakdown: rates,
				};
			},
		},
		run(seed) {
			const outcome = Object.fromEntries(
				weapons.map((weapon) => [weapon, duel(seed, weapon, matchup)]),
			);
			const win = (weapon: Weapon) => Number(outcome[weapon] === "company");
			const score =
				favorite === undefined
					? 0
					: win(favorite) -
						Math.max(
							...weapons.filter((weapon) => weapon !== favorite).map(win),
						);
			return { score, outcome };
		},
	};
});
export default scenarios;
