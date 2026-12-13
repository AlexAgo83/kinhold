import { expect, test } from "vitest";
import { createFordCamera } from "./ford-camera";

const settle = (rig: ReturnType<typeof createFordCamera>, ms = 2_000) => {
	let view = rig.update(16);
	for (let t = 16; t < ms; t += 16) view = rig.update(16);
	return view;
};

test("pans at every zoom with held keys and stops when they are released", () => {
	const rig = createFordCamera({ x: 100, y: 100 }, 500, false);
	rig.zoom(-2_000);
	const close = settle(rig);
	expect(close.distance).toBe(1.5);
	rig.keys(1, 0, 0);
	const moved = settle(rig, 1_000);
	// Eye level pans slowest: 3 m/s plus half the distance.
	expect(
		Math.hypot(moved.target.x - 100, moved.target.y - 100),
	).toBeGreaterThan(3);
	rig.keys(0, 0, 0);
	const stopped = settle(rig, 1_000);
	const still = settle(rig, 500);
	expect(still.target).toEqual(stopped.target);
});

test("pans twice as fast while the fast flag (Shift) is held, and turning is unchanged", () => {
	const travel = (fast: boolean) => {
		const rig = createFordCamera({ x: 100, y: 100 }, 500, false);
		settle(rig);
		rig.keys(1, 0, 0, fast);
		const moved = settle(rig, 2_000);
		return Math.hypot(moved.target.x - 100, moved.target.y - 100);
	};
	// Both runs start the same, so the ratio is the speed factor once the ease has settled.
	expect(travel(true) / travel(false)).toBeGreaterThan(1.9);
	expect(travel(true) / travel(false)).toBeLessThan(2.05);
	const turned = (fast: boolean) => {
		const rig = createFordCamera({ x: 50, y: 50 }, 500, false);
		const start = settle(rig);
		rig.keys(0, 0, 1, fast);
		return settle(rig, 500).yaw - start.yaw;
	};
	expect(turned(true)).toBeCloseTo(turned(false), 6);
});

test("turns with keys and drag, zooms smoothly, and never follows anyone by itself", () => {
	const rig = createFordCamera({ x: 50, y: 50 }, 500, false);
	const start = settle(rig);
	rig.keys(0, 0, 1);
	const turned = settle(rig, 500);
	expect(turned.yaw).toBeGreaterThan(start.yaw);
	rig.keys(0, 0, 0);
	// A rightward drag pulls the ground right: the standard camera turns left (M-2231).
	rig.orbit(200);
	expect(settle(rig).yaw).toBeLessThan(turned.yaw);
	rig.zoom(800);
	expect(settle(rig).distance).toBeGreaterThan(start.distance);
	const before = settle(rig).target;
	expect(rig.update(16, { x: 400, y: 400 }, { x: 400, y: 400 }).target).toEqual(
		before,
	);
});

test("drag pan moves the ground with the pointer and centre glides to a point", () => {
	const rig = createFordCamera({ x: 200, y: 200 }, 500, true);
	settle(rig);
	rig.pan(120, 0, 800);
	const panned = settle(rig);
	expect(panned.target).not.toEqual({ x: 200, y: 200 });
	rig.centre({ x: 10, y: 20 });
	expect(settle(rig).target).toEqual({ x: 10, y: 20 });
});

test("the free camera, the default, tilts down to the horizon, comes to eye level and switches back", () => {
	const rig = createFordCamera({ x: 100, y: 100 }, 500, false);
	rig.toggleFree();
	const strategic = settle(rig);
	expect(rig.free).toBe(false);
	rig.toggleFree();
	expect(settle(rig).pitch).toBeCloseTo(strategic.pitch, 3);
	rig.orbit(0, -2_000);
	rig.zoom(-4_000);
	const low = settle(rig);
	expect(low.pitch).toBeLessThan(0.05);
	expect(low.distance).toBe(1.5);
	expect(rig.command).toBe(false);
	rig.zoom(4_000);
	expect(rig.command).toBe(false);
	rig.toggleFree();
	expect(rig.command).toBe(true);
	expect(settle(rig).pitch).toBeGreaterThan(55 * (Math.PI / 180));
});

test("attachment follows the member through orbit and detaches on pan", () => {
	const start = { x: 100, y: 100 };
	const rig = createFordCamera(start, 500, true);
	const initial = rig.update(16);
	rig.toggleAttached(start);
	rig.orbit(90);
	const member = { x: 105, y: 106 };
	const following = rig.update(16, member);
	expect(rig.attached).toBe(true);
	expect(following.target).toEqual(member);
	expect(following.distance).toBe(initial.distance);
	expect(following.pitch).toBe(initial.pitch);
	expect(following.yaw).not.toBe(initial.yaw);
	rig.north();
	expect(rig.update(16, member).yaw).toBe(0);
	rig.pan(10, 0, 900);
	expect(rig.attached).toBe(false);
	expect(rig.update(16, start).target).not.toEqual(start);
	rig.toggleAttached(member);
	rig.keys(1, 0, 0);
	expect(rig.attached).toBe(false);
});

test("an attached camera trails a moving member smoothly and settles on it", () => {
	const start = { x: 100, y: 100 };
	const rig = createFordCamera(start, 500, false);
	rig.toggleAttached(start);
	settle(rig);
	// The member advances in uneven steps; the camera must not repeat them.
	let member = start;
	let last = rig.update(16, member).target;
	for (let frame = 0; frame < 60; frame++) {
		if (frame % 6 === 0) member = { x: member.x + 0.3, y: member.y };
		const { target } = rig.update(16, member);
		expect(target.x - last.x).toBeLessThan(0.12);
		expect(target.x).toBeLessThanOrEqual(member.x);
		last = target;
	}
	let still = rig.update(16, member);
	for (let t = 0; t < 3_000; t += 16) still = rig.update(16, member);
	expect(still.target).toEqual(member);
	expect(still.changed).toBe(false);
});

test("the map looks down on the region centre, ignores zoom and returns to the previous view", () => {
	const rig = createFordCamera({ x: 100, y: 100 }, 500, false);
	rig.toggleAttached({ x: 100, y: 100 });
	const before = settle(rig);
	rig.toggleOverview({ x: 250, y: 250 }, 400);
	expect(rig.attached).toBe(false);
	rig.zoom(-4_000);
	const map = settle(rig, 2_000);
	expect(map.target).toEqual({ x: 250, y: 250 });
	expect(map.distance).toBeCloseTo(400, 1);
	expect(map.pitch).toBeCloseTo(80 * (Math.PI / 180), 3);
	rig.toggleOverview({ x: 250, y: 250 }, 400);
	const back = settle(rig, 2_000);
	expect(rig.attached).toBe(true);
	expect(back.distance).toBeCloseTo(before.distance, 3);
	expect(back.pitch).toBeCloseTo(before.pitch, 3);
});

test("restores the view a save kept, and gives it back unchanged", () => {
	const rig = createFordCamera({ x: 100, y: 100 }, 500, true);
	const saved = {
		x: 140,
		y: 90,
		zoom: 40,
		yaw: 1.2,
		pitch: 0.7,
		free: true,
		attached: false,
	};
	rig.restore(saved);
	expect(rig.view()).toEqual(saved);
});

test("ignores camera values that make no sense", () => {
	const rig = createFordCamera({ x: 100, y: 100 }, 500, true);
	const before = rig.view();
	rig.restore({
		x: Number.NaN,
		zoom: Number.POSITIVE_INFINITY,
		yaw: Number.NaN,
	});
	expect(rig.view()).toEqual({ ...before, attached: false });
});

test("doubles the zoom limit and keeps strategic pitch and map overview usable", () => {
	const rig = createFordCamera({ x: 100, y: 100 }, 500, true);
	rig.toggleFree();
	rig.zoom(10_000);
	const baseline = rig.update(16);
	expect(baseline.distance).toBe(120);

	rig.setControls({ speed: 1, zoomOut: 2 });
	rig.zoom(10_000);
	const wide = rig.update(16);
	expect(wide.distance).toBe(2 * baseline.distance);
	expect(wide.pitch).toBe(baseline.pitch);
	expect(rig.command).toBe(true);
	rig.restore({ zoom: wide.distance });
	expect(rig.view().zoom).toBe(wide.distance);

	rig.toggleOverview({ x: 250, y: 250 }, 400);
	expect(rig.update(16).distance).toBe(800);
	expect(rig.view().zoom).toBe(wide.distance);
	rig.setControls({ speed: 1, zoomOut: 0.5 });
	expect(rig.update(16).distance).toBe(200);
	rig.toggleOverview({ x: 250, y: 250 }, 400);
	expect(rig.update(16).distance).toBe(60);
});

test("changes keyboard and pointer pan speed without recreating the camera", () => {
	const start = { x: 100, y: 100 };
	const rig = createFordCamera(start, 500, true);
	rig.keys(1, 0, 0, true);
	const baseline = rig.update(50).target.y - start.y;
	rig.setControls({ speed: 2, zoomOut: 1 });
	expect(rig.update(50).target.y - start.y).toBeCloseTo(3 * baseline);
	rig.keys(0, 0, 0);
	rig.restore(start);
	// Facing east, a rightward drag pulls the ground right: the view moves north (M-2231).
	rig.pan(100, 0, 1000);
	expect(rig.update(16).target.y - start.y).toBeCloseTo(3.08);
});

test("puts plan east on screen right in the standard world and west in the mirrored one (M-2231)", () => {
	// The rig starts facing east (bearing 90 degrees): screen right is then south in the real world.
	const standard = createFordCamera(
		{ x: 100, y: 100 },
		500,
		true,
		0,
		"standard",
	);
	const mirrored = createFordCamera(
		{ x: 100, y: 100 },
		500,
		true,
		0,
		"mirrored",
	);
	expect(standard.direction(1, 0)).toEqual({ x: 0, y: -1 });
	expect(mirrored.direction(1, 0)).toEqual({ x: 0, y: 1 });
	// Screen up is the way the camera faces in both.
	expect(standard.direction(0, 1)).toEqual({ x: 1, y: 0 });
	expect(mirrored.direction(0, 1)).toEqual({ x: 1, y: 0 });
	// A rightward drag turns the standard camera left, so the ground follows the pointer.
	standard.orbit(100);
	mirrored.orbit(100);
	standard.update(1000);
	mirrored.update(1000);
	expect(standard.yaw).toBeLessThan(Math.PI / 2);
	expect(mirrored.yaw).toBeGreaterThan(Math.PI / 2);
});
