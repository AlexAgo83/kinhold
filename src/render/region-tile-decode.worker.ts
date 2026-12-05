type DecodeRequest =
	| { id: number; heightUrl: string; mixUrl: string; grid: number }
	| { id: number; cancel: true };

const pending = new Map<number, AbortController>();

async function load(url: string, signal: AbortSignal) {
	const response = await fetch(url, { signal });
	if (!response.ok)
		throw new Error(`Terrain tile request failed (${response.status})`);
	return response;
}

self.onmessage = async ({ data }: MessageEvent<DecodeRequest>) => {
	if ("cancel" in data) {
		pending.get(data.id)?.abort();
		return;
	}
	const { id, grid, heightUrl, mixUrl } = data;
	const controller = new AbortController();
	pending.set(id, controller);
	const { signal } = controller;
	try {
		const [heights, blob] = await Promise.all([
			load(heightUrl, signal).then((response) => response.arrayBuffer()),
			load(mixUrl, signal).then((response) => response.blob()),
		]);
		const bitmap = await createImageBitmap(blob, {
			colorSpaceConversion: "none",
			premultiplyAlpha: "none",
		});
		try {
			if (signal.aborted) return;
			const context = new OffscreenCanvas(grid, grid).getContext("2d", {
				willReadFrequently: true,
			});
			if (!context) throw new Error("Could not read the terrain colour map");
			context.drawImage(bitmap, 0, 0);
			const pixels = context.getImageData(0, 0, grid, grid).data.buffer;
			self.postMessage(
				{ id, heights, pixels },
				{ transfer: [heights, pixels] },
			);
		} finally {
			bitmap.close();
		}
	} catch (error) {
		if (!signal.aborted) {
			controller.abort();
			self.postMessage({ id, error: String(error) });
		}
	} finally {
		pending.delete(id);
	}
};
