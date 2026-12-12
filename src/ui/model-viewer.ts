import { createTranslator, type Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { fordPreferences } from "./ford-preferences";
import { initializeMotion, isMotionReduced, onMotionChange } from "./motion";
import { settingButton } from "./settings-stepper";
import {
	studioLink,
	studioRange,
	studioSegments,
	studioStepper,
} from "./studio-controls";
import { studioEquipment } from "./studio-equipment";
import {
	type StudioEntry,
	type Summary,
	studioLibrary,
	triangleBudgets,
} from "./studio-library";
import { type StudioFrame, studioTransport } from "./studio-transport";
import "./design-system";
import "./character-creator.css";
import "./model-viewer.css";

const bodyRanges = [
	["build", "modelsBuild", -1, 1, 0.05, 0],
	["height", "modelsHeight", 0.85, 1.15, 0.01, 1],
	["legs", "modelsLegs", 0.8, 1.2, 0.01, 1],
	["arms", "modelsArms", 0.8, 1.2, 0.01, 1],
	["shoulders", "modelsShoulders", 0.8, 1.25, 0.01, 1],
	["head", "modelsHead", 0.8, 1.2, 0.01, 1],
] as const;
type Proportions = Record<(typeof bodyRanges)[number][0], number>;
type ModelFacts = {
	drawn: Promise<boolean>;
	triangles: number;
	materials: number;
	textures: number;
	bones: number;
	animations: string[];
	proportions: boolean;
	garments: string[];
	heads: string[];
	hairs: string[];
	beards: string[];
};
type Preview<Id> = {
	show(id: Id): Promise<ModelFacts | undefined>;
	play(name: string | undefined): void;
	speed(ratio: number): void;
	step(): void;
	proportions(values: Proportions): void;
	scale(ratio: number): void;
	wear(worn: string[], head?: string, hair?: string, beard?: string): void;
	hour(hour: number): void;
};

export function mountModelViewer<Id extends string>(
	models: readonly StudioEntry<Id>[],
	createPreview: (
		canvas: HTMLCanvasElement,
		reportFrame: (frame: StudioFrame | undefined) => void,
	) => Preview<Id>,
	measure: (id: Id) => Promise<Summary>,
	/** A page that sits beside the model library, built by the app: the Combat tab. */
	extra?: {
		build(
			translator: Translator,
			theme: () => "parchment" | "dusk",
		): { root: HTMLElement; redraw(): void };
		/** The World tab: the whole Broad from above. */
		world?(
			translator: Translator,
			theme: () => "parchment" | "dusk",
		): { root: HTMLElement; redraw(): void };
	},
	beforeLeave?: () => void,
) {
	const query = new URLSearchParams(location.search);
	const language = query.get("lang");
	const preferences = fordPreferences(
		createTranslator(navigator.languages).locale,
	);
	const translator = createTranslator([
		language === "en" || language === "fr"
			? language
			: preferences.values.language,
	]);
	const { formatMessage: msg, locale } = translator;
	initializeMotion();
	document.documentElement.lang = locale;
	document.title = msg("modelsTitle");

	const main = element("main", "kf-creator kf-models");
	const frame = element("div", "kf-models__frame");
	const pane = element("section", "kf-models__preview");
	const stage = element("div", "kf-models__stage");
	const canvas = element("canvas", "kf-creator__view");
	canvas.tabIndex = 0;
	canvas.setAttribute("aria-label", msg("modelsOrbit"));
	const status = element("p", "kf-models__status");
	status.setAttribute("role", "status");
	const hint = element("p", "kf-models__hint", msg("creatorOrbitHint"));
	const light = studioSegments<number>(
		translator,
		"modelsLight",
		[
			[6, msg("modelsDawn")],
			[12, msg("modelsNoon")],
			[18, msg("modelsDusk")],
			[0, msg("modelsNight")],
		],
		12,
		(hour) => preview.hour(hour),
	);
	light.root.classList.add("kf-models__lights", "kf-paper");
	stage.append(canvas, hint, light.root, status);
	const transport = studioTransport(
		translator,
		canvas,
		() => preview,
		isMotionReduced(),
	);
	onMotionChange(() => {
		if (preview && isMotionReduced()) transport.pause();
	});
	pane.append(stage, transport.root);

	const inspector = element("section", "kf-models__inspector kf-paper");
	const facts = element("header", "kf-models__facts");
	const tabs = element("div", "kf-models__tabs");
	tabs.setAttribute("role", "tablist");
	tabs.setAttribute("aria-label", msg("modelsInspector"));
	const panel = element("div", "kf-models__tab");
	panel.id = "studio-inspector-tab";
	panel.setAttribute("role", "tabpanel");
	const theme = studioStepper(translator, "theme", (value) => {
		if (value === "dusk" || value === "parchment")
			preferences.set("theme", value);
	});
	const themeOverride = query.get("theme");
	theme.options(
		[
			["parchment", msg("parchment")],
			["dusk", msg("dusk")],
		],
		themeOverride === "dusk" || themeOverride === "parchment"
			? themeOverride
			: document.documentElement.dataset.theme,
	);
	document.documentElement.dataset.theme = theme.current;
	const animationPanel = element("div");
	animationPanel.append(theme.root, transport.clips);
	inspector.append(facts, tabs, panel);

	const count = new Intl.NumberFormat(locale);
	const percent = new Intl.NumberFormat(locale, { style: "percent" });
	const equipment = studioEquipment(translator, (...args) =>
		preview.wear(...args),
	);
	const body = element("div");
	const values = Object.fromEntries(
		bodyRanges.map(([key, , , , , initial]) => [key, initial]),
	) as Proportions;
	const bodySliders = bodyRanges.map(([key, label, min, max, step, initial]) =>
		studioRange(
			msg(label),
			min,
			max,
			step,
			initial,
			(value) =>
				key === "build"
					? count.format(Math.round(value * 100))
					: percent.format(value),
			(value) => {
				values[key] = value;
				preview.proportions(values);
			},
		),
	);
	body.append(
		...bodySliders.map(({ root }) => root),
		settingButton(msg("modelsReset"), () => {
			bodyRanges.forEach(([key, , , , , initial], index) => {
				values[key] = initial;
				bodySliders[index]?.update(initial);
			});
			preview.proportions(values);
		}),
	);
	const scale = studioRange(
		msg("modelsScale"),
		0.5,
		1.5,
		0.01,
		1,
		(value) => percent.format(value),
		(value) => preview.scale(value),
	);
	const origin = element("div", "kf-models__origin");
	const library = studioLibrary(
		translator,
		models,
		measure,
		(entry) => void show(entry),
	);
	frame.append(library.rail, library.root, pane, inspector);
	const sim = extra?.build(translator, () =>
		document.documentElement.dataset.theme === "dusk" ? "dusk" : "parchment",
	);
	if (sim) sim.root.hidden = true;
	const world = extra?.world?.(translator, () =>
		document.documentElement.dataset.theme === "dusk" ? "dusk" : "parchment",
	);
	if (world) world.root.hidden = true;
	const nav = element("nav", "kf-models__nav");
	nav.setAttribute("aria-label", msg("modelsTitle"));
	type Page = "models" | "equipment" | "combat" | "world";
	const pages: (readonly [Page, string])[] = [
		["models", msg("simModelsTab")],
		["equipment", msg("modelsEquipment")],
	];
	if (sim) pages.push(["combat", msg("simTab")]);
	if (world) pages.push(["world", msg("worldTab")]);
	const navButtons = pages.map(([page, label]) =>
		settingButton(label, () => open(page)),
	);
	function open(page: Page) {
		// Models and Equipment share the stage, the library and the inspector; only the inspector's tabs differ.
		if (page !== "combat" && page !== "world") mode = page;
		frame.hidden = page === "combat" || page === "world";
		frame.dataset.mode = mode;
		if (sim) sim.root.hidden = page !== "combat";
		if (world) world.root.hidden = page !== "world";
		for (const [index, [name]] of pages.entries())
			navButtons[index]?.setAttribute("aria-pressed", String(name === page));
		if (page === "combat") sim?.redraw();
		else if (page === "world") world?.redraw();
		// Dressing a model needs a character: step to the characters when something else is on show.
		else if (page === "equipment" && shown && shown.category !== "characters")
			library.start();
		else showTabs(lastCharacter, lastProportions);
	}
	navButtons[0]?.setAttribute("aria-pressed", "true");
	nav.append(...navButtons);
	if (sim && query.get("tab") === "combat") open("combat");
	if (world && query.get("tab") === "world") open("world");
	main.append(nav, frame);
	if (sim) main.append(sim.root);
	if (world) main.append(world.root);
	document.body.append(main);
	let preview: Preview<Id>;
	try {
		preview = createPreview(canvas, transport.frame);
	} catch (error) {
		console.error(error);
		status.textContent = msg("modelsError");
		return;
	}

	let mode: "models" | "equipment" = "models";
	let shown: StudioEntry<Id> | undefined;
	let lastCharacter = false;
	let lastProportions = false;
	let activeTab: HTMLButtonElement | undefined;
	function showTabs(character: boolean, hasProportions: boolean) {
		lastCharacter = character;
		lastProportions = hasProportions;
		const options =
			mode === "equipment" && character
				? ([[msg("modelsEquipment"), equipment.root]] as const)
				: character
					? ([
							[msg("modelsAnimation"), animationPanel],
							[
								msg("modelsProportions"),
								hasProportions
									? body
									: element("p", "", msg("modelsNoProportions")),
							],
							[msg("modelsFace"), equipment.appearance],
						] as const)
					: ([
							[msg("modelsAnimation"), animationPanel],
							[msg("modelsScale"), scale.root],
							[msg("modelsOrigin"), origin],
						] as const);
		const buttons = options.map(([label], index) => {
			const tab = settingButton(label, () => activate(index));
			tab.id = `studio-tab-${index}`;
			tab.setAttribute("role", "tab");
			tab.setAttribute("aria-controls", panel.id);
			return tab;
		});
		tabs.replaceChildren(...buttons);
		function activate(index: number) {
			const tab = buttons[index];
			const option = options[index];
			if (!tab || !option) return;
			activeTab = tab;
			for (const button of buttons)
				button.setAttribute("aria-selected", String(button === tab));
			panel.hidden = false;
			panel.setAttribute("aria-labelledby", tab.id);
			panel.replaceChildren(option[1]);
		}
		activate(0);
	}

	let selection = 0;
	async function show(entry: StudioEntry<Id> | undefined) {
		const current = ++selection;
		shown = entry;
		delete canvas.dataset.model;
		canvas.tabIndex = -1;
		stage.classList.add("kf-models__stage--loading");
		status.textContent = entry ? msg("modelsLoading") : "";
		facts.replaceChildren();
		tabs.replaceChildren();
		activeTab = undefined;
		panel.hidden = true;
		transport.show([]);
		if (!entry) return;
		try {
			const [result, summary] = await Promise.all([
				preview.show(entry.id),
				measure(entry.id).catch(() => undefined),
			]);
			if (current !== selection || !result) return;
			const character = entry.category === "characters";
			if (result.proportions) preview.proportions(values);
			if (character) equipment.show(result);
			scale.update(1);
			origin.replaceChildren(
				studioLink(msg("modelsSource", { author: entry.author }), entry.source),
			);
			facts.replaceChildren(
				modelFacts(translator, library.title(entry.id), entry, result, summary),
			);
			showTabs(character, result.proportions);
			transport.show(result.animations);
			stage.classList.remove("kf-models__stage--loading");
			if (!(await result.drawn) || current !== selection) return;
			status.textContent = "";
			canvas.dataset.model = entry.id;
			canvas.tabIndex = 0;
		} catch (error) {
			if (current !== selection) return;
			console.error(error);
			status.textContent = msg("modelsError");
		}
	}
	main.addEventListener("keydown", (event) => {
		if (event.key !== "Escape" || event.defaultPrevented) return;
		if (
			activeTab &&
			!panel.hidden &&
			inspector.contains(document.activeElement)
		) {
			panel.hidden = true;
			activeTab.setAttribute("aria-selected", "false");
			activeTab.focus();
		} else {
			beforeLeave?.();
			location.href = "/";
		}
	});
	library.start();
}

function modelFacts<Id>(
	{ formatMessage: msg, locale }: Translator,
	title: string,
	entry: StudioEntry<Id>,
	facts: ModelFacts,
	summary: Summary | undefined,
) {
	const root = element("div");
	const list = element("dl");
	const count = new Intl.NumberFormat(locale);
	const row = (label: string, value: string | HTMLElement) => {
		const reading = element("dd");
		reading.append(value);
		list.append(element("dt", "", label), reading);
	};
	row(msg("modelsFactTriangles"), count.format(facts.triangles));
	row(msg("modelsMaterials"), count.format(facts.materials));
	row(msg("modelsTextures"), count.format(facts.textures));
	if (entry.category === "characters")
		row(msg("modelsBones"), count.format(facts.bones));
	const file = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	row(
		msg("modelsFileSize"),
		summary
			? msg("modelsMegabytes", {
					value: file.format(summary.bytes / 1_000_000),
				})
			: msg("modelsMetricsUnavailable"),
	);
	row(
		msg("modelsFactLicense"),
		studioLink(
			msg(
				entry.license.includes("creativecommons.org")
					? "modelsLicense"
					: "modelsLicenseOther",
			),
			entry.license,
		),
	);
	const limit = triangleBudgets[entry.category ?? "objects"];
	const within = facts.triangles <= limit;
	const budget = element("p", "kf-models__budget");
	const glyph = element(
		"span",
		within ? "kf-models__within" : "kf-models__over",
		msg(within ? "modelsWithinGlyph" : "modelsOverGlyph"),
	);
	glyph.setAttribute("aria-hidden", "true");
	budget.append(
		glyph,
		within
			? msg("modelsWithinBudget")
			: msg(
					entry.category === "characters"
						? "modelsCrowdBudget"
						: "modelsOverBudget",
					{ count: count.format(limit) },
				),
	);
	root.append(element("h2", "", title), list, budget);
	if (entry.category === "characters")
		root.append(
			studioLink(msg("modelsSource", { author: entry.author }), entry.source),
		);
	return root;
}
