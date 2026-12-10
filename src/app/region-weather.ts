import { raining } from "../sim/weather";

/** Game hours either side of a change in the weather over which rain builds up or dies away. */
const ease = 0.5;
const samples = 8;

/**
 * How wet the day is at `hours` on the game clock, from 0 (dry) to 1 (steady rain). The sim only says whether
 * it rains; looking `ease` hours either side makes the rain build up before it starts and thin out after it
 * ends, so the sky, the fog and the sound never jump. Read only, and the same for a given hour.
 */
export function rainShare(hours: number) {
	let wet = 0;
	for (let step = 0; step <= samples; step++)
		if (raining(hours + (step / samples - 0.5) * 2 * ease)) wet++;
	const share = wet / (samples + 1);
	return share * share * (3 - 2 * share);
}
