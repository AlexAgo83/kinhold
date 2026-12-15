import type { MapPoint } from "../point";
import { fieldCell, fieldSide } from "../world/resource-fields";
import { planMinX, planMinY } from "../world/world-plan";
import { type Region, type Tier, tierOf } from "./camp";
import type { Politics } from "./faction";
import { ageOf, alive } from "./people";

/**
 * The hand-over of the history to the live game (docs/design/world-history.md, slice 6): who lives where at the end
 * of the thousand years, and the pure rules that choose which of them become characters near the player and which
 * fall back to records when the player leaves. Nothing here draws or steps anyone.
 */

/** What a living person's record keeps for the game to build a character from. */
export type PersonRecord = {
	camp: number;
	cell: number;
	/** The person's id in the camp's record. */
	id: number;
	role: number;
	skills: [number, number, number, number];
	/** The age at the hand-over, which the person keeps in the live game. */
	age: number;
	/** The faction (0 to 3) of the camp; bandits count as Gleaners. */
	faction: number;
};

export type Settlement = {
	camp: number;
	cell: number;
	faction: number;
	/** What it is at the end: a camp, a hamlet or a village, by how many live there. */
	tier: Tier;
	people: PersonRecord[];
};

/** The most people one settlement hands over; the rest stay records. */
const handedOverMost = 60;

/** The plan's point of a grid cell's centre, in metres. */
export const pointOf = (cell: number): MapPoint => ({
	x: planMinX + ((cell % fieldSide) + 0.5) * fieldCell,
	y: planMinY + (Math.floor(cell / fieldSide) + 0.5) * fieldCell,
});

/** The standing camps of a finished history with their living people, as the live game receives them. */
export function handOver(region: Region, politics: Politics): Settlement[] {
	const settlements: Settlement[] = [];
	region.camps.forEach((camp, index) => {
		const people = camp.people;
		if (!people) return;
		const opinion = (politics.opinion[index] as Uint8Array)[
			Math.min(politics.years, Math.floor(region.step / 4))
		] as number;
		const faction = opinion < 4 ? opinion : 2;
		const records: PersonRecord[] = [];
		for (let k = 0; k < people.liveN && records.length < handedOverMost; k++) {
			const id = people.live[k] as number;
			if (!alive(people, id)) continue;
			records.push({
				camp: index,
				cell: camp.cell,
				id,
				role: people.role[id] as number,
				skills: [
					people.skills[id * 4] as number,
					people.skills[id * 4 + 1] as number,
					people.skills[id * 4 + 2] as number,
					people.skills[id * 4 + 3] as number,
				],
				age: ageOf(people, id),
				faction,
			});
		}
		settlements.push({
			camp: index,
			cell: camp.cell,
			faction,
			tier: tierOf(records.length),
			people: records,
		});
	});
	return settlements;
}

export const personKey = (person: Pick<PersonRecord, "camp" | "id">) =>
	`${person.camp}:${person.id}`;

/** How near the player a settlement's people become characters, in metres, and the most at once and per settlement. */
const nearRadius = 450;
export const materialisedMost = 24;
export const perSettlement = 5;

/**
 * The people who are characters while the player stands at `at`: the nearest settlements first, the first people of
 * each (by record id) up to `perSettlement`, `materialisedMost` in all, the farthest dropped. People the delta marks as
 * killed never come back.
 */
export function materialising(
	settlements: readonly Settlement[],
	at: MapPoint,
	killed: (camp: number, id: number) => boolean = () => false,
): PersonRecord[] {
	const near = settlements
		.map((settlement) => {
			const place = pointOf(settlement.cell);
			return { settlement, away: Math.hypot(place.x - at.x, place.y - at.y) };
		})
		.filter(({ away }) => away <= nearRadius)
		.sort((a, b) => a.away - b.away || a.settlement.camp - b.settlement.camp);
	const chosen: PersonRecord[] = [];
	for (const { settlement } of near) {
		let taken = 0;
		for (const person of settlement.people) {
			if (taken >= perSettlement || chosen.length >= materialisedMost) break;
			if (killed(person.camp, person.id)) continue;
			chosen.push(person);
			taken++;
		}
	}
	return chosen;
}
