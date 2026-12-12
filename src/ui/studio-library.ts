import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element, icon, path } from "./dom";
import { settingButton } from "./settings-stepper";
import { studioLink } from "./studio-controls";

const categories = {
	characters: [
		"modelsCharacters",
		"modelsCharactersHint",
		"M12 9v5m-4 7 1-7h6l1 7M7 9h10M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
	],
	buildings: [
		"modelsBuildings",
		"modelsBuildingsHint",
		"M3 11l9-8 9 8M6 9v11h12V9M10 20v-6h4v6",
	],
	flora: [
		"modelsFlora",
		"modelsFloraHint",
		"M12 21v-9M12 15q-8 0-8-10 8 1 8 10m0 1q8 0 8-8-8 0-8 8",
	],
	objects: [
		"modelsObjects",
		"modelsObjectsHint",
		"M4 10l8-6 8 6v8l-8 3-8-3zm0 0 8 4 8-4m-8 4v7",
	],
} as const;

export const triangleBudgets = {
	// A figure file carries every garment, hairstyle, beard and its ten faces; a dressed figure draws one of
	// each, a share of it.
	characters: 70_000,
	buildings: 15_000,
	flora: 5_000,
	objects: 5_000,
} as const;

export type Category = keyof typeof categories;
export type StudioEntry<Id> = {
	id: Id;
	source: string;
	author: string;
	license: string;
	category?: Category;
	/** Has no model of its own and is shown by another's. */
	fallback?: boolean;
};
export type Summary = { bytes: number; triangles: number; animations: number };

export function studioLibrary<Id extends string>(
	translator: Translator,
	models: readonly StudioEntry<Id>[],
	measure: (id: Id) => Promise<Summary>,
	show: (entry: StudioEntry<Id> | undefined) => void,
) {
	const { formatMessage: msg, locale } = translator;
	const rail = element("nav", "kf-creator__rail");
	rail.setAttribute("aria-label", msg("modelsCategories"));
	const root = element("section", "kf-models__library kf-paper");
	const hint = element("p", "kf-models__category-hint");
	const search = element("input", "kf-models__search");
	const searchLabel = msg("modelsSearch");
	search.type = "search";
	search.placeholder = searchLabel;
	search.setAttribute("aria-label", searchLabel);
	const rows = element("div", "kf-models__rows");
	root.append(element("h1", "", msg("modelsTitle")), hint, search, rows);
	const count = new Intl.NumberFormat(locale);
	const normalize = (text: string) =>
		text
			.normalize("NFD")
			.replace(/\p{Mark}/gu, "")
			.toLocaleLowerCase(locale);
	const title = (id: Id) => msg(`model_${id}` as PlainMessage);
	let category: Category = "characters";
	let selected: Id | undefined;
	const buttons = new Map<Category, HTMLButtonElement>();
	const modelRows = new Map<Id, HTMLButtonElement>();

	function render() {
		const filter = normalize(search.value.trim());
		const entries = models.filter(
			(entry) => (entry.category ?? "objects") === category,
		);
		const matching = entries.filter(({ id }) =>
			normalize(title(id)).includes(filter),
		);
		rows.replaceChildren(...matching.map(row));
		if (!matching.length)
			rows.append(
				element(
					"p",
					"",
					msg(filter ? "modelsNoMatches" : "modelsEmptyCategory"),
				),
			);
		markSelected();
		return entries[0];
	}
	function markSelected() {
		for (const [id, button] of modelRows)
			button.setAttribute("aria-pressed", String(id === selected));
	}
	function select(entry: StudioEntry<Id> | undefined) {
		if (entry && selected === entry.id) return;
		selected = entry?.id;
		markSelected();
		show(entry);
	}
	function row(entry: StudioEntry<Id>, index: number) {
		const cached = modelRows.get(entry.id);
		if (cached) return cached;
		const button = settingButton("", () => select(entry));
		button.classList.add("kf-models__row");
		button.style.setProperty("--row-delay", `${index * 60}ms`);
		const swatch = element("span", "kf-models__swatch");
		swatch.dataset.category = entry.category ?? "objects";
		if (entry.fallback) swatch.dataset.fallback = "";
		const body = element("span");
		const metrics = element("small", "", msg("modelsMeasuring"));
		body.append(element("strong", "", title(entry.id)), metrics);
		if (entry.fallback)
			body.append(
				element("small", "kf-models__fallback", msg("modelsNoOwnModel")),
			);
		button.append(swatch, body);
		modelRows.set(entry.id, button);
		void measure(entry.id).then(
			({ triangles, animations }) => {
				const geometry = msg("modelsTriangles", {
					count: count.format(triangles),
				});
				metrics.textContent = animations
					? msg("modelsRowMetrics", {
							geometry,
							animations: msg(
								animations === 1
									? "modelsOneAnimation"
									: "modelsAnimationCount",
								{
									count: count.format(animations),
								},
							),
						})
					: geometry;
			},
			() => {
				metrics.textContent = msg("modelsMetricsUnavailable");
			},
		);
		return button;
	}
	function changeCategory(next: Category) {
		category = next;
		search.value = "";
		hint.textContent = msg(categories[category][1]);
		for (const [key, button] of buttons)
			button.setAttribute("aria-pressed", String(category === key));
		select(render());
		rows.scrollTop = 0;
	}

	for (const [key, [label, , drawing]] of Object.entries(categories)) {
		const next = key as Category;
		const button = settingButton(msg(label), () => {
			if (next !== category) changeCategory(next);
		});
		button.prepend(icon(24, path(drawing)));
		buttons.set(next, button);
		rail.append(button);
	}
	const home = studioLink(msg("modelsHome"), "/");
	home.className = "kf-models__home";
	rail.append(home);
	search.oninput = () => {
		render();
		rows.scrollTop = 0;
	};
	return { rail, root, title, start: () => changeCategory("characters") };
}
