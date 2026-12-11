import type { GeneratedTiles } from "../render/region-tile-source";
import { createDressing } from "../sim/world/dressing";
import { insidePlan } from "../sim/world/world-plan";

const tileSize = 1024;

/**
 * The tiles to generate around the baked ones: every tile within `reach` tiles of the baked square
 * that lies inside the plan, baked tiles excluded.
 */
export function generatedRing(
	baked: readonly (readonly [number, number])[],
	reach: number,
): [number, number][] {
	const bakedSet = new Set(baked.map(([x, z]) => `${x}:${z}`));
	const xs = baked.map(([x]) => x);
	const zs = baked.map(([, z]) => z);
	const ring: [number, number][] = [];
	for (let x = Math.min(...xs) - reach; x <= Math.max(...xs) + reach; x++) {
		for (let z = Math.min(...zs) - reach; z <= Math.max(...zs) + reach; z++) {
			if (bakedSet.has(`${x}:${z}`)) continue;
			if (!insidePlan((x + 0.5) * tileSize, (z + 0.5) * tileSize)) continue;
			ring.push([x, z]);
		}
	}
	return ring;
}

type Reply =
	| { id: number; heights: ArrayBuffer; pixels: ArrayBuffer }
	| { id: number; error: string };

/**
 * Generated tiles for the streaming, computed in a worker so the main thread pays nothing for the
 * generation. `range` is the metres the generator's stored heights cover.
 */
export function createGeneratedTiles(
	seed: number,
	range: { min: number; max: number },
	reach = 2,
): GeneratedTiles {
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
		around: (baked) => generatedRing(baked, reach),
		range,
		dressing: createDressing(seed),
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
