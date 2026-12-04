import type { FordOrder } from "../sim/ford-tactics";
import type { Character } from "../ui/character-creator";

/**
 * Something the player did that changes the simulation, stamped with the simulated microseconds
 * elapsed before it. The simulation is deterministic from its seed, so replaying these entries
 * rebuilds the game exactly.
 */
export type JournalEntry = { at: number } & (
	| {
			op: "queue";
			ids: number[];
			order: FordOrder;
	  }
	| { op: "stance"; value: "hold" | "aggressive" | "skirmish" }
	| { op: "guard" }
	| { op: "rally" }
	| { op: "choose"; value: "help" | "rob" }
);

export type FordSave = {
	version: 1;
	seed: number;
	character?: Character;
	/** Simulated microseconds since the game began. */
	clock: number;
	journal: JournalEntry[];
	savedAt: string;
	day: number;
	hour: number;
};

const key = "kinfall.save";

export function readSave(): FordSave | undefined {
	try {
		const save = JSON.parse(localStorage.getItem(key) ?? "null");
		return save?.version === 1 && Array.isArray(save.journal)
			? save
			: undefined;
	} catch {
		return undefined;
	}
}

/** Returns whether the browser kept the save (storage can be full or blocked). */
export function writeSave(save: FordSave) {
	try {
		localStorage.setItem(key, JSON.stringify(save));
		return true;
	} catch {
		return false;
	}
}
