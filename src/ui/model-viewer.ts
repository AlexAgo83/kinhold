import { createTranslator, type PlainMessage } from "./catalogs/format-message";
import { element } from "./dom";
import "./model-viewer.css";

// The viewer's own slider lists: the app checks at compile time that the preview takes the same keys.
const proportionKeys = [
	"build",
	"height",
	"legs",
	"arms",
	"shoulders",
	"head",
] as const;
type Proportions = Record<(typeof proportionKeys)[number], number>;
const fittingKeys = [
	"up",
	"forward",
	"side",
	"tilt",
	"lean",
	"turn",
	"size",
] as const;
type Fitting = Record<(typeof fittingKeys)[number], number> & {
	visible: boolean;
};

type Model = { id: string; source: string; author: string; license: string };
type Preview = {
	show(id: string): Promise<
		| {
				drawn: Promise<boolean>;
				triangles: number;
				animations: string[];
				factionPatterns: boolean;
				proportions: boolean;
				props: string[];
				garments: string[];
				heads: string[];
				hairs: string[];
				beards: string[];
		  }
		| undefined
	>;
	play(name: string | undefined): void;
	speed(ratio: number): void;
	step(): void;
	tint(kind: "company" | "villager" | "raider" | undefined): void;
	proportions(values: Proportions): void;
	fit(name: string, fitting: Fitting): void;
	wear(worn: string[], head?: string, hair?: string, beard?: string): void;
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
	const speed = picker("modelsSpeed", [
		["1", "1×"],
		["0.5", "0.5×"],
		["0.25", "0.25×"],
		["0", msg("modelsPaused")],
	]);
	const step = element("button", "kf-models__step", msg("modelsStep"));
	step.type = "button";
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
	const back = element("a", "", msg("menuBack"));
	back.href = "/";
	header.append(
		element("h1", "", msg("modelsTitle")),
		back,
		gallery,
		theme.label,
	);
	controls.append(
		model.label,
		light.label,
		animation.label,
		speed.label,
		step,
		tint.label,
	);
	// Body sliders for the generated humanoids; hidden for models without their skeleton.
	const body = element("fieldset", "kf-models__proportions");
	body.append(element("legend", "", msg("modelsProportions")));
	const sliderKeys = {
		build: "modelsBuild",
		height: "modelsHeight",
		legs: "modelsLegs",
		arms: "modelsArms",
		shoulders: "modelsShoulders",
		head: "modelsHead",
	} as const satisfies Record<keyof Proportions, PlainMessage>;
	const sliders = proportionKeys.map((key) => {
		const label = element("label", "kf-models__control", msg(sliderKeys[key]));
		const input = element("input");
		input.type = "range";
		const build = key === "build";
		input.min = build ? "-1" : key === "height" ? "0.85" : "0.8";
		input.max = build ? "1" : key === "height" ? "1.15" : "1.2";
		input.step = build ? "0.05" : "0.01";
		input.value = build ? "0" : "1";
		input.dataset.key = key;
		const value = element("output", "", build ? "0" : "100 %");
		input.oninput = () => {
			const n = Number(input.value);
			value.textContent = build
				? `${n > 0 ? "+" : ""}${Math.round(n * 100)}`
				: `${Math.round(n * 100)} %`;
			applyProportions();
		};
		label.append(input, value);
		body.append(label);
		return input;
	});
	const reset = element("button", "kf-models__step", msg("modelsReset"));
	reset.type = "button";
	reset.onclick = () => {
		for (const input of sliders) {
			input.value = input.dataset.key === "build" ? "0" : "1";
			input.dispatchEvent(new Event("input"));
		}
	};
	body.append(reset);
	body.hidden = true;
	function applyProportions() {
		preview.proportions(
			Object.fromEntries(
				sliders.map((input) => [input.dataset.key, Number(input.value)]),
			) as Proportions,
		);
	}
	// Equipment: show or hide each prop, and fine-tune the one picked; the values read out for the build scripts.
	const gear = element("fieldset", "kf-models__proportions");
	gear.append(element("legend", "", msg("modelsEquipment")));
	const clothes = element("span", "kf-models__toggles");
	const face = picker("modelsFace", []);
	const hairstyle = picker("modelsHair", []);
	const beard = picker("modelsBeard", []);
	const toggles = element("span", "kf-models__toggles");
	const fitted = picker("modelsFitting", []);
	const fitKeys = {
		up: ["modelsUp", -20, 20, 0.5],
		forward: ["modelsForward", -20, 20, 0.5],
		side: ["modelsSide", -20, 20, 0.5],
		tilt: ["modelsTilt", -60, 60, 1],
		lean: ["modelsLean", -60, 60, 1],
		turn: ["modelsTurn", -180, 180, 1],
		size: ["modelsSize", 0.5, 1.5, 0.01],
	} as const satisfies Record<
		(typeof fittingKeys)[number],
		readonly [PlainMessage, number, number, number]
	>;
	const fits = new Map<string, Fitting>();
	const fitInputs = fittingKeys.map((key) => {
		const [name, min, max, step] = fitKeys[key];
		const label = element("label", "kf-models__control", msg(name));
		const input = element("input");
		input.type = "range";
		input.min = String(min);
		input.max = String(max);
		input.step = String(step);
		input.value = key === "size" ? "1" : "0";
		input.dataset.key = key;
		input.oninput = () => {
			const fitting = fits.get(fitted.select.value);
			if (!fitting) return;
			fitting[key] = Number(input.value);
			applyFit(fitted.select.value);
		};
		label.append(input);
		return { label, input };
	});
	const readout = element("output", "kf-models__readout");
	gear.append(
		face.label,
		hairstyle.label,
		beard.label,
		clothes,
		toggles,
		fitted.label,
		...fitInputs.map(({ label }) => label),
		readout,
	);
	gear.hidden = true;
	const storageKey = () => `kf-models-fit:${model.select.value}`;
	function applyFit(name: string) {
		const fitting = fits.get(name);
		if (!fitting) return;
		preview.fit(name, fitting);
		readout.textContent = [...fits]
			.map(
				([prop, f]) =>
					`${prop}: ${fittingKeys.map((key) => `${key} ${f[key]}`).join(", ")}`,
			)
			.join(" · ");
		try {
			localStorage.setItem(
				storageKey(),
				JSON.stringify(Object.fromEntries(fits)),
			);
		} catch {
			// Remembering the tuning is a convenience only.
		}
	}
	fitted.select.onchange = () => {
		const fitting = fits.get(fitted.select.value);
		if (!fitting) return;
		for (const { input } of fitInputs)
			input.value = String(fitting[input.dataset.key as keyof Fitting]);
	};
	let boxes: HTMLInputElement[] = [];
	const dress = () =>
		preview.wear(
			boxes.filter((b) => b.checked).map((b) => b.value),
			face.select.value || undefined,
			hairstyle.select.value || undefined,
			beard.select.value || undefined,
		);
	face.select.onchange = dress;
	hairstyle.select.onchange = dress;
	beard.select.onchange = dress;
	function showGarments(
		garments: string[],
		heads: string[],
		hairs: string[],
		beards: string[],
	) {
		pickOptions(beard.select, [
			["", msg("modelsNone")],
			...beards.map((name) => [name, name] as const),
		]);
		beard.select.value = "";
		beard.label.hidden = !beards.length;
		pickOptions(face.select, [
			["", msg("modelsBodyHead")],
			...heads.map((name) => [name, name] as const),
		]);
		pickOptions(hairstyle.select, [
			["", msg("modelsNone")],
			...hairs.map((name) => [name, name] as const),
		]);
		face.select.value = heads[0] ?? "";
		hairstyle.select.value = hairs[0] ?? "";
		face.label.hidden = !heads.length;
		hairstyle.label.hidden = !hairs.length;
		boxes = garments.map((name) => {
			const label = element(
				"label",
				"kf-models__control",
				msg(`garment_${name}` as PlainMessage),
			);
			const box = element("input");
			box.type = "checkbox";
			box.checked = true;
			box.value = name;
			box.onchange = dress;
			label.prepend(box);
			return box;
		});
		clothes.replaceChildren(
			...boxes.map((box) => box.parentElement as HTMLElement),
		);
		dress();
	}
	function showProps(props: string[]) {
		let saved: Record<string, Fitting> = {};
		try {
			saved = JSON.parse(localStorage.getItem(storageKey()) ?? "{}");
		} catch {
			saved = {};
		}
		fits.clear();
		toggles.replaceChildren();
		for (const name of props) {
			const fitting: Fitting = {
				visible: true,
				up: 0,
				forward: 0,
				side: 0,
				tilt: 0,
				lean: 0,
				turn: 0,
				size: 1,
				...saved[name],
			};
			fits.set(name, fitting);
			const label = element(
				"label",
				"kf-models__control",
				msg(`prop_${name.slice(5)}` as PlainMessage),
			);
			const box = element("input");
			box.type = "checkbox";
			box.checked = fitting.visible;
			box.onchange = () => {
				fitting.visible = box.checked;
				applyFit(name);
			};
			label.prepend(box);
			toggles.append(label);
			applyFit(name);
		}
		pickOptions(
			fitted.select,
			props.map((name) => [name, msg(`prop_${name.slice(5)}` as PlainMessage)]),
		);
		fitted.select.dispatchEvent(new Event("change"));
		gear.hidden =
			!props.length && !clothes.childElementCount && face.label.hidden;
	}
	main.append(header, controls, body, gear, canvas, status, details);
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
	speed.select.onchange = () => preview.speed(Number(speed.select.value));
	step.onclick = () => {
		speed.select.value = "0";
		preview.step();
	};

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
			body.hidden = !result.proportions;
			if (result.proportions) applyProportions();
			showGarments(result.garments, result.heads, result.hairs, result.beards);
			showProps(result.props);
			if (!tint.select.disabled) setTint();
			const count = new Intl.NumberFormat(locale).format(result.triangles);
			details.append(
				element("span", "", msg("modelsTriangles", { count })),
				link(entry.source, msg("modelsSource", { author: entry.author })),
				link(
					entry.license,
					msg(
						entry.license.includes("creativecommons.org")
							? "modelsLicense"
							: "modelsLicenseOther",
					),
				),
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
