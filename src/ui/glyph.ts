import type { PlainMessage, Translator } from "./catalogs/format-message";
import { type MindState, stateGlyphs } from "./component-state";
import { element, icon, path, svgNode } from "./dom";

const diamond = "M6 0 12 6 6 12 0 6z";

export function sentimentGlyph(positive: boolean) {
	return positive ? svgNode("circle", { cx: 6, cy: 6, r: 5 }) : path(diamond);
}

export function stateLabel(
	{ formatMessage }: Translator,
	state: MindState,
	label: PlainMessage = state,
) {
	const glyph = stateGlyphs[state];
	const shape =
		glyph === "triangle"
			? path("M6 1 11 11H1z")
			: sentimentGlyph(glyph === "round");
	const graphic = icon(12, shape);
	if (state === "breaking") {
		graphic.prepend(
			svgNode("circle", { cx: 6, cy: 6, r: 5, class: "kf-state__pulse" }),
		);
	}
	const root = element("span", `kf-state kf-state--${state}`);
	root.append(graphic, formatMessage(label));
	return root;
}

export function spillGlyph() {
	return icon(12, path("M6 1 11 6 6 11 1 6z"));
}
