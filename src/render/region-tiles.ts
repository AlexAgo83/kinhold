import { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture.js";
import { Texture } from "@babylonjs/core/Materials/Textures/texture.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { Scene } from "@babylonjs/core/scene.js";
import type { MapPoint } from "../sim/point";
import type { GroundMix } from "./ford-ground";
import { createRegionFlora } from "./region-flora";
import { buildRegionGround, patchDistance as distance } from "./region-ground";
import type { buildRegionHorizon } from "./region-horizon";
import {
	clamp,
	detailedStride,
	type Region,
	sampleSurface,
} from "./region-terrain";
import {
	detailExtent,
	type GeneratedTiles,
	heightDecoder,
	type StreamedTile,
	tileCell,
	tileList,
	tileWindow,
} from "./region-tile-source";
import { buildTileWater, stillWaterMaterials } from "./region-water";
import { strata } from "./rock-strata";

const loadRadius = 1500;
const unloadRadius = 2500;
const capacity = 16;
/** Tiles round the player's tile that the streaming looks at: enough to cover the unload radius. */
const lookRadius = 4;
const key = (x: number, z: number) => `${x}:${z}`;
async function loadTile(
	region: Region,
	{ x, z }: StreamedTile,
	signal: AbortSignal,
	generator: GeneratedTiles,
	measure: <T>(update: () => T) => T,
) {
	const { tileSize } = region;
	const decodeHeight = heightDecoder(generator.range);
	const grid = region.cells + 1;
	const detailCells = region.cells / detailedStride;
	const detailStep = tileSize / detailCells;
	const result = await generator.generate(x, z, signal);
	return measure(() => {
		const heights = new Uint16Array(result.heights);
		const pixels = new Uint8Array(result.pixels);
		const sample = (col: number, row: number) =>
			decodeHeight(heights[(row * grid + col) * detailedStride] ?? 0);
		const height = (worldX: number, worldZ: number) =>
			sampleSurface(
				(worldX - x * tileSize) / detailStep,
				(worldZ - z * tileSize) / detailStep,
				detailCells,
				sample,
			);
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
			return strata(
				[(1 - earth) * (1 - rock), earth * (1 - rock), rock],
				height(worldX, worldZ),
				worldX,
				worldZ,
			);
		};
		// Saltmeadow's salt rides in the alpha byte of a generated tile (salt-tint.ts).
		const salt = (worldX: number, worldZ: number) => {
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
			return pixels[(row * grid + col) * 4 + 3] ?? 255;
		};
		// Lanternfell's snow, one byte a sample where the tile has some (sub-biome.ts), from 0 to 1.
		const snowBytes =
			result.snow instanceof ArrayBuffer
				? new Uint8Array(result.snow)
				: undefined;
		const snow =
			snowBytes &&
			((worldX: number, worldZ: number) => {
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
				return (snowBytes[row * grid + col] ?? 0) / 255;
			});
		// The pebble layer's weight (the blend map's blue byte), from 0 to 1.
		const pebble = (worldX: number, worldZ: number) => {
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
			return (pixels[(row * grid + col) * 4 + 2] ?? 0) / 255;
		};
		return {
			height,
			mix,
			salt,
			snow,
			pebble,
			snowBytes,
			pixels,
			// The rivers' water of a generated tile (region-water.ts draws it).
			river:
				result.water instanceof ArrayBuffer
					? new Float32Array(result.water)
					: undefined,
			bytes:
				heights.byteLength + pixels.byteLength + (snowBytes?.byteLength ?? 0),
		};
	});
}

type Tile = StreamedTile & {
	controller?: AbortController;
	retryAt?: number;
	/** When the tile was asked for, until its first patch is drawn. */
	requestedAt?: number;
	data?: Awaited<ReturnType<typeof loadTile>>;
	ground?: ReturnType<typeof buildRegionGround>;
	water?: ReturnType<typeof buildTileWater>;
};

export async function createRegionTiles(
	scene: Scene,
	canvas: HTMLCanvasElement,
	region: Region,
	horizon: Awaited<ReturnType<typeof buildRegionHorizon>>,
	start: MapPoint,
	river: (x: number, z: number) => number,
	measure: <T>(update: () => T) => T,
	/** Where no tree or rock grows: round the place new games arrive at. */
	clearing: (x: number, z: number) => boolean = () => false,
	/** Tiles the app generates beyond the baked area, in place of a fetch. */
	generator: GeneratedTiles,
) {
	const { tileSize } = region;
	// The party may stand anywhere the baked and generated tiles cover; its far edge belongs to the last tile.
	const { min: detailMin, max: farEdge } = detailExtent(region, generator);
	function tileAt(x: number, z: number) {
		return key(tileCell(x, tileSize, farEdge), tileCell(z, tileSize, farEdge));
	}
	const tiles: Tile[] = tileList(generator.around(region.tiles));
	const byKey = new Map(tiles.map((tile) => [tile.id, tile]));
	// The tiles loading, loaded or built: the only ones the streaming has anything to do with besides
	// those round the player, so the list of every tile of the Broad is never walked per frame.
	const held = new Set<Tile>();
	const first = byKey.get(tileAt(start.x, start.y));
	if (!first) throw new Error("Missing start tile");
	held.add(first);
	first.data = await loadTile(
		region,
		first,
		new AbortController().signal,
		generator,
		measure,
	);
	const height = (x: number, z: number) =>
		byKey.get(tileAt(x, z))?.data?.height(x, z) ?? horizon.height(x, z);
	const walkable = (x: number, z: number) =>
		byKey.get(tileAt(x, z))?.ground?.walkable(x, z) ?? false;
	const look = generator.look;
	const water = generator.water;
	const waterMaterials = water && stillWaterMaterials(scene);
	const dress = createRegionFlora(
		scene,
		{
			// Plants grow wherever a tile, baked or generated, gives them ground.
			side: farEdge - detailMin,
			height,
			mix: (x, z) => byKey.get(tileAt(x, z))?.data?.mix(x, z) ?? [1, 0, 0],
			river,
			occupied: clearing,
			origin: detailMin,
			waterClearance: 6.5,
			dressing: generator.dressing,
			look,
		},
		walkable,
	);
	let revision = 0;
	let live = 0;
	canvas.dataset.detailTiles = "0";
	canvas.dataset.floraPending = "true";
	// What the streaming holds, for the browser tests and the notes: tiles loading, loaded or built,
	// and the bytes of their stored heights and ground weights (the meshes and textures come on top).
	const reportHeld = () => {
		canvas.dataset.detailHeld = String(held.size);
		let bytes = 0;
		for (const tile of held) bytes += tile.data?.bytes ?? 0;
		canvas.dataset.detailHeldBytes = String(bytes);
	};
	// The milliseconds from asking for a tile to drawing its first patch, for the notes and the captures.
	const latencies: number[] = [];
	const reportLatency = (milliseconds: number) => {
		latencies.push(milliseconds);
		canvas.dataset.detailLatency = JSON.stringify({
			tiles: latencies.length,
			mean: latencies.reduce((sum, time) => sum + time, 0) / latencies.length,
			worst: Math.max(...latencies),
			last: milliseconds,
		});
	};
	// The horizon gives way under every patch of a tile that is drawn (a tile's ground comes patch by patch, so a
	// tile alone is not enough: the cells under a patch still to come stay).
	const coverHorizon = () => {
		const across = 4;
		const size = tileSize / across;
		const drawn: { minX: number; minZ: number; size: number }[] = [];
		for (const tile of held) {
			if (!tile.ground) continue;
			for (let row = 0; row < across; row++)
				for (let col = 0; col < across; col++) {
					const minX = tile.x * tileSize + col * size;
					const minZ = tile.z * tileSize + row * size;
					if (tile.ground.walkable(minX + size / 2, minZ + size / 2))
						drawn.push({ minX, minZ, size });
				}
		}
		horizon.cover(drawn);
		canvas.dataset.horizonHiddenPatches = String(drawn.length);
	};
	const report = () => {
		revision++;
		reportHeld();
		canvas.dataset.detailTiles = String(live);
		canvas.dataset.detailTileIds = [...held]
			.filter((tile) => tile.ground)
			.map((tile) => tile.id)
			.join(" ");
		coverHorizon();
	};
	const release = (tile: Tile) => {
		tile.controller?.abort();
		tile.controller = undefined;
		tile.data = undefined;
		tile.retryAt = undefined;
		tile.requestedAt = undefined;
		held.delete(tile);
		if (tile.ground) {
			tile.ground.dispose();
			tile.ground = undefined;
			tile.water?.dispose();
			tile.water = undefined;
			live--;
			report();
		}
	};

	let lastPlayer: MapPoint | undefined;
	let ranked: { tile: Tile; gap: number }[] = [];
	let wanted: Tile[] = [];
	let lastCamera: MapPoint | undefined;
	const gapTo = (point: MapPoint, tile: Tile) =>
		distance(point, tile.x * tileSize, tile.z * tileSize, tileSize);
	function rank(player: MapPoint) {
		const dx = player.x - (lastPlayer?.x ?? player.x);
		const dz = player.y - (lastPlayer?.y ?? player.y);
		const movement = Math.hypot(dx, dz);
		lastPlayer = player;
		const near = new Set(held);
		for (const id of tileWindow(
			tileCell(player.x, tileSize, farEdge),
			tileCell(player.y, tileSize, farEdge),
			lookRadius,
		)) {
			const tile = byKey.get(id);
			if (tile) near.add(tile);
		}
		ranked = [...near]
			.map((tile) => ({ tile, gap: gapTo(player, tile) }))
			.sort((a, b) => a.gap - b.gap);
		const nearby = ranked
			.slice(0, capacity)
			.filter(({ gap }) => gap <= loadRadius);
		wanted = nearby.map(({ tile }) => tile);
		if (movement > 0) {
			const ahead = {
				x: player.x + (256 * dx) / movement,
				y: player.y + (256 * dz) / movement,
			};
			const prefetched = ranked
				.filter(
					({ tile, gap }) =>
						gap > loadRadius &&
						!tile.ground &&
						gapTo(ahead, tile) <= loadRadius,
				)
				.sort((a, b) => gapTo(ahead, a.tile) - gapTo(ahead, b.tile))
				.slice(0, 2);
			wanted.push(...prefetched.map(({ tile }) => tile));
		}
		for (const [i, { tile, gap }] of ranked.entries()) {
			if (
				tile.ground
					? gap > unloadRadius || (gap <= loadRadius && i >= capacity)
					: !wanted.includes(tile)
			)
				release(tile);
		}
	}
	function requestTiles(now: number) {
		let pending = [...held].filter(
			(tile) => tile.controller && !tile.data,
		).length;
		for (const tile of wanted) {
			if (pending === 4) break;
			if (tile.data || tile.controller || (tile.retryAt ?? 0) > now) continue;
			const controller = new AbortController();
			tile.controller = controller;
			tile.requestedAt = now;
			held.add(tile);
			pending++;
			void loadTile(region, tile, controller.signal, generator, measure)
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
	}
	function startGround(
		tile: Tile,
		data: NonNullable<Tile["data"]>,
		camera: MapPoint,
	) {
		if (live >= capacity) {
			const furthest = ranked.findLast(
				({ tile, gap }) => tile.ground && gap > loadRadius,
			);
			if (!furthest) return;
			release(furthest.tile);
		}
		const grid = region.cells + 1;
		const mix = RawTexture.CreateRGBATexture(
			blendMap(data.pixels, data.snowBytes),
			grid,
			grid,
			scene,
			false,
			false,
			Texture.TRILINEAR_SAMPLINGMODE,
		);
		mix.wrapU = Texture.CLAMP_ADDRESSMODE;
		mix.wrapV = Texture.CLAMP_ADDRESSMODE;
		tile.ground = buildRegionGround(
			scene,
			region,
			tile.x * tileSize,
			tile.z * tileSize,
			data.height,
			horizon.edgeHeight,
			mix,
			camera,
			river,
			data.salt,
			look && ((x, z) => look.at(x, z).ground),
			data.snow,
			data.pebble,
		);
		if (water && waterMaterials)
			tile.water = buildTileWater(
				scene,
				waterMaterials,
				tile.x * tileSize,
				tile.z * tileSize,
				tileSize,
				data.height,
				data.salt,
				water,
				data.river,
			);
		live++;
		report();
	}
	function updateDetail(camera: MapPoint) {
		if (
			!lastCamera ||
			Math.hypot(camera.x - lastCamera.x, camera.y - lastCamera.y) >= 8
		) {
			lastCamera = camera;
			for (const tile of held) tile.ground?.update(camera);
		}
		return lastCamera;
	}
	function stream(player: MapPoint, camera: MapPoint, deadline: number) {
		if (player.x !== lastPlayer?.x || player.y !== lastPlayer?.y) rank(player);
		requestTiles(performance.now());
		const built: Mesh[] = [];
		// Cap uploads as well as elapsed time. The deadline is checked between whole patches.
		for (
			let uploads = 0;
			uploads < 2 && (uploads === 0 || performance.now() < deadline);
			uploads++
		) {
			const next = ranked.find(
				({ tile, gap }) =>
					tile.ground?.pending ||
					(gap <= loadRadius && tile.data && !tile.ground),
			);
			if (!next) break;
			const { tile } = next;
			if (!tile.ground && tile.data) {
				startGround(tile, tile.data, camera);
				// The mix texture is one upload. Defer the first patch if it used the budget.
				if (!tile.ground || performance.now() >= deadline) break;
				continue;
			}
			const patch = tile.ground?.step();
			if (patch) {
				built.push(patch);
				revision++;
				coverHorizon();
				if (tile.requestedAt !== undefined) {
					reportLatency(performance.now() - tile.requestedAt);
					tile.requestedAt = undefined;
				}
			}
		}
		return built;
	}

	return {
		height,
		updateDetail,
		stream,
		dress: (x: number, y: number, z: number, deadline: number) => {
			dress(x, y, z, height(x, z), revision, deadline);
			// For the captures and tests: plants are still being built until this reads false.
			const pending = String(dress.pending(revision));
			if (canvas.dataset.floraPending !== pending)
				canvas.dataset.floraPending = pending;
		},
		walkable,
	};
}

/**
 * The blend map the ground shader reads: the tile's three layer weights, and in the alpha its snow (255 none, 0 full),
 * which the shader draws as a fourth layer (ground-triplanar.ts). The tile's own alpha carries Saltmeadow's salt for
 * the vertex colours (salt-tint.ts), which the shader never reads: a tile with salt or snow gets a copy, the others
 * are uploaded as they are.
 */
function blendMap(pixels: Uint8Array, snow?: Uint8Array): Uint8Array {
	let salted = false;
	for (let at = 3; at < pixels.length && !salted; at += 4)
		salted = (pixels[at] as number) < 255;
	if (!salted && !snow) return pixels;
	const map = pixels.slice();
	for (let index = 0; index < map.length / 4; index++)
		map[index * 4 + 3] = 255 - (snow?.[index] ?? 0);
	return map;
}
