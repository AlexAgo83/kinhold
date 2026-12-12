import { FIELD_STEP_MS, REAL_PER_SIMULATION } from "./game-clock";
import type { MapPoint } from "./point";

export const gameSpeeds = [0, 1, 2, 3, 10] as const;
export type GameSpeed = (typeof gameSpeeds)[number];
export type FieldOrder = "move" | "gather" | "work" | "wait" | "rest" | "lie";
export type TravelOrder = Exclude<FieldOrder, "wait" | "rest" | "lie">;
/** How a member rests on the ground: sitting, or lying down to recover faster. */
export type RestPose = "sit" | "lie";
/** Game milliseconds a member takes to get up from sitting or lying, before they can walk or fight. */
export const riseTime = { sit: 1100, lie: 1550 } as const satisfies Record<
	RestPose,
	number
>;
/** How the character moves: a standing property, so it changes mid-walk without a new order. */
export type Gait = "sneak" | "walk" | "run";
/** Map units per real second at each gait before agility and load; sneaking is half a walk. */
export const gaitPace = {
	sneak: 0.7,
	walk: 1.4,
	run: 3.2,
} as const satisfies Record<Gait, number>;
/** Water deeper than this, in map units (about waist height), is swum rather than waded. */
const swimDepth = 1.1;
/** Swimming pace in map units per real second: slower than a walk, whatever the gait. */
export const swimPace = 0.8;
// shortcut: a heavy load does not yet forbid swimming; check carried weight here when loads matter.
export const swims = (depth: number) => depth > swimDepth;
export type ChestAction = "open" | "search" | "carry" | "examine";
type FieldTask = FieldOrder | "idle" | "gathering" | "working" | "down";
export type FieldEvent =
	| "arrived"
	| "ordered"
	| "reached"
	| "wood"
	| ChestAction;
type Waypoint = { point: MapPoint; order: TravelOrder };
/** What a save keeps of a member's orders. */
export type OrdersSave = {
	gait: Gait;
	task: string;
	goals: Waypoint[];
	wood: number;
};
const tasks: readonly string[] = [
	"idle",
	"move",
	"gather",
	"work",
	"wait",
	"rest",
	"lie",
	"gathering",
	"working",
	"down",
];
const travels: readonly string[] = ["move", "gather", "work"];

export function fieldOrders(
	paceFactor: () => number = () => 1,
	onComplete?: (
		order: TravelOrder,
		distance: number,
		point: MapPoint,
		gait: Gait,
	) => void,
) {
	const goals: Waypoint[] = [];
	let pending = 0;
	let traveled = 0;
	const tick = FIELD_STEP_MS;
	let gait: Gait = "walk";
	let task: FieldTask = "idle";
	/** Game milliseconds left of getting up, and from which pose. */
	let rising = 0;
	let rose: RestPose = "sit";
	/** Game milliseconds left of getting down to the ground from standing. */
	let settling = 0;
	const member = { wood: 0 };
	function reach(point: MapPoint): FieldEvent {
		const completed = goals.shift();
		if (completed && traveled > 0)
			onComplete?.(completed.order, traveled, point, gait);
		traveled = 0;
		task = completed?.order === "work" ? "working" : "idle";
		if (completed?.order === "gather") {
			member.wood++;
			task = "gathering";
			return "wood";
		}
		return "reached";
	}
	return {
		goals,
		get task() {
			return goals[0]?.order ?? task;
		},
		member,
		/** The orders as they stand, for a save. */
		snapshot(): OrdersSave {
			return {
				gait,
				task,
				goals: goals.map(({ point, order }) => ({
					point: { ...point },
					order,
				})),
				wood: member.wood,
			};
		},
		/** Puts the orders back as a save kept them; anything unknown is ignored. */
		restore(saved: Partial<OrdersSave>) {
			if (saved.gait && saved.gait in gaitPace) gait = saved.gait;
			if (saved.task && tasks.includes(saved.task))
				task = saved.task as FieldTask;
			goals.length = 0;
			for (const goal of saved.goals ?? [])
				if (
					travels.includes(goal.order) &&
					Number.isFinite(goal.point?.x) &&
					Number.isFinite(goal.point?.y)
				)
					goals.push({ point: { ...goal.point }, order: goal.order });
			member.wood = Number.isFinite(saved.wood) ? (saved.wood as number) : 0;
			pending = 0;
			traveled = 0;
			rising = 0;
			settling = 0;
		},
		get gait() {
			return gait;
		},
		setGait(next: Gait) {
			gait = next;
		},
		/** Whether water this deep is swum, for the scene to pick the swimming clips. */
		afloat: swims,
		wait() {
			if (task === "down") return;
			this.wake();
			goals.length = 0;
			pending = 0;
			traveled = 0;
			task = "wait";
		},
		/** Stops and sits on the ground until rested or given another order. */
		rest() {
			this.settle("rest");
		},
		/** Stops and lies on the ground: recovers faster than sitting, but takes longer to get up. */
		lie() {
			this.settle("lie");
		},
		settle(next: "rest" | "lie") {
			const from = this.restPose;
			this.wait();
			rising = 0;
			if (task === "down") return;
			task = next;
			// From sitting to lying is a shift on the ground; from standing, the body gets down first.
			settling = from ? 0 : riseTime[next === "rest" ? "sit" : "lie"];
		},
		/** The member died: it drops where it stands and takes no more orders. */
		fall() {
			this.wait();
			rising = 0;
			task = "down";
		},
		get down() {
			return task === "down";
		},
		get resting() {
			return this.restPose !== undefined;
		},
		/** The pose a member rests in on the ground, if resting. */
		get restPose(): RestPose | undefined {
			return goals.length
				? undefined
				: task === "rest"
					? "sit"
					: task === "lie"
						? "lie"
						: undefined;
		},
		/** The pose a member is getting down into from standing, while they get down. */
		get settling(): RestPose | undefined {
			return settling > 0 ? this.restPose : undefined;
		},
		/** The pose a member is getting up from, while they get up. */
		get rising(): RestPose | undefined {
			return rising > 0 ? rose : undefined;
		},
		/** Lying or getting up: not on their feet, so out of any fight. */
		get grounded() {
			return task === "lie" || rising > 0;
		},
		/** Ends a rest: the member gets up, then stands idle. */
		wake() {
			const pose = this.restPose;
			if (!pose) return;
			task = "idle";
			rose = pose;
			rising = riseTime[pose];
		},
		add(point: MapPoint, order: TravelOrder, queue: boolean) {
			if (task === "down") return;
			// An order gets a resting member up first; they set off once on their feet.
			this.wake();
			// A new point for the one move under way (a chase steered every step) keeps its stride and distance.
			const only = goals.length === 1 ? goals[0] : undefined;
			if (!queue && only?.order === order) {
				only.point = point;
				return;
			}
			if (!queue) {
				goals.length = 0;
				pending = 0;
				traveled = 0;
			}
			goals.push({ point, order });
		},
		advance(
			elapsed: number,
			position: MapPoint,
			walkable: (x: number, y: number) => boolean,
			onReach: (event: FieldEvent, point: MapPoint) => void,
			depth: (x: number, y: number) => number = () => 0,
		) {
			let point = position;
			let heading: number | undefined;
			settling = Math.max(0, settling - elapsed);
			if (rising > 0) {
				rising = Math.max(0, rising - elapsed);
				return { point, heading };
			}
			pending += elapsed;
			// Sweep complete locomotion ticks even when a frame is delayed.
			while (pending >= tick && goals.length) {
				pending -= tick;
				let remaining = tick;
				while (remaining > 0 && goals[0]) {
					const goal = goals[0];
					const pace =
						(swims(depth(point.x, point.y)) ? swimPace : gaitPace[gait]) *
						REAL_PER_SIMULATION *
						paceFactor();
					const dx = goal.point.x - point.x;
					const dy = goal.point.y - point.y;
					const distance = Math.hypot(dx, dy);
					const step = (pace * remaining) / 1000;
					const arrived = distance <= step;
					const next = arrived
						? goal.point
						: {
								x: point.x + (dx * step) / distance,
								y: point.y + (dy * step) / distance,
							};
					if (!walkable(next.x, next.y)) {
						pending %= tick;
						break;
					}
					point = next;
					traveled += Math.min(distance, step);
					if (distance) heading = Math.atan2(dx, dy);
					if (arrived) onReach(reach(point), point);
					remaining -= arrived ? (distance * 1000) / pace : remaining;
				}
			}
			if (!goals.length) pending = 0;
			return { point, heading };
		},
	};
}
