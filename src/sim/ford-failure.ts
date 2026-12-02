import type { CombatSnapshot } from "./combat.ts";
import { applyFieldAid, fieldAidOptions } from "./combat-aid.ts";
import type { CombatSetup, FieldAid, Fighter } from "./combat-types.ts";

type Casualty =
	| "down"
	| "captured"
	| "left"
	| "rescued"
	| "escaped"
	| "recovered"
	| "dead";

export type FailureOrder = FieldAid | "treat" | "fitHook";
export type FailureSettings = { deathProtectedDays: number };
export const FIRST_TIME_PROTECTION_DAYS = 10;

export function createFordFailure(settings: FailureSettings) {
	const members = new Map<number, Fighter>();
	const casualties = new Map<number, Casualty>();
	const capturedOn = new Map<number, number>();
	let day = 1;

	function collect(scene: CombatSnapshot) {
		for (const fighter of scene.fighters) {
			if (fighter.side !== "company") continue;
			members.set(fighter.id, fighter);
			if (fighter.phase !== "down" && fighter.morale !== "yield") continue;
			if (scene.winner === "raiders") {
				casualties.set(fighter.id, "captured");
				capturedOn.set(fighter.id, day);
			} else {
				casualties.set(fighter.id, "down");
			}
		}
	}

	function atCamp(id: number) {
		const state = casualties.get(id);
		return (
			state === undefined ||
			state === "rescued" ||
			state === "escaped" ||
			state === "recovered"
		);
	}

	function canFight(id: number) {
		const state = casualties.get(id);
		return (state === undefined || state === "recovered") && members.has(id);
	}

	function orders(id: number): FailureOrder[] {
		const member = members.get(id);
		if (!member) return [];
		if (!atCamp(id))
			return casualties.get(id) === "down" ? fieldAidOptions(member) : [];
		const result: FailureOrder[] = fieldAidOptions(member);
		if (
			member.bleeding ||
			member.bloodLoss ||
			Object.values(member.wounds).some(Boolean) ||
			casualties.get(id) === "rescued" ||
			casualties.get(id) === "escaped"
		)
			result.push("treat");
		if (member.hand === "lostHand") result.push("fitHook");
		return result;
	}

	function care(kind: FailureOrder, target: number) {
		const member = members.get(target);
		if (!member || !orders(target).includes(kind)) return;
		if (kind === "bandage" || kind === "splint") {
			applyFieldAid(kind, member);
			return;
		}
		if (kind === "fitHook") {
			member.hand = "woodenHook";
			return;
		}
		member.bleeding = 0;
		member.bloodLoss = 0;
		member.splinted = undefined;
		for (const limb of Object.keys(
			member.wounds,
		) as (keyof Fighter["wounds"])[])
			member.wounds[limb] = 0;
		casualties.set(target, "recovered");
	}

	function untreatedDanger(member: Fighter) {
		const state = casualties.get(member.id);
		if (state === "rescued" || state === "escaped" || state === "dead")
			return false;
		return Boolean(
			(member.bleeding && (member.bloodLoss ?? 0) >= 85) ||
				member.wounds.head >= 95 ||
				member.wounds.torso >= 95,
		);
	}

	function availableToEscape(id: number) {
		return (
			casualties.get(id) === "captured" && day > (capturedOn.get(id) ?? day)
		);
	}

	return {
		get day() {
			return day;
		},
		members,
		casualties,
		collect,
		canFight,
		atCamp,
		orders,
		care,
		rescue(id: number) {
			casualties.set(id, "rescued");
		},
		leave(id: number) {
			if (casualties.get(id) === "down") casualties.set(id, "left");
		},
		escapees() {
			return [...capturedOn.keys()].filter(availableToEscape);
		},
		escape(id: number) {
			if (availableToEscape(id)) casualties.set(id, "escaped");
		},
		canWait() {
			return (
				[...casualties.values()].includes("captured") ||
				[...members.values()].some(untreatedDanger)
			);
		},
		wait() {
			day++;
			if (day <= settings.deathProtectedDays) return;
			for (const [id, member] of members) {
				if (untreatedDanger(member)) casualties.set(id, "dead");
			}
		},
	};
}

export function campEncounter(
	setup: CombatSetup,
	party: readonly number[],
	guardId: number | undefined,
): CombatSetup | undefined {
	const { width, height, fighters } = setup;
	const guard = fighters.find(
		({ id, side }) => id === guardId && side === "raiders",
	);
	if (!guard) return;
	return {
		width,
		height,
		camp: { x: width - 3, y: Math.floor(height / 2) },
		rise: [],
		groups: {
			company: { stance: "hold", formation: "line" },
			raiders: { stance: "hold", formation: "line" },
		},
		fighters: [
			...fighters
				.filter(({ id }) => party.includes(id))
				.map((fighter, index) => ({
					...fighter,
					x: 2 + Math.floor(index / height),
					y: index % height,
				})),
			{ ...guard, x: width - 4, y: Math.floor(height / 2) },
		],
	};
}
