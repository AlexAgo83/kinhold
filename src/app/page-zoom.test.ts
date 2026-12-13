import { expect, test } from "vitest";
import { blockPageZoom } from "./page-zoom";

type Listener = (event: Record<string, unknown>) => void;

/** A target that records its listeners, and an event that records whether its default was prevented. */
function setup() {
	const listeners = new Map<string, Listener>();
	blockPageZoom({
		addEventListener: (type: string, listener: unknown) =>
			listeners.set(type, listener as Listener),
	} as unknown as Window);
	return (type: string, fields: Record<string, unknown> = {}) => {
		let prevented = false;
		listeners.get(type)?.({
			...fields,
			preventDefault: () => {
				prevented = true;
			},
		});
		return prevented;
	};
}

test("a Ctrl wheel or a pinch is prevented and a plain wheel is not", () => {
	const fire = setup();
	expect(fire("wheel", { ctrlKey: true })).toBe(true);
	expect(fire("wheel", { ctrlKey: false })).toBe(false);
});

test("Ctrl or Cmd with the zoom keys is prevented and other keys are not", () => {
	const fire = setup();
	for (const key of ["+", "-", "=", "0"]) {
		expect(fire("keydown", { key, ctrlKey: true })).toBe(true);
		expect(fire("keydown", { key, metaKey: true })).toBe(true);
		expect(fire("keydown", { key })).toBe(false);
	}
	expect(fire("keydown", { key: "a", ctrlKey: true })).toBe(false);
	expect(fire("keydown", { key: "w" })).toBe(false);
});

test("the Safari gesture events are prevented", () => {
	const fire = setup();
	for (const type of ["gesturestart", "gesturechange", "gestureend"])
		expect(fire(type)).toBe(true);
});
