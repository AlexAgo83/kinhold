import {
	fightPace,
	strikeInterval,
	strikeProgress,
	wholeness,
} from "../sim/combat";
import { type Dog, type PackEvent, packActive } from "../sim/pack";
import type { FloatBar } from "../ui/combat-floats";
import type { regionCompany } from "./region-company";
import { type PackHooks, stainLife, weaponOf } from "./region-pack-support";

/** Lets the number of a blow rise from whoever took it. */
export function popFor(
	session: PackHooks,
	dogs: readonly Dog[],
	event: PackEvent,
	health: readonly number[],
) {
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
			const wounded = event.hit && !event.absorbed;
			if (wounded) session.sound("cry", spot, 0.6);
			if (wounded && event.down) session.sound("fall", spot, 0.8);
			if (wounded && event.part) {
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
	} else if (event.type === "clash") {
		const foe = dogs[event.foe];
		const attacker = dogs[event.dog];
		if (!foe) return;
		const spot = { x: foe.x, y: foe.y };
		session.sound(
			event.hit ? (attacker?.kind === "bandit" ? "blow" : "bite") : "whoosh",
			spot,
			0.7,
		);
		if (event.slain) session.sound("fall", spot, 0.7);
		if (event.hit) {
			view.blood.spray(spot, foe.kind === "bandit" ? 1 : 0.55);
			view.blood.stain(spot, event.slain ? 0.9 : 0.3, stainLife);
			const at = view.dogMarkers()[event.foe];
			if (at)
				session.floats.pop({ ...at, text: `-${event.lost}`, kind: "hit" });
		}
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

/**
 * Bars over the living dogs, and over the members hurt, down or fighting while the pack is about; under
 * each fighter's bar, the wait for its next strike, from the fight clock and when that strike is due.
 */
export function bars(
	session: PackHooks,
	dogs: readonly Dog[],
	company: ReturnType<typeof regionCompany>,
	fallen: ReadonlySet<number>,
	clock: number,
	memberNext: readonly number[],
) {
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
			attack:
				dog.state === "bite"
					? strikeProgress(
							clock,
							dog.next,
							strikeInterval(dog.weapon ?? "bite"),
						)
					: undefined,
			name: msg("healthWhole", {
				value: Math.round((dog.health / dog.maxHealth) * 100),
			}),
		});
	});
	const marks = view.markers();
	company.forEach((member, index) => {
		const at = marks[index];
		const profile = member.fieldCharacter.save().profile;
		const down = fallen.has(index) || member.orders.down;
		const ratio = wholeness(profile);
		const attack = down
			? undefined
			: strikeProgress(
					clock,
					memberNext[index] ?? 0,
					strikeInterval(
						weaponOf(member.fieldCharacter.save().inventory.items),
						fightPace(profile),
					),
				);
		if (!at || (!down && ratio >= 1 && attack === undefined)) return;
		const label = down
			? msg("hudFloatDown")
			: profile.wounds.some(({ bleeding }) => bleeding)
				? msg("hudFloatBleeding")
				: undefined;
		// This bar is the whole body's state, not the worst wound the cards show: it says so.
		const whole = msg("healthWhole", { value: Math.round(ratio * 100) });
		list.push({
			key: `member-${index}`,
			...at,
			y: at.y - 24,
			ratio,
			label,
			attack,
			name: label ? `${label}. ${whole}` : whole,
		});
	});
	return list;
}
