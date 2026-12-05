import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { settingButton } from "./settings-stepper";
import "./update-notice.css";

export interface UpdateControls {
	onWaiting(listener: (available: boolean) => void): void;
	activate(): void;
}

export function updateNotice(
	{ formatMessage }: Translator,
	updates: UpdateControls | undefined,
	allowed = true,
) {
	const root = element("div", "kf-update");
	const message = element("span", "", formatMessage("updateAvailable"));
	message.setAttribute("role", "status");
	const button = settingButton(formatMessage("updateApply"), () => {
		if (!root.hidden) updates?.activate();
	});
	root.append(message, button);
	let waiting = false;
	function render() {
		root.hidden = !waiting || !allowed;
	}
	render();
	updates?.onWaiting((available) => {
		waiting = available;
		render();
	});
	return {
		root,
		allow(value: boolean) {
			allowed = value;
			render();
		},
	};
}
