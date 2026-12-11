// Measures how steep the plan roads are on the generated ground of Lanternfell, and proves the other biomes did not move:
// the share of road steps (32 m along the road, read from real 2 m tiles) steeper than 14 and 20 degrees, the share of
// road pieces (about 256 m) that hold at least one such step, the steepest step, the cost of a tile that a road crosses,
// and a hash of the heights of sample tiles of the other biomes.
//
//   node tools/road-slope.mjs [--seeds 7,11,1234]
//
// Every measure is printed with the CHECK prefix. It computes only: run it on a worker host, never on a workstation.
import { createServer } from "vite";

const argument = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`);
	return at >= 0 ? process.argv[at + 1] : fallback;
};
const seeds = argument("seeds", "7,11,1234").split(",").map(Number);
const line = (text) => console.log(`CHECK ${text}`);

const server = await createServer({
	configFile: false,
	logLevel: "error",
	server: { middlewareMode: true },
	appType: "custom",
});
const field = await server.ssrLoadModule("/src/sim/world/tile-field.ts");
const plan = await server.ssrLoadModule("/src/sim/world/world-plan.ts");
const coarse = await server.ssrLoadModule("/src/sim/world/coarse-field.ts");
const lines = await server.ssrLoadModule("/src/sim/world/polylines.ts");

const range = { min: -160, max: 1400 };
const metres = (raw) => range.min + (raw / 65535) * (range.max - range.min);
const size = 1024;
const grid = field.tileGrid;
const cell = size / (grid - 1);
const lanternIndex = plan.biomeIds.indexOf("lanternfell");
const stepLength = 32;
const tan14 = Math.tan((14 * Math.PI) / 180);
const tan20 = Math.tan((20 * Math.PI) / 180);

const tiles = new Map();
function tile(seed, tx, ty, costs) {
	const key = `${seed},${tx},${ty}`;
	let got = tiles.get(key);
	if (!got) {
		const started = performance.now();
		got = field.generateTile(seed, tx, ty, 2).heights;
		costs?.push(performance.now() - started);
		tiles.set(key, got);
	}
	return got;
}

function heightAt(seed, x, y, costs) {
	const tx = Math.floor(x / size);
	const ty = Math.floor(y / size);
	const heights = tile(seed, tx, ty, costs);
	const fx = (x - tx * size) / cell;
	const fy = (y - ty * size) / cell;
	const column = Math.min(Math.floor(fx), grid - 2);
	const row = Math.min(Math.floor(fy), grid - 2);
	const ax = fx - column;
	const ay = fy - row;
	const at = row * grid + column;
	const top = metres(heights[at]) * (1 - ax) + metres(heights[at + 1]) * ax;
	const bottom =
		metres(heights[at + grid]) * (1 - ax) + metres(heights[at + grid + 1]) * ax;
	return top * (1 - ay) + bottom * ay;
}

const median = (values) => {
	const sorted = [...values].sort((a, b) => a - b);
	return sorted[Math.floor(sorted.length / 2)];
};
const hash = (heights) => {
	let value = 2166136261;
	for (let i = 0; i < heights.length; i++)
		value = Math.imul(value ^ heights[i], 16777619) >>> 0;
	return value.toString(16);
};

for (const seed of seeds) {
	const costs = [];
	const roads = lines.waterways(seed).roads.segments;
	let steps = 0;
	let over14 = 0;
	let over20 = 0;
	let pieces = 0;
	let piecesOver20 = 0;
	let steepest = 0;
	for (let k = 0; k < roads.length / 4; k++) {
		const ax = roads[k * 4];
		const ay = roads[k * 4 + 1];
		const bx = roads[k * 4 + 2];
		const by = roads[k * 4 + 3];
		const weight = (x, y) => coarse.biomeWeightsAt(seed, x, y)[lanternIndex];
		if (weight(ax, ay) < 0.9 || weight(bx, by) < 0.9) continue;
		const run = Math.hypot(bx - ax, by - ay);
		const count = Math.max(1, Math.floor(run / 8) - 4);
		let worst = 0;
		for (let i = 0; i < count; i++) {
			const t0 = (i * 8) / run;
			const t1 = (i * 8 + stepLength) / run;
			const x0 = ax + (bx - ax) * t0;
			const y0 = ay + (by - ay) * t0;
			const x1 = ax + (bx - ax) * t1;
			const y1 = ay + (by - ay) * t1;
			const rise = Math.abs(
				heightAt(seed, x1, y1, costs) - heightAt(seed, x0, y0, costs),
			);
			const slope = rise / stepLength;
			steps++;
			if (slope > tan14) over14++;
			if (slope > tan20) over20++;
			worst = Math.max(worst, slope);
		}
		pieces++;
		if (worst > tan20) piecesOver20++;
		steepest = Math.max(steepest, worst);
	}
	line(
		`seed ${seed} roads in Lanternfell: ${pieces} pieces, ${steps} steps | steps over 14 deg ${((100 * over14) / Math.max(steps, 1)).toFixed(1)} percent, over 20 deg ${((100 * over20) / Math.max(steps, 1)).toFixed(1)} percent | pieces with a step over 20 deg ${((100 * piecesOver20) / Math.max(pieces, 1)).toFixed(1)} percent | steepest ${((Math.atan(steepest) * 180) / Math.PI).toFixed(1)} deg | tile cost median ${median(costs).toFixed(0)} ms (${costs.length} tiles)`,
	);
	tiles.clear();
}

// The other biomes must not move: a hash of the 2 m heights of sample tiles well inside each of them.
const others = {
	thistlewake: [
		[5, -4],
		[6, 0],
		[-6, -6],
	],
	"ochre-steps": [
		[10, -3],
		[13, -2],
	],
	saltmeadow: [
		[-8, -3],
		[-6, 2],
	],
};
for (const seed of seeds.slice(0, 1))
	for (const [name, list] of Object.entries(others))
		for (const [tx, ty] of list) {
			const made = field.generateTile(seed, tx, ty, 2).heights;
			line(
				`other ${name} seed ${seed} tile ${tx},${ty} heights hash ${hash(made)}`,
			);
		}
await server.close();
