import type { CombatPoint } from "./combat-types.ts";

export const openingSteps = [
	"fire",
	"wound",
	"night",
	"rule",
	"hamlet",
	"wages",
	"toll",
	"choice",
] as const;

export type OpeningStep = (typeof openingSteps)[number];
export type FerrySite = "ferry" | "village" | "toll" | "camp" | "ruin";
export type FerryGoal = {
	kind:
		| OpeningStep
		| "food"
		| "care"
		| "pack"
		| "raid"
		| "watchToll"
		| "scoutCamp"
		| "exploreRuin";
	point: CombatPoint;
};
