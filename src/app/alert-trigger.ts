import { SIMULATION_MILLISECONDS_PER_HOUR } from "../sim/game-clock";
import type { MapPoint } from "../sim/point";

const quietTime = (2 * SIMULATION_MILLISECONDS_PER_HOUR) / 60;

export type AlertState = { clearSince?: number } | undefined;

export type AlertOptions = {
	pauseOnFight: boolean;
	jumpToAttacked: boolean;
	cameraInput?: boolean;
};

/** A sighting or a landed blow alerts the company once until the area has been clear. */
export function alertTrigger(
	previous: AlertState,
	{
		now,
		hostileNear,
		sight,
		blow,
	}: {
		now: number;
		hostileNear: boolean;
		sight?: MapPoint;
		blow?: MapPoint;
	},
	{ pauseOnFight, jumpToAttacked, cameraInput }: AlertOptions,
) {
	const rearmed =
		previous?.clearSince !== undefined &&
		now - previous.clearSince >= quietTime;
	const point = blow ?? sight;
	if (previous && !rearmed) {
		const clearSince = hostileNear ? undefined : (previous.clearSince ?? now);
		return { state: { clearSince }, rearmed };
	}
	if (!point) return { state: undefined, rearmed };
	return {
		state: {},
		rearmed,
		pause: pauseOnFight,
		centre: jumpToAttacked && !cameraInput ? point : undefined,
	};
}
