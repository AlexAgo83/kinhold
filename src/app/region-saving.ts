import type { LootContainer } from "../../content/region-loot";
import type { CameraView } from "../render/ford-camera";
import type { MapPoint } from "../sim/point";
import {
	listSaves,
	type RegionSave,
	type SaveSlot,
	type SessionSave,
	saveProgress,
	snapshot,
	writeSave,
} from "./ford-save";
import type { regionCompany } from "./region-company";
import { withRecruit } from "./region-recruit";

/** Saving the company as it stands, and telling whether anything has changed since the last save. */
export function regionSaving(session: {
	company: ReturnType<typeof regionCompany>;
	view: () => {
		placements(): { position: MapPoint; heading: number }[];
		savePlace(): SaveSlot["place"];
	};
	time: () => { day: number; hour: number };
	leader: () => number;
	camera: () => CameraView | undefined;
	game: () => SessionSave;
	containers: LootContainer[];
}) {
	let saved: string | undefined;
	const current = (): RegionSave =>
		snapshot(
			session.company,
			session.view().placements(),
			session.time(),
			session.leader(),
			session.containers,
			session.camera(),
			session.game(),
		);
	return {
		save() {
			const now = current();
			if (!writeSave(now, session.view().savePlace())) return false;
			saved = saveProgress(now);
			return true;
		},
		/** Saves the game with the spared raider at `dog` in the roster; the new slot's id, or none if it cannot join. */
		join(dog: number) {
			const save = withRecruit(current(), dog);
			if (!save || !writeSave(save, session.view().savePlace())) return;
			return listSaves()[0]?.id;
		},
		/** Marks the state as it is now as saved, as after loading a save. */
		settle: () => {
			saved = saveProgress(current());
		},
		changed: () => saveProgress(current()) !== saved,
	};
}
