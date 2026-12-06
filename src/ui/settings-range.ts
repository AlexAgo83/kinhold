import { element } from "./dom";

/** A labelled slider with its value beside it; `set` runs once the slider is released. */
export function rangeRow(
	label: string,
	[min, max, step]: readonly [number, number, number],
	format: (value: number) => string,
	get: () => number,
	set: (value: number) => void,
) {
	const range = element("input");
	range.type = "range";
	range.min = String(min);
	range.max = String(max);
	range.step = String(step);
	const output = element("output");
	const pair = element("span", "kf-settings__range");
	pair.append(range, output);
	const root = element("label", "kf-settings__row");
	root.append(element("span", "", label), pair);
	range.addEventListener("input", () => {
		output.value = format(Number(range.value));
	});
	range.addEventListener("change", () => set(Number(range.value)));
	return {
		root,
		update() {
			range.value = String(get());
			output.value = format(get());
		},
	};
}
