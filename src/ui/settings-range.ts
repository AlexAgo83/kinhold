import { element } from "./dom";

/** A labelled slider with its value beside it; `set` runs once the slider is released. */
export function rangeRow(
	label: string,
	[min, max, step]: readonly [number, number, number],
	format: (value: number) => string,
	get: () => number,
	set: (value: number) => void,
	details?: {
		hint: string;
		marks: readonly [string, string, string];
		id: string;
	},
) {
	const range = element("input");
	range.type = "range";
	range.min = String(min);
	range.max = String(max);
	range.step = String(step);
	const output = element("output");
	const pair = element("span", "kf-settings__range");
	const root = element("label", "kf-settings__row");
	range.setAttribute("aria-label", label);
	if (details) {
		const description = element("span", "kf-settings__description");
		const hint = element("small", "", details.hint);
		hint.id = `${details.id}-hint`;
		range.setAttribute("aria-describedby", hint.id);
		description.append(element("strong", "", label), hint);
		root.append(description);

		const track = element("span", "kf-settings__track");
		const marks = element("span", "kf-settings__marks");
		marks.setAttribute("aria-hidden", "true");
		marks.append(...details.marks.map((mark) => element("span", "", mark)));
		track.append(range, marks);
		pair.classList.add("kf-settings__range--marked");
		pair.append(track, output);
	} else {
		root.append(element("span", "", label));
		pair.append(range, output);
	}
	root.append(pair);
	const showValue = () => {
		output.value = format(Number(range.value));
		range.setAttribute("aria-valuetext", output.value);
	};
	range.addEventListener("input", showValue);
	range.addEventListener("change", () => set(Number(range.value)));
	return {
		root,
		update() {
			range.value = String(get());
			showValue();
		},
	};
}
