import type { Translator } from "./catalogs/format-message";
import { svgNode } from "./dom";
import { portrait } from "./portrait";

export type SquadPortrait = Omit<
	Parameters<typeof portrait>[1],
	"bust" | "onSelect"
> & {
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

type Selection = {
	selected: ReadonlySet<number>;
	eligible: ReadonlySet<number>;
	controlled?: number;
	highlightMember?: number;
};

export function squadPortraits(
	translator: Translator,
	root: HTMLElement,
	select?: (id: number) => void,
) {
	const cards = new Map<
		number,
		{ view: ReturnType<typeof portrait>; fingerprint: string }
	>();

	return (portraits: readonly SquadPortrait[], selection?: Selection) => {
		for (const { id, color, ...options } of portraits) {
			const { state, composure, bonds, status, condition } = options;
			const fingerprint = JSON.stringify({ bonds, status, condition });
			const current = cards.get(id);
			let view = current?.view;
			if (view && current?.fingerprint === fingerprint)
				view.setComposure(composure, state);
			else {
				view = portrait(translator, {
					...options,
					bust: placeholderBust(color),
					onSelect: select && (() => select(id)),
				});
				if (current) {
					current.view.closeMemory();
					current.view.root.replaceWith(view.root);
				} else root.append(view.root);
				cards.set(id, { view, fingerprint });
			}
			if (selection) {
				view.root.classList.toggle(
					"kf-ford-highlight",
					selection.highlightMember === id,
				);
				view.setSelection(
					selection.selected.has(id),
					selection.controlled === id,
					selection.eligible.has(id),
				);
			}
		}
	};
}
