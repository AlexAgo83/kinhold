import { createTranslator, type Translator } from "./catalogs/format-message";
import { createButton } from "./components/button";
import { element, setText } from "./components/dom";
import { galleryBust } from "./components/gallery-art";
import { createGauge } from "./components/gauge";
import {
	createMemoryTooltip,
	replayTooltip,
} from "./components/memory-tooltip";
import { createOrderBar, type Order } from "./components/order-bar";
import { createPanel } from "./components/panel";
import { createPortrait } from "./components/portrait";
import { createMotion, type Motion, motionSetting } from "./motion";
import { applyTheme, type Theme } from "./tokens";
import "./components/fonts.css";
import "./components/paper.css";
import "./gallery.css";

function memory({ formatMessage }: Translator) {
	return createMemoryTooltip({
		title: formatMessage("ilseAndVarn"),
		relationship: formatMessage("trustsHim"),
		state: "calm",
		memories: [
			{
				kind: "helped",
				strength: 3,
				parts: [{ text: formatMessage("savedMemory") }],
			},
			{
				kind: "helped",
				strength: 2,
				parts: [{ text: formatMessage("waterMemory") }],
			},
			{
				kind: "hurt",
				strength: 1,
				parts: [
					{ text: formatMessage("spillMemoryBefore") },
					{ text: formatMessage("spillLens"), spill: true },
					{ text: formatMessage("spillMemoryAfter") },
				],
			},
		],
	});
}

function showPortraits(translator: Translator, motion: Motion) {
	const { formatMessage } = translator;
	const portraits = element("div", "kf-gallery-portraits");
	const varn = formatMessage("varn");
	const ilse = formatMessage("ilse");
	const odo = formatMessage("odo");
	const bond = formatMessage("bond");
	const grudge = formatMessage("grudge");
	const calm = createPortrait({
		name: varn,
		role: formatMessage("varnRole"),
		state: "calm",
		stateLabel: formatMessage("calm"),
		composure: 86,
		art: galleryBust("#5b6b3a", "#c89a72", "#3a2a1e"),
		bonds: [{ name: ilse, description: bond, kind: "bond", strength: 1 }],
		memory: memory(translator),
	});
	const shaken = createPortrait({
		name: ilse,
		role: formatMessage("ilseRole"),
		state: "shaken",
		stateLabel: formatMessage("shaken"),
		composure: 52,
		art: galleryBust("#8a4a32", "#a87652", "#8a4a32", true),
		bonds: [
			{ name: varn, description: bond, kind: "bond", strength: 2 },
			{ name: odo, description: grudge, kind: "grudge", strength: 1 },
		],
		memory: memory(translator),
	});
	const breaking = createPortrait({
		name: odo,
		role: formatMessage("odoRole"),
		state: "breaking",
		stateLabel: formatMessage("breaking"),
		composure: 18,
		art: galleryBust("#3e4a52", "#7b5a40", "#5a4a3a"),
		bonds: [{ name: ilse, description: grudge, kind: "grudge", strength: 1 }],
	});
	portraits.append(calm.node, shaken.node, breaking.node);
	let shift = false;
	cycle(
		motion,
		3000,
		() => {
			shift = !shift;
			shaken.setComposure(shift ? 34 : 52);
			shaken.node.classList.add("is-hover");
			window.setTimeout(() => shaken.node.classList.remove("is-hover"), 1400);
		},
		() => shaken.node.classList.remove("is-hover"),
	);
	return portraits;
}

function cycle(
	motion: Motion,
	duration: number,
	animate: () => void,
	settle?: () => void,
): void {
	let timer: number | undefined;
	function update(reduced: boolean): void {
		clearInterval(timer);
		if (reduced) settle?.();
		else timer = window.setInterval(animate, duration);
	}
	motion.subscribe(update);
	update(motion.reduced());
}

function showPanel(translator: Translator, motion: Motion) {
	const { formatMessage } = translator;
	const gauge = (label: ReturnType<typeof formatMessage>, value: number) =>
		createGauge(translator, motion, { label, value }).node;
	const wrapper = element("div", "kf-gallery-panel");
	const reopen = createButton(translator, {
		label: formatMessage("openSquad"),
		onAction: () => {
			reopen.node.hidden = true;
			panel.show();
			panel.node.focus();
		},
	});
	const panel = createPanel(translator, motion, {
		title: formatMessage("squad"),
		meta: formatMessage("squadDate"),
		rows: [
			gauge(formatMessage("food"), 62),
			gauge(formatMessage("water"), 44),
			gauge(formatMessage("morale"), 24),
		],
		secondaryActions: [
			createButton(translator, { label: formatMessage("makeCamp") }).node,
		],
		primaryAction: createButton(translator, {
			label: formatMessage("marchOn"),
			variant: "primary",
			shortcut: formatMessage("keyM"),
		}).node,
		onClose: () => {
			reopen.node.hidden = false;
			reopen.button.focus();
		},
	});
	reopen.node.hidden = true;
	wrapper.append(panel.node, reopen.node);
	cycle(motion, 4200, () => {
		if (
			!panel.node.hidden &&
			!panel.node.contains(document.activeElement) &&
			!panel.node.matches(":hover")
		)
			panel.show();
	});
	return wrapper;
}

function showActions(translator: Translator, motion: Motion) {
	const { formatMessage } = translator;
	const row = element("div", "kf-gallery-buttons");
	const primary = createButton(translator, {
		label: formatMessage("openGate"),
		variant: "primary",
		shortcut: formatMessage("keyE"),
	});
	const secondary = createButton(translator, {
		label: formatMessage("waitDusk"),
	});
	const disabled = createButton(translator, {
		label: formatMessage("bribeLatch"),
		disabledReason: formatMessage("bribeReason"),
	});
	row.append(primary.node, secondary.node, disabled.node);
	let alternate = false;
	let timeouts: number[] = [];
	function settle(): void {
		for (const timeout of timeouts) clearTimeout(timeout);
		for (const { button } of [primary, secondary])
			button.classList.remove("is-hover", "is-press");
	}
	cycle(
		motion,
		2000,
		() => {
			alternate = !alternate;
			const button = alternate ? secondary.button : primary.button;
			settle();
			button.classList.add("is-hover");
			timeouts = [
				window.setTimeout(() => button.classList.add("is-press"), 700),
				window.setTimeout(() => button.classList.remove("is-press"), 860),
				window.setTimeout(() => button.classList.remove("is-hover"), 1500),
			];
		},
		settle,
	);
	return row;
}

const orderIds = ["move", "attack", "guard", "work", "retreat"] as const;
const orderKeys = ["keyF1", "keyF2", "keyF3", "keyF4", "keyF5"] as const;

function showOrders(translator: Translator, motion: Motion): HTMLElement {
	const { formatMessage } = translator;
	const orders = orderIds.map((id, i) => ({
		id,
		label: formatMessage(id),
		key: formatMessage(orderKeys[i] ?? "keyF1"),
	}));
	let active: Order = "move";
	const bar = createOrderBar(translator, orders, active, (order) => {
		active = order;
	});
	cycle(motion, 1600, () => {
		if (bar.node.contains(document.activeElement) || bar.node.matches(":hover"))
			return;
		active =
			orderIds[(orderIds.indexOf(active) + 1) % orderIds.length] ?? "move";
		bar.select(active);
	});
	return bar.node;
}

function showGauges(translator: Translator, motion: Motion): HTMLElement {
	const { formatMessage } = translator;
	const wrapper = element("div", "kf-gallery-gauges");
	const hunger = createGauge(translator, motion, {
		label: formatMessage("hunger"),
		value: 74,
	});
	const blood = createGauge(translator, motion, {
		label: formatMessage("blood"),
		value: 22,
	});
	const spill = createGauge(translator, motion, {
		label: formatMessage("spillCharge"),
		value: 48,
		spill: true,
	});
	wrapper.append(hunger.node, blood.node, spill.node);
	let high = true;
	cycle(motion, 2200, () => {
		high = !high;
		hunger.setValue(high ? 74 : 26);
	});
	return wrapper;
}

function gallerySample(locale: "en" | "fr", motion: Motion): HTMLElement {
	const translator = createTranslator([locale]);
	const sample = element("section", "kf-gallery-sample");
	sample.lang = locale;
	const language = translator.formatMessage(
		locale === "en" ? "english" : "french",
	);
	const note = memory(translator);
	note.classList.add("is-in");
	cycle(motion, 4600, () => replayTooltip(note));
	sample.append(
		element("h3", "", language),
		showActions(translator, motion),
		showPanel(translator, motion),
		showPortraits(translator, motion),
		showGauges(translator, motion),
		showOrders(translator, motion),
		note,
	);
	return sample;
}

export function mountGallery(translator: Translator): void {
	const { locale, formatMessage } = translator;
	document.documentElement.lang = locale;
	setText(
		document.head.querySelector("title") ??
			document.head.appendChild(element("title")),
		formatMessage("gallery"),
	);
	const root = element("main", "kf-ui kf-gallery");
	const requestedTheme = new URLSearchParams(location.search).get("theme");
	applyTheme(root, requestedTheme === "dusk" ? "dusk" : "parchment");
	const motion = createMotion(root);
	const header = element("header", "kf-gallery-header");
	header.append(
		element("h1", "", formatMessage("gallery")),
		motionSetting(translator, motion),
	);
	root.append(header);
	const themes: readonly Theme[] =
		requestedTheme === "parchment" || requestedTheme === "dusk"
			? [requestedTheme]
			: ["parchment", "dusk"];
	for (const theme of themes) {
		const section = element("section", "kf-gallery-theme");
		applyTheme(section, theme);
		const samples = element("div", "kf-gallery-samples");
		samples.append(gallerySample("en", motion), gallerySample("fr", motion));
		section.append(element("h2", "", formatMessage(theme)), samples);
		root.append(section);
	}
	document.body.append(root);
}
