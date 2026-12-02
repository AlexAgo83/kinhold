import {
	DAY_TICKS,
	type RaidCandidate,
	TICKS_PER_HOUR,
} from "./ford-simulation.ts";
import { createSeededUint32 } from "./seeded-random.ts";

export type Threat = "pack" | "raid";
export type DirectorEvent =
	| { kind: "packWarning" | "packAttack"; tick: number; wolves: number }
	| { kind: "raidWarning"; tick: number; raid: RaidCandidate; starts: number }
	| { kind: "raidAttack"; tick: number; raid: RaidCandidate }
	| { kind: "raidWithdrawn"; tick: number }
	| { kind: "relief"; tick: number; until: number; threat: Threat };

export function createFordDirector(
	seed: number,
	record: (event: DirectorEvent) => void,
) {
	let peak: Threat | undefined;
	let quietUntil = 0;
	let packAt: number | undefined;
	let packSpent = false;
	let warning: { candidate: RaidCandidate; starts: number } | undefined;

	function roll(tick: number, stream: number) {
		return createSeededUint32(
			seed ^ Math.imul(Math.floor(tick / DAY_TICKS) + 1, stream),
		)();
	}

	return {
		get seekingPack() {
			return !packSpent;
		},
		get packWarned() {
			return packAt !== undefined && !packSpent;
		},
		get raidWarning() {
			return warning;
		},
		get awaitingRaid() {
			return warning !== undefined;
		},
		pack(tick: number, wolves: number) {
			if (peak || packSpent || warning || tick < quietUntil) return false;
			if (!wolves) {
				packAt = undefined;
				return false;
			}
			if (packAt === undefined) {
				packAt =
					tick + TICKS_PER_HOUR + (roll(tick, 0x39e521a7) % TICKS_PER_HOUR);
				record({ kind: "packWarning", tick, wolves });
				return false;
			}
			// The arrival night can show tracks, but the first peak starts
			// after a full day and only if a hunting pack is present.
			if (tick < packAt || tick < DAY_TICKS) return false;
			peak = "pack";
			packSpent = true;
			record({ kind: "packAttack", tick, wolves });
			return true;
		},
		raid(tick: number, candidate: () => RaidCandidate | undefined) {
			if (peak || tick < quietUntil || tick < 3 * DAY_TICKS) return;
			if (warning) {
				if (tick < warning.starts) return;
				const raid = candidate();
				const target = warning.candidate.target;
				warning = undefined;
				if (!raid || raid.target !== target) {
					record({ kind: "raidWithdrawn", tick });
					return;
				}
				peak = "raid";
				record({ kind: "raidAttack", tick, raid });
				return raid;
			}
			if (tick % DAY_TICKS !== 18 * TICKS_PER_HOUR) return;
			const raid = candidate();
			if (!raid) return;
			const hours = 12 + (roll(tick, 0x7d627bb9) % 13);
			const starts = tick + hours * TICKS_PER_HOUR;
			warning = { candidate: raid, starts };
			record({ kind: "raidWarning", tick, raid, starts });
		},
		settle(tick: number) {
			if (!peak) return;
			quietUntil = tick + 2 * DAY_TICKS;
			record({ kind: "relief", tick, until: quietUntil, threat: peak });
			peak = undefined;
		},
	};
}
