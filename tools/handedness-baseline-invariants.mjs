import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
export const source = (path) => readFileSync(new URL(path, root), "utf8");
export function rounded(value) {
	if (!Number.isFinite(value))
		throw new Error(`Invalid baseline value: ${value}`);
	return Number(value.toFixed(6)) || 0;
}
const noop = () => {};

export const skyTimes = [
	{ hour: 6, sunBearing: "east", moonBearing: "west" },
	{ hour: 12, sunBearing: "south", moonBearing: "north" },
	{ hour: 18, sunBearing: "west", moonBearing: "east" },
];

export function matches(text, pattern, count = 1) {
	const found = Array.from(text.matchAll(pattern), (match) => match[1]);
	if (found.length !== count)
		throw new Error(
			`Expected ${count} matches for ${pattern}, found ${found.length}`,
		);
	return found;
}

// Each selector reads the literal expectation in its existing terrain test.
function terrainPins() {
	const world = (name) => source(`src/sim/world/${name}.scenario.test.ts`);
	const equal = (text, count) =>
		matches(text, /\.toBe\((\d{6,})\)/g, count).map(Number);
	const pairs = (text, count) =>
		matches(text, /(?:heights|pixels): (\d{6,})/g, count).map(Number);
	const studio = source("src/app/world-tiles.scenario.test.ts");
	const tile = world("tile-field");
	const coarse = world("coarse-field");
	const history = matches(tile, /const before: .*? = \[([\s\S]*?)\];/g)[0];
	return {
		studioFullTile_7_8_0_heightsGround: equal(studio, 2),
		studioEastWestSeam_7_8_0_to_9_0_samples: Number(
			matches(studio, /fixed\.east\.heights\)\.toHaveLength\((\d+)\)/g)[0],
		),
		fullTile_7_8_0_heightsPixels: equal(tile, 2),
		coarseTile_7_14_minus9_heightsPixels: pairs(tile.split("type Tile")[0], 2),
		legacyTileRows_tx_ty_heightsPixels: Array.from(
			history.matchAll(/\[(-?\d+), (-?\d+), (\d+), (\d+)\]/g),
			(row) => row.slice(1).map(Number),
		),
		ochreTile_7_8_minus10_heightsPixels: pairs(
			tile.split('test("an Ochre Steps ravine tile')[1],
			2,
		),
		riverTile_7_2_5_heightsPixels: pairs(world("polylines"), 2),
		lanternfellLakeTownHighland_heightsPixels: pairs(world("biome-lantern"), 6),
		saltmeadowLagoonPanEdge_heightsPixels: pairs(world("biome-saltmeadow"), 6),
		coarseField_7_32_heightsWeights: matches(
			coarse,
			/const PINNED_\w+ = (\d+);/g,
			2,
		).map(Number),
		determinismHashAndHeightSamples: equal(world("determinism"), 3),
	};
}

export function withGlobals(values, run) {
	const originals = Object.keys(values).map((key) => [
		key,
		Object.getOwnPropertyDescriptor(globalThis, key),
	]);
	try {
		for (const [key, value] of Object.entries(values))
			Object.defineProperty(globalThis, key, { configurable: true, value });
		return run();
	} finally {
		for (const [key, descriptor] of originals) {
			if (descriptor) Object.defineProperty(globalThis, key, descriptor);
			else Reflect.deleteProperty(globalThis, key);
		}
	}
}

async function saveReplays(load) {
	const { readSave, writeSave } = await load("app/ford-save");
	const { fieldOrders } = await load("sim/field-orders");
	const { seededRandom } = await load("sim/random");
	const { FIELD_STEP_MS } = await load("sim/game-clock");
	const legacy = JSON.parse(source("src/app/save-v10.fixture.json"));
	// The v10 file is the only checked-in save fixture. Pin a native v11 input with a camera and pending move.
	const current = {
		version: 11,
		scene: "region",
		region: "thistlewake",
		worldSeed: 1234,
		day: 3,
		hour: 16,
		selected: 0,
		camera: {
			x: 1027,
			y: 1041,
			yaw: 0.7,
			pitch: 0.5,
			zoom: 30,
			free: true,
			attached: false,
		},
		company: [
			{
				character: null,
				position: { x: 1041, y: 1027 },
				heading: -0.75,
				orders: {
					gait: "walk",
					task: "move",
					goals: [{ order: "move", point: { x: 1053, y: 1031 } }],
					wood: 0,
				},
			},
			{ character: null, position: { x: 1043, y: 1029 }, heading: 1.25 },
		],
	};
	const seconds = 60;
	const seed = 1234;
	const replays = [legacy, current].map((fixture) => {
		const storage = new Map([["kinfall.save", JSON.stringify(fixture)]]);
		return withGlobals(
			{
				localStorage: {
					getItem: (key) => storage.get(key) ?? null,
					setItem: (key, value) => storage.set(key, value),
				},
			},
			() => {
				const loaded = readSave("legacy");
				if (!loaded || !writeSave(loaded, loaded.region))
					throw new Error(
						`Could not round-trip the v${fixture.version} fixture`,
					);
				const save = readSave();
				if (!save || JSON.stringify(save) !== JSON.stringify(loaded))
					throw new Error(
						`The v${fixture.version} fixture changed while round-tripping`,
					);

				const company = save.company.map(() => fieldOrders());
				const random = seededRandom(seed);
				let places = save.company.map(({ position, heading }) => ({
					position,
					heading,
				}));
				const poses = () =>
					places.map(({ position, heading }) => [
						rounded(position.x),
						rounded(position.y),
						rounded(heading),
					]);
				const initial = poses();
				const hash = createHash("sha256");
				hash.update(
					JSON.stringify([
						save.worldSeed,
						save.selected,
						save.moved ?? false,
						save.camera,
						initial,
					]),
				);
				company.forEach((orders, index) => {
					const member = save.company[index];
					if (member.orders) orders.restore(member.orders);
					// A repeated set of asymmetric plan-space routes keeps every member moving throughout the replay.
					for (let waypoint = 0; waypoint < 4; waypoint++) {
						const { x, y } = member.position;
						orders.add(
							{ x: x + (random() - 0.5) * 180, y: y + (random() - 0.5) * 180 },
							"move",
							true,
						);
					}
				});
				for (
					let elapsed = FIELD_STEP_MS;
					elapsed <= seconds * 1000;
					elapsed += FIELD_STEP_MS
				) {
					places = company.map((orders, index) => {
						const { position, heading } = places[index];
						const next = orders.advance(
							FIELD_STEP_MS,
							position,
							() => true,
							noop,
						);
						return { position: next.point, heading: next.heading ?? heading };
					});
					hash.update(JSON.stringify(poses()));
				}
				const final = {
					...save,
					company: save.company.map((member, index) => ({
						...member,
						...places[index],
						orders: company[index].snapshot(),
					})),
				};
				if (!writeSave(final, final.region))
					throw new Error(
						`Could not save the replayed v${fixture.version} fixture`,
					);
				const reloaded = readSave();
				const reloadedPoses = reloaded?.company.map(({ position, heading }) => [
					rounded(position.x),
					rounded(position.y),
					rounded(heading),
				]);
				if (JSON.stringify(reloadedPoses) !== JSON.stringify(poses()))
					throw new Error(
						`The v${fixture.version} replay changed poses on reload`,
					);
				hash.update(
					JSON.stringify(reloaded?.company.map(({ orders }) => orders)),
				);
				return {
					version: fixture.version,
					initial,
					final: poses(),
					sha256: hash.digest("hex"),
				};
			},
		);
	});
	return {
		seed,
		seconds,
		tickMs: FIELD_STEP_MS,
		columns: ["planX", "planY", "headingRad"],
		replays,
	};
}

async function skyAndWind(load) {
	const { skyBodies } = await load("render/ford-light");
	const { gustAt, gustSpeed } = await load("render/world-wind");
	const wind = { direction: Math.PI / 6, strength: 0.6 };
	// The spatial gradient on the rising side of the gust wave points along the advancing front.
	const step = 0.001;
	const sample = (x, y) => gustAt(x, y, 0, wind);
	const dx = sample(4 + step, 0) - sample(4 - step, 0);
	const dy = sample(4, step) - sample(4, -step);
	const length = Math.hypot(dx, dy);
	if (!length) throw new Error("The wind probe needs a nonzero gust gradient");
	const planWind = {
		input: { directionRad: rounded(wind.direction), strength: wind.strength },
		unitDirection: [rounded(dx / length), rounded(dy / length)],
		displacementMetresPerGameMinute: [
			rounded((dx * gustSpeed) / length),
			rounded((dy * gustSpeed) / length),
		],
	};
	return { planWind, sky: skyTimes.map(({ hour }) => skyBodies(hour)) };
}

export async function invariants(load) {
	const { planWind, sky } = await skyAndWind(load);
	return {
		terrainPins: terrainPins(),
		saveReplay: await saveReplays(load),
		planWind,
		skyWorldXYZ: Object.fromEntries(
			sky.map(({ sun, moon }, index) => [
				skyTimes[index].hour,
				{
					sun: sun.toward.asArray().map(rounded),
					moon: moon.toward.asArray().map(rounded),
				},
			]),
		),
	};
}
