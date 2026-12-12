import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scene } from "@babylonjs/core/scene.js";
import type {
	FieldEvent,
	fieldOrders,
	Gait,
	TravelOrder,
} from "../sim/field-orders";
import type { MapPoint } from "../sim/point";
import type { CoarseField } from "../sim/world/coarse-field";
import { finishScale, measureFrames, watchFinishes } from "./bench-off";
import { resources } from "./bench-resources";
import { campfire } from "./campfire";
import { fieldPicking, pawnPickRadius } from "./field-picking";
import { type CameraView, createFordCamera } from "./ford-camera";
import { groundCooling } from "./ford-light";
import { type ChosenLook, fordPawnModels } from "./ford-pawns";
import { loadGameItems, loadModel } from "./model-assets";
import { projectOrderPaths } from "./order-paths";
import { arrivalClearing, chooseArrival } from "./region-arrival";
import { buildRegionHorizon } from "./region-horizon";
import { hoverTarget, regionHover } from "./region-hover";
import { regionLootModels } from "./region-loot";
import { regionMember } from "./region-member";
import { regionPack } from "./region-pack";
import { profileRegion } from "./region-profile";
import { regionResident } from "./region-resident";
import {
	buildRegionRiver,
	riverDistance,
	riverFlow,
	riverPoint,
	riverSurface,
	startGround,
} from "./region-river";
import { clamp, loadRegion } from "./region-terrain";
import { detailExtent, type GeneratedTiles } from "./region-tile-source";
import { createRegionTiles } from "./region-tiles";
import { regionTiming } from "./region-timing";
import { lakeMist } from "./region-water";
import { followLight } from "./salt-light";
import { worldLife } from "./world-life";

/** Eroded detail tiles around the company, with a continuous world below. */
/** Turns where new games arrive in this region (`chooseArrival`). */
/** The camera's vertical field of view, in radians; the map of the Broad draws its cone from it. */
export const fieldOfView = 0.93;
const regionSeed = 1;
/** How far from the ordered point each member of a group stands, in metres. */
const formationRadius = 1.6;

/** A member as the scene draws it: its look (or the seed its figure is drawn from), where it stands, its orders. */
type CompanyFigure = {
	look: ChosenLook | undefined;
	seed?: number;
	spawn?: { position: MapPoint; heading: number };
	orders: ReturnType<typeof fieldOrders>;
};

export async function startRegionScene(
	canvas: HTMLCanvasElement,
	/** The company in roster order: each member's look, where it stands, and its orders. */
	company: readonly CompanyFigure[],
	reducedMotion: () => boolean,
	frameLimit: () => number,
	game: {
		/** The generated coarse field of the whole Broad, drawn beyond the baked horizon. */
		world: CoarseField;
		/** Tiles generated beyond the baked area, in place of a fetch. */
		generated?: GeneratedTiles;
		/** Steps the field and returns the game time used by animations. */
		advance(now: number, move: (delta: number) => void): number;
		hour(): number;
		measure(): boolean;
		/** The camera as a save kept it, when loading one. */
		camera?: Partial<CameraView>;
		sheetOpen(): boolean;
		/** Runs once a frame, after the scene is drawn: what is placed over the world reads this frame's figures and camera. */
		frame(): void;
		/** The roster index of the member the player controls. */
		selected(): number;
		event(event: FieldEvent, point: MapPoint): void;
		/** Loot still lying around, placed in metres from the region start. */
		loot: readonly {
			id: string;
			kind: "chest" | "bag" | "item" | "bush" | "herbs" | "carcass";
			offset: MapPoint;
			inventory: { items: readonly { kind: string }[] };
		}[];
		/** A new game only: lays its wild loot round the arrival, and moves the start's loot there by `shift`. */
		layWildLoot?: (
			ground: ReturnType<typeof startGround>,
			shift: MapPoint,
		) => void;
		/** Turns where a new game arrives, for captures that compare two; by default the region's own. */
		arrivalSeed?: number;
		/** A new game starts at the region's start instead, by the river. */
		atStart?: boolean;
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
	// The party walks on baked and generated ground alike: its bounds are the square both cover.
	const extent = detailExtent(region, game.generated);
	camera.maxZ = region.world.cells * region.world.cell;
	camera.fov = fieldOfView;
	// With the generated start (a developer setting) nothing of the baked square is drawn: no baked water,
	// and the horizon follows the generated field there too (M-2035).
	const bakedSquare = !game.generated?.replacesBaked;
	const horizon = await buildRegionHorizon(
		scene,
		region,
		game.world,
		extent,
		bakedSquare,
	);
	// A new game arrives by the terrain, away from the river on high gentle ground; a save keeps its places.
	// The region's seed is fixed, so the clearing round the arrival stays the same from one load to the next.
	// With the generated start (M-2005) the arrival reads the generated ground and the start river.
	const startArea = bakedSquare ? undefined : game.generated?.start;
	const arrive = (seed: number) =>
		chooseArrival(region.start, seed, {
			height: startArea?.ground ?? horizon.edgeHeight,
			river: startArea?.river ?? ((x, y) => riverDistance(region.river, x, y)),
			water: startArea?.water ?? ((x, y) => riverPoint(region.river, x, y)[1]),
			inside: (x, y) =>
				Math.min(x - regionMin, y - regionMin, regionMax - x, regionMax - y) >
				30,
		});
	const arrival =
		company[0]?.spawn || game.atStart
			? undefined
			: arrive(game.arrivalSeed ?? regionSeed);
	const clearing = arrival ?? arrive(regionSeed);
	const saved = company[0]?.spawn?.position ?? arrival ?? region.start;
	const start = {
		x: clamp(saved.x, extent.min, extent.max),
		y: clamp(saved.y, extent.min, extent.max),
	};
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
		(x, z) => Math.hypot(x - clearing.x, z - clearing.y) < arrivalClearing,
		game.generated,
	);
	const { height } = tiles;
	// The generated start river's water stands within half its channel's reach (tile-field.ts).
	const surface = (x: number, z: number) =>
		bakedSquare
			? riverSurface(region.river, x, z)
			: startArea && startArea.river(x, z) < 12
				? startArea.water(x, z)
				: Number.NEGATIVE_INFINITY;
	// The flow line point nearest the start: browser tests send the character across the river there. The
	// generated river is shallow at its ford, so they go past its shallows, where it runs full (M-2005).
	const ford: readonly number[] = startArea
		? [startArea.deep.x, startArea.deep.y]
		: region.river.reduce((best, point) =>
				Math.hypot(point[0] - start.x, point[1] - start.y) <
				Math.hypot(best[0] - start.x, best[1] - start.y)
					? point
					: best,
			);
	const depth = (x: number, z: number) =>
		Math.max(0, surface(x, z) - height(x, z));
	const flow = bakedSquare
		? buildRegionRiver(scene, region.river)
		: riverFlow(scene);
	// The player's character: the creator's look on its base body, walking where it is sent.
	const [woman, man, wolf, deer, spoils] = await Promise.all([
		loadModel(scene, "woman-average-outfit"),
		loadModel(scene, "man-average-outfit"),
		loadModel(scene, "wolf"),
		loadModel(scene, "deer"),
		loadGameItems(scene),
	]);
	const makePawn = fordPawnModels(scene, woman, wolf, [woman, man], deer);
	const pack = regionPack(canvas, scene, makePawn, height);
	const fire = campfire(scene, height);
	const resident = regionResident(canvas, scene, makePawn, height);
	const ground = { height, surface, depth, walkable: tiles.walkable };
	const member = (
		{ look, seed, spawn, orders }: CompanyFigure,
		index: number,
	) => {
		// A new game's members stand side by side around the start.
		const at = spawn?.position ?? {
			x: start.x + (index % 2 ? 1.6 : index ? -1.6 : 0),
			y: start.y + (index ? 0.6 : 0),
		};
		return regionMember(
			scene,
			makePawn,
			index,
			look,
			{
				x: clamp(at.x, extent.min, extent.max),
				y: clamp(at.y, extent.min, extent.max),
			},
			spawn?.heading ?? 0,
			orders,
			ground,
			seed,
		);
	};
	const members = company.map(member);
	const first = members[0];
	if (!first) throw new Error("A region needs at least one company member.");
	const lead = () => members[game.selected()] ?? first;
	const { project, ray } = fieldPicking(canvas, scene, camera);
	const dogAt = (screen: MapPoint) => pack.at(project, screen, pawnPickRadius);
	const marker = () => lead().marker(project);
	const position = () => lead().position();
	const placement = () => lead().placement();
	game.layWildLoot?.(
		startGround(region, height, arrival),
		arrival
			? { x: arrival.x - region.start.x, y: arrival.y - region.start.y }
			: { x: 0, y: 0 },
	);
	const loot = regionLootModels(
		scene,
		game.loot.map(({ id, kind, offset, inventory }) => ({
			id,
			kind,
			point: { x: region.start.x + offset.x, y: region.start.y + offset.y },
			item: inventory.items[0]?.kind,
		})),
		height,
		// shortcut: chests open toward the first member; pass the opener once several members act.
		first.player,
		[
			...man.transformNodes,
			...man.meshes,
			...spoils.transformNodes,
			...spoils.meshes,
		],
	);
	// What lies under a screen point: the hover cursor shows it, and a right click acts on it.
	const target = (screen: MapPoint, markerId?: string) =>
		hoverTarget(screen, markerId, {
			scene,
			members,
			leader: game.selected,
			project,
			ray,
			loot,
			ground: (mesh) => mesh.name === resources.ground || mesh === horizon.mesh,
			dogs: { markers: () => pack.markers(project), meshes: pack.meshes },
		});
	regionHover(canvas, scene, target);
	// Loot within this many metres can be opened or picked up without walking.
	const reach = 2.5;
	const near = (id: string) => {
		const point = loot.position(id);
		return Boolean(
			point &&
				Math.hypot(point.x - position().x, point.y - position().y) <= reach,
		);
	};
	const lootMarkers = () =>
		loot.ids().flatMap((id) => {
			const centre = loot.centre(id);
			return centre ? [{ id, near: near(id), ...project(centre) }] : [];
		});
	let viewDistance = 14;
	// The region's fog goes in through worldLife: it keeps the density it finds on its first frame as the dry
	// one, and setting it afterwards left the light's default 0.0042 in force, which turns every slope beyond
	// about 700 m into one flat band of fog colour.
	const looks = game.generated?.look;
	const light = worldLife(
		scene,
		() => viewDistance,
		game,
		0.00055,
		looks && ((x, z) => looks.at(x, z)),
	);
	light(game.hour());
	const lake = game.generated?.water?.lake;
	const mist = lake && lakeMist(scene, lake);
	const rig = createFordCamera(
		position(),
		extent.max,
		reducedMotion(),
		extent.min,
	);
	if (game.camera) rig.restore(game.camera);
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
	const timing = regionTiming(scene, first.figure);
	const inspectFeet = new URLSearchParams(location.search).has("inspectFeet");
	let before = performance.now();
	let previousVisualTime = 0;
	function moveMembers(delta: number) {
		for (const member of members)
			member.advance(delta, (event, point) => {
				// A group order says "reached" once, when its last member gets there.
				const others = members.some(
					(other) => other !== member && other.orders.goals.length,
				);
				if (event !== "reached" || !others) game.event(event, point);
			});
	}
	let appliedLimit: number | undefined;
	measureStreaming = timing.betweenFrames;
	const route = profile?.(timing);
	engine.runRenderLoop(() => {
		if (route?.held) return game.frame();
		const now = performance.now();
		// The modal sheet leaves a still view of the region behind it.
		if (game.sheetOpen() && !redraw) {
			before = now;
			game.advance(now, moveMembers);
			timing.resetInterval();
			return game.frame();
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
		const visualTime = game.advance(now, moveMembers);
		const elapsed = visualTime - previousVisualTime;
		previousVisualTime = visualTime;
		timing.measure("characters", () => {
			for (const member of members) member.paint(elapsed, reducedMotion());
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
		const hourNow = game.hour();
		light(hourNow);
		mist?.(hourNow, now - before);
		before = now;
		followLight(groundCooling(hourNow));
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
			for (const member of members) {
				const near =
					Vector3.DistanceSquared(camera.position, member.figure.position) <=
					40 ** 2;
				const feet = member.pawn.ground(height, near, reducedMotion());
				if (inspectFeet && feet && member === lead())
					canvas.dataset.feet = JSON.stringify(feet());
			}
		});
		const ground = timing.measure("terrain", () =>
			tiles.updateDetail({ x, y: z }),
		);
		const streamStart = performance.now();
		const patches = timing.measure("streaming", () =>
			tiles.stream(position(), ground, streamStart + 1.5),
		);
		if (!canvas.dataset.ready) {
			const drawn = () => {
				if (canvas.dataset.ready) return;
				canvas.dataset.ready = "true";
				measureFrames(canvas);
				ready();
			};
			for (const patch of patches) patch.onAfterRenderObservable.addOnce(drawn);
			// A camera restored away from the company sees none of the patches built round it: ready once
			// they exist and a frame has been drawn, instead of waiting for a patch that is never in view.
			if (patches.length && !patches.some((patch) => camera.isInFrustum(patch)))
				scene.onAfterRenderObservable.addOnce(drawn);
		}
		timing.measure("streaming", () =>
			tiles.dress(x, camera.position.y, z, streamStart + 3),
		);
		if (route && canvas.dataset.ready) route.render(previous);
		else timing.render(() => scene.render());
		// World and screen coordinates let the browser smoke test drive the real canvas.
		canvas.dataset.player = JSON.stringify({
			...placement(),
			marker: marker(),
			destination: lead().orders.goals[0]?.point,
			pose: lead().pose,
			company: members.map((member) => ({
				...member.placement(),
				marker: member.marker(project),
				pose: member.pose,
			})),
			resident: ((head) => (head ? project(head) : undefined))(resident.head()),
			// Every resident's body centre on screen, by its place in the camp, for the browser tests to click.
			folk: resident.markers(project).flatMap(({ index, body }) => {
				const part = body.parts[0];
				return part
					? [
							{
								index,
								x: (part.a.x + part.b.x) / 2,
								y: (part.a.y + part.b.y) / 2,
							},
						]
					: [];
			}),
			ford: project(
				new Vector3(
					ford[0] ?? 0,
					surface(ford[0] ?? 0, ford[1] ?? 0),
					ford[1] ?? 0,
				),
			),
		});
		canvas.dataset.camera = JSON.stringify(view);
		canvas.dataset.loot = JSON.stringify(
			lootMarkers().map((marker) => ({
				...marker,
				position: loot.position(marker.id),
			})),
		);
		timing.end();
		game.frame();
	});
	await groundDrawn;
	return {
		rig,
		marker,
		lootMarkers,
		lootNear: near,
		lootPosition: loot.position,
		removeLoot: loot.remove,
		lootRipe: loot.ripe,
		placeLoot(
			id: string,
			item: string,
			spot?: MapPoint,
			kind: "item" | "carcass" = spot ? "carcass" : "item",
		) {
			// Half a metre in front of the character, where it stays in reach and in sight.
			const { position: at, heading } = placement();
			const point = spot ?? {
				x: at.x + Math.sin(heading) * 0.5,
				y: at.y + Math.cos(heading) * 0.5,
			};
			loot.add({ id, kind, point, item });
			return { x: point.x - region.start.x, y: point.y - region.start.y };
		},
		showPack: pack.sync,
		/** The company's campfire: where it is, whether it burns, and the hour of day for its glow. */
		campfire: fire,
		/** The resident: the arrival clearing and the ground test for placing its fire, and how to draw it. */
		resident: {
			clearing,
			/** The region start, from which the loot's offsets are measured. */
			start: region.start,
			walkable: (x: number, y: number) => tiles.walkable(x, y),
			show: resident.show,
			/** Screen bodies of every resident, to pick one with a click. */
			markers: () => resident.markers(project),
		},
		blood: pack.blood,
		dogMarkers: () => pack.markers(project),
		cue: (
			index: number,
			...rest: Parameters<(typeof members)[number]["cue"]>
		) => members[index]?.cue(...rest),
		dogAt,
		player: position,
		placement,
		face: (index: number, heading: number) => members[index]?.face(heading),
		draw: (i: number, on: boolean) => members[i]?.pawn.draw("rightHand", on),
		soundSources: () =>
			members.map(({ figure, pose }) => ({
				at: [figure.position.x, figure.position.y, figure.position.z] as const,
				pose,
			})),
		riverSound: () =>
			riverPoint(region.river, camera.position.x, camera.position.z),
		/** The camera as the ears: position and orientation, in world units. */
		listener: () => {
			const { x, y, z } = camera.position;
			const target = camera.getTarget();
			const forward = target.subtract(camera.position).normalize();
			// The true up of the view, so a camera looking straight down still has one.
			const right = Vector3.Cross(Vector3.Up(), forward).normalize();
			const up = Vector3.Cross(forward, right);
			return {
				position: [x, y, z] as const,
				forward: [forward.x, forward.y, forward.z] as const,
				up: [up.x, up.y, up.z] as const,
				target: [target.x, target.y, target.z] as const,
			};
		},
		placements: () => members.map((member) => member.placement()),
		/** Screen positions of every member, in roster order, to pick one by clicking. */
		markers: () => members.map((member) => member.marker(project)),
		savePlace: () =>
			Math.hypot(
				position().x - region.start.x,
				position().y - region.start.y,
			) <= 64
				? ("ford" as const)
				: ("thistlewake" as const),
		/** Shows the selection ring under each selected member (roster indices), or under no one. */
		select: (chosen: readonly number[]) => {
			members.forEach((member, index) => {
				member.ring.setEnabled(chosen.includes(index));
			});
		},
		/** Draws a member who joins the running company, last in the roster. */
		join: (figure: CompanyFigure) => {
			members.push(member(figure, members.length));
		},
		/** Dresses every member, in roster order. */
		dress: (worn: readonly ReadonlySet<string>[]) => {
			members.forEach((member, index) => {
				const set = worn[index];
				if (set) member.pawn.dress(set);
			});
			canvas.dataset.worn = [...(worn[game.selected()] ?? [])].join(" ");
			scene.render();
		},
		timing: timing.read,
		stats: () => ({
			...lead().orders.member,
			task: lead().orders.task,
			gait: lead().orders.gait,
		}),
		gait: (value: Gait) => lead().orders.setGait(value),
		waypoints: (chosen: readonly number[]) =>
			projectOrderPaths(members, lead(), chosen, height, project),
		target,
		lootAt(screen: MapPoint) {
			const hit = scene.pickWithRay(
				ray(screen),
				(mesh) =>
					loot.picks(mesh) ||
					mesh.name === resources.ground ||
					mesh === horizon.mesh,
			);
			return (
				(hit?.pickedMesh ? loot.pick(hit.pickedMesh) : undefined) ??
				loot.plantAt(screen, project)
			);
		},
		/** Plays a loot action on its model; the session writes the journal. */
		interact: loot.act,
		wait: (chosen: readonly number[]) => {
			for (const index of chosen) members[index]?.orders.wait();
		},
		rest: (chosen: readonly number[]) => {
			for (const index of chosen) members[index]?.orders.rest();
		},
		lie: (chosen: readonly number[]) => {
			for (const index of chosen) members[index]?.orders.lie();
		},
		/** Sends members (roster indices) to a point of the ground, in map metres: how a fight moves them. */
		walkToGround: (point: MapPoint, chosen: readonly number[]) => {
			for (const index of chosen)
				members[index]?.orders.add(
					{
						x: clamp(point.x, extent.min, extent.max),
						y: clamp(point.y, extent.min, extent.max),
					},
					"move",
					false,
				);
		},
		/** Sends the chosen members (roster indices) to a screen point, spread around it so they do not pile up. */
		walkTo(
			screen: MapPoint,
			order: TravelOrder,
			queue: boolean,
			chosen: readonly number[] = [game.selected()],
		) {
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
				x: clamp(hit.pickedPoint.x, extent.min, extent.max),
				y: clamp(hit.pickedPoint.z, extent.min, extent.max),
			};
			// Several members stand on a ring around the point, as far apart as they appear.
			chosen.forEach((index, place) => {
				const turn = (2 * Math.PI * place) / chosen.length - Math.PI / 2;
				const ring = chosen.length > 1 ? formationRadius : 0;
				members[index]?.orders.add(
					{
						x: clamp(point.x + ring * Math.cos(turn), extent.min, extent.max),
						y: clamp(point.y + ring * Math.sin(turn), extent.min, extent.max),
					},
					order,
					queue,
				);
			});
			game.event("ordered", point);
			return true;
		},
	};
}
