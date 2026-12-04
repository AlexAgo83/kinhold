import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import "./ford-base.css";

type Point = { x: number; y: number };

export function fieldHud(
	canvas: HTMLCanvasElement,
	{ formatMessage }: Translator,
	field: PlainMessage,
	onPause: () => void,
) {
	const root = element("main", "kf-base");
	function button(
		label: PlainMessage | string,
		onPress: () => void,
		raw = false,
	) {
		const control = element(
			"button",
			"kf-base-btn",
			raw ? label : formatMessage(label as PlainMessage),
		);
		control.type = "button";
		control.addEventListener("click", onPress);
		return control;
	}

	canvas.tabIndex = 0;
	canvas.classList.add("kf-base-canvas");
	canvas.setAttribute("aria-label", formatMessage(field));

	const top = element("header", "kf-base-top");
	const time = element("div", "kf-base-time");
	const pause = button("combatPause", onPause);
	time.append(pause);
	const tools = element("div", "kf-base-tools");
	const returnLink = element("a", "kf-base-link", formatMessage("combatBack"));
	returnLink.href = "/";
	top.append(time, tools);
	const banner = element("p", "kf-base-paused", formatMessage("basePaused"));
	banner.hidden = true;

	function drawer(title: PlainMessage) {
		const box = element("aside", "kf-base-drawer");
		const head = element("div", "kf-base-drawer-head");
		head.append(
			element("h2", "", formatMessage(title)),
			button("baseClose", () => {
				box.hidden = true;
				canvas.focus({ preventScroll: true });
			}),
		);
		const body = element("div", "kf-base-drawer-body");
		box.append(head, body);
		box.hidden = true;
		return { box, body };
	}
	const controls = drawer("baseControls");
	controls.body.append(
		...formatMessage("baseControlsHelp")
			.split(" · ")
			.map((line) => element("p", "", line)),
	);
	const box = element("div", "kf-base-box");
	box.hidden = true;
	root.append(canvas, top, banner, controls.box, box);
	let lastPortrait: { control: HTMLButtonElement; time: number } | undefined;

	return {
		root,
		button,
		top,
		time,
		tools,
		returnLink,
		drawer,
		controls: controls.box,
		portrait(
			name: string,
			color: string,
			select: (add: boolean, double: boolean) => void,
		) {
			const view = fieldPortrait(name, color);
			view.root.addEventListener("click", (event) => {
				const time = performance.now();
				const double =
					lastPortrait?.control === view.root && time - lastPortrait.time < 320;
				lastPortrait = double ? undefined : { control: view.root, time };
				select(event.shiftKey, double);
			});
			return view;
		},
		updatePause(paused: boolean) {
			banner.hidden = !paused;
			pause.textContent = formatMessage(
				paused ? "combatResume" : "combatPause",
			);
			pause.classList.toggle("kf-base-btn--on", paused);
		},
		box(start?: Point, end?: Point) {
			box.hidden = !start || !end;
			if (!start || !end) return;
			box.style.left = `${Math.min(start.x, end.x)}px`;
			box.style.top = `${Math.min(start.y, end.y)}px`;
			box.style.width = `${Math.abs(end.x - start.x)}px`;
			box.style.height = `${Math.abs(end.y - start.y)}px`;
		},
	};
}

function fieldPortrait(name: string, color: string) {
	const root = element("button", "kf-base-chip");
	root.type = "button";
	const face = element("span", "kf-base-face");
	face.style.background = color;
	const text = element("span", "kf-base-chip-text");
	const state = element("span", "kf-base-chip-state");
	text.append(element("strong", "", name), state);
	root.append(face, text);
	return {
		root,
		update(selected: boolean, available: boolean, label = "") {
			state.textContent = label;
			root.classList.toggle("kf-base-chip--on", selected);
			root.setAttribute("aria-pressed", String(selected));
			root.disabled = !available;
		},
	};
}
