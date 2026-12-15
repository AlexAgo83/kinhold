/**
 * What a save keeps of the history (docs/design/world-history.md, slice 6): the world seed plus a small delta over
 * the history it produced, never the history itself. The history is recomputed from the seed; the delta is what the
 * player changed: people killed in play and the camp joined. A delta saved under another history version cannot be
 * applied to the recomputed history, so the save keeps it as it was and the history falls back to its compact result.
 */

/** Bump when the history rules change in a way that moves who lives where: older deltas then stop applying. */
export const historyVersion = 6;

export type HistoryDelta = {
	version: number;
	/** People killed in play, as camp index and person id in that camp's record. */
	killed: [number, number][];
	/** The camp the player joined, or -1. */
	joined: number;
	/** People who joined the company, as camp index and person id: they leave their camp and never come back as residents. Absent in an older save. */
	recruited: [number, number][];
	/** The settlements the player has been near, by camp index: their names show on the map. Absent in an older save. */
	seen: number[];
};

export const emptyDelta = (): HistoryDelta => ({
	version: historyVersion,
	killed: [],
	joined: -1,
	recruited: [],
	seen: [],
});

/** A person killed in play; the same person twice is kept once. */
export function kill(
	delta: HistoryDelta,
	camp: number,
	person: number,
): HistoryDelta {
	if (delta.killed.some(([c, p]) => c === camp && p === person)) return delta;
	return { ...delta, killed: [...delta.killed, [camp, person]] };
}

export const join = (delta: HistoryDelta, camp: number): HistoryDelta => ({
	...delta,
	joined: camp,
});

/** A settlement the player came near; the same one twice is kept once. */
export const see = (delta: HistoryDelta, camp: number): HistoryDelta =>
	delta.seen.includes(camp) ? delta : { ...delta, seen: [...delta.seen, camp] };

/** A person who joined the company; the same person twice is kept once. */
export function recruit(
	delta: HistoryDelta,
	camp: number,
	person: number,
): HistoryDelta {
	if (delta.recruited.some(([c, p]) => c === camp && p === person))
		return delta;
	return { ...delta, recruited: [...delta.recruited, [camp, person]] };
}

/** Out of the camp for good: killed in play, or gone with the company. */
export const isGone = (delta: HistoryDelta, camp: number, person: number) =>
	isKilled(delta, camp, person) ||
	delta.recruited.some(([c, p]) => c === camp && p === person);

export const isKilled = (delta: HistoryDelta, camp: number, person: number) =>
	delta.killed.some(([c, p]) => c === camp && p === person);

export type StoredDelta = {
	delta: HistoryDelta;
	/** False when the delta was saved under another history version: it is kept but not applied. */
	applies: boolean;
};

const pairs = (stored: unknown) =>
	Array.isArray(stored)
		? stored.filter(
				(pair): pair is [number, number] =>
					Array.isArray(pair) &&
					Number.isInteger(pair[0]) &&
					Number.isInteger(pair[1]),
			)
		: [];

/** Reads a delta from a save: anything unreadable is an empty delta, an older or newer version is kept but does not apply. */
export function readDelta(stored: unknown): StoredDelta {
	if (typeof stored !== "object" || stored === null)
		return { delta: emptyDelta(), applies: true };
	const raw = stored as Partial<HistoryDelta>;
	const killed = pairs(raw.killed);
	const delta: HistoryDelta = {
		version: Number.isInteger(raw.version) ? (raw.version as number) : 0,
		killed,
		joined: Number.isInteger(raw.joined) ? (raw.joined as number) : -1,
		recruited: pairs(raw.recruited),
		seen: Array.isArray(raw.seen)
			? raw.seen.filter((camp): camp is number => Number.isInteger(camp))
			: [],
	};
	return { delta, applies: delta.version === historyVersion };
}
