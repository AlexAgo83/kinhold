import { shape } from "./dom";

let nextBust = 0;

// The reference busts are placeholders for checking the portrait layout.
export function galleryBust(
	garment: string,
	skin: string,
	hair: string,
	longHair = false,
): SVGGElement {
	const clipId = `kf-bust-${++nextBust}`;
	const art = shape("g", {});
	const clip = shape("clipPath", { id: clipId });
	clip.append(shape("circle", { cx: 32, cy: 32, r: 25 }));
	const defs = shape("defs", {});
	defs.append(clip);
	const bust = shape("g", { "clip-path": `url(#${clipId})` });
	bust.append(
		shape("path", { d: "M10 64c2-13 10-19 22-19s20 6 22 19z", fill: garment }),
		shape("path", { d: "M27 40h10v7H27z", fill: skin }),
		shape("ellipse", { cx: 32, cy: 31, rx: 10, ry: 12, fill: skin }),
		shape("path", {
			d: "M32 19a10 12 0 0 1 0 24z",
			fill: "#000",
			opacity: 0.12,
		}),
		shape("path", {
			d: longHair
				? "M18 30c0-9 6-15 14-15s14 6 14 15v6H18z"
				: "M21 25c0-7 5-11 11-11s11 4 11 11c-3-3-6-4-11-4s-8 1-11 4z",
			fill: hair,
		}),
	);
	art.append(
		defs,
		shape("circle", { cx: 32, cy: 32, r: 25, fill: "var(--surface-300)" }),
		bust,
	);
	return art;
}
