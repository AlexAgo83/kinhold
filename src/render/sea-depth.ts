import { smoothstep } from "../sim/world/biome-profile";

/**
 * How the sea looks by its depth over the ground (M-2192): clear at the waterline, so the line where the sheet
 * meets the ground fades out instead of jumping with the smallest depth error, then a light turquoise in the
 * shallows deepening to the open blue. `depth` is the sea level minus the ground height, in metres.
 */
export const deepAlpha = 0.94;
/** The depth from which the water is fully opaque, and from which it has its deep colour. */
const opaqueAt = 8;
const deepAt = 30;
const shallow = [0.14, 0.4, 0.4] as const;
const deep = [0.06, 0.16, 0.22] as const;

/** The opacity of the sea at a depth: 0 at the waterline and above it, `deepAlpha` from 8 m down. */
export function seaAlpha(depth: number): number {
	return deepAlpha * smoothstep(0, opaqueAt, depth);
}

/** The colour of the sea at a depth, each channel from 0 to 1. */
export function seaColour(depth: number): [number, number, number] {
	const t = smoothstep(0, deepAt, depth);
	return [
		shallow[0] + (deep[0] - shallow[0]) * t,
		shallow[1] + (deep[1] - shallow[1]) * t,
		shallow[2] + (deep[2] - shallow[2]) * t,
	];
}
