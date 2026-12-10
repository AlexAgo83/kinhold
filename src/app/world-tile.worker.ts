// Generates the tiles the World tab asks for off the page's main thread, one at a time.
import { tileInfo } from "./world-tiles";

type Request = { id: number; seed: number; tx: number; ty: number };

self.onmessage = ({ data }: MessageEvent<Request>) => {
	const { id, seed, tx, ty } = data;
	try {
		self.postMessage({ id, info: tileInfo(seed, tx, ty) });
	} catch (error) {
		self.postMessage({
			id,
			error: error instanceof Error ? error.message : String(error),
		});
	}
};
