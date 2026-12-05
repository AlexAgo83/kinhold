import { regionAsset } from "./region-terrain";

type Result = { heights: ArrayBuffer; pixels: ArrayBuffer };
type Reply = ({ id: number } & Result) | { id: number; error: string };

export function tileDecoder() {
	const worker = new Worker(
		new URL("./region-tile-decode.worker.ts", import.meta.url),
		{
			type: "module",
		},
	);
	const pending = new Map<number, (reply: Reply) => void>();
	let serial = 0;
	let failure: string | undefined;
	worker.onmessage = ({ data }: MessageEvent<Reply>) =>
		pending.get(data.id)?.(data);
	worker.onerror = () => {
		failure = "Terrain tile decoder stopped";
		for (const [id, finish] of pending) finish({ id, error: failure });
	};
	return (name: string, grid: number, signal: AbortSignal) =>
		new Promise<Result>((resolve, reject) => {
			if (failure || signal.aborted) {
				reject(new Error(failure ?? "Terrain tile cancelled"));
				return;
			}
			const id = ++serial;
			const abort = () => {
				worker.postMessage({ id, cancel: true });
				finish({ id, error: "Terrain tile cancelled" });
			};
			const finish = (reply: Reply) => {
				pending.delete(id);
				signal.removeEventListener("abort", abort);
				if ("error" in reply) reject(new Error(reply.error));
				else resolve(reply);
			};
			pending.set(id, finish);
			signal.addEventListener("abort", abort, { once: true });
			worker.postMessage({
				id,
				heightUrl: regionAsset(`${name}.bin`),
				mixUrl: regionAsset(`${name}-mix.png`),
				grid,
			});
		});
}
