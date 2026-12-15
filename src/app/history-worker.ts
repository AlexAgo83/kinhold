import {
	type Region,
	type Ruin,
	regionChecksum,
	ruinsOf,
	summarise,
} from "../sim/history/camp";
import { type Politics, politicsOf } from "../sim/history/faction";
import { handOver, type Settlement } from "../sim/history/live";
import { runWorld } from "../sim/history/world";

/** The history of a world, run off the page's thread (slice 4 of docs/design/world-history.md). */

export type HistoryRequest = { seed: number; years: number };

/** What the page learns while the run goes: how far, the clock, and the camps and ruins standing at the last step. */
export type HistoryProgress = {
	kind: "progress";
	step: number;
	total: number;
	ms: number;
	/** Cell and people of each standing camp, flattened. */
	standing: Int32Array;
	/** Cell of each ruin. */
	ruins: Int32Array;
};

export type HistoryDone = {
	kind: "done";
	ms: number;
	checksum: number;
	summary: ReturnType<typeof summarise>;
	politics: Politics;
	/** The part of `ms` spent on the politics. */
	politicsMs: number;
	/** Who lives in each standing camp at the end, for the live game. */
	handover: Settlement[];
	/** The camps that fell, for the places the game draws, and the last step they are aged from. */
	ruins: Ruin[];
	finalStep: number;
};

function snapshot(region: Region) {
	const standing: number[] = [];
	const ruins: number[] = [];
	for (const camp of region.camps)
		if (camp.people) standing.push(camp.cell, camp.people.living);
		else ruins.push(camp.cell);
	return { standing: Int32Array.from(standing), ruins: Int32Array.from(ruins) };
}

self.onmessage = ({ data }: MessageEvent<HistoryRequest>) => {
	const start = performance.now();
	const total = data.years * 4;
	const region = runWorld(data.seed, data.years, {
		every: 40,
		onProgress: (now) => {
			const message: HistoryProgress = {
				kind: "progress",
				step: now.step,
				total,
				ms: performance.now() - start,
				...snapshot(now),
			};
			self.postMessage(message);
		},
	});
	const summary = summarise(region);
	const politicsStart = performance.now();
	const politics = politicsOf(data.seed, summary.camps, data.years);
	const done: HistoryDone = {
		kind: "done",
		ms: performance.now() - start,
		checksum: regionChecksum(region),
		summary,
		politics,
		politicsMs: performance.now() - politicsStart,
		handover: handOver(region, politics),
		ruins: ruinsOf(region),
		finalStep: region.step,
	};
	self.postMessage(done);
};
