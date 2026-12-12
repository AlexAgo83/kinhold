/** Volumes from the Sound settings, 0 to 1, and whether sound keeps playing while the game is hidden. */
export type SoundLevels = {
	master: number;
	music: number;
	ambience: number;
	effects: number;
	background: boolean;
};
type Vector = readonly [number, number, number];
/** Where the ears are: the camera's position and orientation in world units. */
export type ListenerPose = { position: Vector; forward: Vector; up: Vector };
type Bus = "music" | "ambience" | "effects";
// The world is left-handed (z forward) and Web Audio right-handed (z backward): flip z.
const audible = ([x, y, z]: Vector): Vector => [x, y, -z];

/** Puts a panner at a world point. */
export function place(panner: PannerNode, at: Vector) {
	// A non-finite position would throw inside the frame loop.
	if (!at.every(Number.isFinite)) return;
	const [x, y, z] = audible(at);
	const time = panner.context.currentTime;
	panner.positionX.setValueAtTime(x, time);
	panner.positionY.setValueAtTime(y, time);
	panner.positionZ.setValueAtTime(z, time);
}

/**
 * The game's one audio graph: a master gain over a bus per kind of sound. The listener is the camera,
 * so world sounds placed on the effects and ambience buses pan and fade from where it looks.
 * Browsers only start audio after a user gesture, so the graph is built on the first press.
 */
export function audioEngine(levels: () => SoundLevels) {
	let graph:
		| { context: AudioContext; master: GainNode; buses: Record<Bus, GainNode> }
		| undefined;
	const started: (() => void)[] = [];
	function resume() {
		const context = graph?.context;
		if (!context || context.state === "running" || context.state === "closed")
			return;
		// If the browser requires a gesture, the next input can try again.
		void context.resume().catch(() => undefined);
	}
	function start() {
		if (graph) {
			resume();
			return;
		}
		if (typeof AudioContext === "undefined") return;
		let context: AudioContext;
		try {
			context = new AudioContext();
		} catch {
			return;
		}
		const master = context.createGain();
		master.connect(context.destination);
		const bus = () => {
			const gain = context.createGain();
			gain.connect(master);
			return gain;
		};
		graph = {
			context,
			master,
			buses: { music: bus(), ambience: bus(), effects: bus() },
		};
		apply();
		resume();
		for (const run of started) run();
	}
	function apply() {
		if (!graph) return;
		const { context, master, buses } = graph;
		const level = levels();
		const silent = document.hidden && !level.background;
		// A short ramp avoids clicks when a volume jumps.
		const set = (gain: GainNode, value: number) =>
			gain.gain.setTargetAtTime(value, context.currentTime, 0.05);
		set(master, silent ? 0 : level.master);
		for (const name of ["music", "ambience", "effects"] as const)
			set(buses[name], level[name]);
	}
	for (const event of ["pointerdown", "pointerup", "keydown"])
		addEventListener(event, start, { capture: true });
	document.addEventListener("visibilitychange", () => {
		apply();
		if (!document.hidden) resume();
	});
	return {
		/** Applies the current volumes, after a settings change. */
		apply,
		/** Runs once audio has started (at once if it already has). */
		onStart(run: () => void) {
			if (graph) run();
			else started.push(run);
		},
		/** Moves the ears to the camera; called every frame. */
		listen(pose: ListenerPose) {
			if (!graph) return;
			const position = audible(pose.position);
			const forward = audible(pose.forward);
			const up = audible(pose.up);
			const { listener, currentTime } = graph.context;
			if (listener.positionX) {
				const at = (param: AudioParam, value: number) =>
					param.setValueAtTime(value, currentTime);
				at(listener.positionX, position[0]);
				at(listener.positionY, position[1]);
				at(listener.positionZ, position[2]);
				at(listener.forwardX, forward[0]);
				at(listener.forwardY, forward[1]);
				at(listener.forwardZ, forward[2]);
				at(listener.upX, up[0]);
				at(listener.upY, up[1]);
				at(listener.upZ, up[2]);
			} else {
				// Older engines only have the deprecated setters.
				listener.setPosition(...position);
				listener.setOrientation(...forward, ...up);
			}
		},
		/** The audio context and the bus a sound plays on, once audio has started. */
		output(bus: Bus) {
			return graph && { context: graph.context, destination: graph.buses[bus] };
		},
	};
}

export type AudioEngine = ReturnType<typeof audioEngine>;
