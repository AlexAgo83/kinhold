import type { PlainMessage, Translator } from "./catalogs/format-message";
import { eyeColours, hairColours } from "./character-colours";
import type { Character } from "./character-creator";
import { swatchGrid } from "./character-creator-swatches";
import { type FaceSettings, faceSliders } from "./character-face";
import { element, icon, path } from "./dom";
import { itemIcon } from "./item-icons";
import { settingButton, stepper } from "./settings-stepper";

export type Preview = {
	frame(mode: "face" | "body"): void;
	rotate(radians: number): void;
	hour(hour: number): void;
	show(
		id: "woman-average-outfit" | "man-average-outfit",
	): Promise<(FaceStyles & { animations: string[] }) | undefined>;
	play(name: string | undefined, still: boolean): void;
	proportions(values: Character["proportions"]): void;
	wear(
		worn: string[],
		head?: string,
		hair?: string,
		beard?: string,
		face?: FaceSettings,
	): void;
	colour(skin: number, hair?: string, eyes?: string): void;
};
// Swatch colours shown for the renderer's six skin tones.
const appearanceTones = [
	[
		"skin",
		"creatorSkin",
		"creatorFace",
		["#f1d4bd", "#e2b89a", "#c99a78", "#a97a58", "#7f573e", "#563a2a"],
		1,
	],
] as const;
const colourGrids = [
	["hairColour", "creatorHairColour", "creatorLooks", hairColours],
	["eyeColour", "creatorEyeColour", "creatorFace", eyeColours],
] as const;

type FaceStyles = {
	heads: string[];
	hairs: string[];
	beards: string[];
};

const families = [
	[
		"creatorBody",
		"M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm-5 8 5-2 5 2m-5-2v6m0 0-3 6m3-6 3 6",
	],
	["creatorFace", "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm-3 10q3 3 6 0"],
	["creatorLooks", "M6 17c-4-7 0-13 6-13s10 6 6 13M6 10c4 0 7-2 9-5"],
	["creatorOutfit", "m8 4-5 5 3 3 2-1v9h8v-9l2 1 3-3-5-5c-1 4-7 4-8 0Z"],
	[
		"creatorOrigin",
		"m12 3 2.5 6 6.5.5-5 4 1.5 6.5-5.5-3.5L6.5 20 8 13.5l-5-4 6.5-.5Z",
	],
] as const;
type Family = (typeof families)[number][0];

const sliders = [
	["build", "creatorBuild", -1, 1],
	["height", "creatorHeight", 0.88, 1.12],
	["shoulders", "creatorShoulders", 0.75, 1.3],
	["legs", "creatorLegs", 0.8, 1.2],
	["arms", "creatorArms", 0.8, 1.2],
	["head", "creatorHead", 0.88, 1.12],
] as const;
// Each garment is named and pictured as the starting item that shows it.
const garmentLabels = [
	["tunic", "sheetGambeson", "gambeson"],
	["trousers", "sheetBraies", "braies"],
	["boots", "sheetBoots", "boots"],
] as const;

export function creatorFamilies(
	translator: Translator,
	character: Character,
	preview: Preview,
	load: () => Promise<void>,
) {
	const { formatMessage: msg } = translator;
	const rail = element("nav", "kf-creator__rail");
	rail.setAttribute("aria-label", msg("creatorFamilies"));
	const panel = element("div", "kf-creator__panel");
	const sections = new Map<Family, HTMLElement>();
	const buttons = new Map<Family, HTMLButtonElement>();
	function selectFamily(selected: Family) {
		for (const [family, section] of sections)
			section.hidden = family !== selected;
		for (const [family, button] of buttons)
			button.setAttribute("aria-pressed", String(family === selected));
	}
	for (const [family, drawing] of families) {
		const section = element("section", "kf-creator__family kf-paper");
		section.id = `family-${family}`;
		const heading = element("h1", "", msg(family));
		heading.id = `${section.id}-heading`;
		section.setAttribute("aria-labelledby", heading.id);
		section.append(heading);
		panel.append(section);
		sections.set(family, section);
		const button = settingButton(msg(family), () => selectFamily(family));
		button.prepend(icon(24, path(drawing)));
		button.setAttribute("aria-controls", section.id);
		rail.append(button);
		buttons.set(family, button);
	}
	rail.append(element("small", "", msg("creatorMoreFamilies")));
	selectFamily("creatorBody");

	const body = sections.get("creatorBody");
	body?.append(element("p", "", msg("creatorShape")));
	const silhouettes = (
		[
			["man", "creatorMan"],
			["woman", "creatorWoman"],
		] as const
	).map(([body, label]) => [body, msg(label)] as const);
	const silhouette = stepper(
		translator,
		"creatorSilhouette",
		silhouettes,
		() => character.body,
		(value) => {
			character.body = value;
			updateSilhouette();
			void load();
		},
	);
	function updateSilhouette() {
		silhouette.update();
		silhouette.value.append(
			element(
				"small",
				"",
				msg("creatorChoiceCount", {
					index: silhouettes.findIndex(([body]) => body === character.body) + 1,
					total: silhouettes.length,
				}),
			),
		);
	}
	body?.append(silhouette.root);

	const meters = new Intl.NumberFormat(translator.locale, {
		style: "unit",
		unit: "meter",
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
	const percent = new Intl.NumberFormat(translator.locale, {
		style: "percent",
	});
	const signed = new Intl.NumberFormat(translator.locale, {
		style: "percent",
		signDisplay: "exceptZero",
	});
	/** One labelled slider: its reading, its two ends and the fill up to its value. */
	function range(
		section: HTMLElement | undefined,
		key: string,
		label: PlainMessage,
		[min, max, low, high]: readonly [number, number, string, string],
		format: (value: number) => string,
		value: { get(): number; set(value: number): void; changed(): void },
	) {
		const row = element("div", "kf-creator__range");
		const input = element("input");
		input.type = "range";
		input.id = `creator-${key}`;
		input.min = String(min);
		input.max = String(max);
		input.step = "0.01";
		const title = element("label", "", msg(label));
		title.htmlFor = input.id;
		const reading = element("span", "kf-creator__reading");
		const bounds = element("div", "kf-creator__bounds");
		bounds.append(element("span", "", low), element("span", "", high));
		row.append(title, reading, input, bounds);
		section?.append(row);
		function update() {
			input.value = String(value.get());
			const current = Number(input.value);
			value.set(current);
			const display = format(current);
			reading.textContent = display;
			input.setAttribute("aria-valuetext", display);
			input.style.setProperty(
				"--range-fill",
				percentCSS((current - min) / (max - min)),
			);
		}
		input.addEventListener("input", () => {
			value.set(Number(input.value));
			update();
			value.changed();
		});
		return update;
	}
	const ranges = sliders.map(([key, label, min, max]) => {
		const build = key === "build";
		function format(value: number) {
			if (key === "height") return meters.format(value * 1.72);
			if (build)
				return msg(
					value < -1 / 3
						? "creatorLean"
						: value > 1 / 3
							? "creatorHeavy"
							: "creatorMedium",
				);
			return percent.format(value);
		}
		return range(
			body,
			key,
			label,
			[min, max, format(min), format(max)],
			format,
			{
				get: () => character.proportions[key] ?? (build ? 0 : 1),
				set: (value) => {
					character.proportions[key] = value;
				},
				changed: () => preview.proportions(character.proportions),
			},
		);
	});
	function dress() {
		preview.wear(
			character.worn,
			character.head,
			character.hair,
			character.beard,
			character.face,
		);
	}
	const pickers = (
		[
			["head", "creatorFace", "creatorFace"],
			["hair", "creatorHair", "creatorLooks"],
			["beard", "creatorBeard", "creatorLooks"],
		] as const
	).map(([part, label, family]) => {
		const options: [string, string][] = [];
		const picker = stepper(
			translator,
			label,
			options,
			() => character[part] ?? "",
			(value) => {
				character[part] = value || undefined;
				picker.update();
				dress();
			},
		);
		picker.root.hidden = true;
		sections.get(family)?.append(picker.root);
		return {
			part,
			offer(list: string[]) {
				const choices = part === "beard" ? ["", ...list] : list;
				options.splice(
					0,
					options.length,
					...choices.map((value, index): [string, string] => [
						value,
						value
							? msg("creatorStyle", {
									number: part === "beard" ? index : index + 1,
								})
							: msg("creatorNone"),
					]),
				);
				picker.root.hidden = !list.length;
			},
			update() {
				const current = character[part];
				if (!options.some(([value]) => value === current))
					character[part] = options[0]?.[0] || undefined;
				picker.update();
			},
		};
	});

	function tint() {
		preview.colour(
			character.skin ?? 1,
			character.hairColour,
			character.eyeColour,
		);
	}
	const tones = appearanceTones.map(
		([part, label, family, swatches, fallback]) => {
			const current = () => character[part] ?? fallback;
			const tone = stepper(
				translator,
				label,
				swatches.map((_, index) => [
					index,
					msg("creatorTone", { number: index + 1 }),
				]),
				current,
				(value) => {
					character[part] = value;
					update();
					tint();
				},
			);
			function update() {
				tone.update();
				const swatch = element("span", "kf-creator__swatch");
				swatch.style.background =
					swatches[current()] ?? swatches[fallback] ?? "";
				tone.value.prepend(swatch);
			}
			sections.get(family)?.append(tone.root);
			return update;
		},
	);

	const grids = colourGrids.map(([part, label, family, colours]) => {
		const grid = swatchGrid(translator, label, colours, {
			get: () => character[part],
			set: (colour) => {
				character[part] = colour;
				tint();
			},
		});
		sections.get(family)?.append(grid.root);
		return grid.update;
	});

	const faceRanges = faceSliders.map(([key, label, low, high]) =>
		range(
			sections.get("creatorFace"),
			key,
			label,
			[-1, 1, msg(low), msg(high)],
			(value) => signed.format(value),
			{
				get: () => character.face?.[key] ?? 0,
				set: (value) => {
					character.face = { ...character.face, [key]: value };
				},
				changed: dress,
			},
		),
	);

	const clothes = garmentLabels.map(([garment, label, item]) => {
		const box = element("input");
		box.type = "checkbox";
		const row = element("label", "kf-creator__garment");
		row.append(box, ...itemIcon(item), element("span", "", msg(label)));
		sections.get("creatorOutfit")?.append(row);
		box.addEventListener("change", () => {
			character.worn = garmentLabels
				.map(([item]) => item)
				.filter((item) =>
					item === garment ? box.checked : character.worn.includes(item),
				);
			dress();
		});
		return () => {
			box.checked = character.worn.includes(garment);
		};
	});
	sections.get("creatorOrigin")?.append(element("p", "", msg("regionField")));

	function apply() {
		updateSilhouette();
		for (const update of [
			...ranges,
			...faceRanges,
			...tones,
			...grids,
			...clothes,
		])
			update();
		for (const picker of pickers) picker.update();
		preview.proportions(character.proportions);
		dress();
		tint();
	}
	// Keep saved face choices until the corresponding model offers its styles.
	updateSilhouette();
	for (const update of [
		...ranges,
		...faceRanges,
		...tones,
		...grids,
		...clothes,
	])
		update();
	let styles: FaceStyles;
	return {
		rail,
		panel,
		apply,
		offer(parts: FaceStyles, randomize = false) {
			styles = parts;
			const offered = {
				head: parts.heads,
				hair: parts.hairs,
				beard: parts.beards,
			};
			for (const picker of pickers) picker.offer(offered[picker.part]);
			if (randomize) randomizeAppearance(character, styles);
			apply();
		},
		randomize() {
			randomizeAppearance(character, styles);
			apply();
		},
	};
}

function percentCSS(ratio: number) {
	return `${ratio * 100}%`;
}

export function randomizeAppearance(character: Character, styles: FaceStyles) {
	for (const [key, , min, max] of sliders) {
		const steps = Math.round((max - min) * 100);
		const current = Math.round((character.proportions[key] - min) * 100);
		const next = differentIndex(steps + 1, current);
		character.proportions[key] = (Math.round(min * 100) + next) / 100;
	}

	// Faces vary within half of each setting: the far ends are there to be chosen.
	character.face = Object.fromEntries(
		faceSliders.map(([key]) => [
			key,
			Math.round(Math.random() * 100 - 50) / 100,
		]),
	);
	character.hairColour = otherStyle(hairColours, character.hairColour);
	character.eyeColour = otherStyle(eyeColours, character.eyeColour);
	character.head = otherStyle(styles.heads, character.head);
	character.hair = otherStyle(styles.hairs, character.hair);
	character.beard = otherStyle([undefined, ...styles.beards], character.beard);
	for (const [key, , , swatches, fallback] of appearanceTones)
		character[key] = differentIndex(
			swatches.length,
			character[key] ?? fallback,
		);
}

function otherStyle(
	options: readonly (string | undefined)[],
	current?: string,
) {
	return options[differentIndex(options.length, options.indexOf(current))];
}

function differentIndex(count: number, current: number) {
	if (count <= 1) return 0;
	if (!Number.isInteger(current) || current < 0 || current >= count)
		return Math.floor(Math.random() * count);
	const next = Math.floor(Math.random() * (count - 1));
	return next < current ? next : next + 1;
}

export { sliders as proportionSliders };
