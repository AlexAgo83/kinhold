import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import type {
	FieldEvent,
	fieldOrders,
	Gait,
	TravelOrder,
} from "../sim/field-orders";
import { swims } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";
import { finishScale, measureFrames, watchFinishes } from "./bench-off";
import { resources } from "./bench-resources";
import { fieldPicking, selectionRing } from "./field-picking";
import { turnToward } from "./figure-facing";
import { createFordCamera } from "./ford-camera";
import { fordLight } from "./ford-light";
import { type ChosenLook, fordMaterial, fordPawnModels } from "./ford-pawns";
import { loadModel } from "./model-assets";
import { buildRegionHorizon } from "./region-horizon";
import { regionLootModels } from "./region-loot";
import { profileRegion } from "./region-profile";
import { buildRegionRiver, riverDistance, riverSurface } from "./region-river";
import { clamp, loadRegion } from "./region-terrain";
import { createRegionTiles } from "./region-tiles";
import { regionTiming } from "./region-timing";

/** Eroded detail tiles around the company, with a continuous world below. */
export async function startRegionScene(
	canvas: HTMLCanvasElement,
	lead: ChosenLook | undefined,
	reducedMotion: () => boolean,
	spawn: { position: MapPoint; heading: number } | undefined,
	frameLimit: () => number,
	game: {
		elapsed(now: number): number;
		hour(elapsed: number): number;
		measure(): boolean;
		sheetOpen(): boolean;
		orders: ReturnType<typeof fieldOrders>;
		event(event: FieldEvent, point: MapPoint): void;
		/** Loot still lying around, placed in metres from the region start. */
		loot: readonly {
			id: string;
			kind: "chest" | "bag" | "item";
			offset: MapPoint;
			inventory: { items: readonly { kind: string }[] };
		}[];
	},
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
	let measureStreaming = <T>(update: () => T) => update();
	const tiles = await createRegionTiles(
		scene,
		canvas,
		region,
		horizon,
		start,
		(x, z) => riverDistance(region.river, x, z),
		(update) => measureStreaming(update),
	);
	const { height } = tiles;
	const surface = (x: number, z: number) => riverSurface(region.river, x, z);
	// The flow line point nearest the start: browser tests send the character across the river there.
	const ford = region.river.reduce((best, point) =>
		Math.hypot(point[0] - start.x, point[1] - start.y) <
		Math.hypot(best[0] - start.x, best[1] - start.y)
			? point
			: best,
	);
	let shownPose = "idle";
	const depth = (x: number, z: number) =>
		Math.max(0, surface(x, z) - height(x, z));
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
	// Interpolate the displayed model between the movement simulation's ticks.
	// Animation follows the distance this model actually moves on screen.
	const figure = new TransformNode("player-figure", scene);
	figure.position.copyFrom(player.position);
	figure.rotation.y = player.rotation.y;
	const pawn = makePawn("company", figure, 1, lead);
	const ring = selectionRing(scene, figure);
	ring.material = fordMaterial(scene, "selected", "#f7e5b3", false);
	ring.setEnabled(false);
	const { project, ray } = fieldPicking(canvas, scene, camera);
	const marker = () => project(player.position.add(new Vector3(0, 0.92, 0)));
	const position = () => ({ x: player.position.x, y: player.position.z });
	const placement = () => ({
		position: position(),
		heading: player.rotation.y,
	});
	const { orders } = game;
	const { goals } = orders;
	const loot = regionLootModels(
		scene,
		game.loot.map(({ id, kind, offset, inventory }) => ({
			id,
			kind,
			point: { x: region.start.x + offset.x, y: region.start.y + offset.y },
			item: inventory.items[0]?.kind,
		})),
		height,
		player,
		[...man.transformNodes, ...man.meshes],
	);
	// Loot within this many metres can be opened or picked up without walking.
	const reach = 2.5;
	const near = (id: string) => {
		const point = loot.position(id);
		return Boolean(
			point &&
				Math.hypot(point.x - player.position.x, point.y - player.position.z) <=
					reach,
		);
	};
	const lootMarkers = () =>
		loot.ids().flatMap((id) => {
			const centre = loot.centre(id);
			return centre ? [{ id, near: near(id), ...project(centre) }] : [];
		});
	let viewDistance = 22;
	const light = fordLight(scene, () => viewDistance);
	light(game.hour(0));
	scene.fogDensity = 0.00055;
	const rig = createFordCamera(
		position(),
		regionMax,
		reducedMotion(),
		regionMin,
	);
	const densityLevel = engine.getHardwareScalingLevel();
	let redraw = true;
	const fit = () => {
		redraw = true;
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
	const timing = regionTiming(scene, figure);
	const inspectFeet = new URLSearchParams(location.search).has("inspectFeet");
	let before = performance.now();
	let beforeGame = game.elapsed(before);
	let appliedLimit: number | undefined;
	measureStreaming = timing.betweenFrames;
	const route = profile?.(timing);
	engine.runRenderLoop(() => {
		if (route?.held) return;
		const now = performance.now();
		// The modal sheet leaves a still view of the region behind it.
		if (game.sheetOpen() && !redraw) {
			before = now;
			timing.resetInterval();
			return;
		}
		redraw = false;
		const fps = frameLimit();
		if (fps !== appliedLimit) {
			engine.maxFPS = fps || undefined;
			appliedLimit = fps;
		}
		const previous = timing.begin(
			game.measure() || Boolean(route?.collect),
			now,
		);
		const currentGame = game.elapsed(now);
		const elapsed = currentGame - beforeGame;
		beforeGame = currentGame;
		timing.measure("characters", () => {
			const priorX = figure.position.x;
			const priorZ = figure.position.z;
			if (elapsed > 0 && goals.length) {
				const next = orders.advance(
					elapsed,
					position(),
					tiles.walkable,
					game.event,
					depth,
				);
				if (next.heading !== undefined) player.rotation.y = next.heading;
				const { x, y } = next.point;
				player.position.set(x, height(x, y), y);
			}
			const task = orders.task;
			const reduced = reducedMotion();
			const weight = reduced ? 1 : 1 - Math.exp(-Math.max(0, elapsed) / 32);
			figure.position.x += (player.position.x - priorX) * weight;
			figure.position.z += (player.position.z - priorZ) * weight;
			const afloat = swims(depth(figure.position.x, figure.position.z));
			// The swim clips are made around the water line: their origin goes on the surface.
			figure.position.y = afloat
				? surface(figure.position.x, figure.position.z)
				: height(figure.position.x, figure.position.z);
			figure.rotation.y = turnToward(
				figure.rotation.y,
				player.rotation.y,
				elapsed,
				reduced,
			);
			const distance = Math.hypot(
				figure.position.x - priorX,
				figure.position.z - priorZ,
			);
			const pose = afloat
				? goals.length
					? "swim"
					: "tread"
				: goals.length
					? orders.gait
					: task === "working" || task === "gathering"
						? "work"
						: "idle";
			shownPose = pose;
			pawn.pose(pose, elapsed, reduced, distance);
		});
		rig.setReducedMotion(reducedMotion());
		const view = rig.update(now - before, position());
		const fixed = route?.view;
		if (fixed)
			Object.assign(view, {
				target: { x: fixed.x, y: fixed.z },
				yaw: fixed.yaw,
				pitch: fixed.pitch,
				distance: fixed.distance,
			});
		before = now;
		light(game.hour(currentGame));
		const target = new Vector3(
			view.target.x,
			// Over deep water the view follows the swimmer at the surface, not the river bed.
			Math.max(
				height(view.target.x, view.target.y) + 1.15,
				surface(view.target.x, view.target.y) + 0.3,
			),
			view.target.y,
		);
		viewDistance = view.distance;
		timing.measure("terrain", () => flow(elapsed, reducedMotion()));
		const reach = Math.cos(view.pitch) * view.distance;
		const x = target.x - reach * Math.sin(view.yaw);
		const z = target.z - reach * Math.cos(view.yaw);
		camera.position.set(
			x,
			Math.max(
				Math.max(height(x, z), surface(x, z)) + 0.5,
				target.y + Math.sin(view.pitch) * view.distance,
			),
			z,
		);
		camera.setTarget(target);
		timing.measure("characters", () => {
			const near =
				Vector3.DistanceSquared(camera.position, figure.position) <= 40 ** 2;
			const feet = pawn.ground(height, near, reducedMotion());
			if (inspectFeet && feet) canvas.dataset.feet = JSON.stringify(feet());
		});
		const ground = timing.measure("terrain", () =>
			tiles.updateDetail({ x, y: z }),
		);
		const streamStart = performance.now();
		const patches = timing.measure("streaming", () =>
			tiles.stream(position(), ground, streamStart + 1.5),
		);
		if (!canvas.dataset.ready)
			for (const patch of patches)
				patch.onAfterRenderObservable.addOnce(() => {
					if (canvas.dataset.ready) return;
					canvas.dataset.ready = "true";
					measureFrames(canvas);
					ready();
				});
		timing.measure("streaming", () =>
			tiles.dress(x, camera.position.y, z, streamStart + 3),
		);
		if (route && canvas.dataset.ready) route.render(previous);
		else timing.render(() => scene.render());
		// World and screen coordinates let the browser smoke test drive the real canvas.
		canvas.dataset.player = JSON.stringify({
			...placement(),
			marker: marker(),
			destination: goals[0]?.point,
			pose: shownPose,
			ford: project(new Vector3(ford[0], surface(ford[0], ford[1]), ford[1])),
		});
		canvas.dataset.camera = JSON.stringify(view);
		canvas.dataset.loot = JSON.stringify(
			lootMarkers().map((marker) => ({
				...marker,
				position: loot.position(marker.id),
			})),
		);
		timing.end();
	});
	await groundDrawn;
	return {
		rig,
		marker,
		/** Shows the land around the character from 600 m up, or returns to the view before it. */
		toggleMap() {
			// The design's overview range tops out at 600 m; the whole 4 km region is lost in the fog from above.
			rig.toggleOverview(position(), 600);
		},
		lootMarkers,
		lootNear: near,
		lootPosition: loot.position,
		removeLoot: loot.remove,
		placeLoot(id: string, item: string) {
			// Half a metre in front of the character, where it stays in reach and in sight.
			const heading = player.rotation.y;
			const point = {
				x: player.position.x + Math.sin(heading) * 0.5,
				y: player.position.z + Math.cos(heading) * 0.5,
			};
			loot.add({ id, kind: "item", point, item });
			return { x: point.x - region.start.x, y: point.y - region.start.y };
		},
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
		dress: (worn: ReadonlySet<string>) => {
			pawn.dress(worn);
			canvas.dataset.worn = [...worn].join(" ");
			scene.render();
		},
		timing: timing.read,
		stats: () => ({
			...orders.member,
			task: orders.task,
			gait: orders.gait,
		}),
		gait: (value: Gait) => orders.setGait(value),
		waypoints: () =>
			goals.length
				? [position(), ...goals.map(({ point }) => point)].map(({ x, y }) =>
						project(new Vector3(x, height(x, y) + 0.15, y)),
					)
				: [],
		lootAt(screen: MapPoint) {
			const hit = scene.pickWithRay(
				ray(screen),
				(mesh) =>
					loot.picks(mesh) ||
					mesh.name === resources.ground ||
					mesh === horizon.mesh,
			);
			return hit?.pickedMesh ? loot.pick(hit.pickedMesh) : undefined;
		},
		/** Plays a loot action on its model; the session writes the journal. */
		interact: loot.act,
		wait: orders.wait,
		walkTo(screen: MapPoint, order: TravelOrder, queue: boolean) {
			const pointer = ray(screen);
			const detail = scene.pickWithRay(
				pointer,
				(mesh) => mesh.name === resources.ground,
			);
			const hit = detail?.hit
				? detail
				: scene.pickWithRay(pointer, (mesh) => mesh === horizon.mesh);
			if (!hit?.pickedPoint) return false;
			const point = {
				x: clamp(hit.pickedPoint.x, regionMin, regionMax),
				y: clamp(hit.pickedPoint.z, regionMin, regionMax),
			};
			orders.add(point, order, queue);
			game.event("ordered", point);
			return true;
		},
	};
}
