import type { Translator } from "./catalogs/format-message";
import { svgNode } from "./dom";
import { portrait } from "./portrait";

export type SquadPortrait = Omit<Parameters<typeof portrait>[1], "bust"> & {
	id: number;
	color: string;
};

function placeholderBust(color: string) {
	const art = svgNode("g", {});
	art.append(
		svgNode("circle", { cx: 32, cy: 26, r: 10, fill: "var(--ink-muted)" }),
		svgNode("rect", {
			x: 16,
			y: 38,
			width: 32,
			height: 26,
			rx: 12,
			fill: color,
		}),
	);
	return art;
}

export function squadPortraits(translator: Translator, root: HTMLElement) {
	const cards = new Map<
		number,
		{ view: ReturnType<typeof portrait>; fingerprint: string }
	>();

	return (portraits: readonly SquadPortrait[]) => {
		for (const { id, color, ...options } of portraits) {
			const { state, composure, bonds, status, condition } = options;
			const fingerprint = JSON.stringify({ bonds, status, condition });
			const current = cards.get(id);
			if (current?.fingerprint === fingerprint) {
				current.view.setComposure(composure, state);
				continue;
			}
			const view = portrait(translator, {
				...options,
				bust: placeholderBust(color),
			});
			if (current) {
				current.view.closeMemory();
				current.view.root.replaceWith(view.root);
			} else {
				root.append(view.root);
			}
			cards.set(id, { view, fingerprint });
		}
	};
}
