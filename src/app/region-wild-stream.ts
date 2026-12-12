import type { LootContainer } from "../../content/region-loot";
import type { MapPoint } from "../sim/point";
import {
	cellMark,
	cellsAround,
	chestCell,
	isCellLoot,
	plantCell,
	wildCell,
} from "./wild-cells";

/** Metres from the leader within which cells are drawn, their loot shown, and beyond which it is hidden again. */
export const streaming = { lay: 240, show: 280, drop: 360 };

/** Frames between two sweeps: a walker covers a couple of metres in that time. */
const sweepEvery = 30;

type View = {
	regionStart: MapPoint;
	placeLoot(
		id: string,
		item: string,
		spot?: MapPoint,
		kind?: LootContainer["kind"],
	): MapPoint;
	removeLoot(id: string): void;
};

/**
 * Lays the wild loot of the world round the leader as they walk, and shows its models only near them. The
 * boxes live in `containers` for good (a picked bush stays, grows back and is saved); only their models come
 * and go with the distance.
 */
export function wildStream(
	containers: LootContainer[],
	{
		seed,
		view,
		leader,
		fits,
		report,
	}: {
		seed: number;
		view: () => View | undefined;
		/** The leader's place on the map. */
		leader: () => MapPoint | undefined;
		/** Whether an offset from the region start can hold loot. */
		fits: (offset: MapPoint) => boolean;
		/** Told after each sweep where the leader stands in offsets, how many boxes are laid and how many shown. */
		report?: (info: { at: MapPoint; boxes: number; shown: number }) => void;
	},
) {
	const laid = new Set<string>();
	// A save's boxes already have models: the scene made one for each at its start.
	const shown = new Set(
		containers.filter(({ id }) => isCellLoot(id)).map(({ id }) => id),
	);
	let frames = 0;
	function sweep() {
		const scene = view();
		const place = leader();
		if (!scene || !place) return;
		const at = {
			x: place.x - scene.regionStart.x,
			y: place.y - scene.regionStart.y,
		};
		for (const [kind, size] of [
			["plants", plantCell],
			["chests", chestCell],
		] as const)
			for (const { cx, cy } of cellsAround(at, streaming.lay, size)) {
				const key = `${kind}${cellMark}${cx}_${cy}`;
				if (laid.has(key)) continue;
				laid.add(key);
				for (const box of wildCell(seed, kind, cx, cy, fits))
					if (!containers.some(({ id }) => id === box.id)) containers.push(box);
			}
		for (const box of containers) {
			if (!isCellLoot(box.id)) continue;
			const away = Math.hypot(box.offset.x - at.x, box.offset.y - at.y);
			if (away <= streaming.show && !shown.has(box.id)) {
				scene.placeLoot(
					box.id,
					box.inventory.items[0]?.kind ?? "",
					{
						x: scene.regionStart.x + box.offset.x,
						y: scene.regionStart.y + box.offset.y,
					},
					box.kind,
				);
				shown.add(box.id);
			} else if (away > streaming.drop && shown.has(box.id)) {
				scene.removeLoot(box.id);
				shown.delete(box.id);
			}
		}
		report?.({
			at,
			boxes: containers.filter(({ id }) => isCellLoot(id)).length,
			shown: shown.size,
		});
	}
	return {
		/** Called once per painted frame: sweeps every few frames, and at once on the first. */
		frame() {
			if (frames++ % sweepEvery === 0) sweep();
		},
		/** Models shown now, for the tests and the captures. */
		shown: () => shown.size,
	};
}
