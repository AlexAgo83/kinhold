import { HOURS_PER_DAY } from "../sim/game-clock";
import type { MapPoint } from "../sim/point";
import type { Character } from "../ui/character-creator";

export const regionId = "thistlewake";

export type RegionSave = {
	version: 2;
	scene: "region";
	region: typeof regionId;
	position: MapPoint;
	heading: number;
	day: number;
	hour: number;
	character: Character | null;
};

const key = "kinfall.save";

export function readSave(): RegionSave | undefined {
	try {
		const save = JSON.parse(localStorage.getItem(key) ?? "null");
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
export function writeSave(save: RegionSave) {
	try {
		localStorage.setItem(key, JSON.stringify(save));
		return true;
	} catch {
		return false;
	}
}
