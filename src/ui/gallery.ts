import { button } from "./button";
import {
	createTranslator,
	type PlainMessage,
	type Translator,
} from "./catalogs/format-message";
import { orderKeys } from "./component-state";
import { element } from "./dom";
import { galleryPortraits, previewMemory } from "./gallery-portraits";
import { gauge } from "./gauge";
import { memoryTooltip } from "./memory-tooltip";
import { isMotionReduced, motionSetting, watchMotion } from "./motion";
import { orderBar } from "./order-bar";
import { panel } from "./panel";
import "./gallery.css";

type Theme = "parchment" | "dusk";

export function mountGallery() {
	const query = new URLSearchParams(location.search);
	let translator = createTranslator(
		query.get("lang") === "fr"
			? ["fr"]
			: query.get("lang") === "en"
				? ["en"]
				: navigator.languages,
	);
	let theme: Theme = query.get("theme") === "dusk" ? "dusk" : "parchment";
	const main = element("main", "kf-gallery");
	document.body.append(main);
	let animations: AbortController | undefined;

	function render(focus?: "theme" | "language") {
		animations?.abort();
		animations = new AbortController();
		const { formatMessage, locale } = translator;
		document.documentElement.lang = locale;
		document.documentElement.dataset.theme = theme;
		document.title = formatMessage("gallery");

		const header = element("header", "kf-gallery__header");
		const settings = element("div", "kf-gallery__settings");
		const themeControl = picker(translator, "theme", theme, [
			["parchment", "parchment"],
			["dusk", "dusk"],
		]);
		const languageControl = picker(translator, "language", locale, [
			["en", "english"],
			["fr", "french"],
		]);
		function update() {
			query.set("theme", theme);
			query.set("lang", translator.locale);
			history.replaceState(null, "", `?${query}`);
		}
		themeControl.select.addEventListener("change", () => {
			theme = themeControl.select.value === "dusk" ? "dusk" : "parchment";
			update();
			render("theme");
		});
		languageControl.select.addEventListener("change", () => {
			translator = createTranslator([languageControl.select.value]);
			update();
			render("language");
		});
		settings.append(
			themeControl.label,
			languageControl.label,
			motionSetting(translator),
		);
		header.append(element("h1", "", formatMessage("gallery")), settings);

		const grid = element("div", "kf-gallery__grid");
		const sections = buildExamples(grid, translator, animations.signal);
		main.replaceChildren(header, grid);
		sections();
		if (focus === "theme") themeControl.select.focus();
		if (focus === "language") languageControl.select.focus();
	}
	render();
}

function picker(
	{ formatMessage }: Translator,
	name: PlainMessage,
	current: string,
	values: readonly (readonly [string, PlainMessage])[],
) {
	const label = element("label", "", formatMessage(name));
	const select = element("select");
	for (const [value, key] of values) {
		const option = element("option", "", formatMessage(key));
		option.value = value;
		select.append(option);
	}
	select.value = current;
	label.append(select);
	return { label, select };
}

function buildExamples(
	grid: HTMLElement,
	translator: Translator,
	signal: AbortSignal,
) {
	const { formatMessage } = translator;
	function example(title: PlainMessage) {
		const section = element("section", "kf-example");
		const stage = element("div", "kf-example__stage");
		section.append(
			element("h2", "kf-example__label", formatMessage(title)),
			stage,
		);
		grid.append(section);
		return stage;
	}

	const actions = example("buttons");
	actions.classList.add("kf-example__actions");
	const primary = button(translator, {
		label: "openGate",
		primary: true,
		shortcut: { key: "E", label: "keyE" },
		shortcutScope: actions,
	});
	const secondary = button(translator, { label: "waitForDusk" });
	actions.append(
		primary.root,
		secondary.root,
		button(translator, { label: "bribeLatch", disabledReason: "latchReason" })
			.root,
	);

	const sheets = example("panels");
	const squad = panel(translator, {
		title: "squad",
		meta: { day: 41, shut: 412 },
		rows: [
			gauge(translator, { label: "food", value: 62 }).root,
			gauge(translator, { label: "water", value: 44 }).root,
			gauge(translator, { label: "morale", value: 24, danger: 30 }).root,
		],
		actions: [
			button(translator, { label: "camp" }),
			button(translator, {
				label: "march",
				primary: true,
				shortcut: { key: "M", label: "keyM" },
				shortcutScope: sheets,
			}),
		],
	});
	const opener = button(translator, {
		label: "openSquad",
		onPress: () => squad.open(opener.control),
	});
	sheets.append(squad.root, opener.root);

	const needs = example("gauges");
	const hunger = gauge(translator, { label: "hunger", value: 74, danger: 30 });
	const meterGroup = element("div", "kf-gallery__meters kf-paper");
	meterGroup.append(
		hunger.root,
		gauge(translator, { label: "blood", value: 22, danger: 30 }).root,
		gauge(translator, { label: "spillCharge", value: 48, spill: true }).root,
	);
	needs.append(meterGroup);

	const people = example("portraits");
	const portraits = galleryPortraits(translator);
	people.append(...portraits.map(({ root }) => root));
	signal.addEventListener(
		"abort",
		() => {
			for (const person of portraits) person.closeMemory();
		},
		{ once: true },
	);

	const commands = example("orders");
	let orderIndex = 0;
	let usedOrders = false;
	const orders = orderBar(translator, "move", () => {
		usedOrders = true;
	});
	commands.append(orders.root);

	const notes = example("memoryTooltip");
	const note = memoryTooltip(translator, previewMemory);
	notes.append(note.root);

	return () => {
		squad.open();
		note.show(0, false);
		const controls = [primary.control, secondary.control];
		let buttonIndex = 0;
		function clearFeedback() {
			for (const control of controls)
				control.classList.remove("is-hover", "is-press");
			portraits[1]?.root.classList.remove("is-hover");
		}
		signal.addEventListener("abort", clearFeedback, { once: true });
		watchMotion(() => {
			if (isMotionReduced()) clearFeedback();
		}, signal);
		let start = performance.now();
		let cycle = -1;
		let valueIndex = -1;
		let latestOrder = 0;
		let panelCycle = 0;
		let noteCycle = 0;
		function demo() {
			if (!grid.isConnected || isMotionReduced()) {
				start = performance.now();
				cycle = valueIndex = -1;
				latestOrder = panelCycle = noteCycle = 0;
				return;
			}
			const elapsed = performance.now() - start;
			portraits[1]?.root.classList.toggle(
				"is-hover",
				elapsed >= 3000 && elapsed % 3000 < 1400,
			);
			const currentCycle = Math.floor(elapsed / 2000);
			if (cycle !== currentCycle) {
				clearFeedback();
				buttonIndex = currentCycle % controls.length;
				cycle = currentCycle;
			}
			const phase = elapsed % 2000;
			const control = controls[buttonIndex];
			control?.classList.toggle("is-hover", phase < 1500);
			control?.classList.toggle("is-press", phase >= 700 && phase < 860);
			const values = [74, 26, 58, 91];
			const index = Math.floor(elapsed / 2200);
			if (index !== valueIndex) {
				hunger.setValue(values[index % values.length] ?? 74);
				portraits[1]?.setComposure(index % 2 ? 66 : 52, "shaken");
				valueIndex = index;
			}
			const orderCycle = Math.floor(elapsed / 1600);
			if (orderCycle !== latestOrder && !usedOrders) {
				orderIndex = (orderIndex + 1) % orderKeys.length;
				const order = orderKeys[orderIndex];
				if (order) orders.select(order);
				latestOrder = orderCycle;
			}
			const nextPanel = Math.floor(elapsed / 4200);
			if (
				panelCycle !== nextPanel &&
				!sheets.contains(document.activeElement) &&
				!squad.root.inert
			) {
				squad.open();
				panelCycle = nextPanel;
			}
			const nextNote = Math.floor(elapsed / 4600);
			if (noteCycle !== nextNote) {
				note.show(0, false);
				noteCycle = nextNote;
			}
		}
		const timer = setInterval(demo, 50);
		signal.addEventListener("abort", () => clearInterval(timer), {
			once: true,
		});
	};
}
