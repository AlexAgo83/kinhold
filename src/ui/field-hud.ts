import type { PlainMessage, Translator } from "./catalogs/format-message";
import { type MindState, stateGlyphs } from "./component-state";
import { element, icon, path } from "./dom";
import "./ford-base.css";

type Point = { x: number; y: number };

export function fieldHud(
	canvas: HTMLCanvasElement,
	{ formatMessage }: Translator,
	field: PlainMessage,
) {
	const root = element("main", "kf-base");
	function button(label: PlainMessage, onPress: () => void) {
		const control = element("button", "kf-base-btn", formatMessage(label));
		control.type = "button";
		control.addEventListener("click", onPress);
		return control;
	}

	canvas.tabIndex = 0;
	canvas.classList.add("kf-base-canvas");
	canvas.setAttribute("aria-label", formatMessage(field));

	const top = element("header", "kf-base-top");
	const time = element("div", "kf-base-time");
	const tools = element("div", "kf-base-tools");
	const returnLink = element("a", "kf-base-link", formatMessage("combatBack"));
	returnLink.href = "/";
	top.append(time, tools);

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
	root.append(canvas, top, controls.box, box);

	return {
		root,
		button,
		top,
		time,
		tools,
		returnLink,
		controls: controls.box,
		portrait(
			name: string,
			color: string,
			select: (add: boolean, double: boolean) => void,
		) {
			const view = fieldPortrait(name, color, formatMessage("hudHealth"));
			view.root.addEventListener("click", (event) =>
				select(event.shiftKey, event.detail > 1),
			);
			return view;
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

function fieldPortrait(name: string, color: string, healthLabel: string) {
	const root = element("button", "kf-base-chip");
	root.type = "button";
	const face = element("span", "kf-base-face");
	face.append(
		icon(
			32,
			path("M16 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10M5 29v-3a11 11 0 0 1 22 0v3Z"),
		),
	);
	face.style.background = color;
	const text = element("span", "kf-base-chip-text");
	const state = element("span", "kf-base-chip-state");
	const glyph = element("span", "kf-state-glyph");
	glyph.setAttribute("aria-hidden", "true");
	const mind = element("span");
	state.append(glyph, mind);
	text.append(element("strong", "", name), state);
	const health = element("meter", "kf-region-health");
	health.max = 100;
	health.low = 40;
	health.high = 80;
	health.optimum = 100;
	health.setAttribute("aria-label", healthLabel);
	const task = element("span", "kf-region-task");
	root.classList.add("kf-paper");
	root.append(face, text, health, task);
	return {
		root,
		update(
			selected: boolean,
			stats: { mind: MindState; label: string; health: number; task: string },
		) {
			glyph.dataset.glyph = stateGlyphs[stats.mind];
			root.dataset.mind = stats.mind;
			mind.textContent = stats.label;
			health.value = stats.health;
			health.classList.toggle("is-low", stats.health < health.low);
			task.textContent = stats.task;
			root.classList.toggle("kf-base-chip--on", selected);
			root.setAttribute("aria-pressed", String(selected));
		},
	};
}
