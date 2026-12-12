# Sound direction

Validated by the operator on 2026-12-02 after a first Suno test (reference tracks below). The sound of Kinfall follows the same split as its shapes: the Lowkin are human, warm and handmade; the Saalmun are pure, cold and continuous. Most of the time the world is heard, not scored.

## Two voices

| | Lowkin | Saalmun |
|---|---|---|
| Character | Human, warm, imperfect, handmade | Pure, cold, continuous, inhuman |
| Instruments | Hurdy-gurdy, fiddle, cello, wooden flutes, plucked lute, frame drums and hand percussion, low hummed voices | Glass harmonica, bowed metal and singing bowls, sine drones, distant wordless choir, very long reverb |
| Harmony | Modal (Dorian, Mixolydian), simple melodies that can be sung | Open fifths and slow clusters, no clear key, no pulse |
| Rhythm | Walking pace, dance at camp, drums in danger | None: sound swells and fades like breath |

The teal of the art direction has a sound: a high, clean, sustained tone. It belongs to the Saalmun alone, like the colour.

## The main theme

One short motif of five notes, the "kin motif", sung or played by Lowkin instruments. It returns in camp songs, on the title screen and when a bond is formed. Its Saalmun inversion, played on glass, is heard near the Closes and during Sighs: the same notes, reversed and stretched, as if the ancestors had kept the original.

## Music that follows the game

- **Exploration.** The region cycles through its biome's ambient music, with room for silence in biomes awaiting tracks. The 19:00 episode can start when music is idle.
- **Layers, not tracks.** Each biome has calm, tension and combat layers in the same key and tempo, cross-faded with the game state; an aftermath layer follows each fight.
- **Per biome.** Thistlewake: fiddle and flute, open and pastoral. Ochre Steps: plucked lute and dry hand drums, heat and space. Saltmeadow: almost nothing, drones and glass, the light made audible. Lanternfell: cello and hummed voices, slow, warm against the cold.
- **Camp.** Diegetic: someone in the squad plays or hums; a squad with strong bonds sounds fuller.

## Ambience and effects

- Ambience per biome and time of day: wind in grass, river, insects, dust, salt crackling in the heat, pines and wolves at night.
- Weather changes the mix: rain covers footsteps (and the squad's own noise), fog muffles everything except lanterns and Tenders.
- **Tenders:** a low ceramic hum while idle, a rising tone on alert (the one to two seconds the player has), a resonant chime before a strike. The sound is a gameplay signal and must stay readable over music.
- **Sighs:** the Saalmun voice: a swell of glass and choir, felt from far away.
- **Interface:** paper, ink and wood: a soft paper slide when a panel unfolds, a dry wooden click on press, a pen scratch when a memory is recorded. Quiet and short, matching the motion language of the design system.

## Production rules

- Music is generated with the Suno API on a paid plan that allows commercial use, as instrumentals; every track is recorded in a manifest with its prompt, date and terms, like the concept art.
- Several variants per biome and layer; one is chosen at runtime and only that one is downloaded. Shipped as Opus, never as WAV, in `assets/audio` beside the models (operator decision, 2026-12-06: two tracks, about 4 MB), loaded only when played; each is listed in THIRD_PARTY.md with its prompt and date.
- Gameplay signals (Tenders, alerts, captures) are designed sounds with fixed meanings, never generated music.
- Generated audio that players hear is declared where stores require it.
- Sound effects (operator decision, 2026-12-06) come from Kenney's CC0 audio packs, then from Freesound CC0 sounds, and from sounds synthesized by the audio engine (wind, river, crickets, birds, splashes). The Sonniss GDC bundles are out while the repository is public: their licence forbids supplying the sound files to anyone, which a public repository would do. Every effect is listed in THIRD_PARTY.md with its pack, original file and licence.
- Combat effects follow the damage types (cut, blunt, pierce) so a hit sounds like what it did; music ducks under important events.
- Placeholder effects ship with the end of milestone 0.2 for playtests; the real library comes with the art production track and is reviewed in the sound viewer.

## Reference tracks

The first Suno test (2026-12-02, model V6, specs in `tools/music/specs/`) produced two versions of three subjects. The operator kept these as references for the tone of each voice:

- Main theme: `01-main-theme-2` (Lowkin voice, the kin motif).
- Thistlewake exploration: `02-thistlewake-explore-2`.
- Close ambience: both `03-close-ambient-1` and `03-close-ambient-2` (Saalmun voice).

A second test (2026-12-02, model V6) drafted the Ford layers of Thistlewake: tension, combat and aftermath, asked in D Mixolydian at 70 bpm (combat at the double tempo, aftermath in D Dorian) to cross-fade with the exploration reference. The operator kept:

- Ford tension: `04-ford-tension-1`.
- Ford combat: both `05-ford-combat-1` and `05-ford-combat-2`, as runtime variants.
- Ford aftermath: `06-ford-aftermath-1`.

The Close ambience ships as `03-close-ambient-1`, a place track for the Close in Saltmeadow. For now it plays in the home menu cycle. The Ford layers play the first takes generated on 2026-12-07: `04-ford-tension-1`, `05-ford-combat-1` and `06-ford-aftermath-1`, transcoded to `assets/audio/ford-tension.opus`, `ford-combat.opus` and `ford-aftermath.opus`.

Ambient tracks are listed by biome and moment (operator decision, 2026-12-12). Thistlewake's exploration, ford and high grass tracks are tagged for day, and evening and hearth for night. The prompts for the four later subjects are in `tools/music/specs/`: `07-thistlewake-evening`, `08-thistlewake-ford`, `09-thistlewake-hearth` and `10-thistlewake-high-grass`. They asked for D Mixolydian or D Dorian around 70 bpm. Their first takes, generated on 2026-12-07, ship as `assets/audio/thistlewake-evening.opus`, `thistlewake-ford.opus`, `thistlewake-hearth.opus` and `thistlewake-high-grass.opus` (Opus 72 kbit/s), each listed in THIRD_PARTY.md.

The second Suno batch (2026-12-12, model V6, operator decision: every take is kept) adds 18 subjects, two takes each, 36 tracks in `assets/audio` named `<subject>-1.opus` and `<subject>-2.opus` (Opus 72 kbit/s), their prompts in `tools/music/specs/11-*.json` to `28-*.json` and each listed in THIRD_PARTY.md:

- The Ford fight layers gain two families each, listed in the `fight` group of `src/audio/tracks.ts`: tension `ford-tension-2` and `ford-tension-3`, combat `ford-combat-2` and `ford-combat-3`, aftermath `ford-aftermath-2` and `ford-aftermath-3`.
- The other three biomes get their first ambient tracks, in the `ambient` group, each with its biome and moment: Lanternfell by day `lanternfell-day-highlands` and `lanternfell-day-fog`, by night `lanternfell-night-lanterns` and `lanternfell-night-snow`; Saltmeadow by day `saltmeadow-day-glare` and `saltmeadow-day-mirage`, by night `saltmeadow-night-pools` and `saltmeadow-night-dome`; the Ochre Steps by day `ochre-day-mesas` and `ochre-day-dust`, by night `ochre-night-canyon` and `ochre-night-embers`.

They add 63.2 MiB to `assets/audio` (16.5 to 79.7 MiB). Which take plays where and when is chosen by the playback code, not by this list.

Shared key and tempo are what the prompts asked for, not a measured property of the tracks; check them when the layers are wired into the game.

The audio files are not stored in Git; they stay with the generation records until the asset store exists.

## Implementation

`src/audio/audio-engine.ts` holds the one audio graph: a master gain over music, ambience and effects buses, set from the Sound settings tab and muted while the window is hidden unless "Sound in the background" is on. Audio starts on the first press, as browsers require. The camera is the listener: the region passes its position and orientation every frame, so world sounds pan and fade from where it looks. Music, interface sounds and the background ambience are not placed in the world.

The region draws from its defined biome and the global `any` biome in one cycle. Day runs from 06:00 up to 20:00, and night from 20:00 up to 06:00. Each draw prefers the current moment or `any` moment. If that pool is empty, it tries all moments for the region's biome, then all moments for the global biome. An empty pool leaves silence. A moment change takes effect at the next draw, and tracks that fail to load are dropped. See [Music playback](audio.md) for the manifest and navigation resume.

Fight music takes priority over the ambient cycle. The region chooses its cue each frame with `src/audio/fight-music.ts` and `threat()` in `src/app/region-pack-session.ts`. Tension plays when a hostile is within 40 m, combat holds through lulls after a chase or strike, and the aftermath plays once when the fight ends. Each role draws a random variant when its cue begins. With several variants, it excludes the one last used for that role. A role with one variant always uses it. Music ducks to 40 % briefly under fight sounds so blows stay readable.

The ambience (`src/audio/ambience.ts`) is synthesized from filtered noise, so it needs no recordings: wind everywhere, quieter at night and louder with the region's wind (see Wind and motion in `biomes.md`); crickets from dusk to dawn; and the river, whose sound sits on the flow line point nearest the camera and pans and fades with it.

Effects (`src/audio/effects.ts`, `src/app/region-sounds.ts`): a footfall from each member's feet every stride (shorter and quieter sneaking, longer and louder running), a synthesized splash every stroke when swimming, a creak when a chest opens, a rummage when it is searched, a leather sound when loot is carried or an item is used, a page when the character sheet opens, and a dry click on every button. Birds call by day from random points around the camera. World effects play through HRTF panners at their source.

## Sound settings playlist

The approved compact variant A uses three sections headed Volumes, Playlist and Playback. The playlist has a single now-playing line and a track count above a 280 px scroll area. Its Home, Ambience and Combat groups collapse independently. At desktop widths of 1280 px and up, rows are 36 px high and list buttons are 28 px high. The Close place track appears under Home, where it plays. Combat tracks are reserved for encounters, with locked checkboxes and previews available.

Home and Ambience can be enabled by track or by group. Disabled IDs and playback mode persist with the other settings. Cycle follows manifest order, Shuffle avoids an immediate repeat, and Repeat track loops the current selection. Next track crossfades to the next eligible track while encounter music retains priority. Previews use the music volume, replace any previous preview, and stop on close. The original mockup images were unavailable in this checkout.

