import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Engine } from "@babylonjs/core/Engines/engine.js";
import { SceneInstrumentation } from "@babylonjs/core/Instrumentation/sceneInstrumentation.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Scene } from "@babylonjs/core/scene.js";
import { characterCount, createCrowd } from "./bench-crowd";
import { lightScene } from "./bench-light";
import { resources } from "./bench-resources";
import { heightAt, worldSize } from "./bench-terrain";
import { createTerrain } from "./terrain";

const presets = {
	[resources.low]: {
		radius: 2,
		vegetation: 100,
		skinDistance: 72,
		fogEnd: 210,
	},
	[resources.default]: {
		radius: 3,
		vegetation: 220,
		skinDistance: 80,
		fogEnd: 335,
	},
	[resources.high]: {
		radius: 4,
		vegetation: 360,
		skinDistance: 94,
		fogEnd: 460,
	},
};
const seed = 41_027;
const warmupMs = 4_000;
const measurementMs = 36_000;
const minimumSamples = 20;
const originGrid = 250;

type Frame = {
	ms: number;
	drawCalls: number;
	activeMeshes: number;
	characters: number;
	skinned: number;
	baked: number;
	streamedChunks: number;
};

type BenchState = { status: string; reason?: string; result?: object };

declare global {
	interface Window {
		kinfallRenderBench?: BenchState;
	}
}

export function percentile(values: number[], fraction: number): number {
	const sorted = values.slice().sort((a, b) => a - b);
	const middle = (sorted.length - 1) * fraction;
	const lo = sorted[Math.floor(middle)] ?? 0;
	const hi = sorted[Math.ceil(middle)] ?? 0;
	return Math.round((lo + (hi - lo) * (middle % 1)) * 100) / 100;
}

function reportFrames(frames: Frame[], context: object) {
	const summarize = (values: number[]) => {
		return {
			median: percentile(values, 0.5),
			min: Math.min(...values),
			max: Math.max(...values),
		};
	};
	return {
		...context,
		samples: frames.length,
		frameTimeMs: {
			median: percentile(
				frames.map(({ ms }) => ms),
				0.5,
			),
			p95: percentile(
				frames.map(({ ms }) => ms),
				0.95,
			),
		},
		drawCalls: summarize(frames.map((frame) => frame.drawCalls)),
		activeMeshes: summarize(frames.map((frame) => frame.activeMeshes)),
		characters: summarize(frames.map((frame) => frame.characters)),
		skinned: summarize(frames.map((frame) => frame.skinned)),
		baked: summarize(frames.map((frame) => frame.baked)),
		streamedChunks: summarize(frames.map((frame) => frame.streamedChunks)),
	};
}

export async function startBenchScene(
	canvas: HTMLCanvasElement,
	query: URLSearchParams,
) {
	const requested = query.get(resources.quality);
	const quality =
		requested === resources.low || requested === resources.high
			? requested
			: resources.default;
	const preset = presets[quality];
	const publish = (state: BenchState) => {
		window.kinfallRenderBench = state;
		if (state.result) console.info(JSON.stringify(state.result));
	};
	const refuse = (reason: string) =>
		publish({ status: resources.refused, reason });
	publish({ status: resources.loading });
	if (query.get(resources.pause) === resources.enabled) {
		refuse(resources.paused);
		return;
	}

	let engine: Engine | undefined;
	try {
		engine = new Engine(canvas, true);
		const renderEngine = engine;
		canvas.style.objectFit = resources.contain;
		if (renderEngine.webGLVersion < 2) throw new Error(resources.setupFailed);
		renderEngine.setSize(1280, 720, true);
		const renderer = renderEngine.getGlInfo().renderer;
		const gpuClass =
			!renderer || resources.maskedRenderer.test(renderer)
				? resources.unknown
				: resources.softwareRenderer.test(renderer)
					? resources.software
					: resources.hardware;
		const scene = new Scene(renderEngine);
		scene.useRightHandedSystem = true;
		const camera = new FreeCamera(resources.camera, Vector3.Zero(), scene);
		camera.minZ = 0.5;
		camera.maxZ = 1_500;
		camera.fov = 1.03;
		lightScene(scene, preset.fogEnd);
		const stream = createTerrain(
			scene,
			seed,
			preset.radius,
			preset.vegetation,
			worldSize,
			(x, z) => heightAt(x, z, seed),
		);
		const crowd = await createCrowd(scene, preset.skinDistance, seed);
		const instrumentation = new SceneInstrumentation(scene);
		const focus = Vector3.Zero();
		const placeScene = (progress: number, time: number) => {
			const x = 340 + 1_240 * progress;
			const z = 900 + 220 * Math.sin(progress * Math.PI * 2);
			const yaw = Math.atan2(
				1_240,
				Math.PI * 440 * Math.cos(progress * Math.PI * 2),
			);
			const originX = Math.floor(x / originGrid) * originGrid;
			const originZ = Math.floor(z / originGrid) * originGrid;
			const eyeX = x - Math.sin(yaw) * 53;
			const eyeZ = z - Math.cos(yaw) * 53;
			camera.position.set(
				eyeX - originX,
				heightAt(eyeX, eyeZ, seed) + 32,
				eyeZ - originZ,
			);
			focus.set(
				x - originX + Math.sin(yaw) * 28,
				heightAt(x, z, seed) + 1,
				z - originZ + Math.cos(yaw) * 28,
			);
			camera.setTarget(focus);
			crowd.update(x, z, yaw, originX, originZ, camera.position, time);
			return stream(x, z, originX, originZ);
		};
		placeScene(0, 0);
		await scene.whenReadyAsync();
		if (document.visibilityState !== resources.foreground) {
			refuse(resources.paused);
			renderEngine.dispose();
			return;
		}
		const frames: Frame[] = [];
		const started = performance.now();
		let previous = started;
		let measuring = true;
		const fail = (reason: string) => {
			if (!measuring) return;
			measuring = false;
			clearTimeout(watchdog);
			renderEngine.stopRenderLoop();
			refuse(reason);
		};
		const watchdog = window.setTimeout(
			() =>
				fail(frames.length ? resources.insufficientFrames : resources.paused),
			warmupMs + measurementMs + 30_000,
		);
		renderEngine.onContextLostObservable.add(() => fail(resources.contextLost));
		document.addEventListener(resources.visibilityChange, () => {
			if (document.visibilityState !== resources.foreground)
				fail(resources.paused);
		});
		publish({ status: resources.running });
		renderEngine.runRenderLoop(() => {
			const now = performance.now();
			const elapsed = now - started;
			// Keep the full route in the sample even on a very slow renderer.
			const progress = Math.min(
				1,
				Math.max(0, (elapsed - warmupMs) / measurementMs),
				frames.length / (minimumSamples - 1),
			);
			const streamedChunks = placeScene(progress, elapsed / 1_000);
			scene.render();
			const ms = now - previous;
			previous = now;
			if (!measuring || elapsed < warmupMs) return;

			const counts = crowd.activeCounts();
			const drawCalls = instrumentation.drawCallsCounter.current;
			const active = scene.getActiveMeshes();
			const activeMeshes = active.length;
			const terrainVisible = active.data.some(
				(mesh, index) => index < activeMeshes && mesh.name === resources.ground,
			);
			if (
				!streamedChunks ||
				!terrainVisible ||
				!counts.skinned ||
				!counts.baked ||
				counts.characters !== characterCount ||
				!drawCalls ||
				!activeMeshes
			) {
				fail(resources.empty);
				return;
			}
			frames.push({ ms, drawCalls, activeMeshes, streamedChunks, ...counts });
			if (progress < 1) return;
			measuring = false;
			clearTimeout(watchdog);
			renderEngine.stopRenderLoop();
			publish({
				status: resources.complete,
				result: reportFrames(frames, {
					quality,
					seed,
					worldSize,
					gpuClass,
					skinDistance: preset.skinDistance,
					width: renderEngine.getRenderWidth(),
					height: renderEngine.getRenderHeight(),
					nearTriangles: crowd.nearTriangles,
					farTriangles: crowd.farTriangles,
					warmupMs,
					measurementMs,
					measuredMs: Math.round(elapsed - warmupMs),
				}),
			});
		});
	} catch (error) {
		engine?.dispose();
		console.error(error);
		refuse(resources.setupFailed);
	}
}
