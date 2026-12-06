import type { Locator } from "@playwright/test";

/** How many distinct colours (in 16 steps per channel) a locator shows: a blank or flat frame has a handful. */
export async function colourCount(target: Locator) {
	const png = (await target.screenshot()).toString("base64");
	return target.page().evaluate(async (data) => {
		const bytes = Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0));
		const image = await createImageBitmap(new Blob([bytes]));
		const canvas = new OffscreenCanvas(image.width, image.height);
		const context = canvas.getContext("2d");
		if (!context) return 0;
		context.drawImage(image, 0, 0);
		const { data: pixels } = context.getImageData(
			0,
			0,
			image.width,
			image.height,
		);
		const seen = new Set<number>();
		for (let index = 0; index + 2 < pixels.length; index += 4)
			seen.add(
				(((pixels[index] ?? 0) >> 4) << 8) |
					(((pixels[index + 1] ?? 0) >> 4) << 4) |
					((pixels[index + 2] ?? 0) >> 4),
			);
		return seen.size;
	}, png);
}
