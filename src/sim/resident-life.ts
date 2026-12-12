import { fireComfort, warmedBy } from "./camp";
import { bleed } from "./combat";
import {
	isNight as isDeepNight,
	passNeeds,
	useSupply,
	worstWound,
} from "./field-character";
import type { MapPoint } from "./point";
import {
	type CampStock,
	type CampWork,
	clamp,
	cookHours,
	type Doing,
	dayGain,
	duskFrom,
	eatHours,
	fireGain,
	foodInHand,
	foodLow,
	foodValue,
	forageReach,
	herbHealing,
	hourOf,
	hungry,
	isBedtime,
	lit,
	mealFood,
	potMost,
	nightLoss,
	type Plant,
	pace,
	pickHours,
	type Resident,
	type ResidentWorld,
	rainLoss,
	restHealing,
	sated,
	startRations,
	type Task,
	walk,
	woodHours,
	woodLow,
	woodTrip,
	woundOpen,
} from "./resident-model";
import { raining } from "./weather";

/** Lets the body, the warmth and the wounds move over `dt` hours: needs the same as a member's, healing a little faster at rest. */
export function live(r: Resident, at: number, dt: number) {
	const hour = hourOf(at);
	const asleep = r.doing === "sleeping";
	const by = warmedBy(r.fire, r, at);
	const p = r.profile;
	if (by) r.warmth = clamp(r.warmth + fireGain * dt);
	else if (isBedtime(hour) || hour >= duskFrom)
		r.warmth = clamp(
			r.warmth - (nightLoss + (raining(at) ? rainLoss : 0)) * dt,
		);
	else r.warmth = clamp(r.warmth + (dayGain - (raining(at) ? 3 : 0)) * dt);
	const hungerBefore = p.needs.hunger;
	passNeeds(p, dt, {
		rest: asleep ? "lie" : undefined,
		night: isDeepNight(hour),
	});
	if (by) {
		const comfort = fireComfort(dt);
		p.needs.fatigue = clamp(p.needs.fatigue - comfort.fatigue);
		p.needs.morale = clamp(p.needs.morale + comfort.morale);
	}
	bleed(p, dt);
	// A wound heals with the clock, faster asleep or by a fire; with an empty stomach it does not heal at all.
	const nothingLeft = hungerBefore <= 0 && p.needs.hunger <= 0;
	for (const wound of p.wounds)
		if (wound.healsAt > at)
			wound.healsAt += nothingLeft ? dt : asleep || by ? -restHealing * dt : 0;
}

/** What a finished task brings. */
export function finish(
	r: Resident,
	task: Task,
	at: number,
	world: ResidentWorld,
	stock?: CampStock,
) {
	const p = r.profile;
	switch (task.kind) {
		case "stew":
			// The camp cook cooks a ration for the others, never past what the store holds.
			if (stock)
				stock.pot = Math.min(
					potMost,
					(stock.pot ?? 0) + 1,
					stock.rations,
				);
			break;
		case "serve":
			if (r.pack.rations > 0) {
				r.pack.rations -= 1;
				const hot = stock && (stock.pot ?? 0) > 0;
				if (hot && stock) stock.pot = (stock.pot ?? 0) - 1;
				p.needs.hunger = clamp(
					p.needs.hunger + (hot ? mealFood.hotMeal : mealFood.ration),
				);
			}
			break;
		case "wood":
			r.pack.wood += woodTrip;
			break;
		case "forage": {
			const handfuls = task.plant ? world.pick(task.plant.id, at) : 0;
			if (task.plant?.kind === "herbs") r.pack.herbs += handfuls;
			else r.pack.berries += handfuls;
			break;
		}
		case "cook":
			r.pack.rations -= 1;
			p.needs.hunger = clamp(p.needs.hunger + mealFood.hotMeal);
			break;
		case "eat":
			if (r.pack.berries > 0)
				while (r.pack.berries > 0 && p.needs.hunger < sated) {
					r.pack.berries -= 1;
					p.needs.hunger = clamp(p.needs.hunger + mealFood.berries);
				}
			else if (r.pack.rations > 0) {
				r.pack.rations -= 1;
				p.needs.hunger = clamp(p.needs.hunger + mealFood.ration);
			}
			break;
		case "treat":
			if (r.pack.herbs > 0) {
				r.pack.herbs -= 1;
				useSupply(p, "treat", at, herbHealing);
			}
			break;
	}
}

/** Keep a personal reserve and draw from camp before looking for a new job. */
export function shareSupplies(
	r: Resident,
	{ stock }: CampWork,
	delivery?: number,
) {
	const { pack } = r;
	const rations = delivery ?? Math.max(0, pack.rations - startRations);
	pack.rations -= rations;
	stock.rations += rations;
	if (delivery !== undefined) return;

	const wood = Math.max(0, pack.wood - woodLow - woodTrip);
	pack.wood -= wood;
	stock.wood += wood;
	const reserve = startRations * mealFood.ration;
	const berries = Math.min(
		pack.berries,
		Math.max(0, Math.floor((foodInHand(r) - reserve) / mealFood.berries)),
	);
	pack.berries -= berries;
	stock.berries += berries;

	const drawWood = Math.min(stock.wood, Math.max(0, woodLow - pack.wood));
	pack.wood += drawWood;
	stock.wood -= drawWood;
	if (foodInHand(r) >= foodLow) return;

	const drawBerries = Math.min(
		stock.berries,
		Math.ceil((reserve - foodInHand(r)) / mealFood.berries),
	);
	pack.berries += drawBerries;
	stock.berries -= drawBerries;
	const drawRations = Math.min(
		stock.rations,
		Math.max(0, Math.ceil((foodLow - foodInHand(r)) / mealFood.ration)),
	);
	pack.rations += drawRations;
	stock.rations -= drawRations;
	// What was taken from the store may have been cooked: the pot never holds more than the store.
	if (stock.pot !== undefined) stock.pot = Math.min(stock.pot, stock.rations);
}

const nearest = (r: Resident, plants: Plant[]) =>
	plants.reduce<Plant | undefined>(
		(best, plant) =>
			!best ||
			Math.hypot(plant.at.x - r.x, plant.at.y - r.y) <
				Math.hypot(best.at.x - r.x, best.at.y - r.y)
				? plant
				: best,
		undefined,
	);

/** Starts a task where it stands, or walks toward `to` first; whether it is under way. */
function work(
	r: Resident,
	to: MapPoint,
	metres: number,
	at: number,
	doing: Doing,
	reason: string,
	task: Omit<Task, "until">,
	hours: number,
) {
	r.doing = doing;
	r.reason = reason;
	if (walk(r, to, metres)) r.task = { ...task, until: at + hours };
}

/**
 * The camp cook's work: while the fire burns it cooks a ration of the store and leaves it hot for the others to
 * eat next. Whether it found something to do.
 */
export function cookWork(
	r: Resident,
	at: number,
	dt: number,
	camp?: CampWork,
) {
	if (
		camp?.role !== "cook" ||
		!lit(r, at) ||
		(camp.stock.pot ?? 0) >= Math.min(potMost, camp.stock.rations)
	)
		return false;
	work(
		r,
		r.standAt,
		pace * dt,
		at,
		"cooking",
		"cooking a ration for the camp",
		{ kind: "stew" },
		cookHours,
	);
	return true;
}

/** What it does by day with a free hand: eat, treat a wound, forage, gather wood. Whether it found something to do. */
export function dayWork(
	r: Resident,
	at: number,
	dt: number,
	world: ResidentWorld,
	camp?: CampWork,
) {
	const p = r.profile;
	const burns = lit(r, at);
	const step = pace * dt;
	if (p.needs.hunger < hungry && foodInHand(r) > 0) {
		if (r.pack.berries === 0 && (camp?.stock.pot ?? 0) > 0) {
			r.doing = "eating";
			r.reason = "hungry, eating the ration the cook left hot";
			r.task = { kind: "serve", until: at + eatHours };
		} else if (r.pack.berries === 0 && burns) {
			work(
				r,
				r.standAt,
				step,
				at,
				"cooking",
				"hungry, cooking a ration at its fire",
				{ kind: "cook" },
				cookHours,
			);
		} else {
			r.doing = "eating";
			r.reason =
				r.pack.berries > 0
					? "hungry, eating berries"
					: "hungry, eating a ration";
			r.task = { kind: "eat", until: at + eatHours };
		}
		return true;
	}
	if (woundOpen(r, at) && r.pack.herbs > 0) {
		r.doing = "treating";
		r.reason = "wounded, treating it with herbs";
		r.task = { kind: "treat", until: at + eatHours };
		return true;
	}
	if (camp?.hunt && !camp.hunt.active && camp.hunt.step()) return true;

	const forager = camp?.role === "forager";
	const foodNeeded =
		foodInHand(r) < foodLow || (forager && foodValue(camp.stock) < foodLow);
	const needsHerbs = woundOpen(r, at) && r.pack.herbs === 0;
	const wanted: Plant["kind"] | undefined = needsHerbs
		? "herbs"
		: foodNeeded
			? "berries"
			: forager && r.pack.herbs === 0
				? "herbs"
				: undefined;
	if (wanted) {
		const plant = nearest(
			r,
			world
				.ripe(r.fireAt, forageReach, at)
				.filter(({ kind }) => kind === wanted),
		);
		if (plant) {
			work(
				r,
				plant.at,
				step,
				at,
				"foraging",
				wanted === "herbs"
					? needsHerbs
						? "wounded, looking for herbs"
						: "looking for herbs"
					: "food running low, foraging",
				{ kind: "forage", plant },
				pickHours,
			);
			return true;
		}
	}
	if (
		r.pack.wood < woodLow ||
		(camp?.role === "woodcutter" && camp.stock.wood < woodTrip)
	) {
		work(
			r,
			r.woodAt,
			step,
			at,
			"gathering",
			"wood running low, gathering",
			{ kind: "wood" },
			woodHours * woodTrip,
		);
		return true;
	}
	return false;
}
