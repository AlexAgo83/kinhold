import type { LocalizedText } from "../catalogs/format-message";
import { element, icon, setLabelAttribute, shape } from "./dom";
import { mindState } from "./glyph";
import { attachTooltip } from "./memory-tooltip";
import { limitLevel, type MindState } from "./state";
import "./portrait.css";

interface Bond {
	name: LocalizedText;
	description: LocalizedText;
	kind: "bond" | "grudge";
	strength: number;
}

interface PortraitOptions {
	name: LocalizedText;
	role: LocalizedText;
	state: MindState;
	stateLabel: LocalizedText;
	composure: number;
	art: SVGElement;
	bonds: readonly Bond[];
	memory?: HTMLElement;
}

function bondChip({ name, description, kind }: Bond): HTMLElement {
	const chip = element("span", "kf-bond");
	const rings = icon(
		14,
		shape("circle", { cx: 5, cy: 7, r: 3.5 }),
		shape("circle", { cx: 9, cy: 7, r: 3.5 }),
	);
	const cross = icon(
		14,
		shape("path", { d: "M2.5 2.5 11.5 11.5M11.5 2.5 2.5 11.5" }),
	);
	chip.append(kind === "bond" ? rings : cross, element("span", "", name));
	setLabelAttribute(chip, "title", description);
	chip.append(element("span", "kf-visually-hidden", description));
	return chip;
}

export function createPortrait(options: PortraitOptions) {
	const node = element("article", "kf-portrait kf-paper");
	setLabelAttribute(node, "aria-label", options.name);
	const face = element("div", "kf-face");
	const ring = shape("circle", {
		class: "ring",
		cx: 32,
		cy: 32,
		r: 28,
		pathLength: 100,
	});
	face.append(
		icon(
			64,
			options.art,
			shape("circle", { class: "ring-track", cx: 32, cy: 32, r: 28 }),
			ring,
		),
	);

	const details = element("div");
	const line = element("div", "kf-portrait__line");
	const state = element("span");
	line.append(
		state,
		...[...options.bonds]
			.sort((a, b) => b.strength - a.strength)
			.slice(0, 3)
			.map(bondChip),
	);
	details.append(
		element("div", "kf-portrait__name", options.name),
		element("div", "kf-portrait__role", options.role),
		line,
	);
	node.append(face, details);

	let current: MindState | undefined;
	function setComposure(composure: number): void {
		ring.setAttribute("stroke-dasharray", `${limitLevel(composure)} 100`);
	}
	function setState(
		next: MindState,
		label: LocalizedText,
		composure: number,
	): void {
		if (current) node.classList.remove(`kf-portrait--${current}`);
		node.classList.add(`kf-portrait--${next}`);
		current = next;
		state.replaceChildren(mindState(next, label));
		setComposure(composure);
	}
	setState(options.state, options.stateLabel, options.composure);

	if (options.memory) {
		node.tabIndex = 0;
		attachTooltip(node, node, options.memory);
	}
	return { node, setState, setComposure };
}
