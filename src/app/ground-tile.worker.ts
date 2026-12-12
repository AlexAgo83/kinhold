import { generateTile } from "../sim/world/tile-field";
import { rendererMix } from "./world-tile-mix";

type Request = {
	id: number;
	seed: number;
	x: number;
	z: number;
	startProfile?: boolean;
};

// A tile is one synchronous burst of about 100 ms, so the worker handles requests in order and a
// cancelled one is dropped by the caller when its reply arrives.
self.onmessage = ({ data }: MessageEvent<Request>) => {
	const { id, seed, x, z, startProfile } = data;
	try {
		const tile = generateTile(seed, x, z, undefined, { startProfile });
		const heights = tile.heights.buffer as ArrayBuffer;
		const pixels = rendererMix(tile.pixels).buffer as ArrayBuffer;
		// The rivers' water levels ride along where a river reaches the tile (tile-field.ts).
		const water = tile.water?.buffer as ArrayBuffer | undefined;
		self.postMessage(
			{ id, heights, pixels, water },
			{ transfer: water ? [heights, pixels, water] : [heights, pixels] },
		);
	} catch (error) {
		self.postMessage({ id, error: String(error) });
	}
};
