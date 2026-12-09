import type { PlainMessage, Translator } from "./catalogs/format-message";
import { element } from "./dom";
import { studioStepper } from "./studio-controls";
import { equipmentSlots, type Slot } from "./studio-slots";

type Outfit = {
	garments: string[];
	heads: string[];
	hairs: string[];
	beards: string[];
};

/** The Equipment tab's slots, and the face, hair and beard pickers shown in the Models page's Face tab. */
export function studioEquipment(
	translator: Translator,
	wear: (worn: string[], head?: string, hair?: string, beard?: string) => void,
) {
	const { formatMessage: msg } = translator;
	const root = element("div", "kf-models__slots");
	const face = studioStepper(translator, "modelsFace", dress);
	const hair = studioStepper(translator, "modelsHair", dress);
	const beard = studioStepper(translator, "modelsBeard", dress);
	const appearance = element("div");
	appearance.append(face.root, hair.root, beard.root);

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
				root.querySelectorAll<HTMLInputElement>("input:checked"),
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
		appearance,
		show(outfit: Outfit) {
			appearanceOptions(face, outfit.heads, "modelsBodyHead", outfit.heads[0]);
			appearanceOptions(hair, outfit.hairs, "modelsNone", outfit.hairs[0]);
			appearanceOptions(beard, outfit.beards, "modelsNone");
			// A weapon is listed as `<kind>:<slot>`, sheathed for that slot.
			root.replaceChildren(...equipmentSlots(outfit.garments).map(slotGroup));
			dress();
		},
	};
}
