import type { AssetContainer } from "@babylonjs/core/assetContainer.js";
import { standingIn } from "./figure-ground-poses";

export const humanoidClips = {
	idle: "Idle",
	work: "Idle",
	rest: "Idle",
	walk: "Walk",
	run: "Run",
	sneak: "Walk",
	swim: "Walk",
	tread: "Idle",
	sit: "Idle",
	windUp: "Sword_Slash",
	strike: "Sword_Slash",
	stab: "Sword_Slash",
	punch: "Sword_Slash",
	parry: "Idle",
	dodge: "HitRecieve",
	stagger: "HitRecieve",
	down: "Death",
	rise: "Idle",
	kneel: "KneelWork",
	open: "OpenChest",
	...standingIn,
};
export const wolfClips = {
	idle: "Idle",
	work: "Idle",
	rest: "Idle",
	walk: "Walk",
	run: "Gallop",
	sneak: "Walk",
	swim: "Walk",
	tread: "Idle",
	sit: "Idle",
	windUp: "Idle_2_HeadLow",
	strike: "Attack",
	stab: "Attack",
	punch: "Attack",
	parry: "Idle_HitReact1",
	dodge: "Idle_HitReact1",
	stagger: "Idle_HitReact1",
	down: "Death",
	rise: "Idle",
	kneel: "Idle",
	open: "Idle",
	...standingIn,
};
// A deer grazes as it works, lifts its head on the alert (idle) and only ever flinches from a blow.
export const deerClips = {
	...wolfClips,
	work: "Eating",
	rest: "Idle_Headlow",
	windUp: "Idle",
	strike: "Idle",
	stab: "Idle",
	punch: "Idle",
	parry: "Idle_HitReact_Left",
	dodge: "Idle_HitReact_Left",
	stagger: "Idle_HitReact_Left",
};
// Generated figures carry motion-captured clips under these names; the person's look picks a work and a rest clip.
export const figureClips = (
	figure: AssetContainer,
	work: string,
	rest: string,
	idle = "Idle",
) => {
	const has = (name: string) =>
		figure.animationGroups.some((group) => group.name === name);
	const or = (name: string, fallback: string) => (has(name) ? name : fallback);
	const strike = or("Strike", "Idle");
	const ground = has("GetUp") && has("Sit");
	return {
		idle,
		work,
		rest,
		walk: "Walk",
		run: or("Run", "Walk"),
		sneak: or("Sneak", "Walk"),
		swim: or("Swim", "Walk"),
		tread: or("Tread", "Idle"),
		sit: ground ? "GroundSit" : "Idle",
		lie: ground ? "GroundLie" : "Idle",
		sitDown: or("GetUp", "Idle"),
		lieDown: or("GetUp", "Idle"),
		sitUp: or("GetUp", "Idle"),
		windUp: strike,
		strike,
		stab: or("Stab", strike),
		punch: or("Punch", strike),
		parry: or("Block", "Idle"),
		dodge: or("Duck", or("Crouch", "Idle")),
		stagger: or("Stagger", "Idle"),
		down: or("Death", "Idle"),
		rise: or("GetUp", "Idle"),
		kneel: or("KneelWork", "Idle"),
		open: or("OpenChest", "Idle"),
	};
};
export type Pose = keyof typeof humanoidClips;
// In deep water the body floats: no feet to plant on the river bed.
export const swimming = (pose: Pose) => pose === "swim" || pose === "tread";
