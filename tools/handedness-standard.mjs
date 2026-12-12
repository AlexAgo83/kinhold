/**
 * Slice 2 of the world handedness flip (docs/design/world-handedness.md): the numbers that need no graphics card.
 * With Babylon's NullEngine it prints `CHECK` lines for (a) the screen position of 100 m east and 100 m north
 * and the ray round trip, in the mirrored and the standard handedness, and (b) the height a ray finds on a ground
 * tile at interior, diagonal and seam samples, in both. `npm run handedness:standard` exits 1 on a miss.
 */
import { fileURLToPath } from "node:url";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Logger } from "@babylonjs/core/Misc/logger.js";
import { Scene } from "@babylonjs/core/scene.js";
import { createServer } from "vite";

Logger.LogLevels = Logger.NoneLogLevel;
const check = (line) => console.log(`CHECK ${line}`);
let failed = false;
const expectWithin = (label, value, wanted, tolerance) => {
	const ok = Math.abs(value - wanted) <= tolerance;
	if (!ok) failed = true;
	check(
		`${label}: ${value.toFixed(2)} (wanted ${wanted}, tolerance ${tolerance}) ${ok ? "ok" : "MISS"}`,
	);
};

const vite = await createServer({
	root: fileURLToPath(new URL("../", import.meta.url)),
	configFile: false,
	logLevel: "silent",
	appType: "custom",
	server: { middlewareMode: true, hmr: false, watch: null },
});
try {
	const load = (path) => vite.ssrLoadModule(`/src/${path}.ts`);
	const { createFordCamera } = await load("render/ford-camera");
	const { fieldPicking } = await load("render/field-picking");
	const { buildFordGround } = await load("render/ford-ground");

	for (const handedness of ["mirrored", "standard"]) {
		globalThis.location = {
			search: handedness === "standard" ? "?handedness=standard" : "",
		};
		const rightHanded = handedness === "mirrored";
		const engine = new NullEngine({ renderWidth: 1000, renderHeight: 800 });
		const scene = new Scene(engine);
		scene.useRightHandedSystem = rightHanded;

		// (a) The projection of the doc's probe: the real rig and picking at 1,000 x 800 CSS px over flat ground.
		const rig = createFordCamera({ x: 512, y: 512 }, 1024, true);
		rig.toggleOverview({ x: 512, y: 512 }, 400);
		rig.north();
		const view = rig.update(16);
		const camera = new FreeCamera("region-camera", Vector3.Zero(), scene);
		camera.minZ = 0.15;
		camera.maxZ = 32768;
		camera.fov = 0.93;
		const point = (dx, dy) =>
			new Vector3(view.target.x + dx, 1.15, view.target.y + dy);
		const target = point(0, 0);
		const reach = Math.cos(view.pitch) * view.distance;
		camera.position.set(
			target.x - reach * Math.sin(view.yaw),
			target.y + Math.sin(view.pitch) * view.distance,
			target.z - reach * Math.cos(view.yaw),
		);
		camera.setTarget(target);
		scene.setTransformMatrix(
			camera.getViewMatrix(),
			camera.getProjectionMatrix(),
		);
		const pick = fieldPicking(
			{ clientWidth: 1000, clientHeight: 800 },
			scene,
			camera,
		);
		const screens = {};
		for (const [name, dx, dy] of [
			["focus", 0, 0],
			["east", 100, 0],
			["north", 0, 100],
		]) {
			const expected = point(dx, dy);
			const screen = pick.project(expected);
			screens[name] = screen;
			const ray = pick.ray(screen);
			const distance = (expected.y - ray.origin.y) / ray.direction.y;
			const hit = ray.origin.add(ray.direction.scale(distance));
			const round = Vector3.Distance(hit, expected);
			if (round >= 0.1) failed = true;
			check(
				`${handedness} ${name} projects to x ${screen.x.toFixed(2)} y ${screen.y.toFixed(2)}, round trip ${round.toFixed(4)} m ${round < 0.1 ? "ok" : "MISS"}`,
			);
		}
		const eastWanted = rightHanded ? 300.67 : 699.33;
		expectWithin(`${handedness} 100 m east, screen x`, screens.east.x, eastWanted, 0.1);
		expectWithin(`${handedness} 100 m north, screen y`, screens.north.y, 211.87, 0.1);

		// (b) A ground tile through the real builder: the height a ray from above finds, against the height field.
		const hill = (x, z) => 6 * Math.sin(x / 31) + 4 * Math.cos(z / 23) + 0.02 * x;
		const side = 64;
		const segments = 16;
		const step = side / segments;
		const tile = { x: 1024, z: 400, segments, material: new StandardMaterial("ground", scene) };
		const ground = buildFordGround(scene, side, hill, {}, tile);
		ground.computeWorldMatrix(true);
		ground.refreshBoundingInfo();
		const rayHeight = (x, z) => {
			const origin = new Vector3(x, 500, z);
			const hit = scene.pickWithRay(
				{
					origin,
					direction: new Vector3(0, -1, 0),
					length: 1000,
					intersectsMesh: (mesh, fastCheck) =>
						mesh.intersects(
							{ origin, direction: new Vector3(0, -1, 0), length: 1000 },
							fastCheck,
						),
				},
				(mesh) => mesh === ground,
			);
			return hit?.hit ? hit.pickedPoint.y : Number.NaN;
		};
		const samples = {
			interior: [tile.x + 5 * step, tile.z + 7 * step, (x, z) => hill(x, z)],
			// The quad splits along its b-c diagonal: its middle is the mean of those two corners.
			diagonal: [
				tile.x + 3.5 * step,
				tile.z + 3.5 * step,
				(x, z) => (hill(x + step / 2, z - step / 2) + hill(x - step / 2, z + step / 2)) / 2,
			],
			// The shared edge with the next tile to the east: the last column of this tile.
			seam: [tile.x + side, tile.z + 9 * step, (x, z) => hill(x, z)],
		};
		for (const [name, [x, z, wanted]] of Object.entries(samples)) {
			const found = rayHeight(x, z);
			const expected = wanted(x, z);
			const ok = Math.abs(found - expected) < 0.01;
			if (!ok) failed = true;
			check(
				`${handedness} ground ${name} sample: ray height ${Number.isNaN(found) ? "no hit" : found.toFixed(4)} m, height field ${expected.toFixed(4)} m ${ok ? "ok" : "MISS"}`,
			);
		}
		ground.dispose();
		engine.dispose();
	}
} finally {
	await vite.close();
}
if (failed) process.exitCode = 1;
