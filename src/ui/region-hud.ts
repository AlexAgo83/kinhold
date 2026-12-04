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
		move(): void;
		select(add: boolean, double: boolean): void;
	},
) {
	const { formatMessage } = translator;
	const hud = fieldHud(canvas, translator, "regionField", actions.pause);
	hud.root.classList.add("kf-region");
	hud.tools.append(
		hud.button("fordCentre", actions.centre),
		hud.button("baseControls", () => {
			hud.controls.hidden = !hud.controls.hidden;
		}),
		hud.returnLink,
	);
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
	document.body.append(hud.root);

	return {
		box: hud.box,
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
		closeControls() {
			if (hud.controls.hidden) return;
			hud.controls.hidden = true;
			canvas.focus({ preventScroll: true });
		},
	};
}
