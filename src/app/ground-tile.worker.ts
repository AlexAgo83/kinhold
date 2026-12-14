import { generateTile } from "../sim/world/tile-field";
import { rendererMix } from "./world-tile-mix";

type Request = {
	id: number;
	seed: number;
	x: number;
	z: number;
};

// A tile is one synchronous burst of about 100 ms, so the worker handles requests in order and a
// cancelled one is dropped by the caller when its reply arrives.
self.onmessage = ({ data }: MessageEvent<Request>) => {
	const { id, seed, x, z } = data;
	try {
		const tile = generateTile(seed, x, z);
		const heights = tile.heights.buffer as ArrayBuffer;
		const pixels = rendererMix(tile.pixels).buffer as ArrayBuffer;
		// The rivers' water levels ride along where a river reaches the tile (tile-field.ts).
		const water = tile.water?.buffer as ArrayBuffer | undefined;
		// And Lanternfell's snow where the tile has some (sub-biome.ts).
		const snow = tile.snow?.buffer as ArrayBuffer | undefined;
		const transfer = [heights, pixels];
		if (water) transfer.push(water);
		if (snow) transfer.push(snow);
		self.postMessage({ id, heights, pixels, water, snow }, { transfer });
	} catch (error) {
		self.postMessage({ id, error: String(error) });
	}
};
