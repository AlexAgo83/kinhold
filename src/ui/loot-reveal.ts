/** Markers over interactive things show only this close to the camera, in metres. */
export const markerRange = 500;

/** Two presses of the reveal key within this many milliseconds keep the mode on. */
export const doublePress = 400;

/** Whether a marker this far from the camera shows; a marker with no distance known always does. */
export const withinRange = (distance: number | undefined) =>
	distance === undefined || distance <= markerRange;

/**
 * The key that shows every marker: held, it shows them while down; pressed twice quickly, it keeps showing them
 * after release; one more single press, held or tapped, turns that mode off.
 */
export function revealKey(now: () => number = () => performance.now()) {
	let held = false;
	let kept = false;
	let last = -Infinity;
	return {
		/** A key down that is not an auto-repeat. */
		press() {
			const at = now();
			kept = at - last <= doublePress;
			last = at;
			held = true;
		},
		release() {
			held = false;
		},
		/** The window lost focus: nothing is held any more, and the mode ends. */
		reset() {
			held = false;
			kept = false;
		},
		get active() {
			return held || kept;
		},
	};
}
