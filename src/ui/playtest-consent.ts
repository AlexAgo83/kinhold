import { button } from "./button";
import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, uiId } from "./dom";
import "./playtest.css";

const choices = ["analytics", "crash", "neither"] as const;
type Choice = (typeof choices)[number];

export function playtestConsent(
	translator: Translator,
	choose: (value: Choice) => void,
	events: readonly string[],
	current?: Choice,
	deleteEvents?: () => Promise<boolean>,
) {
	const { formatMessage } = translator;
	const dialog = element("dialog", "kf-playtest kf-paper");
	const heading = element("h1", "", formatMessage("playtestConsentTitle"));
	heading.id = uiId();
	heading.tabIndex = -1;
	dialog.setAttribute("aria-labelledby", heading.id);
	dialog.append(
		heading,
		element("p", "", formatMessage("playtestConsentIntro")),
	);

	const notice = element("details");
	notice.append(
		element("summary", "", formatMessage("playtestNotice")),
		element("p", "", formatMessage("playtestPrivacy")),
	);
	const list = element("ul");
	for (const name of events)
		list.append(
			element("li", "", formatMessage(`playtestEvent_${name}` as PlainMessage)),
		);
	notice.append(list);
	dialog.append(notice);

	const controls = element("div", "kf-playtest-choices");
	for (const value of choices) {
		const control = button(translator, {
			label: `playtestChoice_${value}`,
			onPress() {
				choose(value);
				dialog.close();
			},
		}).control;
		if (current)
			control.setAttribute("aria-pressed", String(current === value));
		controls.append(control);
	}
	dialog.append(controls);
	if (!current) {
		dialog.addEventListener("cancel", (event) => event.preventDefault());
	} else if (deleteEvents) {
		const result = element("p");
		result.setAttribute("role", "status");
		const remove = button(translator, {
			label: "playtestDelete",
			async onPress() {
				try {
					result.textContent = formatMessage(
						(await deleteEvents()) ? "playtestDeleted" : "playtestTryAgain",
					);
				} catch {
					result.textContent = formatMessage("playtestTryAgain");
				}
			},
		});
		dialog.append(remove.root, result);
	}
	dialog.addEventListener("close", () => dialog.remove(), { once: true });
	document.body.append(dialog);
	dialog.showModal();
	heading.focus();
}
