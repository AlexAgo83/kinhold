import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";

/** A labelled grid of colour swatches, one pressed: the creator's hair and eye colours. */
export function swatchGrid(
	translator: Translator,
	label: PlainMessage,
	colours: readonly string[],
	value: { get(): string | undefined; set(colour: string): void },
) {
	const { formatMessage: msg } = translator;
	const root = element("div", "kf-creator__swatches");
	const title = element("span", "kf-creator__swatches-title", msg(label));
	title.id = `creator-${label}`;
	const grid = element("div", "kf-creator__swatch-grid");
	grid.setAttribute("role", "group");
	grid.setAttribute("aria-labelledby", title.id);
	const buttons = colours.map((colour, index) => {
		const button = element("button", "kf-creator__swatch-choice");
		button.type = "button";
		button.style.background = colour;
		button.setAttribute(
			"aria-label",
			msg("creatorTone", { number: index + 1 }),
		);
		button.addEventListener("click", () => {
			value.set(colour);
			update();
		});
		grid.append(button);
		return button;
	});
	root.append(title, grid);
	function update() {
		const current = value.get();
		for (const [index, button] of buttons.entries())
			button.setAttribute("aria-pressed", String(colours[index] === current));
	}
	return { root, update };
}
