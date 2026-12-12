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
		self.postMessage({ id, heights, pixels }, { transfer: [heights, pixels] });
	} catch (error) {
		self.postMessage({ id, error: String(error) });
	}
};
