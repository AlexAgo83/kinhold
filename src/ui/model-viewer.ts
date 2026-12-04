import { createTranslator, type PlainMessage } from "./catalogs/format-message";
import { element } from "./dom";
import "./model-viewer.css";

type Model = { id: string; source: string; author: string; license: string };
type Preview = {
	show(id: string): Promise<
		| {
				drawn: Promise<boolean>;
				triangles: number;
				animations: string[];
				factionPatterns: boolean;
		  }
		| undefined
	>;
	play(name: string | undefined): void;
	tint(kind: "company" | "villager" | "raider" | undefined): void;
	hour(hour: number): void;
};

export function mountModelViewer<Id extends string>(
	models: readonly (Model & { id: Id })[],
	createPreview: (canvas: HTMLCanvasElement) => Omit<Preview, "show"> & {
		show(id: Id): ReturnType<Preview["show"]>;
	},
) {
	const query = new URLSearchParams(location.search);
	const { formatMessage: msg, locale } = createTranslator(
		query.get("lang") === "fr"
			? ["fr"]
			: query.get("lang") === "en"
				? ["en"]
				: navigator.languages,
	);
	document.documentElement.lang = locale;
	document.title = msg("modelsTitle");
	const main = element("main", "kf-models");
	const header = element("header", "kf-models__header");
	const controls = element("div", "kf-models__controls");
	const details = element("p", "kf-models__details");
	const status = element("p", "kf-models__status");
	status.setAttribute("role", "status");
	const canvas = element("canvas", "kf-models__canvas");
	canvas.tabIndex = 0;
	canvas.setAttribute("aria-label", msg("modelsOrbit"));

	const picker = (
		key: PlainMessage,
		options: readonly (readonly [string, string])[],
	) => {
		const label = element("label", "kf-models__control", msg(key));
		const select = element("select");
		pickOptions(select, options);
		label.append(select);
		return { label, select };
	};
	const titleKey = (id: Id) => `model_${id}` as PlainMessage;
	const model = picker(
		"modelsModel",
		models.map(({ id }) => [id, msg(titleKey(id))]),
	);
	const light = picker("modelsLight", [
		["5", msg("modelsDawn")],
		["12", msg("modelsNoon")],
		["18", msg("modelsDusk")],
		["22", msg("modelsNight")],
	]);
	light.select.value = "12";
	const animation = picker("modelsAnimation", []);
	const tint = picker("modelsTint", [
		["original", msg("modelsOriginal")],
		["company", msg("fordFactionCompany")],
		["villager", msg("fordFactionVillage")],
		["raider", msg("fordFactionRaiders")],
	]);
	const theme = picker("theme", [
		["parchment", msg("parchment")],
		["dusk", msg("dusk")],
	]);
	const applyTheme = () => {
		document.documentElement.dataset.theme = theme.select.value;
	};
	theme.select.value =
		query.get("theme") === "dusk" ||
		(!query.has("theme") && matchMedia("(prefers-color-scheme: dark)").matches)
			? "dusk"
			: "parchment";
	theme.select.onchange = applyTheme;
	applyTheme();
	const gallery = element("a", "", msg("gallery"));
	gallery.href = "/ui-gallery";
	header.append(element("h1", "", msg("modelsTitle")), gallery, theme.label);
	controls.append(model.label, light.label, animation.label, tint.label);
	main.append(header, controls, canvas, status, details);
	document.body.append(main);
	let preview: ReturnType<typeof createPreview>;
	try {
		preview = createPreview(canvas);
	} catch (error) {
		console.error(error);
		status.textContent = msg("modelsError");
		return;
	}
	function setTint() {
		const value = tint.select.value;
		preview.tint(
			value === "company" || value === "villager" || value === "raider"
				? value
				: undefined,
		);
	}
	tint.select.onchange = setTint;
	light.select.onchange = () => preview.hour(Number(light.select.value));
	animation.select.onchange = () =>
		preview.play(animation.select.value || undefined);

	function link(href: string, text: string) {
		const anchor = element("a", "", text);
		anchor.href = href;
		return anchor;
	}
	let selection = 0;
	async function show() {
		const entry = models.find(({ id }) => id === model.select.value);
		if (!entry) return;
		const current = ++selection;
		canvas.removeAttribute("data-model");
		status.textContent = msg("modelsLoading");
		details.replaceChildren();
		animation.select.disabled = true;
		tint.select.disabled = true;
		try {
			const result = await preview.show(entry.id);
			if (current !== selection || !result) return;
			pickOptions(animation.select, [
				["", msg("modelsStill")],
				...result.animations.map((name) => [name, name] as const),
			]);
			animation.select.disabled = !result.animations.length;
			tint.select.disabled = !result.factionPatterns;
			if (!tint.select.disabled) setTint();
			const count = new Intl.NumberFormat(locale).format(result.triangles);
			details.append(
				element("span", "", msg("modelsTriangles", { count })),
				link(entry.source, msg("modelsSource", { author: entry.author })),
				link(entry.license, msg("modelsLicense")),
			);
			if (!(await result.drawn) || current !== selection) return;
			status.textContent = "";
			canvas.dataset.model = entry.id;
		} catch (error) {
			if (current !== selection) return;
			console.error(error);
			status.textContent = msg("modelsError");
		}
	}
	model.select.onchange = () => void show();
	void show();
}

function pickOptions(
	select: HTMLSelectElement,
	values: readonly (readonly [string, string])[],
) {
	select.replaceChildren(
		...values.map(([value, name]) => {
			const option = element("option", "", name);
			option.value = value;
			return option;
		}),
	);
}
