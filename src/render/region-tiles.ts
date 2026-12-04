import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { CombatPoint } from "../sim/combat-types";
import { benchOff, finishScale } from "./bench-off";
import { floraChunkSize, prepareFordFlora } from "./ford-flora";
import { buildFordGround, type GroundMix } from "./ford-ground";
import type { buildRegionHorizon } from "./region-horizon";
import {
	clamp,
	detailedStride,
	fetchRegionAsset,
	type Region,
	regionAsset,
	sampleSurface,
	type TilePosition,
} from "./region-terrain";

const loadRadius = 1500;
const unloadRadius = 2500;
const capacity = 16;
const key = (x: number, z: number) => `${x}:${z}`;
const distance = (point: CombatPoint, x: number, z: number, size: number) =>
	Math.hypot(
		point.x - clamp(point.x, x, x + size),
		point.y - clamp(point.y, z, z + size),
	);

async function loadTile(
	region: Region,
	{ x, z }: TilePosition,
	signal: AbortSignal,
) {
	const { tileSize, decodeHeight } = region;
	const grid = region.cells + 1;
	const detailCells = region.cells / detailedStride;
	const detailStep = tileSize / detailCells;
	const name = `tile-${x}-${z}`;
	const mixName = `${name}-mix.png`;
	const [buffer, bitmap] = await Promise.all([
		fetchRegionAsset(`${name}.bin`, signal).then((response) =>
			response.arrayBuffer(),
		),
		fetchRegionAsset(mixName, signal)
			.then((response) => response.blob())
			.then((blob) =>
				createImageBitmap(blob, {
					colorSpaceConversion: "none",
					premultiplyAlpha: "none",
				}),
			),
	]);
	const heights = new Uint16Array(buffer);
	const sample = (col: number, row: number) =>
		decodeHeight(heights[(row * grid + col) * detailedStride] ?? 0);
	const height = (worldX: number, worldZ: number) =>
		sampleSurface(
			(worldX - x * tileSize) / detailStep,
			(worldZ - z * tileSize) / detailStep,
			detailCells,
			sample,
		);
	const context = new OffscreenCanvas(grid, grid).getContext("2d", {
		willReadFrequently: true,
	});
	if (!context) throw new Error("Could not read the terrain colour map");
	context.drawImage(bitmap, 0, 0);
	bitmap.close();
	const pixels = context.getImageData(0, 0, grid, grid).data;
	const mix: GroundMix = (worldX, worldZ) => {
		const col = clamp(
			Math.round(worldX / region.cell) - x * region.cells,
			0,
			region.cells,
		);
		const row = clamp(
			Math.round(worldZ / region.cell) - z * region.cells,
			0,
			region.cells,
		);
		const at = (row * grid + col) * 4;
		const earth = (pixels[at + 1] ?? 0) / 255;
		const rock = (pixels[at + 2] ?? 0) / 255;
		return [(1 - earth) * (1 - rock), earth * (1 - rock), rock];
	};
	return { height, mix, mixName };
}

type Tile = TilePosition & {
	id: string;
	controller?: AbortController;
	retryAt?: number;
	data?: Awaited<ReturnType<typeof loadTile>>;
	mesh?: Mesh;
	plants: Map<string, { x: number; z: number; instances: InstancedMesh[] }>;
};

export async function createRegionTiles(
	scene: Scene,
	canvas: HTMLCanvasElement,
	region: Region,
	horizon: Awaited<ReturnType<typeof buildRegionHorizon>>,
	start: CombatPoint,
	river: (x: number, z: number) => number,
) {
	const { tileSize, regionMax, regionMin } = region;
	const detailCells = region.cells / detailedStride;
	function tileAt(x: number, z: number) {
		const inside = (value: number) =>
			Math.floor(clamp(value, regionMin, regionMax - 0.001) / tileSize);
		return key(inside(x), inside(z));
	}
	const tiles: Tile[] = region.tiles.map(([x, z]) => ({
		x,
		z,
		id: key(x, z),
		plants: new Map(),
	}));
	const byKey = new Map(tiles.map((tile) => [tile.id, tile]));
	const first = byKey.get(tileAt(start.x, start.y));
	if (!first) throw new Error("Missing start tile");
	first.data = await loadTile(region, first, new AbortController().signal);
	const height = (x: number, z: number) => {
		const tile = byKey.get(tileAt(x, z));
		if (x < regionMin || z < regionMin || x > regionMax || z > regionMax)
			return horizon.height(x, z);
		return tile?.data?.height(x, z) ?? horizon.height(x, z);
	};
	let flora: Awaited<ReturnType<typeof prepareFordFlora>> | undefined;
	if (!benchOff("flora")) {
		void prepareFordFlora(scene, {
			side: regionMax - regionMin,
			height,
			mix: (x, z) => byKey.get(tileAt(x, z))?.data?.mix(x, z) ?? [1, 0, 0],
			river,
			occupied: () => false,
			origin: regionMin,
		})
			.then((result) => {
				flora = result;
			})
			.catch((error: unknown) => console.error(error));
	}
	let live = 0;
	canvas.dataset.detailTiles = "0";
	const report = () => {
		canvas.dataset.detailTiles = String(live);
		canvas.dataset.detailTileIds = tiles
			.filter((tile) => tile.mesh)
			.map((tile) => tile.id)
			.join(" ");
	};
	const release = (tile: Tile) => {
		tile.controller?.abort();
		tile.controller = undefined;
		tile.data = undefined;
		tile.retryAt = undefined;
		if (tile.mesh) {
			tile.mesh.dispose(false, true);
			tile.mesh = undefined;
			live--;
			report();
		}
		for (const { instances } of tile.plants.values())
			for (const instance of instances) instance.dispose();
		tile.plants.clear();
	};

	let lastPlayer: CombatPoint | undefined;
	let ranked: { tile: Tile; gap: number }[] = [];
	function stream(player: CombatPoint) {
		if (player.x !== lastPlayer?.x || player.y !== lastPlayer.y) {
			lastPlayer = player;
			ranked = tiles
				.map((tile) => ({
					tile,
					gap: distance(player, tile.x * tileSize, tile.z * tileSize, tileSize),
				}))
				.sort((a, b) => a.gap - b.gap);
			for (const [i, { tile, gap }] of ranked.entries())
				if (gap > unloadRadius || (gap <= loadRadius && i >= capacity))
					release(tile);
		}
		const nearby = ranked
			.slice(0, capacity)
			.filter(({ gap }) => gap <= loadRadius);
		const now = performance.now();
		let pending = tiles.filter((tile) => tile.controller && !tile.data).length;
		for (const { tile } of nearby) {
			if (pending === 4) break;
			if (tile.data || tile.controller || (tile.retryAt ?? 0) > now) continue;
			const controller = new AbortController();
			tile.controller = controller;
			pending++;
			void loadTile(region, tile, controller.signal)
				.then((data) => {
					if (!controller.signal.aborted) tile.data = data;
				})
				.catch((error: unknown) => {
					if (!controller.signal.aborted) {
						console.error(error);
						tile.controller = undefined;
						tile.retryAt = performance.now() + 2000;
					}
				});
		}
		const next = nearby.find(({ tile }) => tile.data && !tile.mesh)?.tile;
		const data = next?.data;
		if (!next || !data) return undefined;
		if (live >= capacity) {
			const furthest = ranked.findLast(
				({ tile, gap }) => tile.mesh && gap > loadRadius,
			);
			if (!furthest) return undefined;
			release(furthest.tile);
		}
		const mix = new Texture(regionAsset(data.mixName), scene, true, false);
		mix.wrapU = Texture.CLAMP_ADDRESSMODE;
		mix.wrapV = Texture.CLAMP_ADDRESSMODE;
		next.mesh = buildFordGround(scene, tileSize, data.height, mix, {
			x: next.x * tileSize,
			z: next.z * tileSize,
			segments: detailCells,
			edgeHeight: horizon.edgeHeight,
		});
		next.mesh.freezeWorldMatrix();
		live++;
		report();
		return next.mesh;
	}

	// Scatter only in nearby chunks and keep their instances with the terrain tile that owns them.
	function dress(view: CombatPoint, built: boolean) {
		if (!flora || finishScale("vegetation") === 0) return;
		const size = floraChunkSize;
		const reach = 128;
		for (const tile of tiles) {
			for (const [id, { x, z, instances }] of tile.plants) {
				if (distance(view, x * size, z * size, size) <= reach + size) continue;
				for (const instance of instances) instance.dispose();
				tile.plants.delete(id);
			}
		}
		if (built) return;
		let nearest = reach;
		let next: { tile: Tile; x: number; z: number; id: string } | undefined;
		for (
			let z = Math.floor((view.y - reach) / size);
			z <= Math.floor((view.y + reach) / size);
			z++
		) {
			for (
				let x = Math.floor((view.x - reach) / size);
				x <= Math.floor((view.x + reach) / size);
				x++
			) {
				const tile = byKey.get(
					key(
						Math.floor((x * size) / tileSize),
						Math.floor((z * size) / tileSize),
					),
				);
				const id = key(x, z);
				if (!tile?.mesh || tile.plants.has(id)) continue;
				const gap = distance(view, x * size, z * size, size);
				if (gap >= nearest) continue;
				nearest = gap;
				next = { tile, x, z, id };
			}
		}
		if (!next) return;
		const instances: InstancedMesh[] = [];
		flora.scatter(next.x, next.z, (instance) => instances.push(instance));
		next.tile.plants.set(next.id, { x: next.x, z: next.z, instances });
	}
	return {
		height,
		stream,
		dress,
		walkable: (x: number, z: number) => Boolean(byKey.get(tileAt(x, z))?.mesh),
	};
}
