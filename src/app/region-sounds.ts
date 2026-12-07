import { ambience } from "../audio/ambience";
import type { AudioEngine, ListenerPose } from "../audio/audio-engine";
import { type FightSound, soundEffects } from "../audio/effects";
import {
	type FightCue,
	fightCue,
	quietNight,
	type Threat,
} from "../audio/fight-music";
import { musicPlayer } from "../audio/music";
import type { FieldEvent } from "../sim/field-orders";
import type { MapPoint } from "../sim/point";

type Vector = readonly [number, number, number];
const exploreMusic = new URL(
	"../../assets/audio/thistlewake-explore.opus",
	import.meta.url,
).href;
// shortcut: the three Ford takes still have to be generated (docs/design/sound.md); until then they fail to load and are skipped.
const fightMusic: Record<FightCue, string> = {
	tension: new URL("../../assets/audio/ford-tension.opus", import.meta.url)
		.href,
	combat: new URL("../../assets/audio/ford-combat.opus", import.meta.url).href,
	aftermath: new URL("../../assets/audio/ford-aftermath.opus", import.meta.url)
		.href,
};
const nightMusic = new URL(
	"../../assets/audio/close-ambient.opus",
	import.meta.url,
).href;
// Map units walked between two footfalls at each gait, and how loud each footfall is.
const strides: Record<string, { length: number; volume: number }> = {
	sneak: { length: 0.55, volume: 0.3 },
	walk: { length: 0.8, volume: 0.6 },
	run: { length: 1.3, volume: 0.9 },
	swim: { length: 1.4, volume: 0.5 },
};
const eventSounds: Partial<
	Record<FieldEvent, "chest-open" | "rummage" | "pickup">
> = {
	open: "chest-open",
	search: "rummage",
	carry: "pickup",
};

/** Everything the region sounds like: music in episodes, ambience, and effects placed where they happen. */
export function regionSounds(audio: AudioEngine) {
	const music = musicPlayer(audio);
	const sounds = ambience(audio);
	const effects = soundEffects(audio);
	effects.clickButtons();
	const walked: { at: Vector; travelled: number }[] = [];
	let ground = 0;
	let cue: FightCue | undefined;
	let nightHeard = false;
	return {
		arrive: () => music.play(exploreMusic),
		/** Called every frame with the scene, the time of day and how close a fight is. */
		frame(
			view: {
				listener(): ListenerPose;
				riverSound(): Vector;
				soundSources(): { at: Vector; pose: string }[];
			},
			hourOfDay: number,
			threat: Threat = "none",
		) {
			const listener = view.listener();
			audio.listen(listener);
			sounds.update(hourOfDay, view.riverSound(), listener.position);
			// A fight scores itself: a change crossfades, the same track never restarts.
			const next = fightCue(threat, cue, music.busy);
			if (next !== cue) {
				if (next) music.play(fightMusic[next], next !== "aftermath");
				else if (cue !== "aftermath") music.stop();
				cue = next;
			}
			// Otherwise music comes in episodes: on arrival, at dusk, and once on a quiet night.
			const night = quietNight(hourOfDay);
			if (!night) nightHeard = false;
			else if (!cue && !nightHeard && !music.busy) {
				nightHeard = true;
				music.play(nightMusic);
			}
			if (!cue && Math.floor(hourOfDay) === 19 && !music.busy)
				music.play(exploreMusic);
			view.soundSources().forEach(({ at, pose }, index) => {
				const last = walked[index] ?? { at, travelled: 0 };
				const step = Math.hypot(at[0] - last.at[0], at[2] - last.at[2]);
				const stride = strides[pose];
				// A jump (a load, a long frame gap) is not walked.
				let travelled = stride && step < 5 ? last.travelled + step : 0;
				if (stride && travelled >= stride.length) {
					travelled = 0;
					if (pose === "swim") effects.splash(at, stride.volume);
					else
						effects.play(
							`step-${1 + Math.floor(Math.random() * 5)}` as "step-1",
							{
								at,
								volume: stride.volume,
								rate: 0.9 + Math.random() * 0.2,
							},
						);
				}
				walked[index] = { at, travelled };
				if (index === 0) ground = at[1];
			});
		},
		/** A field event at a map point: opening a chest, searching it, carrying loot. */
		event(event: FieldEvent, point: MapPoint) {
			const name = eventSounds[event];
			if (name) effects.play(name, { at: [point.x, ground + 0.5, point.y] });
		},
		/** A sound of a fight, at a map point. */
		fight(kind: FightSound, point: MapPoint, volume?: number) {
			// The music steps back so the blow stays readable.
			music.duck();
			effects.fight(kind, [point.x, ground + 0.5, point.y], volume);
		},
		/** The paper sound of the character sheet unfolding. */
		page: () => effects.play("page", { volume: 0.7 }),
		/** Adds the sound of using an item (eating, bandaging) to a sheet member. */
		used<Member extends { inventory: { use(id: string): boolean } }>(
			member: Member,
		) {
			const use = member.inventory.use;
			member.inventory.use = (id) => {
				const done = use(id);
				if (done) effects.play("use");
				return done;
			};
			return member;
		},
	};
}
