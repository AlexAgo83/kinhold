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
	skin?: number;
	hairTone?: number;
};

const size = 128;
const cache = new Map<string, Promise<string | undefined>>();

async function draw(look: PortraitLook) {
	const canvas = document.createElement("canvas");
	canvas.width = size;
	canvas.height = size;
	canvas.setAttribute("aria-hidden", "true");
	canvas.style.cssText = `position:fixed;left:-${size * 2}px;top:0;width:${size}px;height:${size}px;pointer-events:none`;
	document.body.append(canvas);
	const view = modelPreview(canvas, undefined, true);
	try {
		view.frame("face");
		view.hour(14);
		const parts = await view.show(`${look.body}-average-outfit` as ModelId);
		if (!parts) return undefined;
		view.proportions(look.proportions);
		view.wear(look.worn, look.head, look.hair, look.beard);
		view.colour(look.skin ?? 1, look.hairTone ?? 2);
		view.play("Idle", true);
		if (!(await parts.drawn)) return undefined;
		await new Promise((resolve) => requestAnimationFrame(resolve));
		return canvas.toDataURL("image/png");
	} finally {
		view.dispose();
		canvas.remove();
	}
}

/**
 * A still face from the character's 3D figure, drawn once per look and kept as an image,
 * so the HUD never runs a second live scene. A new look (an item worn or taken off) draws again.
 */
export function renderPortrait(look: PortraitLook) {
	const key = JSON.stringify(look);
	let found = cache.get(key);
	if (!found) {
		found = draw(look).catch(() => undefined);
		cache.set(key, found);
	}
	return found;
}
