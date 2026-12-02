export const FACTION_COUNT = 5;

type Decision = "raid" | "trade" | "settle";

type Faction = {
	id: number;
	population: number;
	regions: number[];
	food: number;
	foodShortfall: number;
	lastDecision: Decision | null;
};

export function createFactions(agentCount: number): Faction[] {
	return Array.from({ length: FACTION_COUNT }, (_, id) => {
		const population = Math.ceil((agentCount - id) / FACTION_COUNT);
		return {
			id,
			population,
			regions: [id],
			food: population * (id + 1),
			foodShortfall: 0,
			lastDecision: null,
		};
	});
}

/** One harvest and meal per decision period, followed by transfers or settlement. */
export function resolveFactions(
	factions: Faction[],
	regionCount: number,
	random: () => number,
) {
	const claimed = new Set(factions.flatMap(({ regions }) => regions));
	for (const faction of factions) {
		const need = faction.population;
		faction.food += Math.floor(
			need * (0.9 + random() * 0.4) + faction.regions.length * 4,
		);
		faction.foodShortfall += Math.max(0, need - faction.food);
		faction.food = Math.max(0, faction.food - need);
	}
	for (const faction of factions) {
		const need = faction.population;
		if (need === 0) continue;
		if (claimed.size < regionCount && faction.food >= need * 3) {
			let region = 0;
			while (claimed.has(region)) region++;
			faction.food -= need;
			faction.regions.push(region);
			claimed.add(region);
			faction.lastDecision = "settle";
			continue;
		}
		const decision = faction.food < need ? "raid" : "trade";
		faction.lastDecision = decision;
		const partner = factions.reduce((richest, candidate) =>
			candidate.food > richest.food ? candidate : richest,
		);
		if (partner === faction) continue;
		const reserve = partner.population * 2;
		const amount = Math.min(
			Math.max(0, partner.food - reserve),
			Math.ceil(need / (decision === "raid" ? 2 : 4)),
		);
		faction.food += amount;
		partner.food -= amount;
	}
}
