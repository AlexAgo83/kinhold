import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { expect, test } from "vitest";
import { regionBlood } from "./region-blood";

const point = { x: 2, y: 3 };
const day = 480_000;

test("blood sprays at body height and immediately stops for reduced motion", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const blood = regionBlood(scene, () => 2);

	blood.frame(10, true);
	blood.spray(point, 0.55);
	expect(scene.meshes).toHaveLength(0);

	blood.frame(20, false);
	blood.spray(point, 0.55);
	expect(scene.meshes).toHaveLength(8);
	expect(scene.meshes[0]?.position.y).toBe(2.55);
	blood.frame(30, true);
	expect(scene.meshes.every((mesh) => !mesh.isEnabled())).toBe(true);

	blood.stain(point, 0.35, day);
	expect(scene.getMeshByName("blood-stain")?.isEnabled()).toBe(true);
	engine.dispose();
});

test("nearby deposits grow into one terrain-following puddle that fades in game time", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const blood = regionBlood(scene, (x, y) => x + y);

	blood.stain(point, 0.35, day);
	const mesh = scene.getMeshByName("blood-stain");
	if (!mesh) throw new Error("Missing blood stain");
	const edge = () => mesh.getVerticesData("position")?.[3] ?? 0;
	const initial = edge();
	blood.frame(1000, false);
	blood.stain({ x: point.x + 0.2, y: point.y }, 0.35, day);
	blood.frame(2000, false);
	expect(scene.meshes).toHaveLength(1);
	expect(edge()).toBeGreaterThan(initial);
	expect(mesh.getVerticesData("position")?.[4]).toBeCloseTo(edge());

	blood.frame(day / 2 + 1000, false);
	expect(mesh.visibility).toBeCloseTo(0.4);
	blood.frame(day + 1000, false);
	expect(mesh.isEnabled()).toBe(false);
	blood.stain(point, 0.35, day);
	expect(scene.meshes).toHaveLength(1);
	expect(mesh.visibility).toBe(0.8);
	engine.dispose();
});

test("reuses meshes under a sustained fight and expires the spray on a time jump", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const blood = regionBlood(scene, () => 0);
	for (let index = 0; index < 100; index++) {
		const at = { x: index * 2, y: 0 };
		blood.spray(at, 1);
		blood.stain(at, 0.9, day);
	}
	expect(scene.meshes.filter(({ name }) => name === "blood-drop")).toHaveLength(
		24,
	);
	expect(
		scene.meshes.filter(({ name }) => name === "blood-stain"),
	).toHaveLength(80);
	expect(scene.materials.filter(({ name }) => name === "blood")).toHaveLength(
		1,
	);
	blood.frame(1000, false);
	expect(
		scene.meshes.some((mesh) => mesh.name === "blood-drop" && mesh.isEnabled()),
	).toBe(false);
	engine.dispose();
});

test("wound trails follow travel distance and heading across frame subdivisions", () => {
	const engine = new NullEngine();
	const sample = (steps: number) => {
		const scene = new Scene(engine);
		const blood = regionBlood(scene, (x, y) => x + y);
		for (let step = 0; step <= steps; step++) {
			blood.frame((1000 * step) / steps, false);
			blood.bleeding(0, { x: 2, y: (3.5 * step) / steps });
		}
		const marks = scene.meshes.filter(({ name }) => name === "blood-trail");
		expect(marks).toHaveLength(4);
		for (const [index, mark] of marks.entries()) {
			const bounds = mark.getBoundingInfo().boundingBox.extendSize;
			expect(bounds.z).toBeGreaterThan(2 * bounds.x);
			expect(mark.position.z).toBeCloseTo((index + 1) * 0.85);
			expect(mark.position.y).toBeCloseTo(
				mark.position.x + mark.position.z + 0.025,
			);
		}
		expect(scene.getMeshByName("blood-pool")).toBeNull();
		const result = marks.map((mark) => mark.visibility);
		blood.frame(10_500, false);
		expect(marks.every((mark) => !mark.isEnabled())).toBe(true);
		return result;
	};
	const unbroken = sample(1);
	for (const [index, opacity] of sample(10).entries())
		expect(opacity).toBeCloseTo(unbroken[index] ?? -1, 8);
	engine.dispose();
});

test("a stationary wound grows one pool that dries after the member moves away", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const blood = regionBlood(scene, () => 0);
	blood.bleeding(0, point);
	blood.frame(649, false);
	blood.bleeding(0, point);
	expect(scene.meshes).toHaveLength(0);
	blood.frame(650, false);
	blood.bleeding(0, point);
	const mesh = scene.getMeshByName("blood-pool");
	if (!mesh) throw new Error("Missing blood pool");
	const width = mesh.getBoundingInfo().boundingBox.extendSize.x;
	blood.frame(1300, false);
	blood.bleeding(0, point);
	blood.frame(1950, false);
	blood.bleeding(0, { x: point.x + 2, y: point.y });
	expect(scene.meshes.filter(({ name }) => name === "blood-pool")).toEqual([
		mesh,
	]);
	expect(mesh.position.x).toBe(point.x);
	expect(mesh.getBoundingInfo().boundingBox.extendSize.x).toBeGreaterThan(
		width,
	);
	blood.frame(14_300, false);
	expect(mesh.visibility).toBeCloseTo(0.4);
	blood.frame(27_300, false);
	expect(mesh.isEnabled()).toBe(false);
	engine.dispose();
});

test("wound tracks skip teleports and keep ground effects still with reduced motion", () => {
	const engine = new NullEngine();
	const scene = new Scene(engine);
	const blood = regionBlood(scene, () => 0);
	blood.frame(0, true);
	blood.bleeding(0, point);
	const moved = { x: 100, y: 0 };
	blood.frame(16, true);
	blood.bleeding(0, moved);
	expect(scene.meshes).toHaveLength(0);
	blood.frame(666, true);
	blood.bleeding(0, moved);
	const mesh = scene.getMeshByName("blood-pool");
	if (!mesh) throw new Error("Missing blood pool");
	const width = mesh.getBoundingInfo().boundingBox.extendSize.x;
	blood.bleeding(0, undefined);
	blood.frame(2000, true);
	expect(mesh.visibility).toBe(0.8);
	expect(mesh.getBoundingInfo().boundingBox.extendSize.x).toBe(width);
	engine.dispose();
});
