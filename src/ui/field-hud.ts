import type { PlainMessage, Translator } from "./catalogs/format-message";
import { type MindState, stateGlyphs } from "./component-state";
import { element, initial } from "./dom";
import "./ford-base.css";

type Point = { x: number; y: number };

export function fieldHud(
	canvas: HTMLCanvasElement,
	translator: Translator,
	field: PlainMessage,
) {
	const { formatMessage } = translator;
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
	top.append(time);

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
		controls: controls.box,
		portrait(name: string, select: (add: boolean, double: boolean) => void) {
			const view = fieldPortrait(name, translator);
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

type CardStats = {
	name?: string;
	mind: MindState;
	label: string;
	health: number;
	task: string;
	needs: { hunger: number; fatigue: number; morale: number };
	wound?: string;
	portrait?: string;
};

/** The selected character's card: portrait, name, mood, activity, needs and the worst wound. */
function fieldPortrait(name: string, { formatMessage }: Translator) {
	const root = element("button", "kf-base-chip");
	root.type = "button";
	const face = element("span", "kf-base-face");
	// Until the 3D face lands (or when it cannot be drawn) the name's initial stands in on a neutral ground.
	const mark = element("span", "kf-base-face__initial", initial(name));
	mark.setAttribute("aria-hidden", "true");
	face.append(mark);
	const image = element("img", "kf-base-face__image");
	image.alt = "";
	image.hidden = true;
	face.append(image);
	const health = element("meter", "kf-region-health");
	health.max = 100;
	health.low = 40;
	health.high = 80;
	health.optimum = 100;
	health.setAttribute("aria-label", formatMessage("hudHealth"));
	const portrait = element("span", "kf-base-portrait");
	portrait.append(face, health);

	const head = element("span", "kf-base-chip-head");
	const state = element("span", "kf-base-chip-state");
	const glyph = element("span", "kf-state-glyph");
	glyph.setAttribute("aria-hidden", "true");
	const mind = element("span");
	state.append(glyph, mind);
	const title = element("strong", "", name);
	head.append(title, state);
	const task = element("span", "kf-region-task");
	const rows = (
		[
			["hunger", "sheetHunger"],
			["fatigue", "sheetFatigue"],
			["morale", "sheetMorale"],
		] as const
	).map(([need, label]) => {
		const meter = element("meter", "kf-base-need");
		meter.max = 100;
		meter.dataset.need = need;
		meter.setAttribute("aria-label", formatMessage(label));
		return { need, meter, label: element("span", "", formatMessage(label)) };
	});
	const needs = element("span", "kf-base-needs");
	for (const row of rows) needs.append(row.label, row.meter);
	const wound = element("span", "kf-base-wound");
	const text = element("span", "kf-base-chip-text");
	text.append(head, task, needs, wound);
	root.classList.add("kf-paper");
	root.append(portrait, text);
	return {
		root,
		update(selected: boolean, stats: CardStats) {
			if (stats.name && stats.name !== title.textContent) {
				title.textContent = stats.name;
				mark.textContent = initial(stats.name);
			}
			glyph.dataset.glyph = stateGlyphs[stats.mind];
			root.dataset.mind = stats.mind;
			mind.textContent = stats.label;
			health.value = stats.health;
			health.classList.toggle("is-low", stats.health < health.low);
			task.textContent = stats.task;
			for (const { need, meter } of rows) {
				meter.value = stats.needs[need];
				// Fatigue is the one need that is bad when high.
				meter.dataset.low = String(
					need === "fatigue" ? stats.needs[need] > 70 : stats.needs[need] < 30,
				);
			}
			wound.hidden = !stats.wound;
			wound.textContent = stats.wound
				? `${formatMessage("markWound")} ${stats.wound}`
				: "";
			image.hidden = !stats.portrait;
			if (stats.portrait && image.src !== stats.portrait)
				image.src = stats.portrait;
			root.classList.toggle("kf-base-chip--on", selected);
			root.setAttribute("aria-pressed", String(selected));
		},
	};
}
