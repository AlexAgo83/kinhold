import type { CombatPoint } from "../sim/combat-types";

export type MapLabel = { point: CombatPoint; label: string };
type Project = (
	point: CombatPoint,
	lift: number,
) => {
	x: number;
	y: number;
	visible: boolean;
};

export function fordMapOverlay(canvas: HTMLCanvasElement) {
	function element<K extends keyof HTMLElementTagNameMap>(
		tag: K,
		className = "",
		text = "",
	) {
		const node = document.createElement(tag);
		node.className = className;
		node.textContent = text;
		return node;
	}

	const root = element("div", "kf-ford-map");
	root.setAttribute("aria-hidden", "true");
	const places = element("div");
	const objective = element("span", "kf-ford-marker");
	const hover = element("span", "kf-ford-identity");
	root.append(places, objective, hover);
	hover.hidden = true;
	let siteNodes: { node: HTMLSpanElement; point: CombatPoint }[] = [];
	let pointer: CombatPoint | undefined;
	let identities: ReturnType<typeof placeIdentity>[] = [];

	function placeIdentity(
		entry: { label: string; point: CombatPoint; lift: number },
		project: Project,
	) {
		return { label: entry.label, ...project(entry.point, entry.lift) };
	}

	function position(node: HTMLElement, x: number, y: number) {
		node.style.left = `${Math.round(x)}px`;
		node.style.top = `${Math.round(y)}px`;
	}

	function updateHover() {
		let distance = 19;
		let match: (typeof identities)[number] | undefined;
		if (pointer) {
			for (const candidate of identities) {
				if (!candidate.visible) continue;
				const gap = Math.hypot(
					candidate.x - pointer.x,
					candidate.y - pointer.y,
				);
				if (gap >= distance) continue;
				distance = gap;
				match = candidate;
			}
		}
		hover.hidden = !match;
		if (!match) return;
		hover.textContent = match.label;
		position(hover, match.x, match.y - 12);
	}

	canvas.addEventListener("pointermove", (event) => {
		const rect = canvas.getBoundingClientRect();
		pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
		updateHover();
	});
	canvas.addEventListener("pointerleave", () => {
		pointer = undefined;
		updateHover();
	});

	return {
		attach() {
			if (root.parentElement !== canvas.parentElement) canvas.after(root);
		},
		sites(labels: readonly MapLabel[]) {
			siteNodes = labels.map(({ point, label }) => ({
				point,
				node: element("span", "kf-ford-site", label),
			}));
			places.replaceChildren(...siteNodes.map(({ node }) => node));
		},
		frame(
			project: Project,
			command: boolean,
			goal: MapLabel | undefined,
			units: readonly { label: string; point: CombatPoint; lift: number }[],
		) {
			const width = canvas.clientWidth;
			const height = canvas.clientHeight;
			const onScreen = ({ x, y, visible }: ReturnType<Project>) =>
				visible && x >= 0 && x <= width && y >= 0 && y <= height;
			for (const { node, point } of siteNodes) {
				const at = project(point, 0.14);
				node.hidden = !command || !onScreen(at);
				if (!node.hidden) position(node, at.x, at.y);
			}
			objective.hidden = !goal;
			if (goal) {
				const at = project(goal.point, 0.28);
				const outside = !onScreen(at);
				objective.dataset.edge = String(outside);
				objective.textContent = goal.label;
				const x = width / 2;
				const y = height / 2;
				const dx = (at.x - x) * (at.visible ? 1 : -1);
				const dy = (at.y - y) * (at.visible ? 1 : -1);
				const fraction = Math.min(
					1,
					Math.max(1, x - Math.min(110, x * 0.6)) / Math.max(1, Math.abs(dx)),
					Math.max(1, y - 28) / Math.max(1, Math.abs(dy)),
				);
				objective.style.setProperty("--bearing", `${Math.atan2(dy, dx)}rad`);
				position(
					objective,
					outside ? x + dx * fraction : at.x,
					outside ? y + dy * fraction : at.y + 13,
				);
			}
			identities = units.map((entry) => placeIdentity(entry, project));
			updateHover();
		},
	};
}
