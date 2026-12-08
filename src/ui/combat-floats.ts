import { cssSize, element } from "./dom";
import "./combat-floats.css";

/** A bar above an entity: where it stands on screen, how much of it is left, and an optional state word. */
export type FloatBar = {
	key: string;
	x: number;
	y: number;
	visible: boolean;
	ratio: number;
	label?: string;
	hostile?: boolean;
};

/** What floats up from a hit: a number, or a word for a miss. */
export type FloatPop = { x: number; y: number; text: string; kind: string };

/** Health bars that follow entities and numbers that rise from them, over the scene. */
export function combatFloats(canvas: HTMLCanvasElement) {
	const layer = element("div", "kf-floats");
	layer.setAttribute("aria-hidden", "true");
	canvas.after(layer);
	const bars = new Map<
		string,
		{ root: HTMLElement; fill: HTMLElement; word: HTMLElement }
	>();
	const size = cssSize(canvas);
	return {
		layer,
		/** Places the bars of this frame; those not listed are removed. */
		update(list: readonly FloatBar[]) {
			const keep = new Set(list.map(({ key }) => key));
			for (const [key, bar] of bars)
				if (!keep.has(key)) {
					bar.root.remove();
					bars.delete(key);
				}
			for (const item of list) {
				let bar = bars.get(item.key);
				if (!bar) {
					const root = element("div", "kf-float-bar");
					const fill = element("span", "kf-float-bar__fill");
					const word = element("span", "kf-float-bar__word");
					const track = element("span", "kf-float-bar__track");
					track.append(fill);
					root.append(word, track);
					layer.append(root);
					bar = { root, fill, word };
					bars.set(item.key, bar);
				}
				bar.root.hidden =
					!item.visible ||
					item.x < 0 ||
					item.y < 0 ||
					item.x >= size.width ||
					item.y >= size.height;
				bar.root.dataset.hostile = String(item.hostile === true);
				bar.root.style.left = `${item.x}px`;
				bar.root.style.top = `${item.y}px`;
				bar.fill.style.width = `${Math.round(Math.min(1, Math.max(0, item.ratio)) * 100)}%`;
				bar.word.textContent = item.label ?? "";
				bar.word.hidden = !item.label;
			}
		},
		/** Lets a number rise from a point; it removes itself. */
		pop({ x, y, text, kind }: FloatPop) {
			const pop = element("span", "kf-float-pop", text);
			pop.dataset.kind = kind;
			pop.style.left = `${x}px`;
			pop.style.top = `${y}px`;
			layer.append(pop);
			setTimeout(() => pop.remove(), 1400);
		},
	};
}
