import type { combatSim } from "../app/combat-sim";
import { reach } from "../sim/pack";

export type SimOverlays = {
	cursors: boolean;
	places: boolean;
	threat: boolean;
	health: boolean;
};

type Sim = ReturnType<typeof combatSim>;

const palette = {
	parchment: {
		ground: "#a9b27a",
		company: "#4a6b8f",
		hostile: "#9a4a32",
		line: "#b8793a",
		ink: "#2b2418",
	},
	dusk: {
		ground: "#2c3a2c",
		company: "#6f97c4",
		hostile: "#c9674b",
		line: "#e0a964",
		ink: "#efe6cf",
	},
} as const;

/** Draws a fight seen from above: the fighters, and the overlays that show how it is being decided. */
export function drawSim(
	canvas: HTMLCanvasElement,
	sim: Sim,
	overlays: SimOverlays,
	theme: "parchment" | "dusk",
) {
	const context = canvas.getContext("2d");
	if (!context) return;
	const fit = (size: number, shown: number) =>
		Math.max(1, Math.round(shown || size));
	const wide = fit(canvas.width, canvas.clientWidth);
	const tall = fit(canvas.height, canvas.clientHeight);
	if (canvas.width !== wide || canvas.height !== tall) {
		canvas.width = wide;
		canvas.height = tall;
	}
	const colors = palette[theme];
	const { width, height } = canvas;
	const bodies = [
		...sim.members.map((member, index) => ({
			x: member.x,
			y: member.y,
			side: "company" as const,
			alive: !member.down,
			health:
				Object.values(member.profile.health).reduce(
					(a, b) => Math.min(a, b),
					100,
				) / 100,
			target: sim.aim.targets.get(index),
			index,
		})),
		...sim.dogs.map((dog, index) => ({
			x: dog.x,
			y: dog.y,
			side: "hostile" as const,
			alive: dog.state !== "dead" && dog.state !== "gone",
			health: dog.health / dog.maxHealth,
			target: dog.prey === undefined ? undefined : sim.members[dog.prey],
			index,
		})),
	];
	const xs = bodies.map((body) => body.x);
	const ys = bodies.map((body) => body.y);
	const left = Math.min(...xs) - 4;
	const right = Math.max(...xs) + 4;
	const top = Math.min(...ys) - 4;
	const bottom = Math.max(...ys) + 4;
	const scale = Math.min(width / (right - left), height / (bottom - top));
	const at = (x: number, y: number) => ({
		x: (x - (left + right) / 2) * scale + width / 2,
		y: (y - (top + bottom) / 2) * scale + height / 2,
	});
	context.fillStyle = colors.ground;
	context.fillRect(0, 0, width, height);
	if (overlays.places)
		for (const dog of sim.dogs) {
			if (dog.state === "dead" || dog.state === "gone") continue;
			const centre = at(dog.x, dog.y);
			context.strokeStyle = colors.line;
			context.setLineDash([4, 4]);
			context.beginPath();
			context.arc(
				centre.x,
				centre.y,
				reach(dog.seed === undefined) * scale,
				0,
				Math.PI * 2,
			);
			context.stroke();
		}
	context.setLineDash([]);
	if (overlays.cursors)
		for (const body of bodies) {
			if (!body.alive || !body.target) continue;
			const from = at(body.x, body.y);
			const to = at(body.target.x, body.target.y);
			context.strokeStyle = colors.line;
			context.lineWidth = 1.5;
			context.beginPath();
			context.moveTo(from.x, from.y);
			context.lineTo(to.x, to.y);
			context.stroke();
		}
	for (const body of bodies) {
		const point = at(body.x, body.y);
		const threatened =
			overlays.threat && body.side === "company"
				? Object.values(sim.aim.threat.get(body.index) ?? {}).reduce(
						(a, b) => a + b,
						0,
					)
				: 0;
		context.globalAlpha = body.alive ? 1 : 0.3;
		context.fillStyle =
			body.side === "company" ? colors.company : colors.hostile;
		context.beginPath();
		context.arc(point.x, point.y, Math.max(5, 0.45 * scale), 0, Math.PI * 2);
		context.fill();
		if (threatened > 0) {
			context.strokeStyle = colors.hostile;
			context.lineWidth = Math.min(6, 1 + threatened / 10);
			context.stroke();
		}
		context.globalAlpha = 1;
		if (overlays.health && body.alive) {
			const bar = Math.max(14, scale);
			context.fillStyle = colors.ink;
			context.fillRect(point.x - bar / 2, point.y - 0.9 * scale - 5, bar, 4);
			context.fillStyle =
				body.health > 0.5
					? "#5f8f3e"
					: body.health > 0.25
						? "#c4902f"
						: "#b0402a";
			context.fillRect(
				point.x - bar / 2,
				point.y - 0.9 * scale - 5,
				bar * Math.max(0, body.health),
				4,
			);
		}
	}
}
