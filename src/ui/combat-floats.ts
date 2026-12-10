import { cssSize, element } from "./dom";
import { healthLevel } from "./health-level";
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
	/** What the bar reads as to assistive technology: the floats never take the pointer, so no tooltip. */
	name?: string;
	/** How far through the wait for its next strike a fighter is, 0 to 1; none when it is not fighting. */
	attack?: number;
};

/** What floats up from a hit: a number, or a word for a miss. */
export type FloatPop = { x: number; y: number; text: string; kind: string };

/** Health bars that follow entities and numbers that rise from them, over the scene. */
export function combatFloats(canvas: HTMLCanvasElement) {
	const layer = element("div", "kf-floats");
	canvas.after(layer);
	const bars = new Map<
		string,
		{
			root: HTMLElement;
			fill: HTMLElement;
			word: HTMLElement;
			attack: HTMLElement;
		}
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
					root.setAttribute("role", "img");
					const fill = element("span", "kf-float-bar__fill");
					const word = element("span", "kf-float-bar__word");
					const track = element("span", "kf-float-bar__track");
					// Under the track, out of the layout: it never moves the health bar.
					const attack = element("span", "kf-float-bar__attack");
					track.append(fill, attack);
					root.append(word, track);
					layer.append(root);
					bar = { root, fill, word, attack };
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
				const percent = Math.round(Math.min(1, Math.max(0, item.ratio)) * 100);
				bar.fill.style.width = `${percent}%`;
				bar.fill.dataset.health = healthLevel(percent);
				if (item.name) bar.root.setAttribute("aria-label", item.name);
				else bar.root.removeAttribute("aria-label");
				bar.attack.hidden = item.attack === undefined;
				if (item.attack !== undefined)
					bar.attack.style.transform = `scaleX(${item.attack.toFixed(3)})`;
				bar.word.textContent = item.label ?? "";
				bar.word.hidden = !item.label;
			}
		},
		/** Lets a number rise from a point; it removes itself. */
		pop({ x, y, text, kind }: FloatPop) {
			const pop = element("span", "kf-float-pop", text);
			pop.setAttribute("aria-hidden", "true");
			pop.dataset.kind = kind;
			pop.style.left = `${x}px`;
			pop.style.top = `${y}px`;
			layer.append(pop);
			setTimeout(() => pop.remove(), 1400);
		},
	};
}
