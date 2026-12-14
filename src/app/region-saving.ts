import type { LootContainer } from "../../content/region-loot";
import type { CameraView } from "../render/ford-camera";
import type { HistoryDelta } from "../sim/history/delta";
import type { MapPoint } from "../sim/point";
import {
	type RegionSave,
	type SaveSlot,
	type SessionSave,
	writeSave,
} from "./ford-save";
import { saveProgress, snapshot } from "./ford-save-snapshot";
import type { regionCompany } from "./region-company";

/** Saving the company as it stands, and telling whether anything has changed since the last save. */
export function regionSaving(session: {
	company: ReturnType<typeof regionCompany>;
	view: () => {
		placements(): { position: MapPoint; heading: number }[];
		savePlace(): SaveSlot["place"];
		screenshot?(): string | undefined;
	};
	time: () => { day: number; hour: number };
	leader: () => number;
	worldSeed: number;
	camera: () => CameraView | undefined;
	game: () => SessionSave;
	/** What the player changed in the history of the world, or nothing. */
	history?: () => HistoryDelta | undefined;
	containers: LootContainer[];
	/** Seconds played before this session, from the loaded save. */
	playedBefore?: number;
}) {
	let saved: string | undefined;
	const started = performance.now();
	// A screenshot is a bonus: a save without one is still a save.
	const preview = () => {
		try {
			return session.view().screenshot?.();
		} catch {
			return undefined;
		}
	};
	const current = (): RegionSave =>
		snapshot(
			session.company,
			session.view().placements(),
			session.time(),
			session.leader(),
			session.worldSeed,
			session.containers,
			session.camera(),
			session.game(),
			session.history?.(),
		);
	return {
		save() {
			const now = current();
			const played =
				(session.playedBefore ?? 0) + (performance.now() - started) / 1000;
			if (
				!writeSave(now, session.view().savePlace(), {
					playSeconds: Math.round(played),
					preview: preview(),
				})
			)
				return false;
			saved = saveProgress(now);
			return true;
		},
		/** Marks the state as it is now as saved, as after loading a save. */
		settle: () => {
			saved = saveProgress(current());
		},
		changed: () => saveProgress(current()) !== saved,
	};
}
