import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { settingButton, stepper } from "./settings-stepper";

type Choice<Value> = readonly [Value, string];

export function studioStepper(
	translator: Translator,
	label: PlainMessage,
	change: (value: string) => void,
) {
	const choices: Choice<string>[] = [];
	let current = "";
	const { root, update } = stepper(
		translator,
		label,
		choices,
		() => current,
		select,
	);
	const buttons = root.querySelectorAll("button");

	function select(value: string) {
		current = value;
		update();
		change(value);
	}

	return {
		root,
		get current() {
			return current;
		},
		select,
		options(options: readonly Choice<string>[], value = options[0]?.[0] ?? "") {
			choices.splice(0, choices.length, ...options);
			for (const button of buttons) button.disabled = options.length < 2;
			current = value;
			update();
		},
	};
}

export function studioSegments<Value>(
	translator: Translator,
	label: PlainMessage,
	options: readonly Choice<Value>[],
	initial: Value,
	change: (value: Value) => void,
) {
	const root = element("div", "kf-models__segments");
	root.setAttribute("role", "group");
	root.setAttribute("aria-label", translator.formatMessage(label));
	const buttons = options.map(([value, name]) =>
		settingButton(name, () => {
			update(value);
			change(value);
		}),
	);
	function update(value: Value) {
		buttons.forEach((button, index) => {
			button.setAttribute(
				"aria-pressed",
				String(options[index]?.[0] === value),
			);
		});
	}
	root.append(...buttons);
	update(initial);
	return { root, buttons };
}

export function studioRange(
	label: string,
	min: number,
	max: number,
	step: number,
	initial: number,
	format: (value: number) => string,
	change: (value: number) => void,
) {
	const root = element("label", "kf-models__range");
	const input = element("input");
	input.type = "range";
	input.min = String(min);
	input.max = String(max);
	input.step = String(step);
	input.setAttribute("aria-label", label);
	const reading = element("output");
	function update(value: number) {
		input.value = String(value);
		reading.textContent = format(value);
		root.style.setProperty(
			"--range-fill",
			`${(100 * (value - min)) / (max - min)}%`,
		);
	}
	input.oninput = () => {
		const value = Number(input.value);
		update(value);
		change(value);
	};
	root.append(element("span", "", label), reading, input);
	update(initial);
	return { root, input, update };
}

export function studioLink(text: string, href: string) {
	const link = element("a", "", text);
	link.href = href;
	return link;
}
