import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { settingButton } from "./settings-stepper";
import { studioRange, studioStepper } from "./studio-controls";
import { equipmentSlots, type Slot } from "./studio-slots";

/** A model starts with nothing worn: every piece is the visitor's choice. */
const defaults = {
	visible: false,
	up: 0,
	forward: 0,
	side: 0,
	tilt: 0,
	lean: 0,
	turn: 0,
	size: 1,
};

const ranges = [
	["up", "modelsUp", -20, 20, 0.5, "modelsCentimeters"],
	["forward", "modelsForward", -20, 20, 0.5, "modelsCentimeters"],
	["side", "modelsSide", -20, 20, 0.5, "modelsCentimeters"],
	["tilt", "modelsTilt", -60, 60, 1, "modelsDegrees"],
	["lean", "modelsLean", -60, 60, 1, "modelsDegrees"],
	["turn", "modelsTurn", -180, 180, 1, "modelsDegrees"],
	["size", "modelsSize", 0.5, 1.5, 0.01, "modelsPercent"],
] as const;

export type Fitting = typeof defaults;
type Outfit = {
	props: string[];
	garments: string[];
	heads: string[];
	hairs: string[];
	beards: string[];
};

export function studioEquipment(
	translator: Translator,
	applyFitting: (name: string, fitting: Fitting) => void,
	wear: (worn: string[], head?: string, hair?: string, beard?: string) => void,
) {
	const { formatMessage: msg, locale } = translator;
	let storageKey = "";
	const fits = new Map<string, Fitting>();
	const root = element("div", "kf-models__equipment");
	const props = element("div", "kf-models__toggles");
	const garments = element("div", "kf-models__slots");
	const status = element("p", "kf-models__save-status");
	status.setAttribute("role", "status");

	const fitted = studioStepper(translator, "modelsFitting", (name) => {
		update();
		const fitting = fits.get(name);
		if (fitting) applyFitting(name, fitting);
	});
	fitted.root.classList.add("kf-models__fitted");
	const face = studioStepper(translator, "modelsFace", dress);
	const hair = studioStepper(translator, "modelsHair", dress);
	const beard = studioStepper(translator, "modelsBeard", dress);
	const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
	const sliders = ranges.map(([key, name, min, max, step, unit]) =>
		studioRange(
			msg(name),
			min,
			max,
			step,
			defaults[key],
			(value) =>
				msg(unit, {
					value: format.format(key === "size" ? value * 100 : value),
				}),
			(value) => {
				const fitting = fits.get(fitted.current);
				if (!fitting) return;
				fitting[key] = value;
				apply(fitted.current, fitting);
			},
		),
	);
	const fields = element("div");
	fields.append(fitted.root, ...sliders.map(({ root }) => root));
	const appearance = element("details", "kf-models__appearance");
	appearance.append(
		element("summary", "", msg("modelsAppearance")),
		face.root,
		hair.root,
		beard.root,
	);
	root.append(garments, props, appearance, fields);
	const actions = element("div", "kf-models__actions");
	const reset = settingButton(msg("modelsReset"), () => {
		const current = fits.get(fitted.current);
		if (!current) return;
		Object.assign(current, defaults, { visible: current.visible });
		update();
		apply(fitted.current, current);
	});
	const save = settingButton(msg("modelsSave"), () => {
		try {
			localStorage.setItem(
				storageKey,
				JSON.stringify(Object.fromEntries(fits)),
			);
			status.textContent = msg("modelsSaved");
		} catch {
			status.textContent = msg("modelsSaveError");
		}
	});
	save.classList.add("kf-btn--primary");
	actions.append(status, reset, save);

	function apply(name: string, value: Fitting) {
		applyFitting(name, value);
		status.textContent = "";
	}
	function update() {
		const fitting = fits.get(fitted.current);
		if (!fitting) return;
		ranges.forEach(([key], index) => {
			sliders[index]?.update(fitting[key]);
		});
	}
	function checkbox(
		name: string,
		text: string,
		checked: boolean,
		change: (checked: boolean) => void,
	) {
		const label = element("label", "", text);
		const input = element("input");
		input.type = "checkbox";
		input.value = name;
		input.checked = checked;
		input.onchange = () => change(input.checked);
		label.prepend(input);
		return label;
	}
	/** One slot: nothing, or one of its pieces; several pieces of a kind are its variants. */
	function slotGroup(slot: Slot) {
		const group = element("fieldset", "kf-models__slot");
		group.append(
			element("legend", "", msg(`garment_${slot.kind}` as PlainMessage)),
		);
		const choice = (value: string, text: string, checked: boolean) => {
			const label = element("label", "", text);
			const input = element("input");
			input.type = "radio";
			input.name = `slot-${slot.id}`;
			input.value = value;
			input.checked = checked;
			input.onchange = dress;
			label.prepend(input);
			return label;
		};
		group.append(choice("", msg("modelsNone"), true));
		group.append(
			...slot.choices.map(({ name, kind }, index) =>
				choice(
					name,
					// A named variant (`helmet-hammered`) has its own catalog key; other kinds number their styles.
					slot.choices.length === 1 || slot.choices.some((c) => c.variant)
						? msg(`garment_${kind}` as PlainMessage)
						: msg("creatorStyle", { number: index + 1 }),
					false,
				),
			),
		);
		return group;
	}
	function dress() {
		wear(
			Array.from(
				garments.querySelectorAll<HTMLInputElement>("input:checked"),
				({ value }) => value,
			).filter(Boolean),
			face.current || undefined,
			hair.current || undefined,
			beard.current || undefined,
		);
	}
	function appearanceOptions(
		picker: typeof face,
		names: string[],
		empty: PlainMessage,
		initial?: string,
	) {
		picker.options(
			[
				["", msg(empty)],
				...names.map(
					(name, index) =>
						[name, msg("creatorStyle", { number: index + 1 })] as const,
				),
			],
			initial,
		);
		picker.root.hidden = !names.length;
	}

	return {
		root,
		actions,
		show(id: string, outfit: Outfit) {
			storageKey = `kf-models-fit:${id}`;
			status.textContent = "";
			appearance.open = false;
			let saved: Record<string, Fitting> | null = null;
			try {
				saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
			} catch {
				// Old or unavailable storage falls back to the exported placement.
			}
			fits.clear();
			const propLabel = (name: string) =>
				msg(`prop_${name.slice(5)}` as PlainMessage);
			props.replaceChildren(
				...outfit.props.map((name) => {
					const fitting = { ...defaults, ...saved?.[name] };
					fits.set(name, fitting);
					applyFitting(name, fitting);
					return checkbox(name, propLabel(name), fitting.visible, (checked) => {
						fitting.visible = checked;
						apply(name, fitting);
					});
				}),
			);
			fitted.options(
				outfit.props.map((name) => [
					name,
					name === "prop-hat" ? msg("modelsHatOnHead") : propLabel(name),
				]),
			);
			fitted.select(
				outfit.props.includes("prop-hat") ? "prop-hat" : fitted.current,
			);
			reset.disabled = !outfit.props.length;
			save.disabled = !outfit.props.length;
			fields.hidden = !outfit.props.length;
			appearanceOptions(face, outfit.heads, "modelsBodyHead", outfit.heads[0]);
			appearanceOptions(hair, outfit.hairs, "modelsNone", outfit.hairs[0]);
			appearanceOptions(beard, outfit.beards, "modelsNone");
			// A weapon is listed as `<kind>:<slot>`, sheathed for that slot.
			garments.replaceChildren(
				...equipmentSlots(outfit.garments).map(slotGroup),
			);
			dress();
		},
	};
}
