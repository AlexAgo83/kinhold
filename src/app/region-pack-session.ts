import type { Threat } from "../audio/fight-music";
import {
	type CombatCue,
	hopTime,
	missCue,
	strikeCue,
} from "../render/combat-poses";
import { windAt } from "../render/world-wind";
import { bleed, canRise, type Stance, shake } from "../sim/combat";
import {
	HOURS_PER_DAY,
	SIMULATION_MILLISECONDS_PER_HOUR,
} from "../sim/game-clock";
import { wornProtection } from "../sim/item-protection";
import { moraleEvent, type Nerve, stepNerve, woundShake } from "../sim/morale";
import type { NpcGear } from "../sim/npc";
import {
	type Dog,
	ditchdogs,
	type PackEvent,
	type Prey,
	packActive,
	stepPack,
	strikeHeading,
} from "../sim/pack";
import { addThreat, fadeThreat, reelTime } from "../sim/pack-aim";
import { retireRoamers, spawnRoamers } from "../sim/pack-roamers";
import type { MapPoint } from "../sim/point";
import { seededRandom } from "../sim/random";
import { beaten, offer, spare, trail } from "../sim/recruit";
import { type Help, helpTime, stepHelp } from "../sim/wounds";
import { partLabels } from "../ui/character-sheet-profile";
import { isMotionReduced } from "../ui/motion";
import {
	type AlertOptions,
	type AlertState,
	alertTrigger,
} from "./alert-trigger";
import type { regionCompany } from "./region-company";
import { bars, popFor } from "./region-pack-effects";
import {
	chasePace,
	memberAim,
	memberGoals,
	settlePosts,
} from "./region-pack-goals";
import {
	bladeOut,
	gap,
	outside,
	type PackHooks,
	raiderGarments,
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
	/** Each member's nerve: wavering, broken from a stance to rally to, or held by the player's order. */
	nerves?: Nerve[];
	fallen: number[];
	memberNext: number[];
	/** The world seed wandering bands are drawn from; a save without one keeps the scripted dusk pack and raiders. */
	roamSeed?: number;
	/** The day `roamed` belongs to, and the squares that have had their band that day. */
	roamDay?: number;
	roamed?: string[];
};

const stanceNames: readonly string[] = ["attack", "hold", "flee"];

/** The pack comes out between these hours of the day, once a day, some way from the company. */
const duskStart = 19;
const duskEnd = 22;
const distance = 20;
const isBleeding = (wound: { bleeding: boolean }) => wound.bleeding;
/** A lurking hostile this close to a member sets the music on edge, before it charges. */
const hostileView = 40;
/**
 * The feral pack of ditchdogs: it comes at dusk, lurks, hunts the company in sight and breaks when beaten.
 * Members fight back with the weapon in their right hand until a stance control exists.
 */
export function regionPackSession(
	company: ReturnType<typeof regionCompany>,
	session: PackHooks & {
		alertOptions?: () => AlertOptions;
		focusAttack?: (point?: MapPoint) => void;
	},
) {
	let dogs: Dog[] = [];
	let spawnedOn = -1;
	let raidedOn = -1;
	let seen = false;
	let alert: AlertState;
	let roamSeed = session.seed;
	let roamDay = -1;
	const roamed = new Set<string>();
	let sampledWounds = false;
	let clock = 0;
	const fallen = new Set<number>();
	const drawn = new Set<number>();
	const memberNext = company.map(() => 0);
	const stances: Stance[] = company.map(() => "attack");
	const aim = memberAim(); // Who each attacker is after, step to step (docs/design/combat/targeting.md).
	const memberHit: (number | undefined)[] = company.map(() => undefined);

	/** Morale moves for the whole company, but not for those already down. */
	const cheer = (points: number, except = -1) =>
		company.forEach((member, index) => {
			if (index !== except && !fallen.has(index) && !member.orders.down)
				shake(member.fieldCharacter.save().profile, points);
		});

	/** Blows the hostiles meet this frame, handed to the view with the pack. */
	/** Fallen members an ally is helping up, and the allies kneeling to do it. */
	const helps = new Map<number, Help>();
	/** Each member's nerve: wavering, or broken from a stance to come back to. */
	const nerves = new Map<number, Nerve>();
	const kneeling = new Set<number>();
	const dogCues: { dog: number; pose: CombatCue; ms: number }[] = [];
	/** A hostile hit staggers; one missed blocks or dodges, by its own Parade against the attacker's Mêlée. */
	const struck = (dog: number, hit: boolean, slain: boolean, melee: number) => {
		const body = dogs[dog];
		if (!body || slain) return;
		const wolf = body.seed === undefined;
		dogCues.push(
			hit
				? { dog, pose: "stagger", ms: reelTime * 1000 }
				: { dog, pose: missCue(wolf, false, body.parry, melee), ms: hopTime },
		);
	};
	const profile = (member: number) =>
		company[member]?.fieldCharacter.save().profile;
	function checkAlert(
		now: number,
		hostileNear: boolean,
		sight?: MapPoint,
		blow?: MapPoint,
	) {
		if (!alert && !sight && !blow) return;
		const decision = alertTrigger(
			alert,
			{ now, hostileNear, sight, blow },
			session.alertOptions?.() ?? {
				pauseOnFight: true,
				jumpToAttacked: false,
			},
		);
		alert = decision.state;
		if (decision.rearmed) session.focusAttack?.();
		if (decision.pause) session.pause();
		if (decision.centre) session.focusAttack?.(decision.centre);
	}

	function note(event: PackEvent) {
		const place = (index: number) =>
			session.view().placements()[index]?.position ?? { x: 0, y: 0 };
		if (event.type === "bite" && !event.hit) {
			const parry = profile(event.member)?.stats.parry.level ?? 0;
			const melee = dogs[event.dog]?.melee ?? 0;
			if (!fallen.has(event.member))
				session
					.view()
					.cue(
						event.member,
						missCue(false, stances[event.member] === "hold", parry, melee),
						700,
					);
		} else if (event.type === "bite" && event.part) {
			const { member, part, lost, down } = event;
			const owner = company[member];
			if (!owner) return;
			shake(owner.fieldCharacter.save().profile, woundShake(lost ?? 0));
			if (!fallen.has(member)) session.view().cue(member, "stagger", 700);
			if (event.dropped) session.disarmed(member, place(member));
			session.journal(
				(msg) =>
					msg(event.absorbed ? "hudEventAbsorbed" : "hudEventBitten", {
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
				cheer(moraleEvent("fallen"), member);
				session.journal(
					(msg) => msg("hudEventFallen", { name: owner.name(msg) }),
					place(member),
				);
			}
		} else if (event.type === "strike") {
			const owner = company[event.member];
			const weapon = owner
				? weaponOf(owner.fieldCharacter.save().inventory.items)
				: "fists";
			session.view().cue(event.member, strikeCue(weapon), 900);
			struck(
				event.dog,
				event.hit,
				event.slain,
				profile(event.member)?.stats.melee.level ?? 0,
			);
			if (!event.slain) return;
			const body = dogs[event.dog];
			if (body)
				session.slain(
					event.dog,
					{ x: body.x, y: body.y },
					spoils(body),
					body.kind === "deer",
				);
			if (body?.kind !== "deer") cheer(moraleEvent("slain"));
			if (owner)
				session.journal(
					(msg) =>
						msg(
							body?.kind === "bandit"
								? "hudEventBanditSlain"
								: body?.kind === "deer"
									? "hudEventDeerSlain"
									: "hudEventDogSlain",
							{ name: owner.name(msg) },
						),
					place(event.member),
				);
		} else if (event.type === "bled") {
			const body = dogs[event.dog];
			if (!body) return;
			const point = { x: body.x, y: body.y };
			session.slain(event.dog, point, [], true);
			session.journal((msg) => msg("hudEventDeerBled"), point);
		} else if (event.type === "flee") {
			cheer(moraleEvent("routed"));
		} else if (event.type === "clash") {
			struck(event.foe, event.hit, event.slain, dogs[event.dog]?.melee ?? 0);
			const body = event.slain ? dogs[event.foe] : undefined;
			if (body)
				session.slain(event.foe, { x: body.x, y: body.y }, spoils(body));
		} else if (event.type === "broken") {
			cheer(moraleEvent("won"));
			session.journal(
				event.group === "bandit"
					? "hudEventBanditsBroken"
					: "hudEventPackBroken",
				place(0),
			);
		}
	}

	/** Every step: attackers keep after their target, runners get away from the nearest dog. */
	function move(places: MapPoint[]) {
		memberGoals(
			dogs,
			places,
			stances,
			// One lying or still getting up is not on their feet to fight.
			(index) =>
				fallen.has(index) ||
				Boolean(company[index]?.orders.down || company[index]?.orders.grounded),
			(index) => chasePace(company[index], stances[index]),
			aim,
		).forEach((goal, index) => {
			const at = places[index];
			// One already there stays put: a fresh goal each step would say "reached" each step.
			if (goal && gap(goal, at ?? goal) > 0.2) session.walk(index, goal);
			// A member who strikes faces the hostile they strike, walking or standing; one waiting for a place faces the nearest.
			const facing =
				at &&
				!fallen.has(index) &&
				(strikeHeading(dogs, at, ownTarget(index)) ??
					(aim.waiting.has(index) ? watchHeading(dogs, at) : undefined));
			if (typeof facing === "number" && stances[index] !== "flee")
				session.view().face(index, facing);
		});
	}

	/** The heading from `at` to the nearest hostile still fighting, for a member waiting on the ring. */
	const watchHeading = (list: readonly Dog[], at: MapPoint) => {
		let near: Dog | undefined;
		for (const dog of list)
			if (
				dog.state !== "dead" &&
				dog.state !== "gone" &&
				dog.state !== "flee" &&
				(!near || gap(dog, at) < gap(near, at))
			)
				near = dog;
		return near && Math.atan2(near.x - at.x, near.y - at.y);
	};

	/** The hostile (by index) a member is set on, if any. */
	const ownTarget = (member: number) => {
		const dog = aim.targets.get(member);
		const index = dog ? dogs.indexOf(dog) : -1;
		return index < 0 ? undefined : index;
	};

	/** Ends a member's order: no post, no target of the player's. */
	function release(member: number) {
		aim.posts.delete(member);
		aim.manual.delete(member);
	}

	/** Sends the chosen members at a dog, in the attacking stance: the target sticks until it falls. */
	function attack(index: number) {
		const dog = dogs[index];
		if (!dog) return;
		for (const member of session.chosen()) {
			aim.posts.delete(member);
			stances[member] = "attack";
			aim.targets.set(member, dog);
			aim.manual.add(member);
			aim.places.delete(member);
			session.walk(
				member,
				outside(dog, session.view().placements()[member]?.position ?? dog),
			);
		}
	}

	/** What a look at a dog says: whole, wounded or running. */
	const condition = (dog: Dog) => {
		const who = dog.kind ?? "dog";
		return dog.state === "flee"
			? (`${who}Fleeing` as "dogFleeing")
			: dog.health < dog.maxHealth
				? (`${who}Wounded` as "dogWounded")
				: (`${who}Whole` as "dogWhole");
	};

	/** The hostile the player looks at: inspection only, it gives no order. */
	let inspected: number | undefined;
	const watched = (index: number | undefined) => {
		const dog = index === undefined ? undefined : dogs[index];
		return dog && dog.state !== "dead" && dog.state !== "gone"
			? dog
			: undefined;
	};

	/** The members as the fight sees them, standing at `places`. */
	const preysAt = (places: readonly { position: MapPoint }[]): Prey[] =>
		company.map((member, index) => {
			const save = member.fieldCharacter.save();
			return {
				...(places[index]?.position ?? { x: 1e6, y: 1e6 }),
				profile: save.profile,
				weapon: weaponOf(save.inventory.items),
				stance: "attack",
				down: fallen.has(index) || member.orders.down,
				armor: wornProtection(save.inventory),
				pace: chasePace(member, stances[index]),
				gait: member.orders.gait,
				target: ownTarget(index),
				hitAt: memberHit[index],
			};
		});
	/** Asks a spared raider to join: it comes over, refuses and runs, or finds the company full. */
	const ask = (index: number) => {
		const dog = dogs[index];
		if (!dog?.spared) return;
		const answer = offer(dog, preysAt(session.view().placements()));
		if (answer === "accept") {
			if (!session.recruit(dog)) return;
			// It leaves the pack where it stands: the member it became walks on from there.
			Object.assign(dog, { state: "gone", spared: false });
			memberNext.push(0);
			stances.push("attack");
			memberHit.push(undefined);
			return;
		}
		session.journal(
			answer === "full" ? "hudEventCompanyFull" : "hudEventRecruitRefused",
			{ x: dog.x, y: dog.y },
		);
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
				nerves: company.map((_, index) => ({ ...nerves.get(index) })),
				fallen: [...fallen],
				memberNext: [...memberNext],
				...(roamSeed === undefined
					? {}
					: { roamSeed, roamDay, roamed: [...roamed] }),
			};
		},
		/** Puts the pack back as a save kept it; what makes no sense is ignored. */
		restore(saved: Partial<PackSave>) {
			const finite = (value: unknown): value is number =>
				typeof value === "number" && Number.isFinite(value);
			inspected = undefined;
			dogs = (saved.dogs ?? []).filter(
				(dog) => finite(dog?.x) && finite(dog?.y) && finite(dog?.health),
			);
			if (finite(saved.spawnedOn)) spawnedOn = saved.spawnedOn;
			if (finite(saved.raidedOn)) raidedOn = saved.raidedOn;
			seen = saved.seen === true;
			alert = seen && packActive(dogs) ? {} : undefined;
			roamSeed = finite(saved.roamSeed) ? saved.roamSeed : undefined;
			roamDay = finite(saved.roamDay) ? saved.roamDay : -1;
			roamed.clear();
			for (const key of saved.roamed ?? [])
				if (typeof key === "string") roamed.add(key);
			if (finite(saved.clock)) clock = saved.clock;
			aim.clock = clock;
			saved.stances?.forEach((stance, index) => {
				if (index in stances && stanceNames.includes(stance))
					stances[index] = stance;
			});
			nerves.clear();
			saved.nerves?.forEach((nerve, index) => {
				if (!(index in stances) || !nerve) return;
				nerves.set(index, {
					...(finite(nerve.wavering) ? { wavering: nerve.wavering } : {}),
					...(nerve.broke && stanceNames.includes(nerve.broke)
						? { broke: nerve.broke }
						: {}),
					...(nerve.held === true ? { held: true } : {}),
				});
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
			sampledWounds = false;
		},
		/** The menu of a hostile: send the chosen members at it, or look at it. */
		menu(index: number, point: MapPoint) {
			const dog = dogs[index];
			if (!dog) return;
			const { formatMessage: msg } = session.translator();
			// A beaten raider can be spared, and a spared one asked to join (docs/design/combat/recruit.md).
			const spareable = beaten(dog, preysAt(session.view().placements()));
			session.menu(
				msg(`${dog.kind ?? "dog"}Name` as "dogName"),
				[
					...(dog.spared
						? [[msg("combatRecruit"), () => ask(index)] as const]
						: [
								...(spareable
									? [
											[
												msg("combatSpare"),
												() => {
													spare(dog);
													session.journal("hudEventSpared", {
														x: dog.x,
														y: dog.y,
													});
												},
											] as const,
										]
									: []),
								[
									msg(dog.kind === "deer" ? "combatHunt" : "combatAttackDog"),
									() => attack(index),
								] as const,
							]),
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
		/** Looks at a living hostile, or at none. */
		inspect(index?: number) {
			inspected = watched(index) ? index : undefined;
		},
		/** The hostile looked at, while it still stands on the field. */
		inspected: () => {
			const dog = watched(inspected);
			return inspected === undefined || !dog
				? undefined
				: { index: inspected, dog };
		},
		/** A body that lay a day is gone. */
		bury(index: number) {
			const dog = dogs[index];
			if (dog) dog.state = "gone";
		},
		/** Where the living hostiles stand (game and the dead excluded): anyone out of the fight keeps away from them. */
		huntingAnimals: (): readonly Dog[] => dogs,
		hostiles: (): MapPoint[] =>
			dogs
				.filter(
					({ kind, state }) =>
						kind !== "deer" &&
						state !== "dead" &&
						state !== "gone" &&
						state !== "graze",
				)
				.map(({ x, y }) => ({ x, y })),
		/** A raider's body was stripped or dressed: it shows what it still wears. */
		strip(index: number, gear: NpcGear[]) {
			const dog = dogs[index];
			if (dog) dog.gear = gear;
		},
		/** The stance of one member. */
		stance: (index: number): Stance => stances[index] ?? "attack",
		/** A new stance replaces any order under way. */
		setStance(index: number, stance: Stance) {
			if (!(index in stances)) return;
			stances[index] = stance;
			release(index);
			// The player's stance wins over the one a broken member would rally to, and holds them while shaken.
			nerves.set(index, { held: true });
		},
		release,
		/** The chosen members, just sent somewhere, hold where they are going, or fall back there and then hold it. */
		post(fallBack: boolean) {
			for (const member of session.chosen()) {
				const at = company[member]?.orders.goals.at(-1)?.point;
				if (!at) continue;
				release(member);
				stances[member] = fallBack ? "flee" : "hold";
				aim.posts.set(member, { at: { ...at }, fallBack });
			}
		},
		/** The order a member is under, for its card. */
		order(index: number) {
			const post = aim.posts.get(index);
			if (post) return post.fallBack ? "fallBack" : "holdPost";
			return aim.manual.has(index) && aim.targets.has(index)
				? "focus"
				: undefined;
		},
		/** How close the fight is, for the music: hostiles on the company, in view of it, or none. */
		threat(): Threat {
			if (!packActive(dogs)) return "none";
			if (dogs.some(({ state }) => state === "chase" || state === "bite"))
				return "fight";
			const places = session.view().placements();
			const near = dogs.some(
				(dog) =>
					(dog.state === "lurk" || dog.state === "roam") &&
					places.some(({ position }) => gap(dog, position) < hostileView),
			);
			return near ? "near" : "none";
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
		/** Gets a knocked-down member up at once, when the bleeding has stopped and the body can bear it. */
		revive(index: number) {
			const member = company[index];
			if (!member || !fallen.has(index)) return;
			if (!canRise(member.fieldCharacter.save().profile)) return;
			fallen.delete(index);
			session.view().cue(index);
			session.journal(
				(msg) => msg("hudEventRisen", { name: member.name(msg) }),
				session.view().placements()[index]?.position ?? { x: 0, y: 0 },
			);
		},
		/** Advances the pack and combat by one bounded step from the field clock. */
		step(delta: number) {
			const now = session.clock.elapsed();
			const dt = delta / 1000;
			const total = session.clock.hours();
			const day = Math.floor(total / HOURS_PER_DAY);
			const hourOfDay = total % HOURS_PER_DAY;
			const view = session.view();
			const reduced = isMotionReduced();
			view.blood.frame(now, reduced);
			const places = view.placements();
			const lead = places[0]?.position;
			const inAlertRange = (dog: Dog) =>
				places.some(({ position }) => gap(dog, position) < hostileView);
			// A group comes while none of its kind is about; one already on the field stays, so indices hold.
			const arrive = (group: Dog[]) => {
				// While bodies lie there they keep their place, so they can still be searched, the fallen in a crew of their
				// own (-1) so the newcomers do not break for them.
				const fallen = dogs.map((dog) =>
					dog.state === "dead" ? { ...dog, band: -1 } : dog,
				);
				dogs = packActive(dogs)
					? [...dogs, ...group]
					: fallen.some(({ state }) => state === "dead")
						? [...fallen, ...group]
						: group;
				seen = false;
			};
			// The developer's peaceful mode: every hostile still about is gone, and none comes.
			const peaceful = session.peaceful?.() === true;
			if (peaceful) {
				for (const dog of dogs)
					if (
						dog.kind !== "deer" &&
						!dog.spared &&
						dog.state !== "dead" &&
						dog.state !== "gone"
					)
						dog.state = "gone";
			} else if (roamSeed !== undefined) {
				// Wandering bands come and go around the company, by square, drawn from the world seed and the day.
				const around = places.map(({ position }) => position);
				if (roamDay !== day) {
					roamDay = day;
					roamed.clear();
				}
				spawnRoamers(dogs, around, roamSeed, day, roamed, view.walkable);
				retireRoamers(dogs, around, session.keepsDeer);
			} else if (
				!session.calm &&
				lead &&
				!packActive(dogs.filter(({ kind }) => !kind)) &&
				spawnedOn < day &&
				hourOfDay >= duskStart &&
				hourOfDay < duskEnd
			) {
				spawnedOn = day;
				const bearing = seededRandom(day + 1)() * 2 * Math.PI;
				arrive(
					ditchdogs({
						x: lead.x + Math.cos(bearing) * distance,
						y: lead.y + Math.sin(bearing) * distance,
					}),
				);
			}
			const band =
				roamSeed === undefined &&
				!peaceful &&
				!session.calm &&
				lead &&
				!packActive(dogs.filter(({ kind }) => kind))
					? raiders(day, hourOfDay, lead, raidedOn, distance)
					: undefined;
			if (band) {
				raidedOn = day;
				arrive(band);
			}
			// Restored wounds bleed and leave traces even when the pack is gone.
			if (dt > 0 || !sampledWounds) {
				sampledWounds = true;
				let index = 0;
				for (const member of company) {
					const profile = member.fieldCharacter.save().profile;
					bleed(profile, (dt * 1000) / SIMULATION_MILLISECONDS_PER_HOUR);
					view.blood.bleeding(
						index,
						profile.wounds.some(isBleeding)
							? places[index]?.position
							: undefined,
					);
					index++;
				}
			}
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
			settlePosts(
				aim,
				places.map(({ position }) => position),
				stances,
			);
			// Morale holds a member in the fight, makes them waver, breaks them and brings them back.
			company.forEach((member, index) => {
				if (fallen.has(index) || member.orders.down) return;
				const nerve = nerves.get(index) ?? {};
				nerves.set(index, nerve);
				const { stance, event } = stepNerve(
					nerve,
					member.fieldCharacter.save().profile.needs.morale,
					stances[index] ?? "attack",
					clock,
				);
				if (!event) return;
				stances[index] = stance;
				if (event === "broke") release(index);
				session.journal(
					(msg) =>
						msg(event === "broke" ? "hudEventBroke" : "hudEventRallied", {
							name: member.name(msg),
						}),
					places[index]?.position ?? { x: 0, y: 0 },
				);
			});
			if (!dogs.length) {
				checkAlert(now, false);
				return;
			}
			let sight: MapPoint | undefined;
			let blow: MapPoint | undefined;
			// A spared raider walks after the company while it waits to be asked, fight or no fight.
			if (dt > 0)
				for (const dog of dogs) if (dog.spared) trail(dog, preysAt(places), dt);
			if (
				dt > 0 &&
				(packActive(dogs) ||
					dogs.some(
						({ kind, state }) =>
							kind === "deer" && state !== "gone" && state !== "dead",
					))
			) {
				const preys = preysAt(places);
				for (const threat of aim.threat.values()) fadeThreat(threat, dt);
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
						view.walkable,
						windAt(total).direction,
						session.deerManaged,
						view.depth,
					);
					for (const event of fresh) {
						popFor(session, dogs, event, health, (member) => ({
							weapon: preys[member]?.weapon ?? "fists",
							melee: profile(member)?.stats.melee.level ?? 0,
							parry: profile(member)?.stats.parry.level ?? 0,
							holding: stances[member] === "hold",
						}));
						// A member bitten turns, by threat, toward whoever hurts them most.
						if (event.type === "bite" && event.lost) {
							const threat = aim.threat.get(event.member) ?? {};
							addThreat(threat, event.dog, event.lost);
							aim.threat.set(event.member, threat);
							aim.hits.set(event.member, clock);
						}
					}
					events.push(...fresh);
					aim.clock = clock;
				}
				preys.forEach((prey, index) => {
					memberHit[index] = prey.hitAt;
				});
				const hunter = dogs.find(
					(dog) =>
						dog.state === "chase" && dog.foe === undefined && inAlertRange(dog),
				);
				// Among wanderers, a fight is announced again once no hostile is after the company any more.
				if (
					roamSeed !== undefined &&
					!dogs.some(
						(dog) =>
							dog.prey !== undefined &&
							dog.band !== undefined &&
							(dog.state === "chase" ||
								dog.state === "bite" ||
								dog.state === "lurk"),
					)
				)
					seen = false;
				if (hunter) sight = lead ?? { x: 0, y: 0 };
				if (!seen && hunter && sight) {
					seen = true;
					session.journal(
						hunter.kind === "bandit"
							? "hudEventBanditsSeen"
							: "hudEventPackSeen",
						sight,
					);
				}
				const hit = events.find((event) => event.type === "bite" && event.hit);
				if (hit?.type === "bite")
					blow = places[hit.member]?.position ?? { x: 0, y: 0 };
				for (const event of events) note(event);
				// An ally standing by a fallen member kneels and helps them up, unless a blow stops them.
				const lifted = stepHelp(
					helps,
					preys.map((prey, index) => ({
						...prey,
						hitAt: memberHit[index],
						down: fallen.has(index),
					})),
					clock,
				);
				for (const [, { helper }] of helps)
					if (!kneeling.has(helper)) {
						kneeling.add(helper);
						view.cue(helper, "kneel", helpTime * 1000);
					}
				for (const helper of [...kneeling])
					if (![...helps.values()].some((help) => help.helper === helper)) {
						kneeling.delete(helper);
						if (!lifted.some((lift) => lift.helper === helper))
							view.cue(helper);
					}
				for (const { member, helper } of lifted) {
					const fallenOne = company[member];
					const ally = company[helper];
					if (!fallenOne || !ally) continue;
					fallen.delete(member);
					fallenOne.orders.wait();
					view.cue(member, "rise", 1500);
					session.journal(
						(msg) =>
							msg("hudEventHelpedUp", {
								helper: ally.name(msg),
								name: fallenOne.name(msg),
							}),
						places[member]?.position ?? { x: 0, y: 0 },
					);
				}
				move(places.map(({ position }) => position));
			}
			const hostileNear = dogs.some(
				(dog) =>
					dog.kind !== "deer" &&
					!dog.spared &&
					dog.state !== "dead" &&
					dog.state !== "gone" &&
					inAlertRange(dog),
			);
			checkAlert(now, hostileNear, sight, blow);
			// Members who carry a blade draw it while a hostile is near, and sheathe it when the field is clear.
			company.forEach((member, index) => {
				// A hostile coming into sight gets a resting member up.
				if (
					member.orders.resting &&
					bladeOut(true, places[index]?.position, fallen.has(index), dogs)
				)
					member.orders.wake();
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
			if (!watched(inspected)) inspected = undefined;
		},
		/** Updates figures and bars after all of the frame's simulation steps. */
		paint(elapsed = session.clock.elapsed()) {
			if (!dogs.length) return;
			const view = session.view();
			view.showPack(
				dogs,
				elapsed,
				isMotionReduced(),
				inspected,
				dogCues.splice(0),
				dogs.map(raiderGarments),
			);
			session.floats.update(
				bars(session, dogs, company, fallen, clock, memberNext),
			);
		},
	};
}
