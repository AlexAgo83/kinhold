// The tiles the World tab has computed for the Checksum and Seams layers: a cache and a queue, fed by a
// function that turns (seed, tile) into what the tab keeps of it. The real one runs in a worker.
import {
	generatedTiles,
	type Tile,
	type TileInfo,
	tileKey,
	windowTiles,
} from "./world-tiles";

export type Compute = (
	seed: number,
	tx: number,
	ty: number,
) => Promise<TileInfo>;

/** A compute function backed by a Web Worker, started on the first request. */
export function workerCompute(): Compute {
	let worker: Worker | undefined;
	const pending = new Map<
		number,
		{ done: (info: TileInfo) => void; fail: (error: Error) => void }
	>();
	let serial = 0;
	const start = () => {
		worker = new Worker(new URL("./world-tile.worker.ts", import.meta.url), {
			type: "module",
		});
		worker.onmessage = ({
			data,
		}: MessageEvent<{ id: number; info?: TileInfo; error?: string }>) => {
			const waiting = pending.get(data.id);
			pending.delete(data.id);
			if (data.info) waiting?.done(data.info);
			else waiting?.fail(new Error(data.error ?? "Tile worker failed"));
		};
		worker.onerror = () => {
			for (const waiting of pending.values())
				waiting.fail(new Error("Tile worker stopped"));
			pending.clear();
			worker = undefined;
		};
		return worker;
	};
	return (seed, tx, ty) =>
		new Promise((done, fail) => {
			const id = ++serial;
			pending.set(id, { done, fail });
			(worker ?? start()).postMessage({ id, seed, tx, ty });
		});
}

/** Entries kept at most: the window is 25 tiles, so a few windows stay cached. */
const kept = 100;

export function tileStore(compute: Compute, changed: () => void) {
	const infos = new Map<string, TileInfo>();
	let wanted: { seed: number; tiles: Tile[] } = { seed: 0, tiles: [] };
	let running = false;
	let failed = false;

	async function pump() {
		if (running) return;
		running = true;
		try {
			for (;;) {
				const { seed, tiles } = wanted;
				const next = tiles.find(
					({ tx, ty }) => !infos.has(tileKey(seed, tx, ty)),
				);
				if (!next) break;
				const info = await compute(seed, next.tx, next.ty);
				if (infos.size >= kept) infos.delete(infos.keys().next().value ?? "");
				infos.set(tileKey(seed, next.tx, next.ty), info);
				changed();
			}
		} catch {
			failed = true;
			changed();
		} finally {
			running = false;
		}
	}

	return {
		infos,
		/** Ask for the window around `centre` for `seed`; the queue follows the newest request. */
		request(seed: number, centre: Tile) {
			failed = false;
			wanted = { seed, tiles: generatedTiles(windowTiles(centre)) };
			void pump();
		},
		/** How many of the wanted tiles are computed, and how many are wanted. */
		progress() {
			const { seed, tiles } = wanted;
			const done = tiles.filter(({ tx, ty }) =>
				infos.has(tileKey(seed, tx, ty)),
			).length;
			return { done, total: tiles.length, seed, tiles, failed };
		},
	};
}
