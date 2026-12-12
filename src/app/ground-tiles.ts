import type { GeneratedTiles, StartArea } from "../render/region-tile-source";
import { coldLake } from "../sim/world/biome-lantern";
import { createBiomeLook } from "../sim/world/biome-look";
import { poolDepth } from "../sim/world/biome-saltmeadow";
import { createDressing } from "../sim/world/dressing";
import { startDeepWater } from "../sim/world/start-river";
import { generatedGround, startWaterAt } from "../sim/world/tile-field";
import {
	insidePlan,
	planMinY,
	tileColumns,
	tileMinX,
	tileRows,
} from "../sim/world/world-plan";

const tileSize = 1024;

/**
 * The tiles to generate around the baked ones: every tile within `reach` tiles of the baked square, or
 * with no `reach` every tile of the plan, that lies inside the plan, baked tiles excluded. The streaming
 * decides which of them are built at any time; this is only what may be built.
 */
export function generatedRing(
	baked: readonly (readonly [number, number])[],
	reach?: number,
	/** Generate the baked tiles too, in place of the baked square (the generated start, M-2035). */
	withBaked = false,
): [number, number][] {
	const bakedSet = new Set(withBaked ? [] : baked.map(([x, z]) => `${x}:${z}`));
	const xs = baked.map(([x]) => x);
	const zs = baked.map(([, z]) => z);
	const first = (low: number, plan: number) =>
		reach === undefined ? plan : Math.max(plan, low - reach);
	const last = (high: number, plan: number) =>
		reach === undefined ? plan : Math.min(plan, high + reach);
	const columns = tileMinX;
	const rows = planMinY / tileSize;
	const ring: [number, number][] = [];
	for (
		let x = first(Math.min(...xs), columns);
		x <= last(Math.max(...xs), columns + tileColumns - 1);
		x++
	) {
		for (
			let z = first(Math.min(...zs), rows);
			z <= last(Math.max(...zs), rows + tileRows - 1);
			z++
		) {
			if (bakedSet.has(`${x}:${z}`)) continue;
			if (!insidePlan((x + 0.5) * tileSize, (z + 0.5) * tileSize)) continue;
			ring.push([x, z]);
		}
	}
	return ring;
}

type Reply =
	| {
			id: number;
			heights: ArrayBuffer;
			pixels: ArrayBuffer;
			water?: ArrayBuffer;
	  }
	| { id: number; error: string };

/**
 * Generated tiles for the streaming, computed in a worker so the main thread pays nothing for the
 * generation. `range` is the metres the generator's stored heights cover.
 */
export function createGeneratedTiles(
	seed: number,
	range: { min: number; max: number },
	/** How many tiles beyond the baked square may be generated: the whole plan when left out. */
	reach?: number,
	/**
	 * Generate the start square too, with the Thistlewake start profile, in place of the baked one: the
	 * game's start since M-2005; `?start=baked` keeps the baked square, to compare the two.
	 */
	startProfile = true,
): GeneratedTiles {
	// The extent and the streaming both ask for the list: compute it once per set of baked tiles.
	let listed:
		| {
				baked: readonly (readonly [number, number])[];
				tiles: [number, number][];
		  }
		| undefined;
	let worker: Worker | undefined;
	const pending = new Map<number, (reply: Reply) => void>();
	let serial = 0;
	const start = () => {
		worker ??= new Worker(new URL("./ground-tile.worker.ts", import.meta.url), {
			type: "module",
		});
		worker.onmessage = ({ data }: MessageEvent<Reply>) =>
			pending.get(data.id)?.(data);
		// A worker that cannot start would leave every request waiting for ever: fail them, so the
		// streaming retries instead of holding the loading screen.
		worker.onerror = () => {
			for (const [id, finish] of [...pending])
				finish({ id, error: "The generated tile worker stopped" });
		};
		return worker;
	};
	return {
		around: (baked) => {
			if (listed?.baked !== baked)
				listed = { baked, tiles: generatedRing(baked, reach, startProfile) };
			return listed.tiles;
		},
		range,
		replacesBaked: startProfile,
		start: startProfile ? startArea(seed) : undefined,
		dressing: createDressing(seed),
		look: createBiomeLook(seed),
		water: { poolDepth, lake: coldLake(seed) },
		generate: (x, z, signal) =>
			new Promise((resolve, reject) => {
				if (signal.aborted) {
					reject(new Error("Generated tile cancelled"));
					return;
				}
				const id = ++serial;
				const finish = (reply: Reply) => {
					pending.delete(id);
					signal.removeEventListener("abort", abort);
					if (signal.aborted) reject(new Error("Generated tile cancelled"));
					else if ("error" in reply) reject(new Error(reply.error));
					else resolve(reply);
				};
				const abort = () => finish({ id, error: "Generated tile cancelled" });
				pending.set(id, finish);
				signal.addEventListener("abort", abort, { once: true });
				start().postMessage({ id, seed, x, z, startProfile });
			}),
	};
}

/** What a new game's arrival and the ford read of the generated start area of a world seed. */
export function startArea(seed: number): StartArea {
	return {
		ground: generatedGround(seed),
		river: (x, y) => startWaterAt(seed, x, y).distance,
		water: (x, y) => {
			// The water is drawn within half the channel's reach (tile-field.ts): no higher ground is wet.
			const { distance, level } = startWaterAt(seed, x, y);
			return distance < 12 ? level : Number.NEGATIVE_INFINITY;
		},
		deep: startDeepWater(seed),
	};
}
