import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	bindFordInput,
	classifyWheel,
	type FordAction,
	type FordKeys,
} from "./ford-input";

describe("classifyWheel", () => {
	it("reads a trackpad pinch, a trackpad scroll and a mouse wheel", () => {
		expect(
			classifyWheel({ ctrlKey: true, deltaMode: 0, deltaX: 0, deltaY: 3.5 }),
		).toBe("pinch");
		expect(
			classifyWheel({ ctrlKey: false, deltaMode: 0, deltaX: 4, deltaY: 2 }),
		).toBe("scroll");
		expect(
			classifyWheel({ ctrlKey: false, deltaMode: 0, deltaX: 0, deltaY: 7.25 }),
		).toBe("scroll");
		expect(
			classifyWheel({ ctrlKey: false, deltaMode: 0, deltaX: 0, deltaY: 100 }),
		).toBe("wheel");
		expect(
			classifyWheel({ ctrlKey: false, deltaMode: 1, deltaX: 0, deltaY: 3 }),
		).toBe("wheel");
	});
});

describe("region keyboard shortcuts", () => {
	class FocusTarget {
		constructor(
			private readonly tag: string,
			readonly isContentEditable = false,
		) {}

		closest(selectors: string) {
			return selectors.split(", ").includes(this.tag) ? this : null;
		}
	}

	let keydown: (event: Partial<KeyboardEvent>) => void;
	let keyup: (event: Partial<KeyboardEvent>) => void;
	let blur: () => void;
	const sent: FordAction[] = [];

	beforeEach(() => {
		sent.length = 0;
		vi.stubGlobal("HTMLElement", FocusTarget);
		vi.stubGlobal("window", {
			addEventListener(type: string, handler: typeof keydown) {
				if (type === "keydown") keydown = handler;
				if (type === "keyup") keyup = handler;
				if (type === "blur") blur = handler as unknown as () => void;
			},
		});
		bindFordInput(
			new EventTarget() as HTMLCanvasElement,
			(action) => sent.push(action),
			() => undefined,
			{ left: "KeyA" } as FordKeys,
		);
	});

	afterEach(() => vi.unstubAllGlobals());

	function press(
		key: string,
		code: string,
		target: FocusTarget,
		options?: Partial<KeyboardEvent>,
	) {
		const preventDefault = vi.fn();
		keydown({
			key,
			code,
			target: target as unknown as EventTarget,
			preventDefault,
			...options,
		});
		return preventDefault;
	}

	it("doubles the keyboard pan while Shift is held, in either order, and never sticks", () => {
		const canvas = new FocusTarget("canvas");
		const camera = () =>
			sent.filter((action) => action.type === "camera").at(-1);
		press("a", "KeyA", canvas);
		expect(camera()).toMatchObject({ x: -1, fast: false });
		// Shift goes down while the pan key is held.
		keydown({
			key: "Shift",
			code: "ShiftLeft",
			shiftKey: true,
			target: canvas as unknown as EventTarget,
			preventDefault: vi.fn(),
		});
		expect(camera()).toMatchObject({ x: -1, fast: true });
		keyup({ key: "Shift", code: "ShiftLeft", shiftKey: false });
		expect(camera()).toMatchObject({ x: -1, fast: false });
		// A pan key pressed while Shift is already down is fast at once.
		keyup({ key: "a", code: "KeyA", shiftKey: false });
		press("a", "KeyA", canvas, { shiftKey: true });
		expect(camera()).toMatchObject({ x: -1, fast: true });
		// The window loses focus with Shift down: nothing stays pressed.
		blur();
		expect(camera()).toMatchObject({ x: 0, y: 0, turn: 0, fast: false });
	});

	it("selects the whole company with the A character on different layouts", () => {
		const canvas = new FocusTarget("canvas");
		expect(press("a", "KeyA", canvas, { ctrlKey: true })).toHaveBeenCalled();
		expect(press("a", "KeyQ", canvas, { ctrlKey: true })).toHaveBeenCalled();
		expect(
			press("q", "KeyA", canvas, { ctrlKey: true }),
		).not.toHaveBeenCalled();
		expect(sent).toEqual([{ type: "selectAll" }, { type: "selectAll" }]);
	});

	it("dispatches P and Space even from a focused speed button, once per press", () => {
		const button = new FocusTarget("button");
		for (const [key, code] of [
			["p", "KeyP"],
			[" ", "Space"],
		] as const) {
			expect(press(key, code, button)).toHaveBeenCalled();
			expect(press(key, code, button, { repeat: true })).toHaveBeenCalled();
			expect(press(key, code, button)).toHaveBeenCalled();
		}
		expect(sent).toEqual([
			{ type: "performance" },
			{ type: "performance" },
			{ type: "pause" },
			{ type: "pause" },
		]);
	});

	it("dispatches all running speeds and pause from the keyboard", () => {
		const canvas = new FocusTarget("canvas");
		for (const code of ["Backquote", "F1", "F2", "F3", "F4"])
			expect(press(code, code, canvas)).toHaveBeenCalled();
		expect(sent).toEqual(
			[0, 1, 2, 3, 10].map((value) => ({ type: "speed", value })),
		);
	});

	it("lets text fields keep Ctrl+A, P and Space", () => {
		for (const field of [
			new FocusTarget("input"),
			new FocusTarget("textarea"),
			new FocusTarget("div", true),
		]) {
			expect(
				press("a", "KeyA", field, { ctrlKey: true }),
			).not.toHaveBeenCalled();
			expect(press("p", "KeyP", field)).not.toHaveBeenCalled();
			expect(press(" ", "Space", field)).not.toHaveBeenCalled();
		}
		expect(sent).toEqual([]);
	});
});

describe("right press", () => {
	type Handler = (event: Record<string, unknown>) => void;

	function stage() {
		const handlers = new Map<string, Handler>();
		const sent: FordAction[] = [];
		const canvas = {
			addEventListener: (type: string, handler: Handler) =>
				handlers.set(type, handler),
			getBoundingClientRect: () => ({ left: 0, top: 0 }),
			focus: () => undefined,
			setPointerCapture: () => undefined,
		};
		vi.stubGlobal("window", {
			addEventListener: () => undefined,
			setTimeout: (...args: Parameters<typeof setTimeout>) =>
				setTimeout(...args),
			clearTimeout: (id: number) => clearTimeout(id),
		});
		bindFordInput(
			canvas as unknown as HTMLCanvasElement,
			(action) => sent.push(action),
			() => undefined,
			{} as FordKeys,
		);
		const fire = (
			type: string,
			time: number,
			x = 100,
			y = 100,
			shift = false,
			buttons?: number,
		) =>
			handlers.get(type)?.({
				button: 2,
				buttons,
				pointerId: 1,
				clientX: x,
				clientY: y,
				timeStamp: time,
				shiftKey: shift,
				altKey: false,
				preventDefault: () => undefined,
			});
		return { sent, fire };
	}

	beforeEach(() => vi.useFakeTimers());
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it("gives the order when released before the hold delay", () => {
		const { sent, fire } = stage();
		fire("pointerdown", 0);
		vi.advanceTimersByTime(200);
		fire("pointerup", 200);
		expect(sent).toEqual([
			{ type: "command", point: { x: 100, y: 100 }, queue: false },
		]);
	});

	it("opens the actions at the press point once held, and gives no order on release", () => {
		const { sent, fire } = stage();
		fire("pointerdown", 0);
		vi.advanceTimersByTime(400);
		fire("pointerup", 400);
		expect(sent).toEqual([
			{ type: "command", point: { x: 100, y: 100 }, hold: true },
		]);
	});

	it("turns a press that moves into the camera drag: no menu and no order", () => {
		const { sent, fire } = stage();
		fire("pointerdown", 0);
		fire("pointermove", 50, 130, 100);
		vi.advanceTimersByTime(600);
		fire("pointerup", 600, 130, 100);
		expect(sent.map(({ type }) => type)).toEqual(["pan"]);
	});

	it("takes the menu back when a busy page ran the timer after a short press", () => {
		const { sent, fire } = stage();
		fire("pointerdown", 0);
		vi.advanceTimersByTime(400);
		fire("pointerup", 200);
		expect(sent.map(({ type }) => type)).toEqual([
			"command",
			"cancel",
			"command",
		]);
		expect(sent[2]).toMatchObject({ queue: false });
	});

	it("forgets a held press whose release landed on the menu: the next move does not pan, the next hold opens", () => {
		const { sent, fire } = stage();
		fire("pointerdown", 0);
		vi.advanceTimersByTime(400);
		fire("pointermove", 500, 300, 200, false, 0);
		fire("pointerdown", 1000, 300, 200);
		vi.advanceTimersByTime(400);
		expect(sent).toEqual([
			{ type: "command", point: { x: 100, y: 100 }, hold: true },
			{ type: "command", point: { x: 300, y: 200 }, hold: true },
		]);
	});

	it("queues a waypoint on a Shift press without waiting for a hold", () => {
		const { sent, fire } = stage();
		fire("pointerdown", 0, 100, 100, true);
		vi.advanceTimersByTime(600);
		fire("pointerup", 600, 100, 100, true);
		expect(sent).toEqual([
			{ type: "command", point: { x: 100, y: 100 }, queue: true },
		]);
	});
});
