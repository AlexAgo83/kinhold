import { applyFieldAid, canGiveAid, fieldAidOptions } from "./combat-aid.ts";
import { active, face, moveToward } from "./combat-movement.ts";
import { range } from "./combat-rules.ts";
import type {
	CombatPoint,
	CombatSetup,
	FieldAid,
	Fighter,
} from "./combat-types.ts";
import { findFieldPath } from "./field-path.ts";

export type FordOrder = {
	kind: "move" | "attack" | "guard" | "work" | "retreat";
	point: CombatPoint;
	target?: number;
};

export type FordOrderEffects = {
	work?(actor: Fighter, point: CombatPoint): void;
	aid?(kind: FieldAid, actor: Fighter, patient: Fighter): void;
	guard?(): void;
	move?(actor: Fighter, fighters: readonly Fighter[], from: CombatPoint): void;
};

export function createFordTactics(effects?: FordOrderEffects) {
	const pending = new Map<number, FordOrder>();
	const orders = new Map<number, FordOrder>();
	const routes = new Map<number, { key: string; path: CombatPoint[] }>();
	let controlled: number | undefined;
	let direction: CombatPoint | undefined;

	return {
		control(id: number | undefined, movement?: CombatPoint) {
			controlled = id;
			direction = movement;
		},
		queue(
			ids: readonly number[],
			order: FordOrder,
			fighters: readonly Fighter[],
		) {
			const recipients = fighters.filter(
				(fighter) =>
					ids.includes(fighter.id) &&
					fighter.side === "company" &&
					active(fighter),
			);
			for (const [index, fighter] of recipients.entries()) {
				const point =
					order.kind === "guard" && !order.target
						? fighter
						: order.target === undefined && order.kind !== "work"
							? {
									x: order.point.x,
									y: order.point.y + index - Math.floor(recipients.length / 2),
								}
							: order.point;
				pending.set(fighter.id, {
					...order,
					point: { x: point.x, y: point.y },
				});
			}
		},
		queued: () => [...pending.entries()],
		commit() {
			for (const [id, order] of pending) {
				orders.set(id, order);
				if (order.kind === "guard") effects?.guard?.();
			}
			pending.clear();
		},
		intent(
			fighter: Fighter,
			fighters: readonly Fighter[],
			setup: CombatSetup,
			tick: number,
		) {
			if (fighter.id === controlled && direction) {
				orders.delete(fighter.id);
				return travel(
					{ x: fighter.x + direction.x, y: fighter.y + direction.y },
					0,
					true,
				);
			}
			const order = orders.get(fighter.id);
			if (!order) return standBy();
			const target = fighters.find(({ id }) => id === order.target);
			switch (order.kind) {
				case "attack":
					if (target && active(target) && target.side !== fighter.side)
						return { target };
					break;
				case "work": {
					if (order.target === undefined && effects?.work) {
						if (range(fighter, order.point) > 1) return travel(order.point, 1);
						effects.work(fighter, order.point);
						break;
					}
					if (!target || target.side !== fighter.side) break;
					const aid = fieldAidOptions(target)[0];
					if (!aid) break;
					if (!canGiveAid(fighter, target)) return travel(target, 1);
					if (applyFieldAid(aid, target)) {
						effects?.aid?.(aid, fighter, target);
						fighter.phase = "stagger";
						fighter.until =
							tick + Math.max(4, 16 - Math.floor(fighter.skill / 2));
					}
					orders.delete(fighter.id);
					return { handled: true };
				}
				case "guard":
					if (
						Math.hypot(fighter.x - order.point.x, fighter.y - order.point.y) > 0
					)
						return travel(order.point);
					return { stationary: true };
				case "move":
				case "retreat":
					if (fighter.x !== order.point.x || fighter.y !== order.point.y)
						return travel(order.point);
					orders.set(fighter.id, { kind: "guard", point: order.point });
					return { stationary: true };
			}
			orders.delete(fighter.id);
			return standBy();

			function standBy() {
				if (fighter.id !== controlled) return;
				fighter.phase = "idle";
				return { handled: true };
			}

			function travel(
				destination: CombatPoint,
				stopWithin = 0,
				direct = false,
			) {
				const point = {
					x: Math.max(0, Math.min(setup.width - 1, destination.x)),
					y: Math.max(0, Math.min(setup.height - 1, destination.y)),
				};
				fighter.phase = "approach";
				const { x, y } = fighter;
				if (direct) {
					face(fighter, point);
					moveToward(fighter, point, fighters, setup, tick, stopWithin, true);
				} else if (range(fighter, point) > stopWithin) {
					// Follow a real route so walls, the river and teammates never strand a fighter.
					const key = `${point.x},${point.y}`;
					let route = routes.get(fighter.id);
					const next = route?.path[0];
					if (
						!route ||
						route.key !== key ||
						!next ||
						range(fighter, next) > 1
					) {
						route = {
							key,
							path: findFieldPath(
								fighter,
								point,
								setup.width,
								setup.height,
								setup.canWalk,
							),
						};
						routes.set(fighter.id, route);
					}
					const step = route.path[0] ?? point;
					face(fighter, step);
					moveToward(fighter, step, fighters, setup, tick, 0, true);
					if (fighter.x === step.x && fighter.y === step.y) route.path.shift();
				}
				if (x !== fighter.x || y !== fighter.y)
					effects?.move?.(fighter, fighters, { x, y });
				return { handled: true };
			}
		},
	};
}
