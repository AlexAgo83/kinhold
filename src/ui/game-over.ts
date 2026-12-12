import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./pause-menu.css";
import { settingButton } from "./settings-stepper";

/** The end of a game: the whole company is dead. Load the last save or go back to the menu. */
export function showGameOver(
	{ formatMessage: msg }: Translator,
	day: number,
	canLoad: boolean,
	beforeLeave?: () => void,
) {
	const dialog = element("dialog", "kf-pause kf-paper kf-game-over");
	const title = element("h2", "", msg("gameOverTitle"));
	title.id = "kf-game-over-title";
	dialog.setAttribute("aria-labelledby", title.id);
	const actions = element("div", "kf-pause__actions");
	if (canLoad)
		actions.append(
			settingButton(msg("gameOverLoad"), () => {
				beforeLeave?.();
				location.href = "/?region=1&load=1";
			}),
		);
	actions.append(
		settingButton(msg("gameOverMenu"), () => {
			beforeLeave?.();
			location.href = "/";
		}),
	);
	actions.firstElementChild?.classList.add("kf-btn--primary");
	dialog.append(title, element("p", "", msg("gameOverBody", { day })), actions);
	// There is nothing to go back to: Escape does not close it.
	dialog.addEventListener("cancel", (event) => event.preventDefault());
	document.body.append(dialog);
	dialog.showModal();
	return dialog;
}
