import type { Translator } from "./catalogs/format-message";
import { element, initial } from "./dom";
import { healthLevel } from "./health-level";
import { hudPanel } from "./region-hud-panels";
import type { Stance } from "./stance-bar";

export type RosterMember = {
	id: string;
	name: string;
	/** A cached image of the character's figure, when one is ready. */
	portrait?: string;
	/** 0 to 100: the weakest of the body, shown as the tile's condition bar. */
	condition: number;
	/** The name of that weakest part, which labels the bar. */
	worstPart: string;
	gait: Stance;
	wounded: boolean;
	/** In a fight, or down and unable to fight. */
	fighting?: boolean;
	down?: boolean;
	selected: boolean;
};

const tile = 60;
const gap = 6;
const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

/**
 * One tile per member of the company, as many as the row allows; arrows and a "+N" count reach the rest.
 * The first ten tiles carry the number key that selects them.
 */
export function companyRoster(
	{ formatMessage }: Translator,
	select: (index: number, add: boolean) => void,
) {
	const root = hudPanel("kf-company", "bottom");
	root.setAttribute("role", "group");
	const previous = element(
		"button",
		"kf-company__arrow",
		formatMessage("rosterPreviousMark"),
	);
	previous.type = "button";
	previous.setAttribute("aria-label", formatMessage("rosterPrevious"));
	const next = element("button", "kf-company__arrow kf-company__more");
	next.type = "button";
	const tiles = element("div", "kf-company__tiles");
	root.append(previous, tiles, next);

	let members: readonly RosterMember[] = [];
	let first = 0;
	let signature = "";
	let capacity = Number.POSITIVE_INFINITY;
	const letters = {
		sneak: "gaitLetterSneak",
		walk: "gaitLetterWalk",
		run: "gaitLetterRun",
	} as const;

	function render() {
		const room = Number.isFinite(capacity) ? capacity : members.length;
		const fits = Math.max(1, Math.min(members.length, room));
		const paged = members.length > fits;
		first = Math.max(0, Math.min(first, members.length - fits));
		root.setAttribute(
			"aria-label",
			formatMessage("rosterLabel", { count: members.length }),
		);
		const hidden = Math.max(0, members.length - first - fits);
		previous.hidden = !paged;
		previous.disabled = first === 0;
		next.hidden = !paged;
		next.disabled = hidden === 0;
		next.replaceChildren(
			element("span", "", formatMessage("rosterNextMark")),
			element("span", "", formatMessage("rosterMore", { count: hidden })),
		);
		next.setAttribute(
			"aria-label",
			formatMessage("rosterNext", { count: hidden }),
		);
		tiles.replaceChildren(
			...members.slice(first, first + fits).map((member, offset) => {
				const index = first + offset;
				const control = element("button", "kf-company__tile");
				control.type = "button";
				control.dataset.member = member.id;
				control.setAttribute("aria-label", member.name);
				control.setAttribute("aria-pressed", String(member.selected));
				if (keys[index]) control.setAttribute("aria-keyshortcuts", keys[index]);
				const face = element("span", "kf-company__face");
				const mark = element(
					"span",
					"kf-company__initial",
					initial(member.name),
				);
				mark.setAttribute("aria-hidden", "true");
				face.append(mark);
				if (member.portrait) {
					const image = element("img");
					image.alt = "";
					image.src = member.portrait;
					face.append(image);
				} else {
					face.append(
						element("span", "kf-company__initial", initial(member.name)),
					);
				}
				const bar = element("span", "kf-company__condition");
				const fill = element("span");
				fill.style.width = `${member.condition}%`;
				fill.dataset.health = healthLevel(member.condition);
				bar.append(fill);
				// The tile button names the member; the bar describes it, and its tooltip says what it measures.
				const worst = formatMessage("healthWorst", {
					part: member.worstPart,
					value: Math.round(member.condition),
				});
				bar.id = `kf-company-health-${member.id}`;
				bar.title = worst;
				bar.setAttribute("role", "img");
				bar.setAttribute("aria-label", worst);
				control.setAttribute("aria-describedby", bar.id);
				const strip = element("span", "kf-company__strip");
				strip.append(
					bar,
					element("span", "", formatMessage(letters[member.gait])),
				);
				control.append(face, strip);
				if (keys[index])
					control.append(element("span", "kf-company__number", keys[index]));
				if (member.wounded) {
					const wound = element(
						"span",
						"kf-company__wound",
						formatMessage("markWound"),
					);
					wound.setAttribute("aria-hidden", "true");
					control.append(wound);
				}
				if (member.fighting || member.down) {
					const state = element(
						"span",
						"kf-company__fight",
						member.down ? formatMessage("markDown") : "⚔",
					);
					state.setAttribute("aria-hidden", "true");
					if (member.fighting)
						control.setAttribute(
							"aria-description",
							formatMessage("markFight"),
						);
					control.dataset.fight = member.down ? "down" : "fighting";
					control.append(state);
				}
				control.addEventListener("click", (event) =>
					select(index, event.shiftKey),
				);
				return control;
			}),
		);
	}
	previous.addEventListener("click", () => {
		first = Math.max(0, first - Math.max(1, capacity - 1));
		render();
	});
	next.addEventListener("click", () => {
		first += Math.max(1, capacity - 1);
		render();
	});
	if (typeof ResizeObserver === "function")
		new ResizeObserver(() => {
			// The arrows take 28 and 44 px when the row is paged; the rest holds whole tiles.
			const room = root.clientWidth - 12 - 28 - 44 - 2 * gap;
			const wanted = Math.max(1, Math.floor((room + gap) / (tile + gap)));
			const all = Math.floor((root.clientWidth - 12 + gap) / (tile + gap));
			const next = members.length <= all ? Number.POSITIVE_INFINITY : wanted;
			if (next !== capacity) {
				capacity = next;
				render();
			}
		}).observe(root);

	return {
		root,
		update(list: readonly RosterMember[]) {
			const key = JSON.stringify(list);
			if (key === signature) return;
			signature = key;
			members = list;
			render();
		},
	};
}
