/**
 * How much of the sea floor shows sand and gravel: `npx tsx tools/seabed-share.ts <seed>...`. The 16 m tiles of every
 * second tile of the plan that holds both land and ground under the sea level (the shores); a pebble layer weight above
 * 127 (half) counts as sand and gravel. One CHECK line per seed with that share over all the ground under the sea level,
 * over the shallows (the first 6 m under it) and over the land, and the time the tiles took.
 */
import { seaLevel } from "../src/sim/world/island";
import { generateTile } from "../src/sim/world/tile-field";

/** The heights of a tile are encoded over -160..1400 m on 16 bits (tile-field.ts `encodeHeight`). */
const decode = (value: number) => -160 + (value * 1560) / 65535;

for (const seed of process.argv.slice(2).map(Number)) {
	const under = { all: 0, pebble: 0 };
	const shallow = { all: 0, pebble: 0 };
	const land = { all: 0, pebble: 0 };
	let tiles = 0;
	let took = 0;
	for (let tx = -9; tx < 22; tx += 2)
		for (let ty = -15; ty < 15; ty += 2) {
			const started = performance.now();
			const tile = generateTile(seed, tx, ty, 16);
			took += performance.now() - started;
			let wet = 0;
			let dry = 0;
			for (const value of tile.heights)
				if (decode(value) < seaLevel) wet++;
				else dry++;
			if (wet === 0 || dry === 0) continue;
			tiles++;
			tile.heights.forEach((value, at) => {
				const height = decode(value);
				const pebble = (tile.pixels[at * 4 + 2] as number) > 127 ? 1 : 0;
				const into =
					height >= seaLevel ? land : height >= seaLevel - 6 ? shallow : under;
				into.all++;
				into.pebble += pebble;
				if (into === shallow) {
					under.all++;
					under.pebble += pebble;
				}
			});
		}
	const share = ({ all, pebble }: { all: number; pebble: number }) =>
		`${((100 * pebble) / Math.max(all, 1)).toFixed(1)}%`;
	console.log(
		`CHECK seabed seed ${seed}: pebble over half under the sea ${share(under)}, in the first 6 m ${share(shallow)}, on land ${share(land)}, over ${tiles} shore tiles; ${(took / 1000).toFixed(1)} s for all ${16 * 15} tiles`,
	);
}
