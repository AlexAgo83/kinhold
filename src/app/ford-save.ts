import type { CombatPoint } from "../sim/combat-types";
import { HOURS_PER_DAY } from "../sim/ford-simulation";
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

export const regionId = "thistlewake";

export type RegionSave = {
	version: 2;
	scene: "region";
	region: typeof regionId;
	position: CombatPoint;
	heading: number;
	day: number;
	hour: number;
	character: Character | null;
};

type GameSave = FordSave | RegionSave;
const key = "kinfall.save";

export function readSave(): GameSave | undefined {
	try {
		const save = JSON.parse(localStorage.getItem(key) ?? "null");
		if (save?.version === 1 && Array.isArray(save.journal)) return save;
		if (
			save?.version === 2 &&
			save.scene === "region" &&
			save.region === regionId &&
			Number.isFinite(save.position?.x) &&
			Number.isFinite(save.position?.y) &&
			Number.isFinite(save.heading) &&
			Number.isSafeInteger(save.day) &&
			save.day >= 1 &&
			Number.isInteger(save.hour) &&
			save.hour >= 0 &&
			save.hour < HOURS_PER_DAY &&
			(save.character === null ||
				(typeof save.character?.name === "string" &&
					(save.character.body === "woman" || save.character.body === "man") &&
					Array.isArray(save.character.worn) &&
					save.character.proportions))
		)
			return save;
	} catch {
		return undefined;
	}
}

/** Returns whether the browser kept the save (storage can be full or blocked). */
export function writeSave(save: GameSave) {
	try {
		localStorage.setItem(key, JSON.stringify(save));
		return true;
	} catch {
		return false;
	}
}
