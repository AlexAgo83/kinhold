import { performance } from "node:perf_hooks";
import { expect, it, vi } from "vitest";
import {
	FIELD_STEP_MS,
	MAX_FIELD_STEPS_PER_FRAME,
	REAL_PER_SIMULATION,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "../sim/game-clock";
import { bandits } from "../sim/pack";
import { createTranslator } from "../ui/catalogs/format-message";
import type { JournalEntry } from "../ui/region-hud-panels";
import { regionCamp } from "./region-camp";
import { regionCompany, watchCompany } from "./region-company";
import { regionPackSession } from "./region-pack-session";
import {
	inspectedResident,
	lootPlants,
	regionResidents,
} from "./region-residents";
import { regionTime } from "./region-time";

vi.mock("../ui/motion", () => ({ isMotionReduced: () => true }));

it("keeps the card on the same resident through a day, and says when it dies", () => {
	let hours = 6.5;
	const camp = regionResidents({
		hours: () => hours,
		site: { x: 50, y: 50 },
		size: 3,
	});
	const doings = new Set<string>();
	for (; hours < 30; hours += 0.25) {
		const second = camp.frames()[1];
		if (second) {
			const card = inspectedResident(second);
			expect(card.index).toBe(1);
			doings.add(card.doing);
		}
	}
	expect(doings.size).toBeGreaterThan(2);
	const stored = JSON.parse(JSON.stringify(camp.snapshot()));
	stored.residents[1].profile.health.torso = 0;
	const later = regionResidents({
		hours: () => hours,
		site: { x: 50, y: 50 },
		saved: stored,
	});
	hours += 0.2;
	expect(inspectedResident(later.frames()[1] as never).doing).toBe("dead");
});

// Ten hours of a camp, fire and raid, run once per speed and shared by the tests below.
const replays = new Map<number, ReturnType<typeof simulate>>();
const replay = (speed: 1 | 10) => {
	let result = replays.get(speed);
	if (!result) {
		result = simulate(speed);
		replays.set(speed, result);
	}
	return result;
};

function simulate(speed: 1 | 10) {
		const clock = regionTime(17);
		clock.start(0);
		clock.setSpeed(speed, 0);
		const site = { x: 100, y: 100 };
		let position = { ...site };
		const places = () => [{ position }];
		const translator = createTranslator(["en"]);
		const events: string[] = [];
		const journal = (message: JournalEntry["message"]) =>
			events.push(
				typeof message === "string"
					? message
					: message(translator.formatMessage),
			);
		const camp = regionCamp({
			hours: clock.hours,
			wood: () => company[0]?.orders.member,
			places,
			journal,
		});
		const company = regionCompany([{ character: null }], 17, clock.hours, {
			translator: () => translator,
			lowPreset: () => true,
			changed() {},
			journal,
			warm: camp.warm,
		});
		const [member] = company;
		if (!member) throw new Error("Missing company member");
		const pack = regionPackSession(company, {
			clock,
			calm: true,
			view: () => ({
				dogAt: () => -1,
				walkable: () => true,
				placements: places,
				markers: () => [],
				dogMarkers: () => [],
				cue() {},
				draw() {},
				face() {},
				blood: { bleeding() {}, spray() {}, stain() {}, frame() {} },
				showPack() {},
			}),
			journal,
			walk: (_, goal) => member.orders.add(goal, "move", false),
			pause() {},
			chosen: () => [0],
			menu() {},
			translator: () => translator,
			recruit: () => false,
			disarmed() {},
			slain() {},
			sound() {},
			floats: { update() {}, pop() {} },
		});
		const residents = regionResidents({
			hours: clock.hours,
			site,
			size: 5,
			company: () => position,
			world: lootPlants([], site, pack.hostiles),
			changed: (event) => events.push(JSON.stringify(event)),
			died: (_, __, index) => events.push(`resident ${index} died`),
			starving: (name) => events.push(`resident ${name} starving`),
		});
		pack.restore({ dogs: bandits({ x: 108, y: 100 }, 0, 3) });
		member.orders.member.wood = 2;
		expect(camp.light(0)).toBe(true);

		let steps = 0;
		const step = (ms: number) => {
			steps++;
			position = member.orders.advance(
				ms,
				position,
				() => true,
				() => {},
			).point;
			camp.frame();
			residents.step();
			pack.step(ms);
			watchCompany(company, journal, places);
		};
		const target = 10 * SIMULATION_MILLISECONDS_PER_HOUR;
		const realDuration = (target * REAL_PER_SIMULATION) / speed;
		const frame = (now: number) => {
			const before = steps;
			const start = performance.now();
			clock.advance(now, step);
			return { steps: steps - before, milliseconds: performance.now() - start };
		};
		if (speed === 1) {
			for (let now = 150; now <= realDuration; now += 150) frame(now);
		} else {
			const first = frame(realDuration);
			console.info(
				`CHECK x10 catch-up frame: ${first.steps} steps in ${first.milliseconds.toFixed(2)} ms (headless simulation)`,
			);
			expect(first.steps).toBe(MAX_FIELD_STEPS_PER_FRAME);
			expect(clock.elapsed()).toBe(FIELD_STEP_MS * MAX_FIELD_STEPS_PER_FRAME);
			expect(clock.visualTime()).toBe(
				FIELD_STEP_MS * (MAX_FIELD_STEPS_PER_FRAME + 1),
			);
			expect(clock.paintedSample()).toBe(0);
			for (let processed = first.steps; processed < target / FIELD_STEP_MS; ) {
				const next = frame(realDuration);
				if (next.steps === 0) break;
				processed += next.steps;
			}
		}
		expect(clock.elapsed()).toBe(target);
		expect(clock.paintedSample()).toBe(realDuration);
		const folk = residents.views();
		expect(folk).toHaveLength(5);
		return {
			events,
			calendar: clock.calendar(),
			survivors: folk.filter(({ dead }) => !dead).map(({ index }) => index),
			needs: [
				...folk.flatMap(({ needs }) => Object.values(needs)),
				...Object.values(member.fieldCharacter.needs()),
			],
			companyAlive: !member.orders.down,
			band: pack
				.snapshot()
				.dogs.map(({ health, state }) => ({ health, state })),
		};
}

it("replays ten hours of a camp at x1 with its bandits, fire lit and fire out", () => {
	const normal = replay(1);
	expect(normal.events).toContain("hudEventBanditsSeen");
	expect(normal.events).toContain("hudEventFireLit");
	expect(normal.events).toContain("hudEventFireOut");
});

it("replays ten hours of a camp, fire and raid in the same order at x1 and in an x10 burst", () => {
	const normal = replay(1);
	const fast = replay(10);
	expect(fast.events).toEqual(normal.events);
	expect(fast.calendar).toEqual({ day: 2, hour: 3 });
	expect(fast.calendar).toEqual(normal.calendar);
	expect(fast.survivors).toEqual(normal.survivors);
	expect(fast.companyAlive).toEqual(normal.companyAlive);
	expect(fast.band).toEqual(normal.band);
	// Needs use a 0 to 100 scale. Allow one millionth of a point for float arithmetic.
	for (const [index, value] of normal.needs.entries())
		expect(
			Math.abs((fast.needs[index] ?? Infinity) - value),
		).toBeLessThanOrEqual(1e-6);
});

it("an automatic pause during catch-up keeps the unprocessed time until resume", () => {
	const clock = regionTime(23);
	clock.start(0);
	clock.setSpeed(10, 0);
	clock.advance(5, () => {
		throw new Error("The field advanced before a whole step accrued");
	});
	expect(clock.elapsed()).toBe(0);
	expect(clock.visualTime()).toBeCloseTo(50 / REAL_PER_SIMULATION);
	const scheduled = 6000;
	clock.advance(scheduled, () => clock.setSpeed(0, scheduled));
	expect(clock.elapsed()).toBe(FIELD_STEP_MS);
	const resume = scheduled + 10_000;
	clock.advance(resume, () => {
		throw new Error("The field advanced while paused");
	});
	expect(clock.elapsed()).toBe(FIELD_STEP_MS);
	clock.setSpeed(10, resume);
	const burstFrames = Math.ceil(
		SIMULATION_MILLISECONDS_PER_HOUR /
			(FIELD_STEP_MS * MAX_FIELD_STEPS_PER_FRAME),
	);
	for (let frame = 0; frame < burstFrames; frame++) {
		clock.advance(resume, () => {});
	}
	expect(clock.elapsed()).toBe(SIMULATION_MILLISECONDS_PER_HOUR);
	expect(clock.calendar()).toEqual({ day: 2, hour: 0 });
});
