import type { PlainMessage, Translator } from "./catalogs/format-message";
import { level, type MindState, strongest } from "./component-state";
import { element, icon, path, svgNode, uiId } from "./dom";
import { stateLabel } from "./glyph";
import { type MemoryNote, memoryTooltip } from "./memory-tooltip";
import "./design-system";

type Bond = {
	name: PlainMessage;
	strength: number;
	grudge?: boolean;
	note: MemoryNote;
};

type PortraitOptions = {
	name: PlainMessage;
	role: PlainMessage;
	homeKey: PlainMessage;
	status?: PlainMessage;
	condition?: PlainMessage;
	state: MindState;
	composure: number;
	bust: SVGElement;
	bonds: readonly Bond[];
	onSelect?: () => void;
};

export function portrait(translator: Translator, options: PortraitOptions) {
	const { formatMessage } = translator;
	const root = element("div", "kf-portrait-anchor");
	const card = element("div", "kf-portrait kf-paper");
	const face = element("div", "kf-face");
	const track = svgNode("circle", {
		cx: 32,
		cy: 32,
		r: 28,
		class: "ring-track",
	});
	const ring = svgNode("circle", { cx: 32, cy: 32, r: 28, class: "ring" });
	const clipId = uiId();
	const clip = svgNode("clipPath", { id: clipId });
	clip.append(svgNode("circle", { cx: 32, cy: 32, r: 25 }));
	const artwork = svgNode("g", { "clip-path": `url(#${clipId})` });
	artwork.append(
		svgNode("circle", { cx: 32, cy: 32, r: 25, fill: "var(--surface-300)" }),
		options.bust,
	);
	face.append(icon(64, clip, artwork, track, ring));

	const details = element("div");
	const name = element(
		options.onSelect ? "button" : "div",
		"kf-portrait__name",
		formatMessage(options.name),
	);
	if (options.onSelect && name instanceof HTMLButtonElement) {
		name.type = "button";
		name.addEventListener("click", options.onSelect);
	}
	details.append(
		name,
		element(
			"div",
			"kf-portrait__role",
			formatMessage("portraitRole", {
				role: formatMessage(options.role),
				home: formatMessage(options.homeKey),
			}),
		),
	);
	for (const message of [options.status, options.condition]) {
		if (message)
			details.append(
				element("div", "kf-portrait__role", formatMessage(message)),
			);
	}
	const line = element("div", "kf-portrait__line");
	let currentState = options.state;
	let state = stateLabel(translator, options.state);
	line.append(state);
	details.append(line);
	card.append(face, details);
	root.append(card);

	const bonds = strongest(options.bonds).map((bond) => {
		const name = formatMessage(bond.name);
		const chip = element("button", "kf-bond");
		chip.type = "button";
		const pair = bond.grudge
			? icon(14, path("M2.5 2.5 11.5 11.5M11.5 2.5 2.5 11.5"))
			: icon(
					14,
					svgNode("circle", { cx: 5, cy: 7, r: 3.5 }),
					svgNode("circle", { cx: 9, cy: 7, r: 3.5 }),
				);
		chip.append(pair, name);
		chip.setAttribute(
			"aria-label",
			formatMessage(bond.grudge ? "grudgeLabel" : "bondLabel", { name }),
		);
		const tip = memoryTooltip(translator, bond.note);
		chip.setAttribute("aria-describedby", tip.root.id);
		line.append(chip);
		root.append(tip.root);
		return { chip, tip };
	});
	let active: (typeof bonds)[number] | undefined;
	let hovered: (typeof bonds)[number] | undefined;
	let focused: (typeof bonds)[number] | undefined;
	function update() {
		const next = focused ?? hovered;
		if (active === next) return;
		active?.tip.hide();
		active = next;
		active?.tip.show();
	}
	card.addEventListener("pointerover", (event) => {
		if (!(event.target instanceof Node)) return;
		hovered =
			bonds.find(({ chip }) => chip.contains(event.target as Node)) ?? bonds[0];
		update();
	});
	root.addEventListener("pointerleave", () => {
		hovered = undefined;
		update();
	});
	root.addEventListener("focusin", (event) => {
		focused = bonds.find(({ chip }) => chip === event.target);
		update();
	});
	root.addEventListener("focusout", (event) => {
		if (bonds.some(({ chip }) => chip === event.relatedTarget)) return;
		focused = undefined;
		update();
	});

	function setComposure(value: number, nextState: MindState) {
		const circumference = 2 * Math.PI * 28;
		card.dataset.state = nextState;
		ring.style.strokeDasharray = `${(level(value, 100) / 100) * circumference} ${circumference}`;
		if (currentState !== nextState) {
			const next = stateLabel(translator, nextState);
			state.replaceWith(next);
			state = next;
			currentState = nextState;
		}
	}
	setComposure(options.composure, options.state);
	return {
		root,
		setComposure,
		setSelection(selected: boolean, controlled: boolean, eligible: boolean) {
			if (!(name instanceof HTMLButtonElement)) return;
			name.disabled = !eligible;
			name.setAttribute("aria-pressed", String(controlled));
			card.classList.toggle("kf-ford-selected", selected || controlled);
		},
		closeMemory: () => active?.tip.hide(),
	};
}
