/**
 * Writes a top-down PNG of the coarse field of a seed: the ground shaded by height, the sea in blue and a
 * tint per biome, every place marked. No browser: zlib only.
 *   npx tsx tools/world-top.ts <seed> <out.png>
 */
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { basinLakes } from "../src/sim/world/basin-lakes";
import {
	biomeWeightsAt,
	coarseHeightAt,
	riverBeds,
} from "../src/sim/world/coarse-field";
import { islandLand, seaLevel } from "../src/sim/world/island";
import { riverSegments, waterways } from "../src/sim/world/polylines";
import {
	places,
	planMaxX,
	planMinX,
	planMinY,
} from "../src/sim/world/world-plan";

const seed = Number(process.argv[2] ?? 4101) >>> 0;
const out = process.argv[3] ?? "world-top.png";
const width = 1024;
const height = 1024;
const span = planMaxX - planMinX;
const tints = [
	[111, 154, 114],
	[213, 207, 166],
	[209, 164, 94],
	[167, 192, 122],
] as const;
const pixels = Buffer.alloc((width * 3 + 1) * height);
let landCells = 0;
const share = [0, 0, 0, 0];
let coast = 0;
const wet = new Uint8Array(width * height);
for (let row = 0; row < height; row++) {
	pixels[row * (width * 3 + 1)] = 0;
	for (let column = 0; column < width; column++) {
		const x = planMinX + ((column + 0.5) / width) * span;
		const y = planMinY + span - ((row + 0.5) / height) * span;
		const ground = coarseHeightAt(seed, x, y);
		const sea = ground < 0 && islandLand(seed, x, y) < 1;
		wet[row * width + column] = sea ? 1 : 0;
		let colour: readonly number[];
		if (sea) {
			const depth = Math.min(1, -ground / 60);
			colour = [143 - 40 * depth, 183 - 50 * depth, 201 - 40 * depth];
		} else {
			landCells++;
			const weights = biomeWeightsAt(seed, x, y);
			const top = weights.indexOf(Math.max(...weights));
			share[top] = (share[top] ?? 0) + 1;
			colour = [0, 0, 0];
			const mix = [0, 0, 0];
			for (let i = 0; i < 4; i++)
				for (let c = 0; c < 3; c++)
					mix[c] =
						(mix[c] as number) +
						(weights[i] as number) * (tints[i] as readonly number[])[c]!;
			const shade = 0.82 + Math.min(0.3, Math.max(0, ground) / 1500);
			colour = mix.map((value) => Math.min(255, value * shade));
		}
		const at = row * (width * 3 + 1) + 1 + column * 3;
		pixels[at] = colour[0] as number;
		pixels[at + 1] = colour[1] as number;
		pixels[at + 2] = colour[2] as number;
	}
}
for (let row = 1; row < height - 1; row++)
	for (let column = 1; column < width - 1; column++) {
		const here = wet[row * width + column];
		if (
			here !== wet[row * width + column + 1] ||
			here !== wet[(row + 1) * width + column]
		) {
			coast++;
			const at = row * (width * 3 + 1) + 1 + column * 3;
			pixels[at] = 60;
			pixels[at + 1] = 50;
			pixels[at + 2] = 38;
		}
	}
// The rivers: every segment of the waterways, drawn as a blue line.
const waters = waterways(seed);
const segments = riverSegments(waters);
const toColumn = (x: number) => ((x - planMinX) / span) * width;
const toRow = (y: number) => ((planMinY + span - y) / span) * height;
const drawLines = (
	lines: Float64Array,
	colour: readonly [number, number, number],
) => {
	for (let k = 0; k < lines.length / 4; k++) {
		const ax = toColumn(lines[k * 4] as number);
		const ay = toRow(lines[k * 4 + 1] as number);
		const bx = toColumn(lines[k * 4 + 2] as number);
		const by = toRow(lines[k * 4 + 3] as number);
		const steps = Math.max(
			1,
			Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2),
		);
		for (let step = 0; step <= steps; step++) {
			const px = Math.round(ax + ((bx - ax) * step) / steps);
			const py = Math.round(ay + ((by - ay) * step) / steps);
			if (px < 0 || py < 0 || px >= width || py >= height) continue;
			for (const [ox, oy] of [
				[0, 0],
				[1, 0],
				[0, 1],
			] as const) {
				const cx = px + ox;
				const cy = py + oy;
				if (cx >= width || cy >= height) continue;
				const at = cy * (width * 3 + 1) + 1 + cx * 3;
				pixels[at] = colour[0];
				pixels[at + 1] = colour[1];
				pixels[at + 2] = colour[2];
			}
		}
	}
};
drawLines(segments, [52, 120, 176]);
// The Great river across the start square, kept apart from the rivers' index for the start river (M-2191).
const start = waters.start;
drawLines(
	Float64Array.from(
		start
			.slice(1)
			.flatMap(([x, y], k) => [...(start[k] as [number, number]), x, y]),
	),
	[52, 120, 176],
);
// The roads, in brown, with their length, their steepest grade and how many of their ends stand at the shore.
const roads = waters.roads.segments;
drawLines(roads, [120, 78, 40]);
let roadMetres = 0;
let steepest = 0;
let atShore = 0;
const endAt = new Map<string, number>();
for (let k = 0; k < roads.length / 4; k++) {
	const ax = roads[k * 4] as number;
	const ay = roads[k * 4 + 1] as number;
	const bx = roads[k * 4 + 2] as number;
	const by = roads[k * 4 + 3] as number;
	const length = Math.hypot(bx - ax, by - ay);
	roadMetres += length;
	if (length > 20)
		steepest = Math.max(
			steepest,
			Math.abs(coarseHeightAt(seed, bx, by) - coarseHeightAt(seed, ax, ay)) /
				length,
		);
	for (const [x, y] of [
		[ax, ay],
		[bx, by],
	] as const) {
		const key = `${Math.round(x)},${Math.round(y)}`;
		endAt.set(key, (endAt.get(key) ?? 0) + 1);
	}
}
for (const [key, count] of endAt) {
	const [x, y] = key.split(",").map(Number) as [number, number];
	if (count === 1 && coarseHeightAt(seed, x, y) < seaLevel + 3) atShore++;
}
console.log(
	`CHECK seed ${seed}: roads ${(roadMetres / 1000).toFixed(0)} km, steepest segment grade ${(steepest * 100).toFixed(0)} percent, ${atShore} road ends at the shore`,
);
// The basin lakes: a disc of water at the level of each, with its numbers.
const lakes = basinLakes(seed);
for (const lake of lakes) {
	const cx = toColumn(lake.x);
	const cy = toRow(lake.y);
	const reach = (lake.radius / span) * width;
	for (let py = Math.floor(cy - reach); py <= Math.ceil(cy + reach); py++)
		for (let px = Math.floor(cx - reach); px <= Math.ceil(cx + reach); px++) {
			if (px < 0 || py < 0 || px >= width || py >= height) continue;
			if ((px - cx) ** 2 + (py - cy) ** 2 > reach * reach) continue;
			const at = py * (width * 3 + 1) + 1 + px * 3;
			pixels[at] = 30;
			pixels[at + 1] = 78;
			pixels[at + 2] = 120;
		}
	console.log(
		`CHECK seed ${seed} lake at ${lake.x.toFixed(0)},${lake.y.toFixed(0)}: radius ${lake.radius.toFixed(0)} m, level ${lake.level.toFixed(1)} m, ${(lake.level - coarseHeightAt(seed, lake.x, lake.y)).toFixed(1)} m over its middle`,
	);
}
console.log(`CHECK seed ${seed}: ${lakes.length} basin lakes`);
const beds = riverBeds(seed);
let falling = 0;
for (const line of beds.lines) {
	let ok = true;
	for (let k = line.first; k < line.first + line.count; k++)
		if (
			(beds.end[k] as number) > (beds.start[k] as number) + 1e-6 &&
			k >= line.first + line.divide
		)
			ok = false;
	if (ok) falling++;
}
console.log(
	`CHECK seed ${seed}: ${beds.lines.length} river lines, ${falling} with a bed that never rises after its divide`,
);
let allLand = true;
for (const place of places) {
	const land = islandLand(seed, place.x, place.y);
	if (land < 1) allLand = false;
	const cx = Math.round(((place.x - planMinX) / span) * width);
	const cy = Math.round(((planMinY + span - place.y) / span) * height);
	for (let dy = -3; dy <= 3; dy++)
		for (let dx = -3; dx <= 3; dx++) {
			const px = cx + dx;
			const py = cy + dy;
			if (px < 0 || py < 0 || px >= width || py >= height) continue;
			const at = py * (width * 3 + 1) + 1 + px * 3;
			const ring = Math.abs(dx) === 3 || Math.abs(dy) === 3;
			pixels[at] = ring ? 40 : 250;
			pixels[at + 1] = ring ? 30 : 240;
			pixels[at + 2] = ring ? 25 : 214;
		}
}
const table = new Uint32Array(256).map((_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});
const crc = (data: Buffer) => {
	let c = 0xffffffff;
	for (const byte of data) c = (table[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
	const head = Buffer.alloc(8);
	head.writeUInt32BE(data.length, 0);
	head.write(type, 4, "ascii");
	const tail = Buffer.alloc(4);
	tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
	return Buffer.concat([head, data, tail]);
};
const header = Buffer.alloc(13);
header.writeUInt32BE(width, 0);
header.writeUInt32BE(height, 4);
header[8] = 8;
header[9] = 2;
writeFileSync(
	out,
	Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(pixels)),
		chunk("IEND", Buffer.alloc(0)),
	]),
);
const cell = span / width;
console.log(
	`CHECK seed ${seed}: land ${((100 * landCells) / (width * height)).toFixed(1)} percent, coast ${((coast * cell) / 1000).toFixed(0)} km, every place on land ${allLand}, biome shares lanternfell/saltmeadow/ochre/thistlewake ${share.map((n) => `${((100 * n) / landCells).toFixed(0)}%`).join("/")}`,
);
