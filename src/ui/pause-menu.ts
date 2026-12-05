import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./pause-menu.css";
import { settingButton } from "./settings-stepper";

export function pauseMenu(actions: {
	resume(): void;
	save(): boolean;
	settings(): void;
	controls(): void;
	hasUnsavedProgress(): boolean;
	quit(): void;
}) {
	const dialog = element("dialog", "kf-pause kf-paper");
	dialog.addEventListener("close", actions.resume);
	document.body.append(dialog);

	let back: (() => void) | undefined;
	let settings: HTMLButtonElement;
	dialog.addEventListener("cancel", (event) => {
		if (!back) return;
		event.preventDefault();
		back();
	});

	function translate({ formatMessage: msg }: Translator) {
		const title = element("h2", "", msg("pauseTitle"));
		title.id = "kf-pause-title";
		dialog.setAttribute("aria-labelledby", title.id);
		const feedback = element("p", "kf-pause__feedback");
		feedback.setAttribute("role", "status");
		const resume = settingButton(msg("pauseResume"), () => dialog.close());
		resume.classList.add("kf-btn--primary");
		resume.autofocus = true;
		const quit = settingButton(msg("pauseQuit"), () => {
			if (!actions.hasUnsavedProgress()) {
				actions.quit();
				return;
			}
			showConfirmation();
		});
		const menu = element("div", "kf-pause__actions");
		settings = settingButton(msg("menuSettings"), actions.settings);
		menu.append(
			resume,
			settingButton(msg("baseSave"), () => {
				feedback.textContent = msg(
					actions.save() ? "baseSaved" : "baseSaveFailed",
				);
			}),
			settings,
			settingButton(msg("baseControls"), () => {
				dialog.close();
				actions.controls();
			}),
			quit,
			feedback,
		);
		const confirmation = element("div", "kf-pause__actions");
		const cancel = settingButton(msg("pauseCancel"), showMenu);
		confirmation.append(
			element("p", "", msg("pauseUnsaved")),
			cancel,
			settingButton(msg("pauseDiscard"), actions.quit),
		);
		confirmation.hidden = true;
		dialog.replaceChildren(title, menu, confirmation);
		back = undefined;
		dialog.onclose = reset;

		function reset() {
			if (!dialog.contains(title)) return;
			feedback.textContent = "";
			showMenu();
		}
		function showMenu() {
			back = undefined;
			title.textContent = msg("pauseTitle");
			menu.hidden = false;
			confirmation.hidden = true;
			if (dialog.open) quit.focus();
		}
		function showConfirmation() {
			back = showMenu;
			title.textContent = msg("pauseConfirm");
			menu.hidden = true;
			confirmation.hidden = false;
			cancel.focus();
		}
	}

	return {
		translate,
		focusSettings() {
			if (!dialog.open) return false;
			settings.focus();
			return true;
		},
		open() {
			dialog.showModal();
		},
	};
}
