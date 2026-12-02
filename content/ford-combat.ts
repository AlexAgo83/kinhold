import type {
	CombatSetup,
	FighterSetup,
	Weapon,
} from "../src/sim/combat-types.ts";

const weapons: readonly Weapon[] = ["spear", "hatchet", "cudgel", "sling"];

export function fordEncounter(prepared: boolean): CombatSetup {
	const fighters: FighterSetup[] = [];
	for (const [index, weapon] of weapons.entries()) {
		fighters.push(
			{
				id: index + 1,
				side: "company",
				weapon,
				leader: index === 0,
				x: prepared ? 16 - Math.floor(index / 2) : 4 - Math.floor(index / 2),
				y: prepared ? 7 + (index % 2) : 9 + (index % 2),
				skill: 23,
				resolve: 80,
				armour: { torso: { damage: "cut", reduction: 15 } },
			},
			{
				id: index + 5,
				side: "raiders",
				weapon,
				leader: index === 0,
				x: 17 + Math.floor(index / 2),
				y: 9 + (index % 2),
				skill: 28,
				resolve: 80,
				armour: { torso: { damage: "pierce", reduction: 15 } },
			},
		);
	}
	return {
		width: 22,
		height: 12,
		rise: [9, 10, 11, 12, 13, 14, 15, 16].flatMap((x) =>
			[4, 5, 6, 7, 8].map((y) => ({ x, y })),
		),
		groups: {
			company: { stance: prepared ? "hold" : "aggressive", formation: "line" },
			raiders: { stance: "aggressive", formation: "line" },
		},
		fighters,
	};
}
