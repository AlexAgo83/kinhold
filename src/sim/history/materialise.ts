import { startingCharacteristics } from "../characteristics";
import type { FieldProfile } from "../field-character";
import { maximumCondition } from "../field-character";
import type { NpcGear } from "../npc";
import { seededRandom } from "../random";
import type { ResidentRole } from "../resident-model";
import type { PersonRecord } from "./live";
import { roleNames } from "./people";

/**
 * A record near the player becomes a full character (docs/design/world-history.md, slice 6): a profile, a body, gear
 * and a trade drawn from the record's own seed, with the skills its life gave it. In the live game people are
 * ageless, so the age is the one the record had when handed over, and it stays. Pure: the same record always gives
 * the same character, so nothing but the delta needs saving.
 */

const origins = ["thistlewake", "gleaner", "ferryman"] as const;
const trades = ["scout", "herbalist", "carpenter", "hunter"] as const;

/** The origin a faction's people come from: the Furrow farms, the Gleaners salvage, the others work the river. */
const originOf = (faction: number) =>
	faction === 3 ? origins[0] : faction === 2 ? origins[1] : origins[2];

/** What a role does for a living. */
const tradeOf = (role: string) =>
	role === "hunter"
		? trades[3]
		: role === "gatherer"
			? trades[1]
			: role === "keeper"
				? trades[2]
				: trades[0];

const gearOf = (role: string): NpcGear[] => {
	const gear: NpcGear[] = [
		{ kind: "shirt", slot: "under" },
		{ kind: "braies", slot: "legs" },
		{ kind: "boots", slot: "feet" },
	];
	if (role === "hunter")
		gear.push(
			{ kind: "knife", slot: "rightHand" },
			{ kind: "hood", slot: "head" },
		);
	if (role === "keeper") gear.push({ kind: "knife", slot: "rightHand" });
	if (role === "elder") gear.push({ kind: "cloak", slot: "back" });
	return gear;
};

const clamp = (value: number, low: number, high: number) =>
	Math.max(low, Math.min(high, value));

/**
 * The duty a person would rather have in a camp: the hunter hunts, the gatherer forages, the keeper tends the fire.
 * Children and elders do light work (forage), so they never go out hunting.
 */
export const dutyOf = (role: string): ResidentRole =>
	role === "hunter" ? "hunter" : role === "keeper" ? "fireKeeper" : "forager";

/** The character of a person handed over by the history, at the age the record had. */
export function materialise(person: PersonRecord, seed: number) {
	const random = seededRandom(
		(seed * 31 + person.cell * 17 + person.id * 7919) >>> 0,
	);
	const role = roleNames[person.role] as string;
	const skill = (index: number) => person.skills[index] as number;
	const stats = startingCharacteristics(
		originOf(person.faction),
		tradeOf(role),
	);
	// Hunting makes strong, fighting makes a fighter; the rest is the body each was born with.
	stats.strength.level = clamp(
		8 + Math.floor(skill(0) / 64) + Math.floor(random() * 3),
		1,
		14,
	);
	stats.toughness.level = clamp(8 + Math.floor(random() * 3), 1, 14);
	stats.melee.level = clamp(2 + Math.floor(skill(3) / 32), 1, 12);
	stats.parry.level = clamp(2 + Math.floor(skill(3) / 48), 1, 12);
	const profile: FieldProfile = {
		age: person.age,
		origin: originOf(person.faction),
		trade: tradeOf(role),
		health: {
			head: maximumCondition,
			torso: maximumCondition,
			belly: maximumCondition,
			leftArm: maximumCondition,
			rightArm: maximumCondition,
			leftLeg: maximumCondition,
			rightLeg: maximumCondition,
		},
		wounds: [],
		needs: { hunger: 80, fatigue: 20, morale: 60 },
		stats,
	};
	return { profile, gear: gearOf(role), role };
}
