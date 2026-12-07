import { expect, test } from "vitest";
import {
	type FightCue,
	fightCue,
	quietNight,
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

test("the close ambient waits for the dead of night", () => {
	expect([21, 22, 23.5, 0, 3.9, 4, 12].map(quietNight)).toEqual([
		false,
		true,
		true,
		true,
		true,
		false,
		false,
	]);
});
