import type { LocalizedText } from "../catalogs/format-message";
import { element, icon, shape } from "./dom";
import { glyphForState, type MindState } from "./state";

export function stateGlyph(
	glyph: (typeof glyphForState)[MindState],
): SVGElement {
	switch (glyph) {
		case "round":
			return shape("circle", { cx: 6, cy: 6, r: 5 });
		case "triangle":
			return shape("path", { d: "M6 1 11 11H1z" });
		case "diamond":
			return shape("path", { d: "M6 0 12 6 6 12 0 6z" });
	}
}

export function mindState(state: MindState, label: LocalizedText): HTMLElement {
	const node = element("span", `kf-state kf-state--${state}`);
	const glyph = icon(12, stateGlyph(glyphForState[state]));
	if (state === "breaking") {
		glyph.prepend(shape("circle", { class: "ring", cx: 6, cy: 6, r: 5 }));
	}
	node.append(glyph, element("span", "", label));
	return node;
}

export function spillGlyph(): SVGSVGElement {
	return icon(12, shape("path", { d: "M6 1 11 6 6 11 1 6z" }));
}
