export function element<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className = "",
	text?: string,
): HTMLElementTagNameMap[K] {
	const node = document.createElement(tag);
	node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

function svgNode<K extends keyof SVGElementTagNameMap>(
	tag: K,
	attributes: Record<string, string | number>,
): SVGElementTagNameMap[K] {
	const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
	for (const [name, value] of Object.entries(attributes)) {
		node.setAttribute(name, String(value));
	}
	return node;
}

export function icon(size: number, ...parts: SVGElement[]): SVGSVGElement {
	const node = svgNode("svg", {
		viewBox: `0 0 ${size} ${size}`,
		"aria-hidden": "true",
	});
	node.append(...parts);
	return node;
}

export function path(d: string): SVGPathElement {
	return svgNode("path", { d });
}

/** The first letter of a name, for a face that has no image. */
export function initial(name: string) {
	return [...name.trim()][0]?.toLocaleUpperCase() ?? "";
}
