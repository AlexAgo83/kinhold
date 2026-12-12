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
	member.advance(16, () => {});
	member.paint(16, true);
	expect(member.player.position.y).toBe(33);
});

test("a walking member's screen point is its figure as drawn that tick, not the order's point ahead of it", () => {
	const scene = new Scene(new NullEngine());
	const ground = {
		height: () => 0,
		surface: () => 0,
		depth: () => 0,
		walkable: () => true,
	};
	let x = 3;
	const member = regionMember(
		scene,
		(() => ({ pose() {} })) as never,
		0,
		undefined,
		{ x, y: 4 },
		0,
		{
			goals: [{ point: { x: 10, y: 4 } }],
			task: "idle",
			down: false,
			resting: false,
			gait: "walk",
			afloat: () => false,
			advance: () => {
				x += 0.1;
				return { point: { x, y: 4 } };
			},
		} as never,
		ground,
	);
	// A plain projection, world x and z straight to the screen, so the point reads in metres.
	const project = (position: { x: number; y: number; z: number }) => ({
		x: position.x,
		y: position.z,
		depth: 0.5,
		visible: true,
	});
	for (let tick = 0; tick < 5; tick++) {
		member.advance(16, () => {});
		member.paint(16, false);
		const marker = member.marker(project as never);
		expect(marker.x).toBeCloseTo(member.figure.position.x, 6);
		expect(marker.y).toBeCloseTo(member.figure.position.z, 6);
	}
	// The figure eases after the order's point: a marker on that point would run ahead of the figure.
	expect(member.player.position.x - member.figure.position.x).toBeGreaterThan(
		0.01,
	);
});
