import {
	benchOff,
	finishScale,
	measureFrames,
	watchFinishes,
} from "./bench-off";
import "@babylonjs/core/Culling/ray.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation.js";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder.js";
import { CreateLineSystem } from "@babylonjs/core/Meshes/Builders/linesBuilder.js";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder.js";
import type { LinesMesh } from "@babylonjs/core/Meshes/linesMesh.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import type { CombatSnapshot } from "../sim/combat";
import type { CombatPoint } from "../sim/combat-types";
import type { FordOrder } from "../sim/ford-tactics";
import type { createFerryCamera } from "./ferry-camera";
import { buildFordLandscape, type FordLandscape } from "./ford-landscape";
import { fordMapOverlay, type MapLabel } from "./ford-map-overlay";
import {
	type ChosenLook,
	type FordPawn,
	fordMaterial,
	fordPawnModels,
} from "./ford-pawns";
import { loadModel } from "./model-assets";

type AmbientPawn = {
	id: number;
	point: CombatPoint;
	kind: "villager" | "raider";
	/** What the resident is doing in the valley simulation, when standing still: work or rest. */
	activity?: string;
};

type Fighter = CombatSnapshot["fighters"][number];
const world = Matrix.Identity();

export async function startFordScene(
	canvas: HTMLCanvasElement,
	field: FordLandscape,
	rig: Pick<
		ReturnType<typeof createFerryCamera>,
		"command" | "setReducedMotion" | "update"
	>,
	isMotionReduced: () => boolean,
	options: {
		benchmark?: boolean;
		lead?: ChosenLook & { id: number };
		ferry?: boolean;
	} = {},
) {
	const { benchmark, lead, ferry } = options;
	// Draw at the screen's real pixel density (capped at 2), or HiDPI screens get a blurred upscale.
	const engine = new Engine(canvas, true, { limitDeviceRatio: 2 }, true);
	// Resolution scale from the settings: fewer pixels drawn, then stretched to the canvas.
	const densityLevel = engine.getHardwareScalingLevel();
	if (engine.webGLVersion < 2) {
		engine.dispose();
		throw new Error("The Ford requires WebGL 2.");
	}
	const scene = new Scene(engine);
	scene.useRightHandedSystem = true;
	const camera = new FreeCamera("ford-camera", Vector3.Zero(), scene);
	camera.minZ = 0.15;
	camera.maxZ = 1_500;
	camera.fov = 0.93;
	const landscapeModel: Promise<
		Awaited<ReturnType<typeof buildFordLandscape>> & {
			followCart?(leader: CombatPoint): void;
		}
	> = ferry
		? import("./ferry-landscape").then(({ buildFerryLandscape }) =>
				buildFerryLandscape(scene, field),
			)
		: buildFordLandscape(scene, field);
	const [landscape, people, wolves, figures] = await Promise.all([
		landscapeModel,
		loadModel(scene, "adventurer"),
		loadModel(scene, "wolf"),
		ferry
			? []
			: Promise.all([
					loadModel(scene, "woman-average-outfit"),
					loadModel(scene, "man-average-outfit"),
				]),
	]).catch((error: unknown) => {
		engine.dispose();
		throw error;
	});
	const instrumentation = benchmark
		? new SceneInstrumentation(scene)
		: undefined;
	const material = (name: string, tint: string) =>
		fordMaterial(scene, name, tint, false);
	const makePawn = fordPawnModels(scene, people, wolves, figures);
	const overlay = fordMapOverlay(canvas);
	const residents = new Map<
		number,
		{
			root: TransformNode;
			kind: FordPawn;
			animation: ReturnType<typeof makePawn>;
			moved: boolean;
			activity?: string;
		}
	>();
	let identity = (_kind: FordPawn, _id: number) => "";
	let objective: MapLabel | undefined;
	const goalRing = CreateTorus(
		"suggestion",
		{ diameter: 2.1, thickness: 0.13, tessellation: 24 },
		scene,
	);
	goalRing.material = material("suggestion-metal", "#fff1bd");
	goalRing.isPickable = false;
	const chosen = material("selected", "#f7e5b3");
	const controlled = material("controlled", "#eaffeb");
	const telegraph = material("telegraph", "#ffc56a");
	const units = new Map<number, ReturnType<typeof createPawn>>();
	let ghosts: LinesMesh | undefined;
	let dirty = true;
	scene.onNewMeshAddedObservable.add(() => {
		dirty = true;
	});
	// Render size: the canvas at the screen's density times the resolution setting, capped at 2560 x 1440.
	function size() {
		const width = canvas.clientWidth;
		const height = canvas.clientHeight;
		if (!width || !height) return;
		camera.fovMode =
			width > 640
				? FreeCamera.FOVMODE_VERTICAL_FIXED
				: FreeCamera.FOVMODE_HORIZONTAL_FIXED;
		engine.setHardwareScalingLevel(densityLevel / finishScale("resolution"));
		const level = engine.getHardwareScalingLevel();
		const scale = Math.min(1, 2560 / (width / level), 1440 / (height / level));
		engine.setSize(
			Math.round((width / level) * scale),
			Math.round((height / level) * scale),
		);
		dirty = true;
	}
	watchFinishes(size);
	const resize = new ResizeObserver(() => {
		size();
	});
	resize.observe(canvas);

	function createPawn({ id, side, kind }: Fighter) {
		const root = new TransformNode("pawn", scene);
		const appearance: FordPawn =
			kind === "wolf" ? "wolf" : side === "company" ? "company" : "raider";
		// Fighters and residents draw their looks from separate seed ranges.
		const animation = makePawn(
			appearance,
			root,
			500_000 + id,
			lead?.id === id ? lead : undefined,
		);
		const ring = CreateTorus(
			"selection",
			{ diameter: 1.05, thickness: 0.075, tessellation: 20 },
			scene,
		);
		ring.parent = root;
		ring.position.y = 0.12;
		const innerRing = CreateTorus(
			"controlled-selection",
			{ diameter: 0.78, thickness: 0.065, tessellation: 20 },
			scene,
		);
		innerRing.parent = root;
		innerRing.position.y = ring.position.y;
		innerRing.material = controlled;
		const warning = CreateCylinder(
			"attack-warning",
			{ height: 0.045, diameter: 0.25, tessellation: 3 },
			scene,
		);
		warning.material = telegraph;
		warning.parent = root;
		warning.position.y = appearance === "wolf" ? 1.42 : 2.03;
		return {
			root,
			animation,
			phase: "idle" as Fighter["phase"],
			morale: "steady" as Fighter["morale"],
			striking: false,
			ring,
			innerRing,
			warning,
			appearance,
			goal: Vector3.Zero(),
			heading: 0,
			movedAt: -Infinity,
		};
	}

	function point(x: number, z: number, lift: number) {
		return new Vector3(x, landscape.height(x, z) + lift, z);
	}

	function project(position: Vector3) {
		const viewport = camera.viewport.toGlobal(
			engine.getRenderWidth(),
			engine.getRenderHeight(),
		);
		const projected = Vector3.Project(
			position,
			world,
			scene.getTransformMatrix(),
			viewport,
		);
		return {
			x: (projected.x * canvas.clientWidth) / viewport.width,
			y: (projected.y * canvas.clientHeight) / viewport.height,
			visible: projected.z >= 0 && projected.z <= 1,
		};
	}

	function markers() {
		return [...units.entries()].flatMap(([id, pawn]) => {
			const position = project(
				pawn.root.position.add(
					new Vector3(0, pawn.appearance === "wolf" ? 0.6 : 0.92, 0),
				),
			);
			return position.visible ? [{ ...position, id }] : [];
		});
	}

	return {
		markers,
		metrics() {
			return {
				renderer: engine.getGlInfo().renderer,
				drawCalls: instrumentation?.drawCallsCounter.current ?? 0,
				activeMeshes: scene.getActiveMeshes().length,
				models: landscape.modelCount + 2,
				width: engine.getRenderWidth(),
				height: engine.getRenderHeight(),
			};
		},
		localize(sites: readonly MapLabel[], name: typeof identity) {
			identity = name;
			overlay.sites(sites);
			dirty = true;
		},
		paintMap(goal: MapLabel | undefined, ambient: readonly AmbientPawn[]) {
			overlay.attach();
			objective = goal;
			goalRing.setEnabled(Boolean(goal));
			if (goal)
				goalRing.position.copyFrom(point(goal.point.x, goal.point.y, 0.18));
			for (const [id, resident] of residents) {
				if (ambient.some((entry) => entry.id === id)) continue;
				resident.root.dispose();
				residents.delete(id);
			}
			for (const { id, kind, activity, point: place } of benchOff("residents")
				? []
				: ambient) {
				let resident = residents.get(id);
				if (!resident) {
					const root = new TransformNode("resident", scene);
					root.position.copyFrom(point(place.x, place.y, 0));
					resident = {
						root,
						kind,
						animation: makePawn(kind, root, id),
						moved: false,
						activity,
					};
					residents.set(id, resident);
				}
				resident.activity = activity;
				const next = point(place.x, place.y, 0);
				const delta = next.subtract(resident.root.position);
				resident.moved = delta.lengthSquared() > 0;
				if (resident.moved)
					resident.root.rotation.y = Math.atan2(delta.x, delta.z);
				resident.root.position.copyFrom(next);
			}
			dirty = true;
		},
		pick(target: CombatPoint) {
			let nearest = 19;
			let id: number | undefined;
			for (const marker of markers()) {
				const distance = Math.hypot(target.x - marker.x, target.y - marker.y);
				if (distance < nearest) {
					nearest = distance;
					id = marker.id;
				}
			}
			// Babylon divides picking coordinates by the hardware scaling level (screen density and the
			// resolution setting), so hand it render pixels already multiplied back by that level.
			const level = engine.getHardwareScalingLevel();
			const ray = scene.createPickingRay(
				(target.x * engine.getRenderWidth() * level) / canvas.clientWidth,
				(target.y * engine.getRenderHeight() * level) / canvas.clientHeight,
				world,
				camera,
			);
			const pick = scene.pickWithRay(
				ray,
				(mesh) => landscape.ground(mesh.name) || mesh.name === "river",
			);
			const ground = pick?.pickedPoint;
			return {
				id,
				point: ground
					? { x: Math.round(ground.x), y: Math.round(ground.z) }
					: undefined,
			};
		},
		paint(
			fighters: readonly Fighter[],
			selection: ReadonlySet<number>,
			direct: number | undefined,
			queue: readonly [number, FordOrder][],
			fire: boolean,
			hour: number,
		) {
			landscape.light(fire, hour);
			if (landscape.followCart) {
				const company = fighters.filter(({ side }) => side === "company");
				const leader =
					company.find(({ phase }) => phase !== "down") ?? company[0];
				if (leader) landscape.followCart(leader);
			}
			for (const [id, pawn] of units) {
				if (fighters.some((fighter) => fighter.id === id)) continue;
				pawn.root.dispose();
				units.delete(id);
			}
			for (const fighter of fighters) {
				let pawn = units.get(fighter.id);
				if (!pawn) {
					pawn = createPawn(fighter);
					pawn.root.position.copyFrom(point(fighter.x, fighter.y, 0));
					pawn.goal.copyFrom(pawn.root.position);
					units.set(fighter.id, pawn);
				}
				const next = point(fighter.x, fighter.y, 0);
				if (!pawn.goal.equalsWithEpsilon(next, 0.01))
					pawn.movedAt = performance.now();
				pawn.goal.copyFrom(next);
				// Face the way the pawn actually travels; fall back to the simulation facing at rest.
				const travel = next.subtract(pawn.root.position);
				pawn.heading =
					Math.hypot(travel.x, travel.z) > 0.05
						? Math.atan2(travel.x, travel.z)
						: fighter.phase === "idle"
							? pawn.heading
							: Math.atan2(fighter.facing.x, fighter.facing.y);
				pawn.striking =
					fighter.phase === "strike" ||
					(fighter.phase === "recover" && pawn.striking);
				pawn.phase = fighter.phase;
				pawn.morale = fighter.morale;
				pawn.ring.setEnabled(
					selection.has(fighter.id) || fighter.id === direct,
				);
				pawn.innerRing.setEnabled(fighter.id === direct);
				pawn.ring.material = fighter.id === direct ? controlled : chosen;
				pawn.warning.setEnabled(fighter.phase === "windUp");
			}
			ghosts?.dispose();
			ghosts = undefined;
			const lines = queue.flatMap(([id, order]) => {
				const actor = fighters.find((fighter) => fighter.id === id);
				const target =
					fighters.find((fighter) => fighter.id === order.target) ??
					order.point;
				if (!actor) return [];
				const dx = target.x - actor.x;
				const dz = target.y - actor.y;
				const count = Math.max(
					1,
					Math.min(80, Math.ceil(Math.hypot(dx, dz) / 0.65)),
				);
				const at = (fraction: number) =>
					point(actor.x + dx * fraction, actor.y + dz * fraction, 0.35);
				return [
					...Array.from({ length: count }, (_, i) => [
						at(i / count),
						at((i + 0.62) / count),
					]),
					[
						at(1).add(new Vector3(-0.3, 0, 0)),
						at(1).add(new Vector3(0.3, 0, 0)),
					],
					[
						at(1).add(new Vector3(0, 0, -0.3)),
						at(1).add(new Vector3(0, 0, 0.3)),
					],
				];
			});
			if (lines.length) {
				ghosts = CreateLineSystem("queued-orders", { lines }, scene);
				ghosts.color.set(0.98, 0.91, 0.64);
				ghosts.alpha = 0.8;
			}
			dirty = true;
		},
		frame(
			ms: number,
			character: CombatPoint,
			squad: CombatPoint,
			paused = false,
		) {
			const reduced = isMotionReduced();
			rig.setReducedMotion(reduced);
			const view = rig.update(ms, character, squad);
			const elapsed = paused ? 0 : ms;
			for (const pawn of units.values()) {
				const { root, goal, animation, phase, morale, appearance, striking } =
					pawn;
				const remaining = Vector3.DistanceSquared(root.position, goal);
				if (remaining) {
					const gap = Math.sqrt(remaining);
					// Walk at a steady pace toward the latest cell, catching up smoothly when behind.
					const step = Math.max(
						(3.4 * ms) / 1000,
						gap * (1 - Math.exp(-ms / 260)),
					);
					if (reduced || gap <= step || gap > 6) root.position.copyFrom(goal);
					else
						Vector3.LerpToRef(root.position, goal, step / gap, root.position);
					dirty = true;
				}
				let turn = pawn.heading - root.rotation.y;
				turn = Math.atan2(Math.sin(turn), Math.cos(turn));
				if (Math.abs(turn) > 0.001) {
					root.rotation.y += reduced ? turn : turn * (1 - Math.exp(-ms / 90));
					dirty = true;
				}
				// Keep the walk cycle between cells so steps read as one continuous walk.
				const moving =
					remaining >= 0.0025 || performance.now() - pawn.movedAt < 450;
				const locomotion = moving
					? morale === "rout" || (appearance === "wolf" && phase === "approach")
						? "run"
						: "walk"
					: "idle";
				const pose =
					phase === "down" || phase === "windUp" || phase === "stagger"
						? phase
						: striking
							? "strike"
							: locomotion;
				dirty = animation.pose(pose, elapsed, reduced) || dirty;
			}
			let near = 0;
			let nearest = Infinity;
			for (const resident of residents.values()) {
				const distance = Math.hypot(
					resident.root.position.x - view.target.x,
					resident.root.position.z - view.target.y,
				);
				resident.root.setEnabled(distance < 110);
				nearest = Math.min(nearest, distance);
				if (distance < 110) {
					near += 1;
					dirty =
						resident.animation.pose(
							resident.moved
								? "walk"
								: resident.activity === "work"
									? "work"
									: resident.activity === "rest"
										? "rest"
										: "idle",
							distance < 37 ? elapsed : 0,
							reduced,
						) || dirty;
				}
			}
			// Resident counts, read by real-input browser tests.
			canvas.dataset.residents = `${residents.size} ${near} ${Math.round(nearest)}`;
			if (!dirty && !view.changed) return;
			const target = point(view.target.x, view.target.y, 1.15);
			const span = Math.cos(view.pitch) * view.distance;
			const x = target.x - span * Math.sin(view.yaw);
			const z = target.z - span * Math.cos(view.yaw);
			camera.position.set(
				x,
				Math.max(
					landscape.height(x, z) + 0.5,
					target.y + Math.sin(view.pitch) * view.distance,
				),
				z,
			);
			camera.setTarget(target);
			const effectsPending = !engine.areAllEffectsReady();
			scene.render();
			const unitLabel = (
				[id, node]: [number, { root: TransformNode }],
				kind: FordPawn,
			) => ({
				label: identity(kind, id),
				point: { x: node.root.position.x, y: node.root.position.z },
				lift: kind === "wolf" ? 0.62 : 1.12,
			});
			overlay.frame(
				(place, lift) => project(point(place.x, place.y, lift)),
				rig.command,
				objective,
				[
					...Array.from(units, (pair) => unitLabel(pair, pair[1].appearance)),
					...Array.from(residents, (pair) => unitLabel(pair, pair[1].kind)),
				],
			);
			// The model containers have loaded. The first ground draw makes the map playable
			// while decorative shaders finish as they become visible.
			if (!canvas.dataset.ready && landscape.groundDrawn()) {
				canvas.dataset.models = String(landscape.modelCount + 2);
				canvas.dataset.ready = "true";
				measureFrames(canvas);
			}
			// A paused or reduced-motion scene still needs frames for new shaders.
			dirty =
				!canvas.dataset.ready || effectsPending || !engine.areAllEffectsReady();
		},
	};
}
