import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import type { Scene } from "@babylonjs/core/scene.js";
import { resources } from "./bench-resources";

const systems = [
	"terrain",
	"grass",
	"trees",
	"flora",
	"characters",
	"shadows",
	"post",
	"streaming",
] as const;
type System = (typeof systems)[number];
const systemCosts = () =>
	Object.fromEntries(
		systems.map((system) => [system, { cpu: 0, draws: 0, instances: 0 }]),
	) as Record<System, { cpu: number; draws: number; instances: number }>;

export function frameStatistics(values: readonly number[]) {
	const sorted = [...values].sort((a, b) => a - b);
	if (!sorted.length) return undefined;
	const lower = sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
	const upper = sorted[Math.floor(sorted.length / 2)] ?? lower;
	return {
		median: (lower + upper) / 2,
		p95: sorted[Math.ceil(sorted.length * 0.95) - 1] ?? upper,
	};
}

export type RegionFrame = {
	start: number;
	frame: number;
	cpu: number;
	gpu: number | null;
	/** Draw calls over the whole frame, shadow maps and post-processing included. */
	draws: number;
	systems: ReturnType<typeof systemCosts>;
};

export function regionTiming(scene: Scene, player: TransformNode) {
	const engine = scene.getEngine();
	const gl = engine.getRenderingCanvas()?.getContext("webgl2");
	const timer = gl?.getExtension("EXT_disjoint_timer_query_webgl2");
	const queries: { query: WebGLQuery; frame: RegionFrame }[] = [];
	let current: RegionFrame | undefined;
	let enabled = false;
	let main = false;
	let shadow = false;
	let head = 0;
	let drawsAtStart = 0;
	let frames: RegionFrame[] = [];
	let watched = new Map<Mesh, () => void>();
	const counted = new Set<Mesh>();
	const draws = () => engine._drawCalls.current;
	const mark = () => ({ time: performance.now(), draws: draws() });
	type Mark = ReturnType<typeof mark>;
	const add = (system: System, start: Mark) => {
		const cost = current?.systems[system];
		if (!cost) return;
		cost.cpu += performance.now() - start.time;
		cost.draws += draws() - start.draws;
	};
	const count = (mesh: Mesh, system: System) => {
		if (!current || counted.has(mesh)) return;
		counted.add(mesh);
		current.systems[system].instances += mesh.thinInstanceCount || 1;
	};

	let targets: Mark | undefined;
	let shadowStart: Mark | undefined;
	let postStart: Mark | undefined;
	let shadowBefore = { cpu: 0, draws: 0 };
	scene.onBeforeRenderTargetsRenderObservable.add(() => {
		if (!current) return;
		targets = mark();
		shadowBefore = { ...current.systems.shadows };
	});
	scene.onAfterRenderTargetsRenderObservable.add(() => {
		if (!current || !targets) return;
		add("post", targets);
		current.systems.post.cpu -= current.systems.shadows.cpu - shadowBefore.cpu;
		current.systems.post.draws -=
			current.systems.shadows.draws - shadowBefore.draws;
		targets = undefined;
	});
	scene.onBeforeDrawPhaseObservable.add(() => {
		if (!current) return;
		main = true;
		counted.clear();
	});
	scene.onAfterDrawPhaseObservable.add(() => {
		main = false;
		if (current && scene.postProcessesEnabled) postStart = mark();
	});
	scene.onAfterCameraRenderObservable.add(() => {
		if (postStart) add("post", postStart);
		postStart = undefined;
	});
	for (const light of scene.lights) {
		const map = light.getShadowGenerator()?.getShadowMap();
		if (!map) continue;
		map.onBeforeBindObservable.add(() => {
			if (!current) return;
			shadow = true;
			counted.clear();
			shadowStart = mark();
		});
		map.onAfterUnbindObservable.add(() => {
			if (shadowStart) add("shadows", shadowStart);
			shadowStart = undefined;
			shadow = false;
		});
	}

	function watch(mesh: Mesh) {
		if (watched.has(mesh)) return;
		const name = mesh.name;
		const system =
			name === resources.ground ||
			name === "region-horizon" ||
			name.startsWith("river")
				? "terrain"
				: mesh.isDescendantOf(player)
					? "characters"
					: name.startsWith("ground-cover-")
						? "grass"
						: /^(island_tree_|tree_small_|tree-impostor)/.test(name)
							? "trees"
							: name.startsWith("region-flora-")
								? "flora"
								: undefined;
		let start: Mark | undefined;
		const before =
			system &&
			mesh.onBeforeRenderObservable.add(() => {
				start = main ? mark() : undefined;
			});
		const after =
			system &&
			mesh.onAfterRenderObservable.add(() => {
				if (start) add(system, start);
				start = undefined;
			});
		const draw = mesh.onBeforeDrawObservable.add(() => {
			if (shadow) count(mesh, "shadows");
			else if (main && system) count(mesh, system);
		});
		const dispose = mesh.onDisposeObservable.addOnce(() =>
			watched.delete(mesh),
		);
		watched.set(mesh, () => {
			if (before) before.remove();
			if (after) after.remove();
			draw.remove();
			dispose.remove();
		});
	}
	let newMesh:
		| ReturnType<typeof scene.onNewMeshAddedObservable.add>
		| undefined;
	function toggle(wanted: boolean) {
		if (wanted === enabled) return;
		enabled = wanted;
		current = undefined;
		head = 0;
		frames = [];
		if (enabled) {
			for (const mesh of scene.meshes) if (mesh instanceof Mesh) watch(mesh);
			newMesh = scene.onNewMeshAddedObservable.add((mesh) =>
				queueMicrotask(() => {
					if (enabled && mesh instanceof Mesh && !mesh.isDisposed())
						watch(mesh);
				}),
			);
		} else {
			newMesh?.remove();
			for (const stop of watched.values()) stop();
			watched = new Map();
			for (const { query } of queries.splice(0)) gl?.deleteQuery(query);
		}
	}
	function pollGpu() {
		if (!gl || !timer || !queries.length) return;
		if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
			for (const { query, frame } of queries.splice(0)) {
				frame.gpu = null;
				gl.deleteQuery(query);
			}
			return;
		}
		while (
			queries[0] &&
			gl.getQueryParameter(queries[0].query, gl.QUERY_RESULT_AVAILABLE)
		) {
			const completed = queries.shift();
			if (!completed) break;
			completed.frame.gpu =
				gl.getQueryParameter(completed.query, gl.QUERY_RESULT) / 1e6;
			gl.deleteQuery(completed.query);
		}
	}

	return {
		gpuTimer: Boolean(timer),
		begin(wanted: boolean, now: number) {
			toggle(wanted);
			if (!enabled) return;
			const previous = current;
			current = {
				start: now,
				frame: 0,
				cpu: 0,
				gpu: null,
				draws: 0,
				systems: systemCosts(),
			};
			drawsAtStart = draws();
			pollGpu();
			if (previous && now > previous.start) {
				previous.frame = now - previous.start;
				frames.push(previous);
			}
			while ((frames[head]?.start ?? now) < now - 5000) head++;
			if (head > 512) {
				frames = frames.slice(head);
				head = 0;
			}
			return previous?.frame ? previous : undefined;
		},
		resetInterval() {
			current = undefined;
		},
		measure<T>(system: System, update: () => T) {
			if (!current) return update();
			const start = mark();
			try {
				return update();
			} finally {
				add(system, start);
			}
		},
		betweenFrames<T>(update: () => T) {
			const frame = current;
			if (!frame) return update();
			const start = performance.now();
			try {
				return update();
			} finally {
				const cpu = performance.now() - start;
				frame.cpu += cpu;
				frame.systems.streaming.cpu += cpu;
			}
		},
		render(draw: () => void) {
			const frame = current;
			const query =
				frame && timer && queries.length < 8 ? gl?.createQuery() : undefined;
			if (query && timer) gl?.beginQuery(timer.TIME_ELAPSED_EXT, query);
			try {
				draw();
			} finally {
				if (query && timer && frame) {
					gl?.endQuery(timer.TIME_ELAPSED_EXT);
					queries.push({ query, frame });
				}
			}
		},
		end() {
			if (!current) return;
			current.cpu += performance.now() - current.start;
			// The engine may restart its counter inside the render: then it already holds the whole frame.
			const total = draws();
			current.draws = total >= drawsAtStart ? total - drawsAtStart : total;
		},
		async drainGpu() {
			for (let i = 0; i < 120 && queries.length && !gl?.isContextLost(); i++) {
				await new Promise(requestAnimationFrame);
				pollGpu();
			}
			for (const { query } of queries.splice(0)) gl?.deleteQuery(query);
		},
		read() {
			if (!enabled || head === frames.length) return;
			const window = frames.slice(head);
			const latest = window.at(-1);
			if (!latest) return;
			const values = window.map(({ frame }) => frame);
			const summary = frameStatistics(values);
			if (!summary) return;
			const costs = systemCosts();
			for (const frame of window)
				for (const system of systems)
					for (const metric of ["cpu", "draws", "instances"] as const)
						costs[system][metric] +=
							frame.systems[system][metric] / window.length;
			return {
				frames: window.map(({ start, frame }) => ({
					age: latest.start - start,
					frame,
				})),
				...summary,
				cpu: frameStatistics(window.map(({ cpu }) => cpu))?.median ?? 0,
				gpu:
					frameStatistics(
						window.flatMap(({ gpu }) => (gpu === null ? [] : [gpu])),
					)?.median ?? null,
				systems: costs,
			};
		},
	};
}

export type RegionTiming = ReturnType<typeof regionTiming>;
