import type { Scene } from "@babylonjs/core/scene.js";

/** The source rectangle that fills a width x height frame, cropped around the centre. */
export function coverCrop(
	sourceWidth: number,
	sourceHeight: number,
	width: number,
	height: number,
) {
	const scale = Math.max(width / sourceWidth, height / sourceHeight);
	const w = width / scale;
	const h = height / scale;
	return { x: (sourceWidth - w) / 2, y: (sourceHeight - h) / 2, w, h };
}

/** One frame of the scene as a small JPEG data URL, for the load screen; undefined when it cannot be read. */
export function captureFrame(scene: Scene, width = 480, height = 270) {
	const source = scene.getEngine().getRenderingCanvas();
	const target = document.createElement("canvas");
	const context = target.getContext("2d");
	if (!source?.width || !source.height || !context) return undefined;
	// Drawn and read in the same task, the drawing buffer is still there without preserveDrawingBuffer.
	scene.render();
	const crop = coverCrop(source.width, source.height, width, height);
	target.width = width;
	target.height = height;
	context.drawImage(
		source,
		crop.x,
		crop.y,
		crop.w,
		crop.h,
		0,
		0,
		width,
		height,
	);
	return target.toDataURL("image/jpeg", 0.7);
}
