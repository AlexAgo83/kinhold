import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./pause-menu.css";
import { type MenuSave, relativeDate, savesDialog } from "./load-menu";
import { settingButton } from "./settings-stepper";

export function pauseMenu(actions: {
	resume(): void;
	save(): boolean;
	settings(): void;
	controls(): void;
	hasUnsavedProgress(): boolean;
	quit(): void;
	/** The game clock and the time of the last manual save, read each time the menu opens. */
	status(): { day: number; hour: number; savedAt: number | null };
	saves(): MenuSave[];
}) {
	const dialog = element("dialog", "kf-pause kf-paper");
	dialog.addEventListener("close", actions.resume);
	document.body.append(dialog);

	let back: (() => void) | undefined;
	let refreshStatus = () => {};
	let settings: HTMLButtonElement;
	dialog.addEventListener("cancel", (event) => {
		if (!back) return;
		event.preventDefault();
		back();
	});

	function translate(translator: Translator) {
		const msg = translator.formatMessage;
		const title = element("h2", "", msg("pauseTitle"));
		title.id = "kf-pause-title";
		dialog.setAttribute("aria-labelledby", title.id);
		const where = element("p", "kf-pause__where");
		const saved = element("p", "kf-pause__saved");
		refreshStatus = () => {
			const { day, hour, savedAt } = actions.status();
			where.textContent = `${msg("menuSavedOn", { day, hour })}, ${msg("regionField")}`;
			saved.textContent =
				savedAt === null
					? msg("pauseNeverSaved")
					: msg("pauseSaved", { age: relativeDate(translator, savedAt) });
		};
		const feedback = element("p", "kf-pause__feedback");
		feedback.setAttribute("role", "status");
		const resume = settingButton(msg("pauseResume"), () => dialog.close());
		resume.classList.add("kf-btn--primary", "kf-pause__resume");
		resume.append(element("kbd", "kf-key", msg("hudEscapeKey")));
		resume.autofocus = true;
		const quit = settingButton(msg("pauseQuit"), () => {
			if (!actions.hasUnsavedProgress()) {
				actions.quit();
				return;
			}
			showConfirmation();
		});
		quit.classList.add("kf-pause__quit");
		const menu = element("div", "kf-pause__actions");
		settings = settingButton(msg("menuSettings"), actions.settings);
		menu.append(
			resume,
			settingButton(msg("baseSave"), () => {
				feedback.textContent = msg(
					actions.save() ? "baseSaved" : "baseSaveFailed",
				);
			}),
			settingButton(msg("menuLoad"), () => {
				const saves = savesDialog(translator, actions.saves());
				saves.addEventListener("close", () => saves.remove());
				document.body.append(saves);
				saves.showModal();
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
		menu.prepend(where, saved);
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
			refreshStatus();
			dialog.showModal();
		},
	};
}
