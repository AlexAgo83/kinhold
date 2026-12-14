import { seededRandom } from "../random";
import { stepsPerYear } from "../world/resource-fields";
import { type CampRecord, tierOf } from "./camp";

/**
 * Factions, alliances, tributes, wars, empires and bandits (docs/design/world-history.md, slice 5), at the scale of
 * places and once a year. It reads the finished camps of a region (their cells, lives and sizes), so it adds
 * almost nothing to the budget; it does not feed back into them (a war moves allegiance, it does not kill a camp).
 * A camp stands for the opinion most of its people hold on the Seals: keep them shut (the Latch), open them (the
 * Prisers), take what leaks (the Gleaners) or stay out of it (the Furrow). A faction is the gathering of the
 * camps that think alike. Pure and deterministic.
 */

export const factionKeys = ["latch", "prisers", "gleaners", "furrow"] as const;
type FactionKey = (typeof factionKeys)[number];
/** The opinion of a camp that is a band of bandits, and of a cell where no camp stands. */
export const banditOpinion = 4;
export const absent = 255;

const side = 256;
/** How far apart (in cells) two camps still deal with one another. */
const reach = 10;
/** How far a camp's opinion spreads from the camps round it. */
const influence = 14;
/** Hostility between factions, in the order of factionKeys: how much a meeting leads to war. */
const hostility = [
	[0, 3, 1.5, 0.3],
	[3, 0, 0.6, 1.5],
	[1.5, 0.6, 0, 1],
	[0.3, 1.5, 1, 0],
];
/** Where relations settle: the Latch and the Furrow stay in, the Prisers and the Gleaners both take. */
const affinity = [
	[0, -10, -10, 45],
	[-10, 0, 45, -10],
	[-10, 45, 0, -10],
	[45, -10, -10, 0],
];
const allianceAt = 30;
/** The factions' pairs, in the order of the bits of `alliances`. */
export const pairs: readonly (readonly [number, number])[] = [
	[0, 1],
	[0, 2],
	[0, 3],
	[1, 2],
	[1, 3],
	[2, 3],
];
const empireShare = 0.4;
const empireFalls = 0.33;
/** Tunables of the year: how often neighbours of different factions fight, how much a faction's weight counts, how often a war takes the camp, when a big faction starts to lose camps. */
const warRate = 0.03;
const warPower = 4;
const conquest = 0.7;
const revolt = { above: 0.4, base: 0.012, slope: 0.3 };
const raidChance = 0.05;
const empireCamps = 5;
/** Years a faction must hold that share before it counts as an empire. */
const empireYears = 10;

type War = {
	year: number;
	a: number;
	b: number;
	winner: number;
	/** 0: the loser pays tribute, 1: the loser's camp joins the winner's faction. */
	outcome: 0 | 1;
};
type Tribute = { from: number; to: number; start: number; end: number };
type Raid = { year: number; from: number; to: number };
type Empire = { faction: number; rise: number; fall: number };

export type Politics = {
	years: number;
	/** Per camp, by year: its faction (0 to 3), bandits (4), or absent. */
	opinion: Uint8Array[];
	/** People of each faction by year: index year * 4 + faction. */
	power: Uint32Array;
	/** People living in bandit camps, by year. */
	bandits: Uint32Array;
	wars: War[];
	tributes: Tribute[];
	raids: Raid[];
	empires: Empire[];
	/** By year: a bit for each pair of `pairs` that is allied. */
	alliances: Uint8Array;
};

type Records = readonly CampRecord[];

const sumOf = (power: Uint32Array, year: number) =>
	(power[year * 4] as number) +
	(power[year * 4 + 1] as number) +
	(power[year * 4 + 2] as number) +
	(power[year * 4 + 3] as number);
const stepOf = (year: number) => year * stepsPerYear;
const standingAt = (camp: CampRecord, year: number) =>
	camp.foundedStep <= stepOf(year) &&
	(camp.endStep < 0 || camp.endStep > stepOf(year));
const sizeAt = (camp: CampRecord, year: number) =>
	camp.series[Math.min(stepOf(year), camp.series.length - 1)] ?? 0;
const near = (a: CampRecord, b: CampRecord, within: number) =>
	Math.max(
		Math.abs((a.cell % side) - (b.cell % side)),
		Math.abs(Math.floor(a.cell / side) - Math.floor(b.cell / side)),
	) <= within;

/** The politics of a region's camps over `years`, from `seed`. */
export function politicsOf(
	seed: number,
	camps: Records,
	years: number,
): Politics {
	const rng = seededRandom(seed ^ 0xfac7);
	const count = camps.length;
	const opinion = camps.map(() => new Uint8Array(years + 1).fill(absent));
	const current = new Uint8Array(count).fill(absent);
	const power = new Uint32Array((years + 1) * 4);
	const bandits = new Uint32Array(years + 1);
	const alliances = new Uint8Array(years + 1);
	const wars: War[] = [];
	const tributes: Tribute[] = [];
	const raids: Raid[] = [];
	const empires: Empire[] = [];
	const relation = affinity.map((row) => row.slice());
	const owed = new Map<number, number>();
	const streak = [0, 0, 0, 0];

	for (let year = 0; year <= years; year++) {
		const stands: number[] = [];
		for (let i = 0; i < count; i++) {
			const camp = camps[i] as CampRecord;
			if (!standingAt(camp, year)) {
				if (current[i] !== absent) current[i] = absent;
				continue;
			}
			if (current[i] === absent) {
				// A camp that has just come to be: a split keeps its parent's opinion most of the time.
				const parent = camp.parent >= 0 ? current[camp.parent] : absent;
				current[i] =
					parent !== undefined && parent < 4 && rng() < 0.9
						? parent
						: (rng() * 4) | 0;
			}
			stands.push(i);
		}
		const before = year > 0 ? year - 1 : 0;
		const total = Math.max(1, sumOf(power, before));
		const share = (faction: number) =>
			(power[before * 4 + faction] as number) / total;
		// Relations drift back to what the factions are like, and wars (below) knock them down.
		for (const [a, b] of pairs) {
			const target = (affinity[a] as number[])[b] as number;
			const row = relation[a] as number[];
			row[b] = (row[b] as number) + (target - (row[b] as number)) * 0.04;
			(relation[b] as number[])[a] = row[b] as number;
		}
		const allied = (a: number, b: number) =>
			((relation[a] as number[])[b] as number) >= allianceAt;
		for (const i of stands) {
			const camp = camps[i] as CampRecord;
			const faction = current[i] as number;
			const size = sizeAt(camp, year);
			// Hardship: a small camp that has been shrinking turns to banditry; a bandit camp that recovers turns honest.
			if (faction < 4) {
				const then = sizeAt(camp, Math.max(0, year - 8));
				if (size <= 5 && size < then && year > 8 && rng() < 0.15) {
					current[i] = banditOpinion;
					continue;
				}
			} else if (size >= 10 || (size >= 6 && rng() < 0.05)) {
				let pick = -1;
				for (const j of stands)
					if (
						j !== i &&
						(current[j] as number) < 4 &&
						near(camp, camps[j] as CampRecord, influence)
					) {
						pick = current[j] as number;
						break;
					}
				current[i] = pick >= 0 ? pick : (rng() * 4) | 0;
				continue;
			}
			if (current[i] === banditOpinion) {
				// A raid on a neighbour.
				for (const j of stands)
					if (
						j !== i &&
						(current[j] as number) < 4 &&
						near(camp, camps[j] as CampRecord, reach) &&
						rng() < raidChance
					) {
						raids.push({ year, from: i, to: j });
						break;
					}
				continue;
			}
			// Opinion: it spreads from the neighbours, stronger from larger factions, and sometimes shifts by itself.
			if (rng() < 0.02) {
				const j = stands[(rng() * stands.length) | 0] as number;
				if (
					j !== i &&
					(current[j] as number) < 4 &&
					near(camp, camps[j] as CampRecord, influence)
				)
					current[i] = current[j] as number;
			}
			if (rng() < 0.004) current[i] = (rng() * 4) | 0;
			// Revolt: the more of the people a faction holds, the likelier a camp breaks away.
			const held = share(current[i] as number);
			if (
				held > revolt.above &&
				rng() < revolt.base + (held - revolt.above) * revolt.slope
			) {
				const next = (((current[i] as number) + 1 + ((rng() * 3) | 0)) % 4) | 0;
				current[i] = next;
				for (const tribute of tributes)
					if (tribute.end < 0 && tribute.from === i) tribute.end = year;
			}
		}
		// Wars: neighbouring camps of different factions meet, now and then, at war.
		for (let x = 0; x < stands.length; x++) {
			const i = stands[x] as number;
			const fi = current[i] as number;
			if (fi >= 4) continue;
			for (let y = x + 1; y < stands.length; y++) {
				const j = stands[y] as number;
				const fj = current[j] as number;
				if (fj >= 4 || fj === fi) continue;
				if (!near(camps[i] as CampRecord, camps[j] as CampRecord, reach))
					continue;
				if (allied(fi, fj)) continue;
				if (rng() >= warRate * ((hostility[fi] as number[])[fj] as number))
					continue;
				const strength = (index: number, faction: number) =>
					sizeAt(camps[index] as CampRecord, year) *
					(0.7 + rng() * 0.6) *
					(1 + warPower * share(faction));
				const si = strength(i, fi);
				const sj = strength(j, fj);
				const winner = si >= sj ? i : j;
				const loser = winner === i ? j : i;
				const outcome =
					Math.max(si, sj) > 1.3 * Math.min(si, sj) && rng() < conquest ? 1 : 0;
				wars.push({ year, a: i, b: j, winner, outcome });
				const a = Math.min(fi, fj);
				const b = Math.max(fi, fj);
				const row = relation[a] as number[];
				row[b] = (row[b] as number) - 12;
				(relation[b] as number[])[a] = row[b] as number;
				if (outcome === 1) current[loser] = current[winner] as number;
				else if (!owed.has(loser)) {
					owed.set(loser, tributes.length);
					tributes.push({ from: loser, to: winner, start: year, end: -1 });
				}
			}
		}
		// Tributes end when either camp has gone or both now share a faction.
		for (const tribute of tributes) {
			if (tribute.end >= 0) continue;
			const gone =
				current[tribute.from] === absent || current[tribute.to] === absent;
			if (
				gone ||
				current[tribute.from] === current[tribute.to] ||
				(current[tribute.from] as number) >= 4
			) {
				tribute.end = year;
				owed.delete(tribute.from);
			}
		}
		for (const [from, index] of [...owed])
			if ((tributes[index] as Tribute).end >= 0) owed.delete(from);
		// The record of the year.
		let mask = 0;
		pairs.forEach(([a, b], bit) => {
			if (allied(a, b)) mask |= 1 << bit;
		});
		alliances[year] = mask;
		for (let i = 0; i < count; i++) {
			const value = current[i] as number;
			(opinion[i] as Uint8Array)[year] = value;
			if (value === absent) continue;
			const size = sizeAt(camps[i] as CampRecord, year);
			if (value < 4)
				power[year * 4 + value] = (power[year * 4 + value] as number) + size;
			else bandits[year] = (bandits[year] as number) + size;
		}
		// Empires: a faction holding most of the people and many camps, until it holds too little.
		const everyone = Math.max(1, sumOf(power, year));
		for (let faction = 0; faction < 4; faction++) {
			const held = (power[year * 4 + faction] as number) / everyone;
			let places = 0;
			for (const i of stands) if (current[i] === faction) places++;
			const open = empires.find((e) => e.faction === faction && e.fall < 0);
			streak[faction] =
				held >= empireShare && places >= empireCamps
					? (streak[faction] as number) + 1
					: 0;
			if (!open && (streak[faction] as number) >= empireYears)
				empires.push({ faction, rise: year - empireYears + 1, fall: -1 });
			else if (open && held < empireFalls) open.fall = year;
		}
	}
	return {
		years,
		opinion,
		power,
		bandits,
		wars,
		tributes,
		raids,
		empires,
		alliances,
	};
}

/** A line for the Studio: how many of each tier a faction holds, kept here so the readout and the tests agree. */
export function holdings(politics: Politics, camps: Records, year: number) {
	const out = [0, 0, 0, 0].map(() => ({ camp: 0, hamlet: 0, village: 0 }));
	camps.forEach((camp, i) => {
		const faction = (politics.opinion[i] as Uint8Array)[year] as number;
		if (faction >= 4) return;
		const tier = tierOf(sizeAt(camp, year));
		(out[faction] as { camp: number; hamlet: number; village: number })[tier]++;
	});
	return out;
}

/** A number that stands for the whole politics, to pin its determinism. */
export function politicsChecksum(politics: Politics) {
	let hash = 2166136261;
	const mix = (value: number) => {
		hash = Math.imul(hash ^ (value | 0), 16777619);
	};
	for (const value of politics.power) mix(value);
	for (const value of politics.bandits) mix(value);
	for (const value of politics.alliances) mix(value);
	for (const war of politics.wars) {
		mix(war.year);
		mix(war.a);
		mix(war.b);
		mix(war.outcome);
	}
	for (const tribute of politics.tributes) {
		mix(tribute.from);
		mix(tribute.to);
		mix(tribute.start);
		mix(tribute.end);
	}
	for (const raid of politics.raids) {
		mix(raid.year);
		mix(raid.from);
		mix(raid.to);
	}
	for (const empire of politics.empires) {
		mix(empire.faction);
		mix(empire.rise);
		mix(empire.fall);
	}
	return hash | 0;
}
