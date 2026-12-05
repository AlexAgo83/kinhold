import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { CombatPoint } from "../sim/combat-types";
import type { GroundMix } from "./ford-ground";
import { createRegionFlora } from "./region-flora";
import { buildRegionGround, patchDistance as distance } from "./region-ground";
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
	ground?: ReturnType<typeof buildRegionGround>;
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
	function tileAt(x: number, z: number) {
		const inside = (value: number) =>
			Math.floor(clamp(value, regionMin, regionMax - 0.001) / tileSize);
		return key(inside(x), inside(z));
	}
	const tiles: Tile[] = region.tiles.map(([x, z]) => ({
		x,
		z,
		id: key(x, z),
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
	const walkable = (x: number, z: number) =>
		Boolean(byKey.get(tileAt(x, z))?.ground);
	const dress = createRegionFlora(
		scene,
		{
			side: regionMax - regionMin,
			height,
			mix: (x, z) => byKey.get(tileAt(x, z))?.data?.mix(x, z) ?? [1, 0, 0],
			river,
			occupied: () => false,
			origin: regionMin,
			waterClearance: 6.5,
		},
		walkable,
	);
	let revision = 0;
	let live = 0;
	canvas.dataset.detailTiles = "0";
	const report = () => {
		revision++;
		canvas.dataset.detailTiles = String(live);
		canvas.dataset.detailTileIds = tiles
			.filter((tile) => tile.ground)
			.map((tile) => tile.id)
			.join(" ");
	};
	const release = (tile: Tile) => {
		tile.controller?.abort();
		tile.controller = undefined;
		tile.data = undefined;
		tile.retryAt = undefined;
		if (tile.ground) {
			tile.ground.dispose();
			tile.ground = undefined;
			live--;
			report();
		}
	};

	let lastPlayer: CombatPoint | undefined;
	let ranked: { tile: Tile; gap: number }[] = [];
	let lastCamera: CombatPoint | undefined;
	function stream(player: CombatPoint, camera: CombatPoint) {
		if (
			!lastCamera ||
			Math.hypot(camera.x - lastCamera.x, camera.y - lastCamera.y) >= 8
		) {
			lastCamera = camera;
			for (const tile of tiles) tile.ground?.update(camera);
		}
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
		const next = nearby.find(({ tile }) => tile.data && !tile.ground)?.tile;
		const data = next?.data;
		if (!next || !data) return undefined;
		if (live >= capacity) {
			const furthest = ranked.findLast(
				({ tile, gap }) => tile.ground && gap > loadRadius,
			);
			if (!furthest) return undefined;
			release(furthest.tile);
		}
		const mix = new Texture(regionAsset(data.mixName), scene, true, false);
		mix.wrapU = Texture.CLAMP_ADDRESSMODE;
		mix.wrapV = Texture.CLAMP_ADDRESSMODE;
		next.ground = buildRegionGround(
			scene,
			region,
			next.x * tileSize,
			next.z * tileSize,
			data.height,
			horizon.edgeHeight,
			mix,
			camera,
			river,
		);
		live++;
		report();
		return next.ground.meshes;
	}

	return {
		height,
		stream,
		dress: (x: number, y: number, z: number, building: boolean) =>
			dress(x, y, z, height(x, z), revision, building),
		walkable,
	};
}
