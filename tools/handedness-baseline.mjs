import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Logger } from "@babylonjs/core/Misc/logger.js";
import { Scene } from "@babylonjs/core/scene.js";
import { createServer } from "vite";
import {
	invariants,
	matches,
	rounded,
	skyTimes,
	source,
	withGlobals,
} from "./handedness-baseline-invariants.mjs";

const root = new URL("../", import.meta.url);
const referencePath = "tools/reference/handedness-baseline.json";
const reference = new URL(referencePath, root);
const check = (line) => console.log(`CHECK ${line}`);
const radians = Math.PI / 180;
const bearings = { north: 0, east: 90, south: 180, west: -90 };
const viewport = { width: 1000, height: 800 };
const focus = { x: 512, y: 512 };
const datum = 1.15;
const projectionPoints = [
	"focus",
	"east",
	"north",
	"ahead",
	"behind",
	"left",
	"right",
];
const noop = () => {};

async function withVite(measure) {
	const vite = await createServer({
		root: fileURLToPath(root),
		configFile: false,
		logLevel: "silent",
		appType: "custom",
		server: { middlewareMode: true, hmr: false, watch: null },
	});
	try {
		return await measure((path) => vite.ssrLoadModule(`/src/${path}.ts`));
	} finally {
		await vite.close();
	}
}

export const measureInvariants = () => withVite(invariants);

function applyCameraKey(
	rig,
	code,
	bindings,
	{ bindFordInput, driveFieldCamera },
) {
	const window = new EventTarget();
	withGlobals({ window, HTMLElement: class {} }, () => {
		bindFordInput(
			new EventTarget(),
			(action) => driveFieldCamera(rig, action, viewport.height, () => focus),
			noop,
			bindings,
		);
		window.dispatchEvent(
			Object.assign(new Event("keydown", { cancelable: true }), {
				code,
				key: code,
			}),
		);
	});
}

function measureField(
	engine,
	rig,
	fieldPicking,
	skyBodiesByHour,
	pressKey,
	bindings,
) {
	const region = source("src/render/region-scene.ts");
	const scene = new Scene(engine);
	scene.useRightHandedSystem =
		matches(region, /scene\.useRightHandedSystem = (true|false);/g)[0] ===
		"true";
	const camera = new FreeCamera("region-camera", Vector3.Zero(), scene);
	camera.minZ = Number(matches(region, /camera\.minZ = ([\d.]+);/g)[0]);
	camera.maxZ = Number(matches(region, /camera\.maxZ = ([\d.]+);/g)[0]);
	camera.fov = Number(matches(region, /const fieldOfView = ([\d.]+);/g)[0]);
	const pick = fieldPicking(
		{ clientWidth: viewport.width, clientHeight: viewport.height },
		scene,
		camera,
	);

	function setView({ target, distance, pitch, yaw }) {
		const centre = new Vector3(target.x, datum, target.y);
		const reach = Math.cos(pitch) * distance;
		camera.position.set(
			centre.x - reach * Math.sin(yaw),
			centre.y + Math.sin(pitch) * distance,
			centre.z - reach * Math.cos(yaw),
		);
		camera.setTarget(centre);
		scene.setTransformMatrix(
			camera.getViewMatrix(),
			camera.getProjectionMatrix(),
		);
	}

	function projectPlan({ target, yaw }) {
		const ahead = [Math.sin(yaw) * 100, Math.cos(yaw) * 100];
		const right = [ahead[1], -ahead[0]];
		const points = {
			focus: [0, 0],
			east: [100, 0],
			north: [0, 100],
			ahead,
			behind: ahead.map((n) => -n),
			left: right.map((n) => -n),
			right,
		};
		return Object.fromEntries(
			Object.entries(points).map(([name, [dx, dy]]) => {
				const point = new Vector3(target.x + dx, datum, target.y + dy);
				const screen = pick.project(point);
				const ray = pick.ray(screen);
				const hit = ray.origin.add(
					ray.direction.scale((datum - ray.origin.y) / ray.direction.y),
				);
				return [
					name,
					[
						rounded(screen.x),
						rounded(screen.y),
						rounded(Vector3.Distance(hit, point)),
					],
				];
			}),
		);
	}

	const projections = {};
	const cameraKeys = {};
	for (const mode of ["free", "overview"]) {
		const overview = mode === "overview";
		for (const [bearing, yawDegrees] of Object.entries(bearings)) {
			const yaw = yawDegrees * radians;
			for (const pitchDegrees of [25, 60]) {
				const view = rig(yaw, overview, pitchDegrees).update(0);
				// The native overview always uses 80 degrees. Override only its projection pitch here.
				view.pitch = pitchDegrees * radians;
				setView(view);
				projections[`${mode} ${bearing} ${pitchDegrees}`] = projectPlan(view);
			}
			cameraKeys[`${mode} ${bearing}`] = Object.fromEntries(
				Object.entries({
					up: "ArrowUp",
					down: "ArrowDown",
					left: "ArrowLeft",
					right: "ArrowRight",
					turnLeft: bindings.turnLeft,
					turnRight: bindings.turnRight,
				}).map(([name, code]) => {
					const testRig = rig(yaw, overview, 25);
					const before = testRig.update(0);
					pressKey(testRig, code);
					const after = testRig.update(50);
					return [
						name,
						[
							rounded(after.target.x - before.target.x),
							rounded(after.target.y - before.target.y),
							rounded(after.yaw - before.yaw),
						],
					];
				}),
			);
		}
	}
	const native = rig(0, true, 25).update(0);
	setView(native);
	projections["overview north 80 (document probe)"] = projectPlan(native);

	const skyScreenX = Object.fromEntries(
		skyTimes.map(({ hour, sunBearing, moonBearing }) => {
			const project = (body, bearing) => {
				const view = rig(bearings[bearing] * radians, false, 25).update(0);
				setView(view);
				const exact = skyBodiesByHour[hour][body];
				return rounded(pick.project(exact.toward.scale(camera.maxZ * 0.97)).x);
			};
			return [hour, [project("sun", sunBearing), project("moon", moonBearing)]];
		}),
	);
	return {
		rightHanded: scene.useRightHandedSystem,
		projections,
		cameraKeys,
		skyScreenX,
	};
}

function compassRotations(mountRegionHud) {
	// Minimal element methods for mounting and updating the real HUD in Node.
	const needles = [];
	function makeElement() {
		const item = {
			classList: {
				add(name) {
					if (name === "kf-hud-needle") needles.push(item);
				},
				toggle: noop,
			},
			style: { setProperty: noop },
			dataset: {},
			append: noop,
			prepend: noop,
			after: noop,
			replaceChildren: noop,
			setAttribute: noop,
			addEventListener: noop,
			createTHead: makeElement,
			createTBody: makeElement,
			insertRow: makeElement,
			insertCell: makeElement,
			getContext: () => null,
		};
		return item;
	}
	return withGlobals(
		{
			document: {
				createElement: makeElement,
				createElementNS: makeElement,
				body: makeElement(),
			},
			window: new EventTarget(),
		},
		() =>
			Object.fromEntries(
				[0, 90, -90, 180].map((degrees) => {
					const hud = mountRegionHud(
						makeElement(),
						{ formatMessage: (key) => key },
						undefined,
						{
							speed: noop,
							pause: noop,
							attach: noop,
							centre: noop,
							north: noop,
							menu: noop,
							map: noop,
							stance: noop,
							combatStance: noop,
							ground: noop,
							select: noop,
							pick: noop,
							go: noop,
							interact: noop,
							picture: noop,
						},
					);
					hud.update({
						speed: 1,
						selection: { count: 0, feminine: false },
						attached: false,
						aiming: false,
						stance: "walk",
						binding: "",
						yaw: degrees * radians,
						stats: { mind: "steady", health: 100, task: "idle", gait: "walk" },
						needs: { hunger: 100, fatigue: 0, morale: 100 },
						roster: [],
					});
					const css = needles.at(-1)?.style.rotate;
					if (!css?.endsWith("rad"))
						throw new Error(`No compass rotation at yaw ${degrees}`);
					return [degrees, rounded(Number.parseFloat(css))];
				}),
			),
	);
}

async function presentation(load, engine) {
	const { createFordCamera } = await load("render/ford-camera");
	const { fieldPicking } = await load("render/field-picking");
	const { skyBodies } = await load("render/ford-light");
	const { mountRegionHud } = await load("ui/region-hud");
	const { loadSettings } = await load("ui/settings");
	const input = await load("app/ford-input");
	const bindings = withGlobals(
		{ localStorage: { getItem: () => null } },
		() => loadSettings("en").keys,
	);
	const { places } = await load("sim/world/world-plan");
	const { toScreen, toPlan, panBy } = await load("app/world-map-view");
	const { toPixels } = await load("app/world-map");

	const rig = (yaw, overview, pitch) => {
		const camera = createFordCamera(focus, 1024, true);
		camera.restore({ yaw, pitch: pitch * radians, zoom: 120 });
		if (overview) camera.toggleOverview(focus, 400);
		return camera;
	};
	const field = measureField(
		engine,
		rig,
		fieldPicking,
		Object.fromEntries(skyTimes.map(({ hour }) => [hour, skyBodies(hour)])),
		(camera, code) => applyCameraKey(camera, code, bindings, input),
		bindings,
	);
	const compassRadByYawDegrees = compassRotations(mountRegionHud);
	const view = { x: 6144, y: 0, metresPerPixel: 32 };
	const landmarks = Object.fromEntries(
		["thistlewake-ford", "furrow-market", "lanternfell"].map((id) => {
			const point = places.find((place) => place.id === id);
			if (!point) throw new Error(`Missing Broad landmark ${id}`);
			const { x, y } = toScreen(view, viewport, point.x, point.y);
			const plan = toPlan(view, viewport, x, y);
			return [
				id,
				[x, y, rounded(Math.hypot(plan.x - point.x, plan.y - point.y))],
			];
		}),
	);
	const dragPixels = [10, -25];
	const dragged = panBy({ ...view }, ...dragPixels, viewport);
	const studioView = { ...focus, scale: 1 };
	const studio = Object.fromEntries(
		Object.entries({
			focus,
			east: { x: focus.x + 100, y: focus.y },
			north: { x: focus.x, y: focus.y + 100 },
		}).map(([name, { x, y }]) => {
			const { px, py } = toPixels(studioView, x, y);
			return [name, [px, py]];
		}),
	);
	return {
		...field,
		compassRadByYawDegrees,
		broad: {
			view,
			landmarks,
			dragPixels,
			dragPlanDelta: [dragged.x - view.x, dragged.y - view.y],
		},
		studio,
	};
}

function expectedToFlip({ projections, cameraKeys, skyScreenX, broad }) {
	const mirrorX = (x, centre) => rounded(2 * centre - x);
	return {
		projectionScreenX: Object.fromEntries(
			Object.entries(projections).map(([view, points]) => [
				view,
				projectionPoints.map((point) =>
					mirrorX(points[point][0], points.focus[0]),
				),
			]),
		),
		horizontalKeyPlanDelta: Object.fromEntries(
			Object.entries(cameraKeys).map(([view, { left, right }]) => [
				view,
				{
					left: left.slice(0, 2).map((n) => rounded(-n)),
					right: right.slice(0, 2).map((n) => rounded(-n)),
				},
			]),
		),
		broadLandmarkPixels: Object.fromEntries(
			Object.entries(broad.landmarks).map(([name, [x, y]]) => [
				name,
				[mirrorX(x, viewport.width / 2), y],
			]),
		),
		broadDragPlanDelta: [-broad.dragPlanDelta[0], broad.dragPlanDelta[1]],
		skyScreenX: Object.fromEntries(
			skyTimes.map(({ hour, sunBearing, moonBearing }) => [
				hour,
				[sunBearing, moonBearing].map((bearing, index) =>
					mirrorX(
						skyScreenX[hour][index],
						projections[`free ${bearing} 25`].focus[0],
					),
				),
			]),
		),
	};
}

async function main() {
	Logger.LogLevels = Logger.NoneLogLevel;
	const engine = new NullEngine({
		renderWidth: viewport.width,
		renderHeight: viewport.height,
	});
	try {
		const baseline = await withVite(async (load) => {
			const unchanged = await invariants(load);
			const measured = await presentation(load, engine);
			return {
				setup: {
					viewport,
					focus,
					datum,
					freeDistance: 120,
					overviewDistance: 400,
					reducedMotion: true,
					cameraKeyMs: 50,
					skyTimes,
					projectionPoints,
					projectionColumns: ["screenX", "screenY", "rayErrorMetres"],
					cameraKeyColumns: ["planDeltaX", "planDeltaY", "yawDeltaRad"],
					broadLandmarkColumns: ["screenX", "screenY", "inverseErrorMetres"],
				},
				unchanged,
				measured,
				expectedToFlip: expectedToFlip(measured),
			};
		});
		const print = (path, value) => {
			if (value && typeof value === "object" && !Array.isArray(value))
				for (const [key, entry] of Object.entries(value))
					print(`${path}${key}.`, entry);
			else check(`${path.slice(0, -1)} ${JSON.stringify(value)}`);
		};
		print("", baseline);
		if (!process.argv.includes("--stdout")) {
			const biome = fileURLToPath(
				import.meta.resolve("@biomejs/biome/bin/biome"),
			);
			const json = execFileSync(
				process.execPath,
				[biome, "format", "--stdin-file-path", referencePath],
				{ cwd: root, input: JSON.stringify(baseline), encoding: "utf8" },
			);
			writeFileSync(reference, json);
			check(`wrote ${referencePath}`);
		}
	} finally {
		engine.dispose();
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
	await main().catch((error) => {
		for (const line of String(error.stack ?? error).split("\n")) check(line);
		process.exitCode = 1;
	});
