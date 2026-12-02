import type { LocalizedText } from "../catalogs/format-message";
import { element, icon } from "./dom";
import { mindState, spillGlyph, stateGlyph } from "./glyph";
import type { MindState } from "./state";
import "./memory-tooltip.css";

type MemoryPart = { text: LocalizedText; spill?: boolean };
interface Memory {
	kind: "helped" | "hurt";
	strength: number;
	parts: readonly MemoryPart[];
}

interface MemoryTooltipOptions {
	title: LocalizedText;
	relationship: LocalizedText;
	state: MindState;
	memories: readonly Memory[];
}

export function createMemoryTooltip(
	options: MemoryTooltipOptions,
): HTMLDivElement {
	const note = element("div", "kf-tip kf-paper");
	note.setAttribute("role", "tooltip");
	note.append(
		element("div", "kf-tip__title", options.title),
		mindState(options.state, options.relationship),
	);
	const list = element("ul", "kf-tip__list");
	const memories = [...options.memories]
		.sort((a, b) => b.strength - a.strength)
		.slice(0, 3);
	for (const { kind, parts } of memories) {
		const item = element("li");
		const positive = kind === "helped";
		const glyph = icon(12, stateGlyph(positive ? "round" : "diamond"));
		glyph.classList.add(positive ? "kf-tip__plus" : "kf-tip__minus");
		const line = element("span");
		for (const { text, spill } of parts) {
			const fragment = element(
				"span",
				spill ? "kf-spill kf-spill--shimmer" : "",
				text,
			);
			if (spill) fragment.prepend(spillGlyph());
			line.append(fragment);
		}
		item.append(glyph, line);
		list.append(item);
	}
	note.append(list);
	return note;
}

export function replayTooltip(note: HTMLElement): void {
	note.classList.remove("is-in");
	void note.offsetWidth;
	note.classList.add("is-in");
}

let nextTooltipId = 0;

export function attachTooltip(
	anchor: HTMLElement,
	trigger: HTMLElement,
	note: HTMLElement,
): void {
	anchor.classList.add("kf-tooltip-anchor");
	note.id = `kf-tooltip-${++nextTooltipId}`;
	note.hidden = true;
	trigger.setAttribute("aria-describedby", note.id);
	anchor.append(note);

	let timer: number | undefined;
	let dismiss: AbortController | undefined;
	let hovered = false;
	let focused = false;

	function close(): void {
		clearTimeout(timer);
		dismiss?.abort();
		note.hidden = true;
	}

	function open(): void {
		if (!note.hidden) return;
		clearTimeout(timer);
		timer = window.setTimeout(() => {
			if (!anchor.isConnected) return;
			const left = anchor.getBoundingClientRect().left;
			const room = document.documentElement.clientWidth - left - 12;
			anchor.style.setProperty("--tip-room", `${Math.max(0, room)}px`);
			note.hidden = false;
			dismiss = new AbortController();
			document.addEventListener(
				"keydown",
				(event) => {
					if (event.key !== "Escape") return;
					event.stopPropagation();
					close();
				},
				{ capture: true, signal: dismiss.signal },
			);
			replayTooltip(note);
		}, 300);
	}

	anchor.addEventListener("pointerenter", () => {
		hovered = true;
		open();
	});
	anchor.addEventListener("pointerleave", () => {
		hovered = false;
		if (!focused) close();
	});
	anchor.addEventListener("focusin", () => {
		focused = true;
		open();
	});
	anchor.addEventListener("focusout", (event) => {
		focused =
			event.relatedTarget instanceof Node &&
			anchor.contains(event.relatedTarget);
		if (!focused && !hovered) close();
	});
}
