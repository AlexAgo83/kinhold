import { applyFieldAid, canGiveAid } from "./combat-aid.ts";
import {
	applyHitEffects,
	createFighter,
	downCause,
	loseBlood,
	resolveBand,
} from "./combat-fighter.ts";
import { active, move, stepChoices } from "./combat-movement.ts";
import {
	BREAK,
	chance,
	damageAmount,
	flank,
	injury,
	range,
	stances,
	struckLimb,
	weaponRule,
} from "./combat-rules.ts";
import type {
	CombatEvent,
	CombatHealth,
	CombatPoint,
	CombatSetup,
	DownCause,
	FieldAid,
	Fighter,
	Forecast,
	Formation,
	Impact,
	ResolveCause,
	Side,
	Stance,
} from "./combat-types.ts";
import { createFixedTimestep } from "./fixed-timestep.ts";
import { createSeededUint32 } from "./seeded-random.ts";

export const COMBAT_TICK_MICROSECONDS = 100_000;
const LIMIT_TICKS = 1200;
const sides = ["company", "raiders"] as const;
export function createCombat(
	setup: CombatSetup,
	seed: number,
	health?: ReadonlyMap<number, CombatHealth>,
) {
	const { width, height } = setup;
	const roll = createSeededUint32(seed);
	const groups = {
		company: {
			...setup.groups.company,
			focus: undefined as number | undefined,
		},
		raiders: {
			...setup.groups.raiders,
			focus: undefined as number | undefined,
		},
	};
	const fighters = setup.fighters.map((entry) =>
		createFighter(entry, health?.get(entry.id)),
	);
	const byId = new Map(fighters.map((fighter) => [fighter.id, fighter]));
	let tick = 0;
	let retreatUntil = 0;
	let winner: Side | "draw" | undefined;
	let events: CombatEvent[] = [];
	const advanceTicks = createFixedTimestep(
		COMBAT_TICK_MICROSECONDS,
		advanceTick,
	);

	function onRise(point: CombatPoint) {
		return setup.rise.some(({ x, y }) => point.x === x && point.y === y);
	}

	function targetFor(fighter: Fighter) {
		const enemies = fighters.filter(
			(other) => other.side !== fighter.side && active(other),
		);
		const focus = groups[fighter.side].focus;
		return (
			enemies.find(({ id }) => id === focus) ??
			enemies.reduce<Fighter | undefined>(
				(nearest, other) =>
					!nearest || range(fighter, other) < range(fighter, nearest)
						? other
						: nearest,
				undefined,
			)
		);
	}

	function face(fighter: Fighter, target: CombatPoint) {
		fighter.facing = {
			x: Math.sign(target.x - fighter.x),
			y: Math.sign(target.y - fighter.y),
		};
	}

	function changeResolve(fighter: Fighter, delta: number, cause: ResolveCause) {
		if (!active(fighter)) return;
		fighter.resolve = Math.max(0, Math.min(100, fighter.resolve + delta));
		const morale = resolveBand(fighter.resolve);
		if (fighter.morale === morale) return;
		fighter.morale = morale;
		events.push({ type: "resolve", target: fighter.id, tick, morale, cause });
		if (morale === "rout") {
			for (const ally of fighters) {
				if (
					ally !== fighter &&
					ally.side === fighter.side &&
					range(ally, fighter) <= 10
				) {
					changeResolve(ally, -12, "allyRouted");
				}
			}
		}
	}

	function knockDown(fighter: Fighter, cause: DownCause, attacker?: Fighter) {
		fighter.phase = "down";
		events.push({ type: "down", target: fighter.id, tick, cause });
		for (const ally of fighters) {
			if (ally.side === fighter.side) {
				changeResolve(
					ally,
					fighter.leader ? -30 : -17,
					fighter.leader ? "leaderDown" : "allyDown",
				);
			}
		}
		if (attacker) changeResolve(attacker, 10, "enemyDown");
	}

	function guardBlock(target: Fighter) {
		const group = groups[target.side];
		const guard =
			group.stance === "guard" &&
			fighters.some(
				(ally) =>
					ally !== target &&
					ally.side === target.side &&
					active(ally) &&
					range(ally, target) <= 1,
			);
		return stances[group.stance].block + (guard ? 13 : 0);
	}

	function accuracy(attacker: Fighter, target: Fighter) {
		return chance(
			attacker,
			target,
			groups[attacker.side].stance,
			Number(onRise(attacker)) - Number(onRise(target)),
		);
	}

	function strike(attacker: Fighter, target: Fighter) {
		const rule = weaponRule(attacker);
		const distance = range(attacker, target);
		if (distance > rule.reach || (rule.signature === "aim" && distance <= 1)) {
			events.push({
				type: "miss",
				actor: attacker.id,
				target: target.id,
				tick,
			});
			return;
		}
		if (rule.signature === "aim") attacker.ammunition--;
		const threshold = accuracy(attacker, target);
		const outcome = roll() % 100;
		const block = flank(attacker, target) ? 0 : guardBlock(target);
		const event = { actor: attacker.id, target: target.id, tick };
		if (outcome >= threshold || outcome >= threshold - block) {
			events.push({ ...event, type: outcome >= threshold ? "miss" : "block" });
			return;
		}
		const impact: Impact =
			outcome < 12
				? "critical"
				: outcome >= threshold - block - 12
					? "glance"
					: "hit";
		const limb = struckLimb(roll());
		const amount = damageAmount(
			rule,
			target,
			limb,
			groups[attacker.side].stance,
			impact,
		);
		if (amount === 0) {
			events.push({ ...event, type: "block" });
			return;
		}
		const before = injury(target.wounds[limb]);
		target.wounds[limb] += amount;
		const after = injury(target.wounds[limb]);
		const signature =
			rule.signature === "hack" && target.armour?.[limb]
				? undefined
				: rule.signature;
		applyHitEffects(target, limb, rule.damage, signature, amount);
		events.push({
			...event,
			type: "hit",
			limb,
			damage: rule.damage,
			amount,
			impact,
			signature,
			injury: before !== after ? after : undefined,
		});

		const cause = downCause(target);
		if (cause) {
			knockDown(target, cause, attacker);
			return;
		}
		if (
			(before !== after && (after === "broken" || after === "destroyed")) ||
			signature === "hook" ||
			impact === "critical"
		) {
			target.phase = "stagger";
			target.until = tick + (signature === "hook" ? 8 : 5);
		}
		if (flank(attacker, target)) changeResolve(target, -13, "flanked");
		const nearby = fighters.filter(
			(other) => active(other) && range(other, target) <= 3,
		);
		const support = nearby.filter((other) => other.side === target.side).length;
		if (nearby.length - support >= support * 2)
			changeResolve(target, -11, "outnumbered");
	}

	function retreat(fighter: Fighter) {
		if (fighter.morale !== "rout" && fighter.morale !== "breaking")
			return false;
		const threat = fighters.reduce<Fighter | undefined>(
			(nearest, other) =>
				other.side !== fighter.side &&
				active(other) &&
				(!nearest || range(other, fighter) < range(nearest, fighter))
					? other
					: nearest,
			undefined,
		);
		if (!threat) return true;
		if (
			fighter.morale === "rout" &&
			range(fighter, threat) <= 1 &&
			!stepChoices(fighter, fighters, width, height).some(
				(point) => range(point, threat) > 1,
			)
		) {
			fighter.disarmed = true;
			fighter.morale = "yield";
			fighter.phase = "idle";
			events.push({
				type: "resolve",
				target: fighter.id,
				tick,
				morale: "yield",
				cause: "trapped",
			});
		} else {
			fighter.phase = "approach";
			move(
				fighter,
				threat,
				fighters,
				setup,
				groups[fighter.side].formation,
				tick,
				true,
			);
		}
		return true;
	}

	function act(fighter: Fighter) {
		if (fighter.phase === "down" || fighter.morale === "yield") return;
		if (fighter.phase === "strike") fighter.phase = "recover";
		if (fighter.phase !== "windUp" && tick < fighter.until) return;
		if (retreat(fighter)) return;

		if (fighter.phase === "windUp") {
			const target =
				fighter.target === undefined ? undefined : byId.get(fighter.target);
			const rule = weaponRule(fighter);
			if (
				target &&
				active(target) &&
				(rule.signature !== "aim" || range(fighter, target) > 1)
			) {
				if (tick < fighter.until) return;
				fighter.phase = "strike";
				fighter.until = tick + rule.recover;
				strike(fighter, target);
				return;
			}
			fighter.phase = "recover";
			fighter.until = tick + 3;
			return;
		}
		const target = targetFor(fighter);
		if (!target) {
			fighter.phase = "idle";
			return;
		}
		const rule = weaponRule(fighter);
		const distance = range(fighter, target);
		const spacing = Math.max(
			stances[groups[fighter.side].stance].spacing,
			rule.signature === "aim" ? 2 : 0,
		);
		face(fighter, target);
		if (distance > rule.reach || distance < spacing) {
			const before = range(fighter, target);
			move(
				fighter,
				target,
				fighters,
				setup,
				groups[fighter.side].formation,
				tick,
				distance < spacing,
			);
			if (
				distance > rule.reach ||
				before !== range(fighter, target) ||
				rule.signature === "aim"
			) {
				fighter.phase = "approach";
				return;
			}
		}
		fighter.target = target.id;
		fighter.phase = "windUp";
		fighter.until = tick + rule.windUp;
	}

	function advanceTick(currentTick: number) {
		if (winner) return;
		tick = currentTick;
		for (let offset = 0; offset < fighters.length; offset++) {
			const fighter = fighters[(offset + tick) % fighters.length];
			if (!fighter) continue;
			if (active(fighter) && loseBlood(fighter, tick))
				knockDown(fighter, "bloodLoss");
			act(fighter);
		}
		const counts = sides.map(
			(side) =>
				fighters.filter((fighter) => fighter.side === side && active(fighter))
					.length,
		);
		const [company = 0, raiders = 0] = counts;
		const contesting = (side: Side) =>
			fighters.some(
				(fighter) =>
					fighter.side === side &&
					active(fighter) &&
					fighter.morale !== "breaking",
			);
		if (company === 0 || raiders === 0) {
			if (retreatUntil === 0) retreatUntil = tick + 20;
			if (tick < retreatUntil) return;
		}
		if (
			company === 0 ||
			raiders === 0 ||
			!sides.some(contesting) ||
			tick >= LIMIT_TICKS
		) {
			winner =
				company === raiders
					? "draw"
					: company > raiders
						? "company"
						: "raiders";
		}
	}

	return {
		get tick() {
			return tick;
		},
		advance(elapsedMicroseconds: number): readonly CombatEvent[] {
			events = [];
			advanceTicks(elapsedMicroseconds);
			return events;
		},
		aid(kind: FieldAid, actor: number, target: number) {
			const helper = byId.get(actor);
			const patient = byId.get(target);
			if (!helper || !patient || winner || !canGiveAid(helper, patient)) return;
			if (!applyFieldAid(kind, patient)) return;
			helper.phase = "stagger";
			helper.until = tick + Math.max(4, 16 - Math.floor(helper.skill / 2));
		},
		setStance(side: Side, stance: Stance) {
			groups[side].stance = stance;
		},
		setFormation(side: Side, formation: Formation) {
			groups[side].formation = formation;
		},
		focus(side: Side, target: number | undefined) {
			const fighter = target === undefined ? undefined : byId.get(target);
			groups[side].focus =
				fighter && fighter.side !== side && active(fighter)
					? target
					: undefined;
		},
		rally(side: Side) {
			const leader = fighters.find(
				(fighter) => fighter.side === side && fighter.leader && active(fighter),
			);
			const rallies: CombatEvent[] = [];
			if (!leader || winner) return rallies;
			for (const fighter of fighters) {
				if (
					fighter.side !== side ||
					fighter.morale !== "breaking" ||
					range(leader, fighter) > 3
				)
					continue;
				fighter.resolve = 45;
				fighter.morale = "shaken";
				rallies.push({
					type: "resolve",
					target: fighter.id,
					tick,
					morale: "shaken",
					cause: "leaderNearby",
				});
			}
			return rallies;
		},
		forecast(side: Side, id: number): Forecast | undefined {
			const target = byId.get(id);
			if (!target || target.side === side || !active(target) || winner) return;
			const attacker = fighters
				.filter(
					(fighter) =>
						fighter.side === side &&
						active(fighter) &&
						fighter.morale !== "breaking",
				)
				.sort((a, b) => range(a, target) - range(b, target))[0];
			if (!attacker) return;
			const limb = target.wounds.weaponArm < BREAK ? "weaponArm" : "offArm";
			const amount = damageAmount(
				weaponRule(attacker),
				target,
				limb,
				groups[side].stance,
				"hit",
			);
			const remaining = BREAK - target.wounds[limb];
			return {
				chance:
					accuracy(attacker, target) -
					(flank(attacker, target) ? 0 : guardBlock(target)),
				strikes:
					amount > 0 && remaining > 0
						? Math.ceil(remaining / amount)
						: undefined,
				limb,
			};
		},
		snapshot() {
			return {
				width,
				height,
				rise: setup.rise,
				camp: setup.camp,
				tick,
				winner,
				seed,
				groups: {
					company: { ...groups.company },
					raiders: { ...groups.raiders },
				},
				fighters: fighters.map(({ armour: _armour, ...fighter }) => ({
					...fighter,
					facing: { ...fighter.facing },
					wounds: { ...fighter.wounds },
				})),
			};
		},
	};
}

export type CombatSnapshot = ReturnType<
	ReturnType<typeof createCombat>["snapshot"]
>;
