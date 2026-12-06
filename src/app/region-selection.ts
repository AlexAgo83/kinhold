import type { MapPoint } from "../sim/point";
import { insideSelection } from "./ford-input";

type Down = readonly { orders: { down: boolean } }[];

/** The members the player has selected: the leader first, then the others added to the group. */
export function chosenMembers(
	leader: number,
	selected: boolean,
	others: ReadonlySet<number>,
	company: Down,
): number[] {
	const downAt = (index: number) => !!company[index]?.orders.down;
	if (!selected) return [];
	return [
		leader,
		...[...others]
			.filter((index) => index !== leader && !downAt(index))
			.sort((a, b) => a - b),
	];
}

/** Roster indices of every living member, for Ctrl+A. */
export function livingMembers(company: Down): number[] {
	return company.flatMap(({ orders }, index) => (orders.down ? [] : [index]));
}

/** Roster indices of the living members whose marker lies inside a dragged box. */
export function membersInside(
	markers: readonly (MapPoint & { visible: boolean })[],
	box: { start: MapPoint; end: MapPoint },
	company: Down,
): number[] {
	return markers.flatMap((marker, index) =>
		marker.visible &&
		insideSelection(marker, box.start, box.end) &&
		!company[index]?.orders.down
			? [index]
			: [],
	);
}

/** Whether a member is a woman, for the agreement of "sélectionnée". */
export const isWoman = (member: { character: { body: string } | null }) =>
	member.character?.body === "woman";
