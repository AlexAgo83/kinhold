import type { Translator } from "./catalogs/format-message";
import { element } from "./dom";

/** What the card shows of the chest, bag, plant, body or loose item the player selected. */
export type ShownObject = {
	id: string;
	name: string;
	/** One line: what it holds, or whether it is ripe. */
	summary: string;
	detail?: string;
	actions: readonly (readonly [label: string, run: () => void])[];
	/** Stands in until the model's picture lands, and stays when there is none. */
	icon: () => SVGElement;
	picture?: string;
};

/** The selected object's card, in the member card's place and style: its picture, name, state and actions. */
export function objectCard({ formatMessage }: Translator) {
	const root = element("section", "kf-base-chip kf-paper kf-object-card");
	root.setAttribute("aria-label", formatMessage("objectSheet"));
	root.hidden = true;
	const face = element("span", "kf-base-face");
	const mark = element("span", "kf-base-face__initial");
	mark.setAttribute("aria-hidden", "true");
	const image = element("img", "kf-base-face__image");
	image.alt = "";
	image.hidden = true;
	face.append(mark, image);
	const portrait = element("span", "kf-base-portrait");
	portrait.append(face);
	const title = element("strong");
	const head = element("span", "kf-base-chip-head");
	head.append(title);
	const summary = element("span", "kf-region-task");
	const detail = element("span", "kf-region-task");
	const actions = element("span", "kf-object-card__actions");
	const text = element("span", "kf-base-chip-text");
	text.append(head, summary, detail, actions);
	root.append(portrait, text);
	let shown = "";
	return {
		root,
		/** Shows the object, or hides the card when nothing is selected. */
		update(object: ShownObject | undefined) {
			root.hidden = !object;
			if (!object) {
				shown = "";
				return;
			}
			const label = `${object.id}:${object.name}:${object.summary}:${object.detail ?? ""}:${object.actions.map(([text]) => text)}`;
			if (label !== shown) {
				if (!shown.startsWith(`${object.id}:`))
					mark.replaceChildren(object.icon());
				shown = label;
				root.dataset.object = object.id;
				title.textContent = object.name;
				summary.textContent = object.summary;
				detail.textContent = object.detail ?? "";
				detail.hidden = object.detail === undefined;
				actions.replaceChildren(
					...object.actions.map(([text, run]) => {
						const button = element("button", "kf-btn kf-base-btn", text);
						button.type = "button";
						button.addEventListener("click", run);
						return button;
					}),
				);
			}
			image.hidden = !object.picture;
			if (object.picture && image.src !== object.picture)
				image.src = object.picture;
		},
	};
}
