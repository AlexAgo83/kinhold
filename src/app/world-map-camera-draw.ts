import type { MapPoint } from "../sim/point";

/** The camera's view on the map: a pale blue wedge from where it stands with a small dot at its tip, apart from the company's gold arrow. */
export function drawCameraCone(
	context: CanvasRenderingContext2D,
	[apex, left, right]: readonly [MapPoint, MapPoint, MapPoint],
	ink: string,
) {
	context.beginPath();
	context.moveTo(apex.x, apex.y);
	context.lineTo(left.x, left.y);
	context.lineTo(right.x, right.y);
	context.closePath();
	context.fillStyle = "rgba(74,120,168,0.26)";
	context.fill();
	context.lineWidth = 1.4;
	context.strokeStyle = "rgba(38,74,110,0.85)";
	context.lineJoin = "round";
	context.stroke();
	context.beginPath();
	context.arc(apex.x, apex.y, 3.5, 0, Math.PI * 2);
	context.fillStyle = "#3a6a9c";
	context.fill();
	context.lineWidth = 1.2;
	context.strokeStyle = ink;
	context.stroke();
}
