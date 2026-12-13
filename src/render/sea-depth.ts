/** 0 at `low`, 1 at `high`, smooth between (the render layer may not import simulation code, only its types). */
const smoothstep = (low: number, high: number, value: number) => {
	const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
	return t * t * (3 - 2 * t);
};

/**
 * How the sea looks by its depth over the ground (M-2192): clear at the waterline, so the line where the sheet
 * meets the ground fades out instead of jumping with the smallest depth error, then a light turquoise in the
 * shallows deepening to the open blue. `depth` is the sea level minus the ground height, in metres.
 */
export const deepAlpha = 0.94;
/** The depth from which the water is fully opaque, and from which it has its deep colour. */
const opaqueAt = 8;
const deepAt = 14;
// The sea material keeps its deep colour; the vertex colour multiplies it, so the deep water is unchanged (1) and
// the shallows are a lighter turquoise (the multiplier may pass 1).
const shallow = [2.3, 2.5, 1.8] as const;
const deep = [1, 1, 1] as const;

/** The opacity of the sea at a depth: 0 at the waterline and above it, `deepAlpha` from 8 m down. */
export function seaAlpha(depth: number): number {
	return deepAlpha * smoothstep(0, opaqueAt, depth);
}

/** The multiplier of the sea's deep colour at a depth, per channel: 1 in the deep, lighter and greener in the shallows. */
export function seaColour(depth: number): [number, number, number] {
	const t = smoothstep(0, deepAt, depth);
	return [
		shallow[0] + (deep[0] - shallow[0]) * t,
		shallow[1] + (deep[1] - shallow[1]) * t,
		shallow[2] + (deep[2] - shallow[2]) * t,
	];
}
