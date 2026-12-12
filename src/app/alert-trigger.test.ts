import { expect, test, vi } from "vitest";
import { createFordCamera } from "../render/ford-camera";
import { SIMULATION_MILLISECONDS_PER_HOUR } from "../sim/game-clock";
import { loadSettings } from "../ui/settings";
import { alertTrigger } from "./alert-trigger";

const sight = { x: 10, y: 20 };
const blow = { x: 40, y: 50 };
const quietTime = (2 * SIMULATION_MILLISECONDS_PER_HOUR) / 60;
const options = { pauseOnFight: true, jumpToAttacked: false };
const inside = { now: 0, hostileNear: true };

test("pauses at first sight and consumes the encounter alert before the first blow", () => {
	const first = alertTrigger(undefined, { ...inside, sight }, options);
	expect(first.pause).toBe(true);
	expect(first.centre).toBeUndefined();
	expect(
		alertTrigger(first.state, { ...inside, blow }, options).pause,
	).toBeUndefined();
});

test("pauses for a first blow without a sighting and ignores repeated blows", () => {
	const first = alertTrigger(undefined, { ...inside, blow }, options);
	expect(first.pause).toBe(true);
	const next = alertTrigger(
		first.state,
		{ ...inside, now: quietTime, blow },
		options,
	);
	expect(next.pause).toBeUndefined();
});

test("rearms after two continuous game minutes without a nearby hostile", () => {
	const first = alertTrigger(undefined, { ...inside, sight }, options);
	const clear = alertTrigger(
		first.state,
		{ now: 100, hostileNear: false },
		options,
	);
	const returnedEarly = alertTrigger(
		clear.state,
		{ now: 100 + quietTime - 1, hostileNear: true, sight },
		options,
	);
	expect(returnedEarly.rearmed).toBe(false);
	expect(returnedEarly.pause).toBeUndefined();
	const clearAgain = alertTrigger(
		returnedEarly.state,
		{ now: 200 + quietTime, hostileNear: false },
		options,
	);
	const rearmed = alertTrigger(
		clearAgain.state,
		{ now: 200 + 2 * quietTime, hostileNear: true, sight },
		options,
	);
	expect(rearmed.rearmed).toBe(true);
	expect(rearmed.pause).toBe(true);
});

test("does not pause when the setting is off", () => {
	const first = alertTrigger(
		undefined,
		{ ...inside, blow },
		{ ...options, pauseOnFight: false },
	);
	expect(first.pause).toBe(false);
});

test("centres on the blow once per encounter with the camera option on", () => {
	const camera = { pauseOnFight: false, jumpToAttacked: true };
	const first = alertTrigger(undefined, { ...inside, sight, blow }, camera);
	expect(first.centre).toEqual(blow);
	expect(
		alertTrigger(first.state, { ...inside, blow }, camera).centre,
	).toBeUndefined();
	expect(alertTrigger(undefined, { ...inside, sight }, camera).centre).toEqual(
		sight,
	);
});

test("manual camera input cancels the jump for this encounter without cancelling the pause", () => {
	const camera = { ...options, jumpToAttacked: true };
	const first = alertTrigger(
		undefined,
		{ ...inside, blow },
		{ ...camera, cameraInput: true },
	);
	expect(first.pause).toBe(true);
	expect(first.centre).toBeUndefined();
	expect(
		alertTrigger(first.state, { ...inside, blow }, camera).centre,
	).toBeUndefined();
});

test("temporary alert centring keeps Follow selected and releases back to it", () => {
	const rig = createFordCamera(sight, 500, true);
	rig.toggleAttached(sight);
	rig.centre(blow, false, true);
	expect(rig.update(16, sight).target).toEqual(blow);
	expect(rig.update(16, sight).target).toEqual(blow);
	expect(rig.attached).toBe(true);
	rig.releaseCentre();
	expect(rig.update(16, sight).target).toEqual(sight);
	rig.toggleAttached(sight);
	rig.centre(blow, false, true);
	expect(rig.update(16, sight).target).toEqual(blow);
	expect(rig.attached).toBe(false);
});

test("settings saved before the camera option load it off with pause on by default", () => {
	vi.stubGlobal("localStorage", {
		getItem: () => JSON.stringify({ frameLimit: 30 }),
	});
	try {
		const settings = loadSettings("en");
		expect(settings.frameLimit).toBe(30);
		expect(settings.pauseOnFight).toBe(true);
		expect(settings.jumpToAttacked).toBe(false);
	} finally {
		vi.unstubAllGlobals();
	}
});
