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

function stroke(color: string, width: number) {
	const path = document.createElementNS(svg, "path");
	path.style.stroke = color;
	path.setAttribute("stroke-width", String(width));
	return path;
}

export function orderPathOverlay() {
	const root = document.createElementNS(svg, "svg");
	root.setAttribute("aria-hidden", "true");
	root.setAttribute("fill", "none");
	root.setAttribute("stroke-linecap", "round");
	root.setAttribute("stroke-linejoin", "round");
	const routes: {
		group: SVGGElement;
		outline: SVGPathElement;
		line: SVGPathElement;
	}[] = [];
	return {
		root,
		/** Draws the routes; returns each one's points, so every member's destination gets its bubble. */
		update(paths: readonly Path[]): readonly (readonly ScreenPoint[])[] {
			while (routes.length > paths.length) routes.pop()?.group.remove();
			for (const [index, { points, primary }] of paths.entries()) {
				let route = routes[index];
				if (!route) {
					const group = document.createElementNS(svg, "g");
					// Thin and faint: the bubbles say where, the line only hints the way.
					const outline = stroke("var(--surface-100)", 2.5);
					const line = stroke("var(--ink)", 1.25);
					group.append(outline, line);
					root.append(group);
					route = { group, outline, line };
					routes.push(route);
				}
				route.group.setAttribute("opacity", primary ? "0.6" : "0.35");
				const data = orderPathData(points);
				route.outline.setAttribute("d", data);
				route.line.setAttribute("d", data);
			}
			return paths.map(({ points }) => points);
		},
	};
}
