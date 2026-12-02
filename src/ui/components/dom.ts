import type { LocalizedText } from "../catalogs/format-message";

export function element<Tag extends keyof HTMLElementTagNameMap>(
	tag: Tag,
	className = "",
	text?: LocalizedText,
): HTMLElementTagNameMap[Tag] {
	const node = document.createElement(tag);
	node.className = className;
	if (text !== undefined) setText(node, text);
	return node;
}

export function setText(node: Node, text: LocalizedText): void {
	node.textContent = text;
}

export function setLabelAttribute(
	node: HTMLElement,
	name: "aria-label" | "title",
	value: LocalizedText,
): void {
	node.setAttribute(name, value);
}

const svgNamespace = "http://www.w3.org/2000/svg";

export function shape<Tag extends keyof SVGElementTagNameMap>(
	tag: Tag,
	attributes: Record<string, string | number>,
): SVGElementTagNameMap[Tag] {
	const node = document.createElementNS(svgNamespace, tag);
	for (const [name, value] of Object.entries(attributes))
		node.setAttribute(name, String(value));
	return node;
}

export function icon(size: number, ...children: SVGElement[]): SVGSVGElement {
	const node = shape("svg", {
		viewBox: `0 0 ${size} ${size}`,
		"aria-hidden": "true",
		focusable: "false",
	});
	node.append(...children);
	return node;
}

export function withShortcut(node: HTMLElement, key: LocalizedText): void {
	shortcut(node, key);
	node.append(element("kbd", "kf-key", key));
}

export function shortcut(node: HTMLElement, key: LocalizedText): void {
	node.setAttribute("aria-keyshortcuts", key);
}
