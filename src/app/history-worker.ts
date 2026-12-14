import { type Region, regionChecksum, summarise } from "../sim/history/camp";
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
	const done: HistoryDone = {
		kind: "done",
		ms: performance.now() - start,
		checksum: regionChecksum(region),
		summary: summarise(region),
	};
	self.postMessage(done);
};
