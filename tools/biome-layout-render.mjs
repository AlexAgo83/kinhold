// Renders the biome layout of several seeds side by side to one PNG (M-2241, docs/design/biome-layout.md): the first
// panel is today's layout of the first seed, then one ring per seed. North is up and east is right. Each panel shows
// the sea, the three outer biomes, Thistlewake's core, the start square and the plan's places. Every measure is printed
// with the CHECK prefix. It needs no browser and no GPU:
//   node tools/biome-layout-render.mjs [--seeds 11,1,4101,7922,15841] [--side 256] [--out captures]
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";
import { createServer } from "vite";

const argument = (name, fallback) => {
	const at = process.argv.indexOf(`--${name}`);
	return at >= 0 ? process.argv[at + 1] : fallback;
};
const seeds = argument("seeds", "11,1,4101,7922,15841").split(",").map(Number);
const side = Number(argument("side", "256"));
const out = argument("out", process.env.KINFALL_CAPTURE_DIR ?? "captures");
const line = (text) => console.log(`CHECK ${text}`);

const server = await createServer({
	configFile: false,
	logLevel: "error",
	server: { middlewareMode: true },
	appType: "custom",
});
const load = (path) => server.ssrLoadModule(path);
const layout = await load("/src/sim/world/biome-layout.ts");
const { islandLand } = await load("/src/sim/world/island.ts");
const { places, planMinX, planMinY } = await load(
	"/src/sim/world/world-plan.ts",
);
await server.close();

const extent = 32768;
/** Lanternfell, Saltmeadow, the Ochre Steps, Thistlewake: the weight order. */
const colours = [
	[58, 96, 74],
	[196, 188, 150],
	[186, 116, 62],
	[124, 160, 82],
];
const sea = [44, 72, 104];
const gap = 4;
const panels = [
	{
		name: `today (seed ${seeds[0]})`,
		seed: seeds[0],
		weights: (x, y) => layout.layoutWeights(seeds[0], x, y),
	},
	...seeds.map((seed) => {
		const ring = layout.ringOf(seed);
		return {
			name: `seed ${seed}`,
			seed,
			ring,
			weights: (x, y) => layout.ringWeights(ring, x, y),
		};
	}),
];
const width = panels.length * side + (panels.length - 1) * gap;
const pixels = Buffer.alloc((width * 4 + 1) * side);
const put = (px, py, [r, g, b]) => {
	if (px < 0 || py < 0 || px >= width || py >= side) return;
	const at = py * (width * 4 + 1) + 1 + px * 4;
	pixels[at] = r;
	pixels[at + 1] = g;
	pixels[at + 2] = b;
	pixels[at + 3] = 255;
};
for (let py = 0; py < side; py++)
	for (let px = 0; px < width; px++) put(px, py, [250, 248, 240]);

panels.forEach((panel, index) => {
	const left = index * (side + gap);
	const metres = extent / side;
	const counts = [0, 0, 0, 0];
	let landCells = 0;
	for (let py = 0; py < side; py++)
		for (let px = 0; px < side; px++) {
			const x = planMinX + (px + 0.5) * metres;
			// North up: the top row is the plan's largest y.
			const y = planMinY + extent - (py + 0.5) * metres;
			const weights = panel.weights(x, y);
			const biome = weights.indexOf(Math.max(...weights));
			const land = islandLand(panel.seed, x, y);
			if (land > 0.5) {
				counts[biome]++;
				landCells++;
			}
			const colour = colours[biome].map((c, k) =>
				Math.round(
					sea[k] + (c - sea[k]) * Math.min(1, Math.max(0, land * 2 - 0.5)),
				),
			);
			put(left + px, py, colour);
		}
	const toPixel = (x, y) => [
		left + Math.round((x - planMinX) / metres),
		Math.round((planMinY + extent - y) / metres),
	];
	// The start square, -2048 to 4096 m on both axes.
	const [x0, y0] = toPixel(-2048, 4096);
	const [x1, y1] = toPixel(4096, -2048);
	for (let px = x0; px <= x1; px++) {
		put(px, y0, [20, 20, 20]);
		put(px, y1, [20, 20, 20]);
	}
	for (let py = y0; py <= y1; py++) {
		put(x0, py, [20, 20, 20]);
		put(x1, py, [20, 20, 20]);
	}
	for (const place of places) {
		const [px, py] = toPixel(place.x, place.y);
		for (let dx = -1; dx <= 1; dx++)
			for (let dy = -1; dy <= 1; dy++) put(px + dx, py + dy, [250, 250, 250]);
	}
	const total = landCells;
	const shares = counts
		.map((count) => `${((100 * count) / total).toFixed(1)}%`)
		.join(" ");
	if (!panel.ring) {
		line(`biome-layout ${panel.name}: land shares L/S/O/T ${shares}`);
		return;
	}
	const { ring } = panel;
	const apart = layout.angleApart(
		layout.sectorMiddle(ring, "lanternfell"),
		layout.sectorMiddle(ring, "ochre-steps"),
	);
	const land = layout.ringLand(ring);
	const today = layout.ringLand(layout.todayRing, ring.seed);
	const ratios = layout.todayRing.order
		.map((biome) => (land[biome] / today[biome]).toFixed(3))
		.join(" ");
	line(
		`biome-layout ${panel.name}: west pinch ${ring.borders[0].toFixed(2)} order ${ring.order.join(",")} lanternfell-ochre apart ${apart.toFixed(2)} sector land vs today ${ratios} land shares L/S/O/T ${shares}`,
	);
});

const crcTable = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});
const crc = (data) => {
	let c = 0xffffffff;
	for (const byte of data) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
	const head = Buffer.alloc(8);
	head.writeUInt32BE(data.length, 0);
	head.write(type, 4, "ascii");
	const tail = Buffer.alloc(4);
	tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
	return Buffer.concat([head, data, tail]);
};
const header = Buffer.alloc(13);
header.writeUInt32BE(width, 0);
header.writeUInt32BE(side, 4);
header[8] = 8;
header[9] = 6;
mkdirSync(out, { recursive: true });
const file = resolve(out, "biome-layout-seeds.png");
writeFileSync(
	file,
	Buffer.concat([
		Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(pixels)),
		chunk("IEND", Buffer.alloc(0)),
	]),
);
line(`biome-layout wrote ${file} (${panels.length} panels, ${side} px each)`);
