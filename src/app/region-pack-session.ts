import { bleed, canRise, type Stance, shake, wholeness } from "../sim/combat";
import {
	HOURS_PER_DAY,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "../sim/game-clock";
import {
	type Dog,
	ditchdogs,
	type PackEvent,
	type Prey,
	packActive,
	stepPack,
} from "../sim/pack";
import type { MapPoint } from "../sim/point";
import { seededRandom } from "../sim/random";
import { partLabels } from "../ui/character-sheet-profile";
import type { FloatBar } from "../ui/combat-floats";
import { isMotionReduced } from "../ui/motion";
import type { regionCompany } from "./region-company";
import {
	bladeOut,
	gap,
	outside,
	type PackHooks,
	raiders,
	spoils,
	weaponOf,
} from "./region-pack-support";

/** What a save keeps of the pack and the fight: the dogs, the day they came, and each member's stance. */
export type PackSave = {
	dogs: Dog[];
	spawnedOn: number;
	/** The last day raiders came. */
	raidedOn?: number;
	seen: boolean;
	clock: number;
	stances: Stance[];
	fallen: number[];
	memberNext: number[];
};

const stanceNames: readonly string[] = ["attack", "hold", "flee"];

/** The pack comes out between these hours of the day, once a day, some way from the company. */
const duskStart = 19;
const duskEnd = 22;
const distance = 20;
/** How far a member runs from a dog, and how far away one counts as a threat. */
const runAway = 15;
const sight = 25;
/** A stain lasts one game day. */
const stainLife = HOURS_PER_DAY * SIMULATION_MILLISECONDS_PER_HOUR;
const dripInterval = 1000;
/**
 * The feral pack of ditchdogs: it comes at dusk, lurks, hunts the company in sight and breaks when beaten.
 * Members fight back with the weapon in their right hand until a stance control exists.
 */
export function regionPackSession(
	company: ReturnType<typeof regionCompany>,
	session: PackHooks,
) {
	let dogs: Dog[] = [];
	let spawnedOn = -1;
	let raidedOn = -1;
	let seen = false;
	let before = session.clock.elapsed();
	let clock = 0;
	const fallen = new Set<number>();
	const drawn = new Set<number>();
	const memberNext = company.map(() => 0);
	const stances: Stance[] = company.map(() => "attack");
	let moved = 0;
	let nextDrip = before + dripInterval;

	/** Morale moves for the whole company, but not for those already down. */
	const cheer = (points: number, except = -1) =>
		company.forEach((member, index) => {
			if (index !== except && !fallen.has(index) && !member.orders.down)
				shake(member.fieldCharacter.save().profile, points);
		});

	function note(event: PackEvent) {
		const place = (index: number) =>
			session.view().placements()[index]?.position ?? { x: 0, y: 0 };
		if (event.type === "bite" && event.hit && event.part) {
			const { member, part, lost, down } = event;
			const owner = company[member];
			if (!owner) return;
			shake(owner.fieldCharacter.save().profile, -4);
			if (!fallen.has(member)) session.view().cue(member, "stagger", 700);
			session.journal(
				(msg) =>
					msg("hudEventBitten", {
						name: owner.name(msg),
						part: msg(partLabels[part as keyof typeof partLabels]),
						lost: lost ?? 0,
					}),
				place(member),
			);
			if (down && !fallen.has(member) && !owner.orders.down) {
				fallen.add(member);
				session.view().cue(member, "down", Number.POSITIVE_INFINITY);
				owner.orders.wait();
				cheer(-10, member);
				session.journal(
					(msg) => msg("hudEventFallen", { name: owner.name(msg) }),
					place(member),
				);
			}
		} else if (event.type === "strike") {
			session.view().cue(event.member, "strike", 900);
			if (!event.slain) return;
			const body = dogs[event.dog];
			if (body)
				session.slain(event.dog, { x: body.x, y: body.y }, spoils(body));
			cheer(6);
			const owner = company[event.member];
			if (owner)
				session.journal(
					(msg) =>
						msg(
							body?.kind === "bandit"
								? "hudEventBanditSlain"
								: "hudEventDogSlain",
							{ name: owner.name(msg) },
						),
					place(event.member),
				);
		} else if (event.type === "flee") {
			cheer(6);
		} else if (event.type === "broken") {
			session.journal(
				dogs[0]?.kind === "bandit"
					? "hudEventBanditsBroken"
					: "hudEventPackBroken",
				place(0),
			);
		}
	}

	/** Lets the number of a blow rise from whoever took it. */
	function popFor(event: PackEvent, health: readonly number[]) {
		const { formatMessage: msg } = session.translator();
		const view = session.view();
		if (event.type === "bite") {
			const spot = view.placements()[event.member]?.position;
			if (spot) {
				session.sound(
					dogs[event.dog]?.kind === "bandit" ? "blow" : "bite",
					spot,
					event.hit ? 0.8 : 0.35,
				);
				if (event.hit) session.sound("cry", spot, 0.6);
				if (event.hit && event.down) session.sound("fall", spot, 0.8);
				if (event.hit && event.part) {
					const height =
						event.part === "head" ? 1.5 : event.part.endsWith("Leg") ? 0.45 : 1;
					view.blood.spray(spot, height);
					if (event.bleeding)
						view.blood.stain(spot, event.down ? 0.7 : 0.35, stainLife);
				}
			}
			const at = view.markers()[event.member];
			if (!at) return;
			session.floats.pop(
				event.hit
					? { ...at, text: `-${event.lost ?? 0}`, kind: "hurt" }
					: { ...at, text: msg("hudFloatMiss"), kind: "miss" },
			);
		} else if (event.type === "strike") {
			const dog = dogs[event.dog];
			if (dog) {
				const spot = { x: dog.x, y: dog.y };
				session.sound(event.hit ? "blow" : "whoosh", spot, 0.8);
				if (event.hit)
					session.sound(dog.kind === "bandit" ? "cry" : "yelp", spot, 0.6);
				if (event.slain) session.sound("fall", spot, 0.7);
				if (event.hit) {
					view.blood.spray(spot, dog.kind === "bandit" ? 1 : 0.55);
					view.blood.stain(spot, event.slain ? 0.9 : 0.3, stainLife);
				}
			}
			const at = view.dogMarkers()[event.dog];
			if (!at) return;
			const lost = Math.round(
				(health[event.dog] ?? 0) - (dogs[event.dog]?.health ?? 0),
			);
			session.floats.pop(
				event.hit
					? { ...at, text: `-${lost}`, kind: "hit" }
					: { ...at, text: msg("hudFloatMiss"), kind: "miss" },
			);
		}
	}

	/** Bars over the living dogs, and over the members hurt or down while the pack is about. */
	function bars() {
		const { formatMessage: msg } = session.translator();
		const view = session.view();
		const list: FloatBar[] = [];
		if (!packActive(dogs)) return list;
		const heads = view.dogMarkers();
		dogs.forEach((dog, index) => {
			const at = heads[index];
			if (!at || dog.state === "dead" || dog.state === "gone") return;
			list.push({
				key: `dog-${index}`,
				...at,
				ratio: dog.health / dog.maxHealth,
				hostile: true,
			});
		});
		const marks = view.markers();
		company.forEach((member, index) => {
			const at = marks[index];
			const profile = member.fieldCharacter.save().profile;
			const down = fallen.has(index) || member.orders.down;
			const ratio = wholeness(profile);
			if (!at || (!down && ratio >= 1)) return;
			list.push({
				key: `member-${index}`,
				...at,
				y: at.y - 24,
				ratio,
				label: down
					? msg("hudFloatDown")
					: profile.wounds.some(({ bleeding }) => bleeding)
						? msg("hudFloatBleeding")
						: undefined,
			});
		});
		return list;
	}

	/** Once a second: attackers close on the nearest living dog, runners get away from it. */
	function move(places: MapPoint[]) {
		const living = dogs.filter(
			({ state }) => state !== "dead" && state !== "gone" && state !== "flee",
		);
		company.forEach((member, index) => {
			const at = places[index];
			if (!at || fallen.has(index) || member.orders.down) return;
			const near = living.reduce<Dog | undefined>(
				(best, dog) => (!best || gap(dog, at) < gap(best, at) ? dog : best),
				undefined,
			);
			if (!near || gap(near, at) > sight) return;
			if (stances[index] === "attack") session.walk(index, outside(near, at));
			else if (stances[index] === "flee") {
				const length = gap(near, at) || 1;
				session.walk(index, {
					x: at.x + ((at.x - near.x) / length) * runAway,
					y: at.y + ((at.y - near.y) / length) * runAway,
				});
			}
		});
	}

	/** Sends the chosen members at a dog, in the attacking stance. */
	function attack(index: number) {
		const dog = dogs[index];
		if (!dog) return;
		for (const member of session.chosen()) {
			stances[member] = "attack";
			session.walk(
				member,
				outside(dog, session.view().placements()[member]?.position ?? dog),
			);
		}
	}

	/** What a look at a dog says: whole, wounded or running. */
	const condition = (dog: Dog) => {
		const who = dog.kind === "bandit" ? "bandit" : "dog";
		return dog.state === "flee"
			? (`${who}Fleeing` as "dogFleeing")
			: dog.health < dog.maxHealth
				? (`${who}Wounded` as "dogWounded")
				: (`${who}Whole` as "dogWhole");
	};

	return {
		/** The pack as it stands, for a save. */
		snapshot(): PackSave {
			return {
				dogs: dogs.map((dog) => ({ ...dog })),
				spawnedOn,
				raidedOn,
				seen,
				clock,
				stances: [...stances],
				fallen: [...fallen],
				memberNext: [...memberNext],
			};
		},
		/** Puts the pack back as a save kept it; what makes no sense is ignored. */
		restore(saved: Partial<PackSave>) {
			const finite = (value: unknown): value is number =>
				typeof value === "number" && Number.isFinite(value);
			dogs = (saved.dogs ?? []).filter(
				(dog) => finite(dog?.x) && finite(dog?.y) && finite(dog?.health),
			);
			if (finite(saved.spawnedOn)) spawnedOn = saved.spawnedOn;
			if (finite(saved.raidedOn)) raidedOn = saved.raidedOn;
			seen = saved.seen === true;
			if (finite(saved.clock)) clock = saved.clock;
			saved.stances?.forEach((stance, index) => {
				if (index in stances && stanceNames.includes(stance))
					stances[index] = stance;
			});
			fallen.clear();
			for (const index of saved.fallen ?? [])
				if (index in stances) {
					fallen.add(index);
					session.view().cue(index, "down", Number.POSITIVE_INFINITY);
				}
			saved.memberNext?.forEach((next, index) => {
				if (index in memberNext && finite(next)) memberNext[index] = next;
			});
			before = session.clock.elapsed();
			nextDrip = before + dripInterval;
		},
		/** The ditchdog under a screen point, or -1. */
		dogAt: (point: MapPoint) => session.view().dogAt(point),
		/** The menu of a hostile: send the chosen members at it, or look at it. */
		menu(index: number, point: MapPoint) {
			const dog = dogs[index];
			if (!dog) return;
			const { formatMessage: msg } = session.translator();
			session.menu(
				msg(dog.kind === "bandit" ? "banditName" : "dogName"),
				[
					[msg("combatAttackDog"), () => attack(index)],
					[
						msg("hudExamine"),
						() =>
							session.journal((m) => m(condition(dog)), { x: dog.x, y: dog.y }),
					],
				],
				point,
			);
		},
		attack,
		/** A body that lay a day is gone. */
		bury(index: number) {
			const dog = dogs[index];
			if (dog) dog.state = "gone";
		},
		/** The stance of one member. */
		stance: (index: number): Stance => stances[index] ?? "attack",
		setStance(index: number, stance: Stance) {
			if (index in stances) stances[index] = stance;
		},
		/** Hostiles are on the company. */
		engaged: () =>
			packActive(dogs) &&
			dogs.some(({ state }) => state === "chase" || state === "bite"),
		fighting: (index: number) =>
			!fallen.has(index) &&
			dogs.some(
				({ state, prey }) =>
					(state === "chase" || state === "bite") && prey === index,
			),
		down: (index: number) => fallen.has(index),
		/** Called every frame. */
		frame() {
			const now = session.clock.elapsed();
			const dt = Math.min(1, Math.max(0, (now - before) / 1000));
			before = now;
			const total = session.clock.hours();
			const day = Math.floor(total / HOURS_PER_DAY);
			const hourOfDay = total % HOURS_PER_DAY;
			const view = session.view();
			const reduced = isMotionReduced();
			view.blood.frame(now, reduced);
			const places = view.placements();
			const lead = places[0]?.position;
			if (
				!packActive(dogs) &&
				lead &&
				spawnedOn < day &&
				hourOfDay >= duskStart &&
				hourOfDay < duskEnd
			) {
				spawnedOn = day;
				const bearing = seededRandom(day + 1)() * 2 * Math.PI;
				dogs = ditchdogs({
					x: lead.x + Math.cos(bearing) * distance,
					y: lead.y + Math.sin(bearing) * distance,
				});
				seen = false;
			}
			const band =
				!packActive(dogs) && lead
					? raiders(day, hourOfDay, lead, raidedOn, distance)
					: undefined;
			if (band) {
				raidedOn = day;
				dogs = band;
				seen = false;
			}
			// Open cuts bleed with game time, whether or not the pack is still there.
			if (dt > 0)
				for (const member of company)
					bleed(
						member.fieldCharacter.save().profile,
						(dt * 1000) / SIMULATION_MILLISECONDS_PER_HOUR,
					);
			// Once the pack is gone, the fallen get up when the bleeding has stopped.
			if (!packActive(dogs))
				for (const index of [...fallen]) {
					const member = company[index];
					if (member && canRise(member.fieldCharacter.save().profile)) {
						fallen.delete(index);
						session.view().cue(index);
						session.journal(
							(msg) => msg("hudEventRisen", { name: member.name(msg) }),
							places[index]?.position ?? { x: 0, y: 0 },
						);
					}
				}
			// Wounds still leave traces after the fight ends, including wounds restored from a save.
			if (now >= nextDrip) {
				nextDrip = now + dripInterval;
				company.forEach((member, index) => {
					const at = places[index]?.position;
					const { wounds } = member.fieldCharacter.save().profile;
					if (at && wounds.some(({ bleeding }) => bleeding))
						view.blood.stain(at, 0.22, stainLife);
				});
			}
			if (!dogs.length) return;
			if (dt > 0 && packActive(dogs)) {
				const preys: Prey[] = company.map((member, index) => {
					const save = member.fieldCharacter.save();
					return {
						...(places[index]?.position ?? { x: 1e6, y: 1e6 }),
						profile: save.profile,
						weapon: weaponOf(save.inventory.items),
						stance: "attack",
						down: fallen.has(index) || member.orders.down,
					};
				});
				// A long frame (fast time) is played in tenths of a second, so a bite or a strike is never skipped.
				const parts = Math.max(1, Math.ceil(dt / 0.1));
				const events: PackEvent[] = [];
				for (let part = 0; part < parts; part++) {
					clock += dt / parts;
					const random = seededRandom(Math.floor(clock * 10) + day * 1_000_003);
					const health = dogs.map((dog) => dog.health);
					const fresh = stepPack(
						dogs,
						preys,
						clock,
						dt / parts,
						random,
						total,
						memberNext,
					);
					for (const event of fresh) popFor(event, health);
					events.push(...fresh);
				}
				if (!seen && dogs.some(({ state }) => state === "chase")) {
					seen = true;
					session.journal(
						dogs[0]?.kind === "bandit"
							? "hudEventBanditsSeen"
							: "hudEventPackSeen",
						lead ?? { x: 0, y: 0 },
					);
					session.pause();
				}
				for (const event of events) note(event);
				if (clock - moved >= 1) {
					moved = clock;
					move(places.map(({ position }) => position));
				}
			}
			// Members who carry a blade draw it while a hostile is near, and sheathe it when the field is clear.
			company.forEach((member, index) => {
				const out = bladeOut(
					weaponOf(member.fieldCharacter.save().inventory.items) !== "fists",
					places[index]?.position,
					fallen.has(index),
					dogs,
				);
				if (out !== drawn.has(index)) {
					view.draw(index, out);
					if (out) drawn.add(index);
					else drawn.delete(index);
				}
			});
			view.showPack(dogs, now, reduced);
			session.floats.update(bars());
		},
	};
}
