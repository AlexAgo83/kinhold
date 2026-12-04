import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { fieldHud } from "./field-hud";
import { orderBar } from "./order-bar";
import "./region-hud.css";

export function mountRegionHud(
	canvas: HTMLCanvasElement,
	translator: Translator,
	name: string | undefined,
	actions: {
		pause(): void;
		centre(): void;
		save(): boolean;
		settings(): void;
		move(): void;
		select(add: boolean, double: boolean): void;
	},
	previous?: HTMLElement,
) {
	const { formatMessage } = translator;
	const hud = fieldHud(canvas, translator, "regionField", actions.pause);
	hud.root.classList.add("kf-region");
	const clock = element("p", "kf-base-clock");
	hud.time.prepend(clock);
	const feedback = element("p", "kf-region-feedback");
	feedback.setAttribute("role", "status");
	const save = hud.button("baseSave", () => {
		feedback.textContent = formatMessage(
			actions.save() ? "baseSaved" : "baseSaveFailed",
		);
	});
	save.disabled = true;
	hud.returnLink.textContent = formatMessage("baseMenu");
	hud.tools.append(
		hud.button("fordCentre", actions.centre),
		hud.button("baseControls", () => {
			hud.controls.hidden = !hud.controls.hidden;
		}),
		save,
		hud.button("baseSettings", actions.settings),
		hud.returnLink,
	);
	hud.top.append(feedback);
	const bottom = element("div", "kf-region-bottom");
	const portrait = hud.portrait(
		name ?? formatMessage("varn"),
		"#c99a4b",
		actions.select,
	);
	const orders = orderBar(translator, "move", actions.move, ["move"]);
	const instruction = element(
		"p",
		"kf-region-instruction kf-paper",
		formatMessage("regionAimMove"),
	);
	instruction.setAttribute("role", "status");
	bottom.append(instruction, portrait.root, orders.root);
	hud.root.append(bottom);
	if (previous) previous.replaceWith(hud.root);
	else document.body.append(hud.root);

	let clockLabel = "";
	return {
		root: hud.root,
		box: hud.box,
		clock(time: { day: number; hour: number }) {
			const label = `${time.day}:${time.hour}`;
			if (label === clockLabel) return;
			clockLabel = label;
			clock.textContent = formatMessage("menuSavedOn", time);
			save.disabled = false;
		},
		update(paused: boolean, selected: boolean, aiming: boolean) {
			hud.updatePause(paused);
			portrait.update(selected, true);
			orders.root
				.querySelector("button")
				?.toggleAttribute("disabled", !selected);
			orders.select(aiming ? "move" : undefined);
			instruction.hidden = !aiming;
		},
		fail() {
			hud.root.append(
				element("p", "kf-base-error", formatMessage("regionUnavailable")),
			);
		},
	};
}
