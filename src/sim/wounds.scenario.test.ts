import { expect, test } from "vitest";
import { strikeDamage } from "./combat";
import { startingProfile } from "./field-character";
import { ditchdogs, type PackEvent, type Prey, stepPack } from "./pack";
import { bite } from "./pack-bite";
import { seededRandom } from "./random";

/** A raider with a sword, and a scripted stream: the swing lands (0), on a part chosen by the next two draws. */
function swing(target: Prey, part: number, side: number, raiderArm = 100) {
	const raider = ditchdogs({ x: 1, y: 0 }, 1)[0];
	if (!raider) throw new Error("no raider");
	raider.kind = "bandit";
	raider.weapon = "sword";
	raider.next = 0;
	raider.profile = startingProfile(10, "thistlewake", "scout");
	raider.profile.health.rightArm = raiderArm;
	const draws = [0, part, side];
	const events: PackEvent[] = [];
	bite(raider, 0, 0, target, 1, () => draws.shift() ?? 0, 10, events);
	return events[0] as Extract<PackEvent, { type: "bite" }>;
}

const member = (): Prey => ({
	x: 0,
	y: 0,
	profile: startingProfile(10, "thistlewake", "scout"),
	weapon: "sword",
	stance: "attack",
	down: false,
});

test("a sword cut on a weak weapon arm makes the member drop their blade", () => {
	const target = member();
	target.profile.health.rightArm = 45;
	// 0.4 falls among the arms, 0.6 on the right side.
	const event = swing(target, 0.4, 0.6);
	expect(event).toMatchObject({ part: "rightArm", dropped: true });
	expect(target.weapon).toBe("fists");
});

test("a sound arm keeps its blade under the same cut", () => {
	const target = member();
	const event = swing(target, 0.4, 0.6);
	expect(event).toMatchObject({ part: "rightArm", dropped: false });
	expect(target.weapon).toBe("sword");
});

test("a cut that breaks a leg puts the member down", () => {
	const target = member();
	target.profile.health.rightLeg = 10;
	const event = swing(target, 0.1, 0.6);
	expect(event).toMatchObject({ part: "rightLeg", down: true });
	expect(target.profile.health.rightLeg).toBe(0);
});

test("a raider on a weak sword arm cuts at 60 %", () => {
	const strong = swing(member(), 0.6, 0.6);
	const weak = swing(member(), 0.6, 0.6, 30);
	expect(strong.lost).toBe(strikeDamage("sword", 10));
	expect(weak.lost).toBe(Math.round(strikeDamage("sword", 10) * 0.6));
});

test("a member on a weak sword arm deals 60 % to the pack, the same on every replay", () => {
	const dealt = (arm: number) => {
		const fighter = member();
		fighter.profile.health.rightArm = arm;
		const dogs = ditchdogs({ x: 1, y: 0 }, 1);
		const random = seededRandom(5);
		const lost: number[] = [];
		const next = [0];
		for (let clock = 0.1; clock < 8; clock += 0.1) {
			const before = dogs.map(({ health }) => health);
			for (const event of stepPack(
				dogs,
				[fighter],
				clock,
				0.1,
				random,
				10,
				next,
			))
				if (event.type === "strike" && event.hit)
					lost.push((before[event.dog] ?? 0) - (dogs[event.dog]?.health ?? 0));
		}
		return lost;
	};
	const sound = dealt(100);
	const weak = dealt(30);
	expect(sound.length).toBeGreaterThan(0);
	expect(Math.max(...weak)).toBeLessThan(Math.max(...sound));
	expect(dealt(30)).toEqual(weak);
});
