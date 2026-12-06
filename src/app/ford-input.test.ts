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
		) =>
			handlers.get(type)?.({
				button: 2,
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
