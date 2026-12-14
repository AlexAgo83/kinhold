import type { LootContainer } from "../../content/region-loot";
import type { CameraView } from "../render/ford-camera";
import type { HistoryDelta } from "../sim/history/delta";
import type { MapPoint } from "../sim/point";
import { type RegionSave, regionId, type SessionSave } from "./ford-save";
import type { regionCompany } from "./region-company";

/** The save as the player would see it change: elapsed time counts once a whole in-game minute has passed. */
export function saveProgress({ camera: _, ...snapshot }: RegionSave) {
	// The camera moves all the time and is no progress: it is left out of the comparison.
	return JSON.stringify({
		...snapshot,
		// The resident moves with the clock and is no progress either: the elapsed time already counts.
		session: snapshot.session && {
			...snapshot.session,
			resident: undefined,
			residents: undefined,
			residentCamp: undefined,
		},
		company: snapshot.company.map(({ sheet, ...member }) => ({
			...member,
			sheet: sheet && { ...sheet, hour: Math.floor(sheet.hour * 60) / 60 },
		})),
	});
}

/** The current save of a company: every member where they stand, with their sheet. */
export function snapshot(
	company: ReturnType<typeof regionCompany>,
	placements: readonly { position: MapPoint; heading: number }[],
	time: { day: number; hour: number },
	selected: number,
	worldSeed: number,
	loot: LootContainer[],
	camera?: CameraView,
	game?: SessionSave,
	history?: HistoryDelta,
): RegionSave {
	return {
		version: 11,
		scene: "region",
		region: regionId,
		...time,
		company: placements.map((place, index) => ({
			...place,
			character: company[index]?.character ?? null,
			sheet: company[index]?.fieldCharacter.save(),
			orders: company[index]?.orders.snapshot(),
		})),
		selected,
		worldSeed,
		loot,
		camera,
		session: game,
		...(history ? { history } : {}),
	};
}
