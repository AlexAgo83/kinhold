import type { GeneratedTiles, StartArea } from "../render/region-tile-source";
import { basinLakes } from "../sim/world/basin-lakes";
import { coldLake } from "../sim/world/biome-lantern";
import { createBiomeLook } from "../sim/world/biome-look";
import { poolDepth } from "../sim/world/biome-saltmeadow";
import { createDressing } from "../sim/world/dressing";
import { seaLevel } from "../sim/world/island";
import { riverDistanceWithin, startDeepWater } from "../sim/world/start-river";
import { startSite } from "../sim/world/start-site";
import { generatedGround, startWaterAt } from "../sim/world/tile-field";
import { standingLevel, standingWater } from "../sim/world/waters";
import {
	insidePlan,
	planMinY,
	tileColumns,
	tileMinX,
	tileRows,
} from "../sim/world/world-plan";

const tileSize = 1024;

/**
 * The tiles to generate: the start square's and every tile within `reach` tiles of it, or with no `reach`
 * every tile of the plan, that lies inside the plan. The streaming decides which of them are built at any
 * time; this is only what may be built.
 */
export function generatedRing(
	square: readonly (readonly [number, number])[],
	reach?: number,
): [number, number][] {
	const xs = square.map(([x]) => x);
	const zs = square.map(([, z]) => z);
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
			snow?: ArrayBuffer;
	  }
	| { id: number; error: string };

/**
 * Generated tiles for the streaming, computed in a worker so the main thread pays nothing for the
 * generation. `range` is the metres the generator's stored heights cover.
 */
export function createGeneratedTiles(
	seed: number,
	range: { min: number; max: number },
	/** How many tiles beyond the start square may be generated: the whole plan when left out. */
	reach?: number,
): GeneratedTiles {
	// The extent and the streaming both ask for the list: compute it once per start square.
	let listed:
		| {
				square: readonly (readonly [number, number])[];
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
		around: (square) => {
			if (listed?.square !== square)
				listed = { square, tiles: generatedRing(square, reach) };
			return listed.tiles;
		},
		range,
		start: startArea(seed),
		dressing: createDressing(seed),
		look: createBiomeLook(seed),
		water: {
			poolDepth,
			lake: coldLake(seed),
			sea: seaLevel,
			// Found on first use (about 0.2 s), when the first tile's water is built.
			get lakes() {
				return basinLakes(seed);
			},
		},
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
				start().postMessage({ id, seed, x, z });
			}),
	};
}

/** How far the ground, the plants and the banks look for a river, in metres: past the 256 m of a ground patch. */
const nearRiver = 320;

/** What a new game's arrival and the ford read of the generated start area of a world seed. */
export function startArea(seed: number): StartArea {
	return {
		ground: generatedGround(seed),
		// Open water (the sea and the lakes) counts as the river: loot, flora and the arrival keep out of it.
		river: (x, y) =>
			standingWater(seed, x, y) ? -1 : startWaterAt(seed, x, y).distance,
		near: (x, y) =>
			standingWater(seed, x, y)
				? -1
				: riverDistanceWithin(seed, x, y, nearRiver),
		water: (x, y) => {
			// The water is drawn within half the channel's reach (tile-field.ts): no higher ground is wet. The sea
			// and the lakes are water too, so a body swims there (M-2202).
			const { distance, level } = startWaterAt(seed, x, y);
			return Math.max(
				distance < 12 ? level : Number.NEGATIVE_INFINITY,
				standingLevel(seed, x, y),
			);
		},
		sound: (x, y) => {
			const { x: nearX, y: nearY, level } = startWaterAt(seed, x, y);
			return [nearX, level, nearY] as const;
		},
		// Found on first use: it searches the start site of the seed (about 0.2 s).
		get deep() {
			return startDeepWater(seed);
		},
		// Found on first use, like the deep water: the search reads the coarse field of the seed.
		get site() {
			return startSite(seed);
		},
	};
}
