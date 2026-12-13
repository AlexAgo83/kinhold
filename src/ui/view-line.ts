/**
 * The view of the game as one line, for a screenshot to be reproduced: the world seed, the camera and the point
 * it looks at, in metres to a tenth. `seed=123;cam=x,y,z;target=x,y,z`. The developer panel shows it and copies it.
 */
export type ViewState = {
	seed: number;
	camera: readonly [number, number, number];
	target: readonly [number, number, number];
};

const tenth = (value: number) => String(Math.round(value * 10) / 10);
const triple = (v: readonly [number, number, number]) => v.map(tenth).join(",");

export function viewLine({ seed, camera, target }: ViewState) {
	return `seed=${seed};cam=${triple(camera)};target=${triple(target)}`;
}

/** The inverse of `viewLine`: undefined when the text is not such a line. */
export function parseViewLine(text: string): ViewState | undefined {
	const found = /^seed=(-?\d+);cam=([^;]+);target=([^;]+)$/.exec(text.trim());
	if (!found) return undefined;
	const read = (part: string): [number, number, number] | undefined => {
		const numbers = part.split(",").map(Number);
		return numbers.length === 3 && numbers.every(Number.isFinite)
			? [numbers[0] as number, numbers[1] as number, numbers[2] as number]
			: undefined;
	};
	const camera = read(found[2] as string);
	const target = read(found[3] as string);
	return camera && target
		? { seed: Number(found[1]), camera, target }
		: undefined;
}
