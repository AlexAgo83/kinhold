import type { Translator } from "./catalogs/format-message";
import { svgNode } from "./dom";
import type { MemoryNote } from "./memory-tooltip";
import { portrait } from "./portrait";

function previewBust(
	clothes: string,
	skin: string,
	hair: string,
	longHair = false,
) {
	const art = svgNode("g", {});
	art.append(
		svgNode("path", {
			d: "M10 64c2-13 10-19 22-19s20 6 22 19z",
			fill: clothes,
		}),
		svgNode("path", { d: "M27 40h10v7H27z", fill: skin }),
		svgNode("ellipse", { cx: 32, cy: 31, rx: 10, ry: 12, fill: skin }),
		svgNode("path", { d: "M32 19a10 12 0 0 1 0 24z", opacity: ".12" }),
		svgNode("path", {
			d: longHair
				? "M18 30c0-9 6-15 14-15s14 6 14 15v6H18z"
				: "M21 25c0-7 5-11 11-11s11 4 11 11c-3-3-6-4-11-4s-8 1-11 4z",
			fill: hair,
		}),
	);
	return art;
}

export const previewMemory: MemoryNote = {
	first: "ilse",
	second: "varn",
	relation: "trustsHim",
	state: "calm",
	memories: [
		{ strength: 90, helped: true, message: "memorySaved" },
		{ strength: 70, helped: true, message: "memoryWater" },
		{
			strength: 30,
			helped: false,
			message: "memorySold",
			spillItem: "spillLens",
		},
	],
};

export function galleryPortraits(translator: Translator) {
	const grudge: MemoryNote = {
		first: "ilse",
		second: "odo",
		relation: "resentment",
		state: "breaking",
		memories: [{ strength: 75, helped: false, message: "memoryFord" }],
	};
	return [
		portrait(translator, {
			name: "varn",
			role: "scout",
			homeKey: "lanternfell",
			state: "calm",
			composure: 86,
			bust: previewBust("#5b6b3a", "#c89a72", "#3a2a1e"),
			bonds: [
				{
					name: "ilse",
					strength: 90,
					note: {
						...previewMemory,
						first: "varn",
						second: "ilse",
						relation: "trustsHer",
					},
				},
			],
		}),
		portrait(translator, {
			name: "ilse",
			role: "mender",
			homeKey: "saltmeadow",
			state: "shaken",
			composure: 52,
			bust: previewBust("#8a4a32", "#a87652", "#8a4a32", true),
			bonds: [
				{ name: "varn", strength: 90, note: previewMemory },
				{ name: "odo", strength: 75, grudge: true, note: grudge },
			],
		}),
		portrait(translator, {
			name: "odo",
			role: "porter",
			homeKey: "furrow",
			state: "breaking",
			composure: 18,
			bust: previewBust("#3e4a52", "#7b5a40", "#5a4a3a"),
			bonds: [
				{
					name: "ilse",
					strength: 75,
					grudge: true,
					note: { ...grudge, first: "odo", second: "ilse" },
				},
			],
		}),
	];
}
