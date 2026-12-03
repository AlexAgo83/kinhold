/** Switch to measure what one finish costs on the real build: `?off=ssao,shadows` (or dots). */
export function benchOff(feature: string) {
	return (new URLSearchParams(location.search).get("off") ?? "")
		.split(/[,.]/)
		.includes(feature);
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
