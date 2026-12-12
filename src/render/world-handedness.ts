/**
 * Which way the field's world is drawn (docs/design/world-handedness.md). "mirrored" is today's right-handed
 * region scene, where east appears on the left of the screen when the camera faces north; "standard" draws the
 * region left-handed, so east appears on the right. Every slice of the flip keys on this one value; the last
 * slice makes "standard" the default and removes the switch.
 */
export type WorldHandedness = "mirrored" | "standard";

/** The default, overridden by `?handedness=standard` for tests and captures only (never saved). */
export function worldHandedness(
	search = typeof location === "undefined" ? "" : location.search,
): WorldHandedness {
	return new URLSearchParams(search).get("handedness") === "standard"
		? "standard"
		: "mirrored";
}
