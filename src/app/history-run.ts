import type { HistoryDone, HistoryProgress } from "./history-worker";

/**
 * Starts the history of a world in a worker and reports its progress to the page. Returns a function that stops
 * the run, for a new seed or a closed view.
 */
export function startHistory(
	seed: number,
	years: number,
	onProgress: (progress: HistoryProgress) => void,
	onDone: (done: HistoryDone) => void,
) {
	// A page without workers (a unit test) has no history to live.
	if (typeof Worker === "undefined") return () => {};
	const worker = new Worker(new URL("./history-worker.ts", import.meta.url), {
		type: "module",
	});
	worker.onmessage = ({
		data,
	}: MessageEvent<HistoryProgress | HistoryDone>) => {
		if (data.kind === "progress") onProgress(data);
		else {
			onDone(data);
			worker.terminate();
		}
	};
	worker.postMessage({ seed, years });
	return () => worker.terminate();
}
