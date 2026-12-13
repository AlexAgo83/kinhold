/** The water a body may swim in: whether a point is deep enough to swim, and the height of its surface there. */
export type Water = {
	afloat(x: number, z: number): boolean;
	surface(x: number, z: number): number;
};

/**
 * How far below the surface a swimmer's origin goes, in metres. A person's swim clips are made around the water line,
 * so it sits on the surface. A wolf or a deer paddles with its walk, which has its origin at the hooves: it sinks
 * until its back is just under the water and its head stays above it (heads at 1.17 m and 1.5 m, `bodies.ts`).
 */
export const swimSink = { figure: 0, wolf: 0.7, deer: 0.95 } as const;

/** Where a body is drawn at a point: on the surface less its sink in deep water, on the ground anywhere else. */
export function swimmerHeight(
	water: Water | undefined,
	ground: (x: number, z: number) => number,
	x: number,
	z: number,
	sink: number,
) {
	if (water?.afloat(x, z))
		return { y: water.surface(x, z) - sink, afloat: true };
	return { y: ground(x, z), afloat: false };
}

/** The pose a swimmer plays: strokes while it moves, treading water while it holds still. */
export const swimPose = (moving: boolean) => (moving ? "swim" : "tread");
