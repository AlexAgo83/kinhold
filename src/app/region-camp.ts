import {
	burning,
	canLight,
	type Fire,
	finishLighting,
	fireWood,
	type Lighting,
	startLighting,
	warmedBy,
} from "../sim/camp";
import type { MapPoint } from "../sim/point";
import type { JournalEntry } from "../ui/region-hud-panels";

/** What a save keeps of the camp: the fire, and a try at lighting one still under way. */
export type CampSave = { fire?: Fire; lighting?: Lighting };

/** Metres in front of the member where the fire is laid. */
const ahead = 1.2;

const point = (value: unknown): value is MapPoint =>
	typeof value === "object" &&
	value !== null &&
	Number.isFinite((value as MapPoint).x) &&
	Number.isFinite((value as MapPoint).y);

/** The company's campfire: lighting it from gathered wood, how it burns, and who it warms. */
export function regionCamp(deps: {
	hours: () => number;
	/** Each member's gathered wood, in roster order. */
	wood: (index: number) => { wood: number } | undefined;
	places: () => readonly { position: MapPoint; heading?: number }[];
	journal: (message: JournalEntry["message"], point: MapPoint) => void;
}) {
	let fire: Fire | undefined;
	let lighting: Lighting | undefined;
	let toldOut = true;
	const lit = () => fire !== undefined && burning(fire, deps.hours());
	return {
		/** Whether this member can light a fire now: wood enough, and no fire burning or being lit. */
		canLight: (index: number) =>
			!lighting && !lit() && canLight(deps.wood(index)?.wood ?? 0),
		/** The member starts lighting a fire where they stand; it takes a few seconds. */
		light(index: number) {
			const carried = deps.wood(index);
			const place = deps.places()[index];
			if (!carried || !place || lighting || lit() || !canLight(carried.wood))
				return false;
			// The fire goes down in front of them, not under their feet.
			const heading = place.heading ?? 0;
			const at = {
				x: place.position.x + Math.sin(heading) * ahead,
				y: place.position.y + Math.cos(heading) * ahead,
			};
			carried.wood -= fireWood;
			lighting = startLighting(at, deps.hours());
			deps.journal("hudEventFireLighting", at);
			return true;
		},
		/** Once a frame: the try at lighting ends, and a fire that burns out says so. */
		frame() {
			const hours = deps.hours();
			if (lighting) {
				const result = finishLighting(lighting, hours);
				if (result === "failed") {
					deps.journal("hudEventFireFailed", lighting);
					lighting = undefined;
				} else if (result !== "lighting") {
					fire = result;
					lighting = undefined;
					toldOut = false;
					deps.journal("hudEventFireLit", fire);
				}
			}
			if (fire && !toldOut && !burning(fire, hours)) {
				toldOut = true;
				deps.journal("hudEventFireOut", fire);
			}
		},
		/** Whether a member is close to the lit fire. */
		warm: (index: number) => {
			const at = deps.places()[index]?.position;
			return at !== undefined && warmedBy(fire, at, deps.hours());
		},
		/** What the world shows: the fire's place, and whether it burns. */
		shown: () => ({ at: fire, lit: lit() }),
		snapshot: (): CampSave => ({
			...(fire ? { fire: { ...fire } } : {}),
			...(lighting ? { lighting: { ...lighting } } : {}),
		}),
		restore(saved: CampSave | undefined) {
			fire =
				point(saved?.fire) && Number.isFinite(saved.fire.litAt)
					? { ...saved.fire }
					: undefined;
			lighting =
				point(saved?.lighting) && Number.isFinite(saved.lighting.until)
					? { ...saved.lighting }
					: undefined;
			toldOut = !lit();
		},
	};
}
