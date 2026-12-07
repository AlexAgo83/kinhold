import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { regionMember } from "./region-member";

test("a member made before the terrain streamed in follows the ground at rest", () => {
	const scene = new Scene(new NullEngine());
	let level = 20;
	const ground = {
		height: () => level,
		surface: () => level,
		depth: () => 0,
		walkable: () => true,
	};
	const member = regionMember(
		scene,
		(() => ({ pose() {} })) as never,
		0,
		undefined,
		{ x: 3, y: 4 },
		0,
		{
			goals: [],
			task: "idle",
			down: false,
			resting: false,
			gait: "walk",
			afloat: () => false,
		} as never,
		ground,
	);
	expect(member.player.position.y).toBe(20);
	level = 33;
	member.step(16, true, () => {});
	expect(member.player.position.y).toBe(33);
});
