import { expect, test } from "vitest";
import {
	type FightCue,
	fightCue,
	fightTrackPicker,
	type Threat,
} from "./fight-music";

/** Plays a run of threats through the cue; `ended` says when the aftermath track has run out. */
function score(threats: readonly Threat[], ended = () => false) {
	let cue: FightCue | undefined;
	return threats.map((threat) => {
		const playing = cue !== undefined && !(cue === "aftermath" && ended());
		cue = fightCue(threat, cue, playing);
		return cue;
	});
}

test("a fight goes from tension to combat to aftermath, then back to silence", () => {
	let left = 1;
	const ended = () => --left < 0;
	expect(
		score(
			[
				"none",
				"near",
				"near",
				"fight",
				"near",
				"fight",
				"none",
				"none",
				"none",
				"none",
			],
			ended,
		),
	).toEqual([
		undefined,
		"tension",
		"tension",
		"combat",
		// A lull with hostiles still about keeps the combat track.
		"combat",
		"combat",
		"aftermath",
		"aftermath",
		// The aftermath plays once: when it ends, the music falls silent.
		undefined,
		undefined,
	]);
});

test("hostiles that leave without a fight end the tension in silence, with no aftermath", () => {
	expect(score(["near", "near", "none"])).toEqual([
		"tension",
		"tension",
		undefined,
	]);
});

test("a fight that flares up again during the aftermath returns to combat", () => {
	expect(score(["fight", "none", "fight"])).toEqual([
		"combat",
		"aftermath",
		"combat",
	]);
});

test("fight variants use the random draw and remember the last pick independently per role", () => {
	const roles = ["tension", "combat", "aftermath"] as const;
	const pool = roles.flatMap((role) =>
		[1, 2, 3].map((variant) => ({ role, file: `${role}-${variant}` })),
	);
	const pick = fightTrackPicker(pool, () => 0.99);
	expect(
		[...roles, ...roles, ...roles].map((role) => pick(role)?.file),
	).toEqual(
		[3, 2, 3].flatMap((variant) => roles.map((role) => `${role}-${variant}`)),
	);
});

test("a fight role with one track plays it every time and an empty role stays silent", () => {
	const track = { role: "combat", file: "combat" } as const;
	const pick = fightTrackPicker([track], () => 0.99);
	expect(pick("combat")).toBe(track);
	expect(pick("tension")).toBeUndefined();
	expect(pick("combat")).toBe(track);
});
