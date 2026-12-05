import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";

export function settingButton(text: string, press?: () => void) {
	const button = element("button", "kf-btn", text);
	button.type = "button";
	if (press) button.addEventListener("click", press);
	return button;
}

export function stepper<Value>(
	{ formatMessage }: Translator,
	message: PlainMessage,
	options: readonly (readonly [Value, string])[],
	get: () => Value,
	set: (value: Value) => void,
	hint?: PlainMessage,
	labels?: { previous: PlainMessage; next: PlainMessage },
) {
	const label = formatMessage(message);
	const root = element("div", "kf-settings__row");
	root.setAttribute("role", "group");
	root.setAttribute("aria-label", label);
	const description = element("div", "kf-settings__description");
	description.append(element("strong", "", label));
	if (hint) description.append(element("small", "", formatMessage(hint)));
	const controls = element("div", "kf-stepper");

	const advance = (delta: number) => {
		const current = options.findIndex(([value]) => value === get());
		const index =
			(Math.max(0, current) + delta + options.length) % options.length;
		const option = options[index];
		if (option) set(option[0]);
	};
	const previous = settingButton(formatMessage("settingsLeftChevron"), () =>
		advance(-1),
	);
	previous.setAttribute(
		"aria-label",
		labels
			? formatMessage(labels.previous)
			: formatMessage("settingsPrevious", { label }),
	);
	const value = settingButton("", () => advance(1));
	value.classList.add("kf-stepper__value");
	value.setAttribute("aria-live", "polite");
	const next = settingButton(formatMessage("settingsRightChevron"), () =>
		advance(1),
	);
	next.setAttribute(
		"aria-label",
		labels
			? formatMessage(labels.next)
			: formatMessage("settingsNext", { label }),
	);
	controls.append(previous, value, next);
	root.append(description, controls);
	root.addEventListener("keydown", (event) => {
		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
		event.preventDefault();
		advance(event.key === "ArrowRight" ? 1 : -1);
	});
	const update = () => {
		value.textContent = options.find(([option]) => option === get())?.[1] ?? "";
	};
	return { root, update, value };
}
