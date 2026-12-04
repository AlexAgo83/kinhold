import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import type { CombatPoint } from "../sim/combat-types";
import { finishScale, measureFrames, watchFinishes } from "./bench-off";
import { resources } from "./bench-resources";
import { fieldPicking, selectionRing } from "./field-picking";
import { createFordCamera } from "./ford-camera";
import { fordLight } from "./ford-light";
import { type ChosenLook, fordMaterial, fordPawnModels } from "./ford-pawns";
import { loadModel } from "./model-assets";

import { buildRegionHorizon } from "./region-horizon";
import { clamp, loadRegion } from "./region-terrain";
import { createRegionTiles } from "./region-tiles";

/** Eroded detail tiles around the company, with a continuous world below. */
export async function startRegionScene(
	canvas: HTMLCanvasElement,
	lead: ChosenLook | undefined,
	reducedMotion: () => boolean,
	spawn?: { position: CombatPoint; heading: number },
) {
	const engine = new Engine(canvas, true, { limitDeviceRatio: 2 }, true);
	const scene = new Scene(engine);
	scene.useRightHandedSystem = true;
	scene.skipPointerMovePicking = true;
	scene.skipPointerDownPicking = true;
	scene.skipPointerUpPicking = true;
	const camera = new FreeCamera("region-camera", Vector3.Zero(), scene);
	camera.minZ = 0.15;
	const region = await loadRegion();
	const { regionMax, regionMin } = region;
	camera.maxZ = region.world.cells * region.world.cell;
	camera.fov = 0.93;
	const saved = spawn?.position ?? region.start;
	const start = {
		x: clamp(saved.x, regionMin, regionMax),
		y: clamp(saved.y, regionMin, regionMax),
	};
	const horizon = await buildRegionHorizon(scene, region);
	// Draw the underlay after opaque detail so its hidden pixels can fail the depth test early.
	scene.setRenderingOrder(
		0,
		(a, b) =>
			Number(a.getMesh() === horizon.mesh) -
			Number(b.getMesh() === horizon.mesh),
	);
	// The river: a ribbon of water over the carved bed, along the smoothed path.
	const path = region.river;
	const riverDistance = (x: number, z: number) => {
		let best = Number.POSITIVE_INFINITY;
		// The path has one point per 8 m of z: only the few around z matter.
		const index = Math.round((z - regionMin) / 8);
		for (
			let i = Math.max(1, index - 3);
			i <= Math.min(path.length - 1, index + 3);
			i++
		) {
			const [ax = 0, az = 0] = path[i - 1] ?? [];
			const [bx = 0, bz = 0] = path[i] ?? [];
			const dx = bx - ax;
			const dz = bz - az;
			const t = Math.max(
				0,
				Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)),
			);
			best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
		}
		return best;
	};
	const tiles = await createRegionTiles(
		scene,
		canvas,
		region,
		horizon,
		start,
		riverDistance,
	);
	const { height } = tiles;
	const water = new StandardMaterial("river", scene);
	water.diffuseColor = Color3.FromHexString("#5d8a84");
	water.emissiveColor.set(0.05, 0.09, 0.09);
	water.specularColor.set(0.6, 0.6, 0.55);
	water.specularPower = 96;
	water.alpha = 0.72;
	water.backFaceCulling = false;
	const ribbon = new VertexData();
	const positions: number[] = [];
	const indices: number[] = [];
	for (const [i, [x = 0, z = 0, y = 0]] of path.entries()) {
		const [nx = x, nz = z] = path[Math.min(i + 1, path.length - 1)] ?? [];
		const [px = x, pz = z] = path[Math.max(i - 1, 0)] ?? [];
		const along = Math.hypot(nx - px, nz - pz) || 1;
		const sideX = (nz - pz) / along;
		const sideZ = -(nx - px) / along;
		const width = 4.5;
		positions.push(
			x - sideX * width,
			y,
			z - sideZ * width,
			x + sideX * width,
			y,
			z + sideZ * width,
		);
		if (i)
			indices.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
	}
	ribbon.positions = positions;
	ribbon.indices = indices;
	ribbon.normals = [];
	VertexData.ComputeNormals(positions, indices, ribbon.normals);
	const river = new Mesh("river", scene);
	ribbon.applyToMesh(river);
	river.material = water;
	// The player's character: the creator's look on its base body, walking where it is sent.
	const [woman, man] = await Promise.all([
		loadModel(scene, "woman-average-outfit"),
		loadModel(scene, "man-average-outfit"),
	]);
	const makePawn = fordPawnModels(scene, woman, woman, [woman, man]);
	const player = new TransformNode("player", scene);
	player.position.set(start.x, height(start.x, start.y), start.y);
	player.rotation.y = spawn?.heading ?? 0;
	const pawn = makePawn("company", player, 1, lead);
	const ring = selectionRing(scene, player);
	ring.material = fordMaterial(scene, "selected", "#f7e5b3", false);
	ring.setEnabled(false);
	const { project, ray } = fieldPicking(canvas, scene, camera);
	const marker = () => project(player.position.add(new Vector3(0, 0.92, 0)));
	const position = () => ({ x: player.position.x, y: player.position.z });
	const placement = () => ({
		position: position(),
		heading: player.rotation.y,
	});
	const goals: CombatPoint[] = [];
	let paused = false;
	const light = fordLight(scene);
	light(10);
	scene.fogDensity = 0.00055;
	const rig = createFordCamera(
		position(),
		regionMax,
		reducedMotion(),
		regionMin,
	);
	const densityLevel = engine.getHardwareScalingLevel();
	const fit = () => {
		engine.setHardwareScalingLevel(densityLevel / finishScale("resolution"));
		engine.resize();
	};
	watchFinishes(fit);
	new ResizeObserver(fit).observe(canvas);
	let ready: () => void = () => {};
	const groundDrawn = new Promise<void>((resolve) => {
		ready = resolve;
	});
	let before = performance.now();
	engine.runRenderLoop(() => {
		const now = performance.now();
		const elapsed = Math.min(50, now - before);
		rig.setReducedMotion(reducedMotion());
		const view = rig.update(now - before);
		before = now;
		const goal = goals[0];
		const step = (1.4 * elapsed) / 1000;
		const walking = goal && !paused && step > 0;
		if (walking) {
			const dx = goal.x - player.position.x;
			const dz = goal.y - player.position.z;
			const distance = Math.hypot(dx, dz);
			const fraction = distance <= step ? 1 : step / distance;
			const nextX =
				distance <= step ? goal.x : player.position.x + dx * fraction;
			const nextZ =
				distance <= step ? goal.y : player.position.z + dz * fraction;
			if (tiles.walkable(nextX, nextZ)) {
				player.position.set(nextX, height(nextX, nextZ), nextZ);
				if (distance) player.rotation.y = Math.atan2(dx, dz);
				if (distance <= step) goals.shift();
			}
		}
		if (!paused)
			pawn.pose(goals.length ? "walk" : "idle", elapsed, reducedMotion());
		const target = new Vector3(
			view.target.x,
			height(view.target.x, view.target.y) + 1.15,
			view.target.y,
		);
		const reach = Math.cos(view.pitch) * view.distance;
		const x = target.x - reach * Math.sin(view.yaw);
		const z = target.z - reach * Math.cos(view.yaw);
		camera.position.set(
			x,
			Math.max(
				height(x, z) + 0.5,
				target.y + Math.sin(view.pitch) * view.distance,
			),
			z,
		);
		camera.setTarget(target);
		const ground = tiles.stream(position());
		if (ground && !canvas.dataset.ready)
			ground.onAfterRenderObservable.addOnce(() => {
				if (canvas.dataset.ready) return;
				canvas.dataset.ready = "true";
				measureFrames(canvas);
				ready();
			});
		tiles.dress(view.target, Boolean(ground));
		scene.render();
		// World and screen coordinates let the browser smoke test drive the real canvas.
		canvas.dataset.player = JSON.stringify({
			...placement(),
			marker: marker(),
			destination: goals[0],
		});
		canvas.dataset.camera = JSON.stringify(view);
	});
	await groundDrawn;
	return {
		rig,
		marker,
		player: position,
		placement,
		select: (selected: boolean) => ring.setEnabled(selected),
		pause: (value: boolean) => {
			paused = value;
		},
		walkTo(screen: CombatPoint, queue = false) {
			const pointer = ray(screen);
			const detail = scene.pickWithRay(
				pointer,
				(mesh) => mesh.name === resources.ground,
			);
			const hit = detail?.hit
				? detail
				: scene.pickWithRay(pointer, (mesh) => mesh === horizon.mesh);
			if (!hit?.pickedPoint) return false;
			if (!queue) goals.length = 0;
			goals.push({
				x: clamp(hit.pickedPoint.x, regionMin, regionMax),
				y: clamp(hit.pickedPoint.z, regionMin, regionMax),
			});
			return true;
		},
	};
}
