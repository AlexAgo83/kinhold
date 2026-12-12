import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { Project } from "./field-picking";

type Point = { x: number; y: number };
type ScreenPoint = Point & { visible: boolean };
type Path = { points: readonly ScreenPoint[]; primary: boolean };
type Member = {
	position(): Point;
	orders: { goals: readonly { point: Point }[] };
};

/** Project each selected member's own queue, with the lead drawn last. */
export function projectOrderPaths(
	members: readonly Member[],
	lead: Member,
	chosen: readonly number[],
	height: (x: number, y: number) => number,
	project: Project,
): Path[] {
	const paths: Path[] = [];
	const add = (member: Member, primary: boolean) => {
		if (!member.orders.goals.length) return;
		const points = [
			member.position(),
			...member.orders.goals.map(({ point }) => point),
		].map(({ x, y }) => project(new Vector3(x, height(x, y) + 0.15, y)));
		paths.push({ points, primary });
	};
	for (const index of chosen) {
		const member = members[index];
		if (member && member !== lead) add(member, false);
	}
	add(lead, true);
	return paths;
}

/** Start a fresh subpath after any point behind the camera or beyond the far plane. */
export function orderPathData(points: readonly ScreenPoint[]): string {
	let data = "";
	let connected = false;
	for (const [index, to] of points.entries()) {
		const from = points[index - 1];
		if (!from?.visible || !to.visible) {
			connected = false;
			continue;
		}
		if (!connected) data += `M${from.x} ${from.y}`;
		data += `L${to.x} ${to.y}`;
		connected = true;
	}
	return data;
}

const svg = "http://www.w3.org/2000/svg";

/** Warm cream on the grass and a brown shadow under it, whatever the theme: the trail belongs to the ground. */
const trail = { light: "#f6efd8", shadow: "#1c150c" };
/** Spacing of the footprints on screen, and how bright the trail is at the start and at the destination. */
const spacing = 17;
const fade = { from: 0.18, to: 0.9 };

function stroke(color: string, width: number) {
	const path = document.createElementNS(svg, "path");
	path.setAttribute("stroke", color);
	path.setAttribute("stroke-width", String(width));
	path.setAttribute("stroke-dasharray", `0.1 ${spacing}`);
	return path;
}

function gradient(id: string) {
	const ramp = document.createElementNS(svg, "linearGradient");
	ramp.setAttribute("id", id);
	ramp.setAttribute("gradientUnits", "userSpaceOnUse");
	for (const [offset, opacity] of [
		["0", fade.from],
		["1", fade.to],
	] as const) {
		const stop = document.createElementNS(svg, "stop");
		stop.setAttribute("offset", offset);
		stop.setAttribute("stop-color", trail.light);
		stop.setAttribute("stop-opacity", String(opacity));
		ramp.append(stop);
	}
	return ramp;
}

export function orderPathOverlay() {
	const root = document.createElementNS(svg, "svg");
	root.setAttribute("aria-hidden", "true");
	root.setAttribute("fill", "none");
	root.setAttribute("stroke-linecap", "round");
	root.setAttribute("stroke-linejoin", "round");
	const defs = document.createElementNS(svg, "defs");
	root.append(defs);
	const routes: {
		group: SVGGElement;
		shadow: SVGPathElement;
		line: SVGPathElement;
		ramp: SVGLinearGradientElement;
	}[] = [];
	return {
		root,
		/** Draws the routes; returns each one's points, so every member's destination gets its mark. */
		update(paths: readonly Path[]): readonly (readonly ScreenPoint[])[] {
			while (routes.length > paths.length) {
				const gone = routes.pop();
				gone?.group.remove();
				gone?.ramp.remove();
			}
			for (const [index, { points, primary }] of paths.entries()) {
				let route = routes[index];
				if (!route) {
					const group = document.createElementNS(svg, "g");
					const id = `kf-trail-${index}`;
					const ramp = gradient(id);
					defs.append(ramp);
					// Round footprints laid along the route: dots on a dashed line, a soft shadow under them.
					const shadow = stroke(trail.shadow, 5);
					shadow.setAttribute("transform", "translate(1 2)");
					shadow.setAttribute("opacity", "0.25");
					const line = stroke(`url(#${id})`, 4);
					group.append(shadow, line);
					root.append(group);
					route = { group, shadow, line, ramp };
					routes.push(route);
				}
				route.group.setAttribute("opacity", primary ? "1" : "0.55");
				const data = orderPathData(points);
				route.shadow.setAttribute("d", data);
				route.line.setAttribute("d", data);
				const first = points[0];
				const last = points.at(-1);
				if (first && last) {
					route.ramp.setAttribute("x1", String(first.x));
					route.ramp.setAttribute("y1", String(first.y));
					// A gradient needs two distinct points; a route of one spot keeps its brightest end.
					route.ramp.setAttribute("x2", String(last.x + 0.01));
					route.ramp.setAttribute("y2", String(last.y));
				}
			}
			return paths.map(({ points }) => points);
		},
	};
}
