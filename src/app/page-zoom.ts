/** The keys that zoom a browser page when held with Ctrl or Cmd. */
const zoomKeys = new Set(["+", "-", "=", "_", "0", "Add", "Subtract"]);

type Listening = Pick<Window, "addEventListener">;

/**
 * The page never zooms: zoom belongs to the camera. A trackpad pinch and Ctrl with the wheel arrive as a wheel event
 * with ctrlKey, Ctrl or Cmd with +, - and 0 are the browser's zoom keys, and Safari has its own gesture events; the
 * default action of each is prevented on the window, so it holds over every panel. Nothing is stopped from
 * propagating: the camera still reads the same wheel events on its canvas.
 */
export function blockPageZoom(target: Listening = window): void {
	target.addEventListener(
		"wheel",
		(event) => {
			if (event.ctrlKey) event.preventDefault();
		},
		{ passive: false },
	);
	target.addEventListener(
		"keydown",
		(event) => {
			if ((event.ctrlKey || event.metaKey) && zoomKeys.has(event.key))
				event.preventDefault();
		},
		{ passive: false },
	);
	for (const gesture of ["gesturestart", "gesturechange", "gestureend"])
		target.addEventListener(gesture, (event) => event.preventDefault(), {
			passive: false,
		});
}
