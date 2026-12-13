/**
 * The road and river beds against the ground beside them (M-2210): `npx tsx tools/road-profile.ts <seed> [what]`,
 * `what` being `road` (default) or `river`. Along the first `lines` stretches of `stretch` metres of the kind, one
 * station every 8 m reads the 2 m tile heights across the line. The natural ground at a station is the straight
 * line between the heights `far` metres to either side; the cut or fill is the height on the line minus it, and the
 * lip the highest rise of the ground between 4 and 40 m out over that same line. Prints the spread of both and the
 * cross-sections of three stations of the worst stretch.
 */
import { waterways } from "../src/sim/world/polylines";
import { generateTile } from "../src/sim/world/tile-field";

const seed = Number(process.argv[2] ?? 7) >>> 0;
const what = process.argv[3] === "river" ? "river" : "road";
const tileSize = 1024;
const spacing = 2;
const grid = tileSize / spacing + 1;
const far = 50;
const stretch = 400;
const lines = 6;
const tiles = new Map<string, Uint16Array>();

function ground(x: number, y: number): number {
	const tx = Math.floor(x / tileSize);
	const ty = Math.floor(y / tileSize);
	const key = `${tx},${ty}`;
	let heights = tiles.get(key);
	if (!heights) {
		heights = generateTile(seed, tx, ty, spacing).heights;
		tiles.set(key, heights);
	}
	const column = Math.round((x - tx * tileSize) / spacing);
	const row = Math.round((y - ty * tileSize) / spacing);
	return -160 + ((heights[row * grid + column] as number) / 65535) * 1560;
}

const waters = waterways(seed);
const segments = (what === "road" ? waters.roads : waters.rivers).segments;
// Stretches spread over the lines: every `gap` segments, walking `stretch` metres along the joined segments.
const count = segments.length / 4;
const gap = Math.floor(count / lines);
const rows: { cut: number; lip: number }[] = [];
let worst = { lip: -1, at: 0, sections: [] as string[] };
for (let line = 0; line < lines; line++) {
	let segment = line * gap + Math.floor(gap / 2);
	let walked = 0;
	let into = 0;
	const sections: string[] = [];
	let stretchLip = 0;
	const first = segment;
	while (walked < stretch && segment < count) {
		const at = segment * 4;
		const ax = segments[at] as number;
		const ay = segments[at + 1] as number;
		const dx = (segments[at + 2] as number) - ax;
		const dy = (segments[at + 3] as number) - ay;
		const length = Math.hypot(dx, dy);
		if (length === 0 || into > length) {
			into -= length;
			segment++;
			continue;
		}
		const x = ax + (dx * into) / length;
		const y = ay + (dy * into) / length;
		const nx = -dy / length;
		const ny = dx / length;
		const across = (offset: number) => ground(x + nx * offset, y + ny * offset);
		const left = across(-far);
		const right = across(far);
		const natural = (offset: number) =>
			left + ((right - left) * (offset + far)) / (2 * far);
		const cut = across(0) - natural(0);
		let lip = Number.NEGATIVE_INFINITY;
		for (let offset = 4; offset <= 40; offset += 2)
			for (const side of [-1, 1])
				lip = Math.max(lip, across(side * offset) - natural(side * offset));
		rows.push({ cut, lip });
		stretchLip = Math.max(stretchLip, lip);
		if (sections.length < 3 && Math.round(walked) % 128 === 0)
			sections.push(
				`${Math.round(x)},${Math.round(y)}: ${[
					-40, -24, -16, -10, -6, -3, 0, 3, 6, 10, 16, 24, 40,
				]
					.map((offset) => (across(offset) - natural(offset)).toFixed(1))
					.join(" ")}`,
			);
		walked += 8;
		into += 8;
	}
	if (stretchLip > worst.lip) worst = { lip: stretchLip, at: first, sections };
}
const sorted = (values: number[]) => values.sort((a, b) => a - b);
const cuts = sorted(rows.map((row) => row.cut));
const lips = sorted(rows.map((row) => row.lip));
const at = (values: number[], share: number) =>
	(
		values[Math.min(values.length - 1, Math.floor(values.length * share))] ?? 0
	).toFixed(1);
console.log(
	`CHECK ${what} profile seed ${seed}: ${rows.length} stations; cut/fill (bed minus the line 50 m to either side) p5 ${at(cuts, 0.05)} median ${at(cuts, 0.5)} p95 ${at(cuts, 0.95)} m, min ${cuts[0]?.toFixed(1)} max ${cuts.at(-1)?.toFixed(1)}; lip 4-40 m out p50 ${at(lips, 0.5)} p95 ${at(lips, 0.95)} max ${lips.at(-1)?.toFixed(1)} m`,
);
console.log(
	`CHECK ${what} sections seed ${seed} (worst stretch, metres over the line at -40 -24 -16 -10 -6 -3 0 3 6 10 16 24 40 m):\n  ${worst.sections.join("\n  ")}`,
);
