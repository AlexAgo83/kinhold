import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";
import { finishScale, measureFrames, watchFinishes } from "./bench-off";
import { resources } from "./bench-resources";
import { fieldPicking, selectionRing } from "./field-picking";
import { createFordCamera } from "./ford-camera";
import { fordLight } from "./ford-light";
import { type ChosenLook, fordMaterial, fordPawnModels } from "./ford-pawns";
import { loadModel } from "./model-assets";
import { buildRegionHorizon } from "./region-horizon";
import { profileRegion } from "./region-profile";
import { buildRegionRiver, riverDistance } from "./region-river";
import { clamp, loadRegion } from "./region-terrain";
import { createRegionTiles } from "./region-tiles";

/** Eroded detail tiles around the company, with a continuous world below. */
export async function startRegionScene(
	canvas: HTMLCanvasElement,
	lead: ChosenLook | undefined,
	reducedMotion: () => boolean,
	spawn?: { position: MapPoint; heading: number },
	frameLimit = () => 0,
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
	const tiles = await createRegionTiles(
		scene,
		canvas,
		region,
		horizon,
		start,
		(x, z) => riverDistance(region.river, x, z),
	);
	const { height } = tiles;
	const flow = buildRegionRiver(scene, region.river);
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
	const goals: MapPoint[] = [];
	let paused = false;
	let viewDistance = 22;
	const light = fordLight(scene, () => viewDistance);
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
	const profile = profileRegion(scene, canvas);
	let before = performance.now();
	let appliedLimit: number | undefined;
	engine.runRenderLoop(() => {
		if (profile?.held) return;
		const now = performance.now();
		const fps = frameLimit();
		if (fps !== appliedLimit) {
			engine.maxFPS = fps || undefined;
			appliedLimit = fps;
		}
		const elapsed = Math.min(50, now - before);
		rig.setReducedMotion(reducedMotion());
		const view = rig.update(now - before);
		const fixed = profile?.view;
		if (fixed)
			Object.assign(view, {
				target: { x: fixed.x, y: fixed.z },
				yaw: fixed.yaw,
				pitch: fixed.pitch,
				distance: fixed.distance,
			});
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
		viewDistance = view.distance;
		flow(elapsed, reducedMotion());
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
		const ground = tiles.stream(position(), { x, y: z });
		if (!canvas.dataset.ready)
			for (const patch of ground ?? [])
				patch.onAfterRenderObservable.addOnce(() => {
					if (canvas.dataset.ready) return;
					canvas.dataset.ready = "true";
					measureFrames(canvas);
					ready();
				});
		tiles.dress(x, camera.position.y, z, Boolean(ground));
		if (profile && canvas.dataset.ready) profile.render(now);
		else scene.render();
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
		savePlace: () =>
			Math.hypot(
				player.position.x - region.start.x,
				player.position.z - region.start.y,
			) <= 64
				? ("ford" as const)
				: ("thistlewake" as const),
		select: (selected: boolean) => ring.setEnabled(selected),
		pause: (value: boolean) => {
			paused = value;
		},
		walkTo(screen: MapPoint, queue = false) {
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
