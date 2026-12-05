/**
 * Turn a figure's facing toward its heading along the shorter way round, easing over about
 * 120 ms so a change of direction reads as a body turning rather than a snap.
 */
export function turnToward(
	facing: number,
	heading: number,
	ms: number,
	reduced: boolean,
) {
	const turn = Math.atan2(
		Math.sin(heading - facing),
		Math.cos(heading - facing),
	);
	if (reduced || Math.abs(turn) < 0.001) return heading;
	return facing + turn * (1 - Math.exp(-Math.max(0, ms) / 120));
}
