import type { Translator } from "./catalogs/format-message";
import type { ShownObject } from "./object-card";

/** The catalog keys of the resident names, by the index a resident bears. */
export const residentNameKeys = [
	"residentName0",
	"residentName1",
	"residentName2",
	"residentName3",
	"residentName4",
	"residentName5",
	"residentName6",
	"residentName7",
	"residentName8",
	"residentName9",
	"residentName10",
	"residentName11",
] as const;

export const residentRoleKeys = {
	fireKeeper: "residentRoleFireKeeper",
	forager: "residentRoleForager",
	woodcutter: "residentRoleWoodcutter",
	hunter: "residentRoleHunter",
	cook: "residentRoleCook",
} as const;

const doings = {
	idle: "residentDoingIdle",
	toFire: "residentDoingToFire",
	lighting: "residentDoingLighting",
	toBed: "residentDoingToBed",
	sleeping: "residentDoingSleeping",
	eating: "residentDoingEating",
	cooking: "residentDoingCooking",
	foraging: "residentDoingForaging",
	gathering: "residentDoingGathering",
	treating: "residentDoingTreating",
	fleeing: "residentDoingFleeing",
	dead: "residentDoingDead",
} as const;

/** What the card shows of a resident the player clicked: who, what it does, how it fares. */
export type InspectedResident = {
	/** Its place in the camp: the card stays on the same resident while the others move. */
	index: number;
	/** The index of its catalog name. */
	name: number;
	doing: keyof typeof doings;
	role?: keyof typeof residentRoleKeys;
	stock: { wood: number; berries: number; rations: number };
	cold: boolean;
	hunger: number;
	fatigue: number;
	morale: number;
};

const person = () => {
	const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	svg.setAttribute("viewBox", "0 0 20 20");
	svg.setAttribute("aria-hidden", "true");
	const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
	path.setAttribute(
		"d",
		"M10 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM5 17c0-5 2-7 5-7s5 2 5 7z",
	);
	svg.append(path);
	return svg;
};

/**
 * The resident as the object card shows it (the card of a chest or a plant, in the member card's place): its name, and
 * its role, needs and the camp stock.
 */
export function shownResident(
	target: InspectedResident,
	{ formatMessage }: Translator,
): ShownObject {
	const name = formatMessage(residentNameKeys[target.name] ?? "residentName0");
	const doing = formatMessage(doings[target.doing]);
	const role = target.role
		? residentRoleKeys[target.role]
		: "residentRoleOffDuty";
	return {
		id: `resident:${target.index}`,
		name:
			target.doing === "dead"
				? name
				: formatMessage("residentNameAndRole", {
						name,
						role: formatMessage(role),
					}),
		summary:
			target.doing === "dead"
				? doing
				: formatMessage("residentSummary", {
						doing,
						warmth: formatMessage(
							target.cold ? "residentCold" : "residentWarm",
						),
						hunger: Math.round(target.hunger),
						fatigue: Math.round(target.fatigue),
						morale: Math.round(target.morale),
					}),
		detail: formatMessage("residentCampStock", {
			wood: target.stock.wood,
			food: target.stock.berries + target.stock.rations,
		}),
		actions: [],
		icon: person,
	};
}
