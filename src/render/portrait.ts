import type { FaceShape } from "./face-shape";
import type { ModelId } from "./model-manifest";
import { modelPreview } from "./model-preview";

/** What a portrait needs of a character: the creator's look and what is worn now. */
export type PortraitLook = {
	body: "woman" | "man";
	proportions: Parameters<ReturnType<typeof modelPreview>["proportions"]>[0];
	worn: string[];
	head?: string;
	hair?: string;
	beard?: string;
	face?: FaceShape;
	skin?: number;
	hairColour?: string;
	eyeColour?: string;
};

const cache = new Map<string, Promise<string | undefined>>();

async function draw(look: PortraitLook, size: number) {
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	// Off screen but in the document: a context outside it never finishes compiling its shaders. It cannot be found, focused or clicked.
	canvas.setAttribute("aria-hidden", "true");
	canvas.inert = true;
	canvas.style.cssText = `position:fixed;left:-${size * 2}px;top:0;width:${size}px;height:${size}px;pointer-events:none`;
	document.body.append(canvas);
	const view = modelPreview(canvas, undefined, true);
	// A figure that never draws must not keep a second engine rendering for good.
	const giveUp = new Promise<false>((resolve) =>
		setTimeout(resolve, 60000, false),
	);
	try {
		view.frame("face");
		view.hour(14);
		const parts = await view.show(`${look.body}-average-outfit` as ModelId);
		if (!parts) return undefined;
		view.proportions(look.proportions);
		view.wear(look.worn, look.head, look.hair, look.beard, look.face);
		view.colour(look.skin ?? 1, look.hairColour, look.eyeColour);
		view.play("Idle", true);
		if (!(await Promise.race([parts.drawn, giveUp]))) return undefined;
		await new Promise((resolve) => requestAnimationFrame(resolve));
		// A canvas that could not draw gives "data:,", which an image shows as broken.
		const url = canvas.toDataURL("image/png");
		return url.length > 32 ? url : undefined;
	} finally {
		view.dispose();
		canvas.remove();
	}
}

/**
 * A still face from the character's 3D figure, drawn once per look and kept as an image,
 * so the HUD never runs a second live scene. A new look (an item worn or taken off) draws again.
 * The low preset asks for a smaller image: one cheap frame, still cached.
 */
export function renderPortrait(look: PortraitLook, size = 128) {
	const key = `${size}:${JSON.stringify(look)}`;
	let found = cache.get(key);
	if (!found) {
		found = draw(look, size).catch(() => undefined);
		cache.set(key, found);
	}
	return found;
}
