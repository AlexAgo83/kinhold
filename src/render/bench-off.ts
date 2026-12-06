const chosen = {
	off: [] as readonly string[],
	vegetation: 1,
	blur: 1,
	resolution: 1,
};

/** The player's graphics settings, applied by the next scene that starts. */
export function configureFinishes(settings: {
	off: readonly string[];
	vegetation: number;
	blur: number;
	resolution: number;
}) {
	Object.assign(chosen, settings);
	for (const listener of listeners) listener();
}

const listeners = new Set<() => void>();
/** Runs `apply` now and whenever the settings change; returns a function that stops it. */
export function watchFinishes(apply: () => void) {
	listeners.add(apply);
	apply();
	return () => listeners.delete(apply);
}

/** Share of planted vegetation to draw, blur strength and share of screen pixels to render, from the settings. */
export function finishScale(name: "vegetation" | "blur" | "resolution") {
	return chosen[name];
}

/** Whether a finish is off, by the player's settings or `?off=ssao,shadows` (commas or dots) when measuring. */
export function benchOff(feature: string) {
	return (
		chosen.off.includes(feature) ||
		(new URLSearchParams(location.search).get("off") ?? "")
			.split(/[,.]/)
			.includes(feature)
	);
}

/** With `?off=measure`, logs the median frame time over eight seconds and the GPU, for runs without a test driver. */
export function measureFrames(canvas: HTMLCanvasElement) {
	if (!benchOff("measure")) return;
	const gl = canvas.getContext("webgl2");
	const info = gl?.getExtension("WEBGL_debug_renderer_info");
	const gpu = info && gl ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "?";
	const times: number[] = [];
	let last = 0;
	const frame = (now: number) => {
		if (last) times.push(now - last);
		last = now;
		if (times.length < 2000 && times.reduce((a, b) => a + b, 0) < 8000) {
			requestAnimationFrame(frame);
			return;
		}
		times.sort((a, b) => a - b);
		const median = times[times.length >> 1] ?? 0;
		console.info(
			`kinfall-measure ${location.search} frames=${times.length} median=${median.toFixed(1)}ms gpu=${gpu} size=${canvas.width}x${canvas.height}`,
		);
	};
	setTimeout(() => requestAnimationFrame(frame), 3000);
}
