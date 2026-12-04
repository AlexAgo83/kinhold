import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { Scene } from "@babylonjs/core/scene.js";
import type { CombatPoint } from "../sim/combat-types";
import { finishScale, watchFinishes } from "./bench-off";
import { resources } from "./bench-resources";
import { fieldPicking, selectionRing } from "./field-picking";
import { createFordCamera } from "./ford-camera";
import { buildFordFlora } from "./ford-flora";
import { buildFordGround } from "./ford-ground";
import { fordLight } from "./ford-light";
import { type ChosenLook, fordMaterial, fordPawnModels } from "./ford-pawns";
import { loadModel } from "./model-assets";

// One literal URL per file, so the bundler ships each of them.
const files: Record<string, URL> = {
	"region.json": new URL(
		"../../assets/region/thistlewake/region.json",
		import.meta.url,
	),
	"tile-0-0.bin": new URL(
		"../../assets/region/thistlewake/tile-0-0.bin",
		import.meta.url,
	),
	"tile-1-0.bin": new URL(
		"../../assets/region/thistlewake/tile-1-0.bin",
		import.meta.url,
	),
	"tile-0-1.bin": new URL(
		"../../assets/region/thistlewake/tile-0-1.bin",
		import.meta.url,
	),
	"tile-1-1.bin": new URL(
		"../../assets/region/thistlewake/tile-1-1.bin",
		import.meta.url,
	),
	"tile-0-0-mix.png": new URL(
		"../../assets/region/thistlewake/tile-0-0-mix.png",
		import.meta.url,
	),
	"tile-1-0-mix.png": new URL(
		"../../assets/region/thistlewake/tile-1-0-mix.png",
		import.meta.url,
	),
	"tile-0-1-mix.png": new URL(
		"../../assets/region/thistlewake/tile-0-1-mix.png",
		import.meta.url,
	),
	"tile-1-1-mix.png": new URL(
		"../../assets/region/thistlewake/tile-1-1-mix.png",
		import.meta.url,
	),
};
const file = (name: string) => {
	const url = files[name];
	if (!url) throw new Error(`Missing region file ${name}`);
	return url.href;
};
type Region = {
	tiles: number;
	cells: number;
	cell: number;
	min: number;
	max: number;
	/** River path: x, z and water level, one point every 8 m of z. */
	river: [number, number, number][];
};

/**
 * A region of eroded terrain drawn from its detail tiles (1 km each, 2 m per point), under the
 * Ford's sky and light, with the strategy and free cameras. The first step towards the living
 * region: no people or plants yet.
 */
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
	camera.maxZ = 2_500;
	camera.fov = 0.93;
	const region: Region = await (await fetch(file("region.json"))).json();
	const span = region.tiles * region.cells * region.cell;
	const grid = region.cells + 1;
	const heights = await Promise.all(
		Array.from({ length: region.tiles * region.tiles }, async (_, i) => {
			const tx = i % region.tiles;
			const ty = Math.floor(i / region.tiles);
			const response = await fetch(file(`tile-${tx}-${ty}.bin`));
			return new Uint16Array(await response.arrayBuffer());
		}),
	);
	const scale = (region.max - region.min) / 65535;
	const last = region.tiles * region.cells;
	// One height field over the whole region, read across tile borders and clamped at the edge.
	const raw = (gx: number, gy: number) => {
		const x = Math.min(Math.max(gx, 0), last);
		const y = Math.min(Math.max(gy, 0), last);
		const tx = Math.min(Math.floor(x / region.cells), region.tiles - 1);
		const ty = Math.min(Math.floor(y / region.cells), region.tiles - 1);
		const data = heights[ty * region.tiles + tx];
		const value =
			data?.[(y - ty * region.cells) * grid + (x - tx * region.cells)] ?? 0;
		return region.min + value * scale;
	};
	const height = (x: number, z: number) => {
		const gx = x / region.cell;
		const gy = z / region.cell;
		const x0 = Math.floor(gx);
		const y0 = Math.floor(gy);
		const fx = gx - x0;
		const fy = gy - y0;
		const top = raw(x0, y0) + (raw(x0 + 1, y0) - raw(x0, y0)) * fx;
		const bottom =
			raw(x0, y0 + 1) + (raw(x0 + 1, y0 + 1) - raw(x0, y0 + 1)) * fx;
		return top + (bottom - top) * fy;
	};
	const size = region.cells * region.cell;
	const groundTiles: Mesh[] = [];
	for (let ty = 0; ty < region.tiles; ty++)
		for (let tx = 0; tx < region.tiles; tx++) {
			// The generator writes rows along z, as the ground's v runs: no flip.
			const mix = new Texture(
				file(`tile-${tx}-${ty}-mix.png`),
				scene,
				false,
				false,
			);
			mix.wrapU = Texture.CLAMP_ADDRESSMODE;
			mix.wrapV = Texture.CLAMP_ADDRESSMODE;
			groundTiles.push(
				buildFordGround(scene, size, height, mix, {
					x: tx * size,
					z: ty * size,
					segments: region.cells / 2,
				}),
			);
		}
	// Ground layers per point, read back from the mix maps for the plants: the map stores chained
	// blends (green towards earth, blue towards rock and bed), turned here into three weights.
	const mixes = await Promise.all(
		Array.from({ length: region.tiles * region.tiles }, async (_, i) => {
			const tx = i % region.tiles;
			const ty = Math.floor(i / region.tiles);
			const blob = await (await fetch(file(`tile-${tx}-${ty}-mix.png`))).blob();
			const bitmap = await createImageBitmap(blob, {
				colorSpaceConversion: "none",
				premultiplyAlpha: "none",
			});
			const surface = new OffscreenCanvas(bitmap.width, bitmap.height);
			const context = surface.getContext("2d");
			context?.drawImage(bitmap, 0, 0);
			return context?.getImageData(0, 0, bitmap.width, bitmap.height).data;
		}),
	);
	const mixAt = (x: number, z: number): [number, number, number] => {
		const gx = Math.min(Math.max(Math.floor(x / region.cell), 0), last - 1);
		const gy = Math.min(Math.max(Math.floor(z / region.cell), 0), last - 1);
		const tx = Math.floor(gx / region.cells);
		const ty = Math.floor(gy / region.cells);
		const data = mixes[ty * region.tiles + tx];
		const at =
			((gy - ty * region.cells) * region.cells + (gx - tx * region.cells)) * 4;
		const earth = (data?.[at + 1] ?? 0) / 255;
		const bed = (data?.[at + 2] ?? 0) / 255;
		return [(1 - earth) * (1 - bed), earth * (1 - bed), bed];
	};
	// The river: a ribbon of water over the carved bed, along the smoothed path.
	const path = region.river;
	const riverDistance = (x: number, z: number) => {
		let best = Number.POSITIVE_INFINITY;
		// The path has one point per 8 m of z: only the few around z matter.
		const index = Math.round(z / 8);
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
	const start = spawn?.position ?? { x: span / 2 + 6, y: span / 2 + 6 };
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
	scene.fogDensity = 0.0016;
	const rig = createFordCamera(position(), span, reducedMotion());
	const densityLevel = engine.getHardwareScalingLevel();
	const fit = () => {
		engine.setHardwareScalingLevel(densityLevel / finishScale("resolution"));
		engine.resize();
	};
	watchFinishes(fit);
	new ResizeObserver(fit).observe(canvas);
	const groundDrawn = new Promise<void>((resolve) => {
		for (const tile of groundTiles)
			tile.onAfterRenderObservable.addOnce(() => resolve());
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
			player.position.x += dx * fraction;
			player.position.z += dz * fraction;
			if (distance) player.rotation.y = Math.atan2(dx, dz);
			player.position.y = height(player.position.x, player.position.z);
			if (distance <= step) goals.shift();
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
	canvas.dataset.ready = "true";
	// Dress the region after the player can see the terrain and start moving.
	void buildFordFlora(scene, {
		side: span,
		height,
		mix: mixAt,
		river: riverDistance,
		occupied: () => false,
		centre: { x: span / 2, z: span / 2 },
	}).catch((error: unknown) => console.error(error));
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
			const hit = scene.pickWithRay(
				ray(screen),
				(mesh) => mesh.name === resources.ground,
			);
			if (!hit?.pickedPoint) return false;
			if (!queue) goals.length = 0;
			goals.push({ x: hit.pickedPoint.x, y: hit.pickedPoint.z });
			return true;
		},
	};
}
