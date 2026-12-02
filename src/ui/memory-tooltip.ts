import type {
	PlainMessage,
	SquadMemoryMessage,
	SquadMemoryValues,
	Translator,
} from "./catalogs/format-message";
import { type MindState, strongest } from "./component-state";
import { element, icon, uiId } from "./dom";
import { sentimentGlyph, spillGlyph, stateLabel } from "./glyph";
import "./design-system";

type Memory = {
	strength: number;
	helped: boolean;
} & (
	| { message: PlainMessage }
	| {
			message: SquadMemoryMessage;
			values: SquadMemoryValues;
	  }
	| { message: "memorySold"; spillItem: PlainMessage }
);

export type MemoryNote = {
	first: PlainMessage;
	second: PlainMessage;
	relation: PlainMessage;
	state: MindState;
	memories: readonly Memory[];
};

export function memoryTooltip(translator: Translator, note: MemoryNote) {
	const { formatMessage } = translator;
	const root = element("div", "kf-tip kf-paper");
	root.id = uiId();
	root.hidden = true;
	root.setAttribute("role", "tooltip");

	const title = formatMessage("memoryTitle", {
		first: formatMessage(note.first),
		second: formatMessage(note.second),
	});
	const list = element("ul", "kf-tip__list");
	strongest(note.memories).forEach((memory, index) => {
		const item = element("li");
		item.style.setProperty("--row-delay", `${180 + index * 80}ms`);
		const glyph = icon(12, sentimentGlyph(memory.helped));
		glyph.classList.add(memory.helped ? "kf-tip__plus" : "kf-tip__minus");
		const copy = element("span");
		if ("spillItem" in memory) {
			const marker = "\uFFFC";
			const [before = "", after = ""] = formatMessage(memory.message, {
				item: marker,
			}).split(marker);
			const spill = element("b", "kf-spill");
			spill.append(
				spillGlyph(),
				element("span", "", formatMessage(memory.spillItem)),
			);
			copy.append(before, spill, after);
		} else if ("values" in memory) {
			copy.textContent = formatMessage(memory.message, memory.values);
		} else {
			copy.textContent = formatMessage(memory.message);
		}
		item.append(glyph, copy);
		list.append(item);
	});
	root.append(
		element("p", "kf-tip__title", title),
		stateLabel(translator, note.state, note.relation),
		list,
	);

	let timer: ReturnType<typeof setTimeout>;
	let opening: AbortController | undefined;
	function hide() {
		clearTimeout(timer);
		opening?.abort();
		opening = undefined;
		root.hidden = true;
		root.classList.remove("is-in");
	}
	function show(delay = 300, dismissOnEscape = true) {
		hide();
		opening = new AbortController();
		if (dismissOnEscape)
			document.addEventListener(
				"keydown",
				(event) => {
					if (event.key !== "Escape" || !root.isConnected) return;
					event.preventDefault();
					event.stopPropagation();
					hide();
				},
				{ capture: true, signal: opening.signal },
			);
		const reveal = () => {
			if (!root.isConnected) {
				hide();
				return;
			}
			root.hidden = false;
			root.classList.add("is-in");
		};
		if (delay) timer = setTimeout(reveal, delay);
		else reveal();
	}
	return { root, show, hide };
}
