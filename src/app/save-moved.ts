import type { MapPoint } from "../sim/point";
import type { SessionSave } from "./ford-save";

/**
 * The game around a company moved from the baked start square to the generated arrival (M-2005): the camp, its
 * residents and the pack keep their places round the leader, moved by the leader's own move. Every point they
 * hold moves; what they carry, eat and need stays as it was.
 */
export function moveSession(
	session: SessionSave | undefined,
	from: MapPoint,
	to: MapPoint,
): SessionSave | undefined {
	const dx = to.x - from.x;
	const dy = to.y - from.y;
	const move = (value: unknown): unknown => {
		if (Array.isArray(value)) return value.map(move);
		if (typeof value !== "object" || value === null) return value;
		const moved = Object.fromEntries(
			Object.entries(value).map(([key, entry]) => [key, move(entry)]),
		);
		if (Number.isFinite(moved.x) && Number.isFinite(moved.y)) {
			moved.x = (moved.x as number) + dx;
			moved.y = (moved.y as number) + dy;
		}
		return moved;
	};
	return (
		session && {
			...session,
			camp: move(session.camp) as SessionSave["camp"],
			residents: move(session.residents) as SessionSave["residents"],
			residentCamp: move(session.residentCamp) as SessionSave["residentCamp"],
			resident: move(session.resident) as SessionSave["resident"],
			pack: move(session.pack) as SessionSave["pack"],
		}
	);
}
